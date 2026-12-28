import {
  PROPOSE_CHANGES_DESCRIPTION,
  PROPOSE_CHANGES_NAME,
  PROPOSE_CHANGES_SCHEMA,
  PROPOSE_PRIORITIES_DESCRIPTION,
  PROPOSE_PRIORITIES_NAME,
  PROPOSE_PRIORITIES_SCHEMA,
  PROPOSE_ROUTINE_DESCRIPTION,
  PROPOSE_ROUTINE_NAME,
  PROPOSE_ROUTINE_SCHEMA,
} from "@/lib/coach-tool";
import { extractChangesFromText, extractPlanFromText, normalizeChanges, normalizePriorities, normalizeProposal } from "@/lib/coach-normalize";
import {
  applySseLine,
  newStreamState,
  rateLimitKind,
  safeToolId,
  toOpenAIMessages,
  type CoachMessage,
  type OpenAIMessage,
  type OpenAIUsage,
} from "@/lib/coach-openrouter";
import type { CoachRun, CoachUsage } from "./types";

/**
 * Free models tried in order (as of 20 Dec 2026). OPENROUTER_MODEL, if set, goes first.
 * If a model is withdrawn, down or overloaded the next one is used, ending with OpenRouter's free router,
 * which picks any free model that supports tools. All entries are free, so a fallback
 * never costs money.
 */
export const DEFAULT_OPENROUTER_MODELS = ["z-ai/glm-5.3:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "openrouter/free"];

export function openRouterModels(override = process.env.OPENROUTER_MODEL): string[] {
  const first = override?.trim();
  return first ? [first, ...DEFAULT_OPENROUTER_MODELS.filter((m) => m !== first)] : [...DEFAULT_OPENROUTER_MODELS];
}

const URL = "https://openrouter.ai/api/v1/chat/completions";

// Extra guidance for smaller models, which are more likely to write the plan
// as text or leave out fields.
const TOOL_RULES = `

Using the propose_routine tool:
- To show a plan you must call propose_routine. Never write the plan or any JSON in your message.
- Fill every field for every exercise: name, station ("rack" or "bench"), sets (a number), repMin (a number), repMax (a number, or null only for as many reps as possible), measure ("reps" or "seconds"), superset (a letter, or null), notes (short text, or null).
- To change the user's priority muscles, call propose_priorities with the full list, using only: Chest, Back, Shoulders, Biceps, Triceps, Forearms, Quads, Hamstrings, Glutes, Calves, Abs.`;

const TOOLS = [
  {
    type: "function",
    function: { name: PROPOSE_ROUTINE_NAME, description: PROPOSE_ROUTINE_DESCRIPTION, parameters: PROPOSE_ROUTINE_SCHEMA },
  },
  {
    type: "function",
    function: { name: PROPOSE_PRIORITIES_NAME, description: PROPOSE_PRIORITIES_DESCRIPTION, parameters: PROPOSE_PRIORITIES_SCHEMA },
  },
];

const WORKOUT_TOOL_RULES = `

Using the propose_workout_changes tool:
- To offer a change you must call propose_workout_changes. Never write JSON in your message.
- Fill every field of every change, with null where it doesn't apply. Leave sets, repMin and repMax null unless they should change.`;

const WORKOUT_TOOLS = [
  {
    type: "function",
    function: { name: PROPOSE_CHANGES_NAME, description: PROPOSE_CHANGES_DESCRIPTION, parameters: PROPOSE_CHANGES_SCHEMA },
  },
];

class OpenRouterError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Worth trying another model: this one is gone, down or overloaded. */
    public tryNext = false,
  ) {
    super(message);
  }
}

const RATE_LIMIT_MESSAGE = {
  minute: "The coach is getting too many messages at once. Wait a minute and try again.",
  day: "The coach has used up today's free messages, which everyone shares. It works again after midnight UTC.",
  busy: "The free coach models are overloaded right now. This isn't your limit. Try again in a few minutes.",
};

/** `detail` is OpenRouter's error text, used to tell the kinds of 429 apart. */
function friendlyError(status: number, detail = ""): string {
  switch (status) {
    case 401:
      return "The server's OpenRouter API key is missing or invalid.";
    case 402:
      return "OpenRouter says the account is out of credits. Check the model is a free one.";
    case 404:
      return "None of the free coach models are available on OpenRouter right now. Try again later, or set OPENROUTER_MODEL to another free model.";
    case 429:
      return RATE_LIMIT_MESSAGE[rateLimitKind(detail)];
    default:
      return `The coach hit an error (${status}).`;
  }
}

function addTokens(usage: CoachUsage, reported: OpenAIUsage | null | undefined) {
  usage.promptTokens += reported?.prompt_tokens ?? 0;
  usage.completionTokens += reported?.completion_tokens ?? 0;
}

async function post(apiKey: string, body: object, signal: AbortSignal, usage: CoachUsage): Promise<Response> {
  usage.requests++;
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Title": "Get Gainz" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("openrouter error", res.status, detail);
    // A withdrawn or misspelled model comes back as 404, or 400 naming the model.
    const status = res.status === 400 && /model/i.test(detail) && /(valid|exist|found)/i.test(detail) ? 404 : res.status;
    // The account's own caps cover every free model, so only an overloaded one is worth skipping.
    const tryNext = [404, 502, 503].includes(status) || (status === 429 && rateLimitKind(detail) === "busy");
    throw new OpenRouterError(status, friendlyError(status, detail), tryNext);
  }
  return res;
}

/** Posts with each model in turn, moving on only when a model is gone, down or overloaded. */
async function postWithFallback(
  apiKey: string,
  models: string[],
  body: object,
  signal: AbortSignal,
  usage: CoachUsage,
): Promise<{ res: Response; model: string }> {
  let last: OpenRouterError | undefined;
  for (const model of models) {
    try {
      return { res: await post(apiKey, { ...body, model }, signal, usage), model };
    } catch (e) {
      if (!(e instanceof OpenRouterError) || !e.tryNext) throw e;
      console.error(`openrouter model ${model} unavailable (${e.status}), trying the next one`);
      last = e;
    }
  }
  throw last ?? new OpenRouterError(404, friendlyError(404));
}

/** One non-streamed retry when a tool's arguments don't validate. */
async function repair(
  apiKey: string,
  model: string,
  tools: object[],
  messages: OpenAIMessage[],
  call: { id: string; name: string; arguments: string },
  problem: string,
  signal: AbortSignal,
  usage: CoachUsage,
): Promise<{ input: unknown; error?: string }> {
  const res = await post(
    apiKey,
    {
      model,
      max_tokens: 12000,
      reasoning: { effort: "low" },
      tools,
      tool_choice: { type: "function", function: { name: call.name } },
      messages: [
        ...messages,
        { role: "assistant", content: null, tool_calls: [{ id: call.id, type: "function", function: { name: call.name, arguments: call.arguments } }] },
        {
          role: "tool",
          tool_call_id: call.id,
          content: `The app couldn't read that: ${problem}. Call ${call.name} again with everything, corrected.`,
        },
      ],
    },
    signal,
    usage,
  );
  const json = (await res.json()) as { usage?: OpenAIUsage; choices?: { message?: { tool_calls?: { function?: { arguments?: string } }[] } }[] };
  addTokens(usage, json.usage);
  const args = json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  return args ? { input: args } : { input: null, error: "no tool call in retry" };
}

export const runOpenRouter: CoachRun = async ({ system, context, knownExercises, messages, workout, signal, usage, send }) => {
  const apiKey = process.env.OPENROUTER_API_KEY!;
  const models = openRouterModels();
  const tools = workout ? WORKOUT_TOOLS : TOOLS;
  const chat = toOpenAIMessages(`${system}${workout ? WORKOUT_TOOL_RULES : TOOL_RULES}\n\n${context}`, messages as CoachMessage[]);

  try {
    const { res, model } = await postWithFallback(
      apiKey,
      models,
      { stream: true, max_tokens: 12000, reasoning: { effort: "low" }, tools, messages: chat },
      signal,
      usage,
    );

    usage.model = model;
    const state = newStreamState();
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const text = applySseLine(state, buf.slice(0, nl).trim());
        buf = buf.slice(nl + 1);
        if (text) send({ type: "text", text });
      }
    }
    applySseLine(state, buf.trim());
    if (state.model) usage.model = state.model;
    addTokens(usage, state.usage);

    if (state.error) {
      console.error("openrouter stream error", state.error);
      const status = state.error.code ?? 502;
      send({ type: "error", status, message: friendlyError(status, state.error.message) });
      return;
    }

    let text = state.text.trim();
    if (workout) {
      const call = state.toolCalls.find((c) => c?.name === PROPOSE_CHANGES_NAME);
      const id = safeToolId(call?.id, `call_${Date.now()}`);
      let changes = null;
      let proposalError: string | undefined;
      if (call) {
        let result = normalizeChanges(call.arguments, workout, knownExercises);
        if (!result.ok) {
          try {
            const retry = await repair(apiKey, model, tools, chat, { id, name: PROPOSE_CHANGES_NAME, arguments: call.arguments }, result.error, signal, usage);
            if (!retry.error) result = normalizeChanges(retry.input, workout, knownExercises);
          } catch (e) {
            if (e instanceof Error && e.name === "AbortError") throw e;
            // Keep the first error; the user can ask again.
          }
        }
        if (result.ok) changes = result.changes;
        else {
          console.error("coach changes invalid", result.error);
          proposalError = "The coach suggested a change that doesn't fit this workout. Ask it to try again.";
        }
      } else {
        const found = extractChangesFromText(text, workout, knownExercises);
        if (found) ({ changes, text } = found);
      }
      const content: Record<string, unknown>[] = [];
      if (text) content.push({ type: "text", text });
      if (changes) content.push({ type: "tool_use", id, name: PROPOSE_CHANGES_NAME, input: changes });
      if (!content.length) content.push({ type: "text", text: "…" });
      send({ type: "done", content, proposal: null, proposalError, changes });
      return;
    }

    let proposal = null;
    let proposalError: string | undefined;
    let toolId: string | undefined;
    const call = state.toolCalls.find((c) => c?.name === PROPOSE_ROUTINE_NAME);

    if (call) {
      toolId = safeToolId(call.id, `call_${Date.now()}`);
      if (state.finishReason === "length") {
        proposalError = "The plan was cut off. Ask the coach to send it again.";
      } else {
        let result = normalizeProposal(call.arguments, knownExercises);
        if (!result.ok) {
          try {
            const retry = await repair(apiKey, model, tools, chat, { id: toolId, name: PROPOSE_ROUTINE_NAME, arguments: call.arguments }, result.error, signal, usage);
            if (!retry.error) result = normalizeProposal(retry.input, knownExercises);
          } catch (e) {
            if (e instanceof Error && e.name === "AbortError") throw e;
            // Keep the first error; the user can ask again.
          }
        }
        if (result.ok) proposal = result.proposal;
        else {
          console.error("coach proposal invalid", result.error);
          proposalError = "The coach sent a plan the app couldn't read. Ask it to try again.";
        }
      }
    } else {
      // Plan written as JSON in the message instead of a tool call.
      const found = extractPlanFromText(text, knownExercises);
      if (found) {
        proposal = found.proposal;
        text = found.text;
        toolId = `call_${Date.now()}`;
      }
    }

    // Hand the turn back in Claude's block shape so the browser treats both providers alike.
    const content: Record<string, unknown>[] = [];
    if (text) content.push({ type: "text", text });
    if (proposal && toolId) content.push({ type: "tool_use", id: toolId, name: PROPOSE_ROUTINE_NAME, input: proposal });
    let priorities = null;
    const prioCall = state.toolCalls.find((c) => c?.name === PROPOSE_PRIORITIES_NAME);
    if (prioCall && state.finishReason !== "length") {
      const result = normalizePriorities(prioCall.arguments);
      if (result.ok) {
        priorities = result.priorities;
        const id = safeToolId(prioCall.id, `call_p_${Date.now()}`);
        content.push({ type: "tool_use", id: id === toolId ? `${id}_p` : id, name: PROPOSE_PRIORITIES_NAME, input: priorities });
      } else console.error("coach priorities invalid", result.error);
    }
    if (!content.length) content.push({ type: "text", text: "…" });
    send({ type: "done", content, proposal, proposalError, priorities });
  } catch (err) {
    if (err instanceof OpenRouterError) send({ type: "error", status: err.status, message: err.message });
    else throw err;
  }
};
