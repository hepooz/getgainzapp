import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessageParam, BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { proposedRoutine } from "@/lib/coach-schema";
import { checkExerciseNames, normalizeChanges, normalizePriorities } from "@/lib/coach-normalize";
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
import type { CoachRun } from "./types";

const MODEL = "claude-opus-5-5";

const PROPOSE_ROUTINE: BetaTool = {
  name: PROPOSE_ROUTINE_NAME,
  description: PROPOSE_ROUTINE_DESCRIPTION,
  strict: true,
  eager_input_streaming: true,
  input_schema: PROPOSE_ROUTINE_SCHEMA as unknown as BetaTool["input_schema"],
};

const PROPOSE_PRIORITIES: BetaTool = {
  name: PROPOSE_PRIORITIES_NAME,
  description: PROPOSE_PRIORITIES_DESCRIPTION,
  strict: true,
  input_schema: PROPOSE_PRIORITIES_SCHEMA as unknown as BetaTool["input_schema"],
};

const PROPOSE_CHANGES: BetaTool = {
  name: PROPOSE_CHANGES_NAME,
  description: PROPOSE_CHANGES_DESCRIPTION,
  strict: true,
  input_schema: PROPOSE_CHANGES_SCHEMA as unknown as BetaTool["input_schema"],
};

// Block types Claude accepts back. Anything else (from another provider) is dropped.
const KNOWN = new Set(["text", "tool_use", "tool_result", "thinking", "redacted_thinking"]);

export const runAnthropic: CoachRun = async ({ system, context, knownExercises, messages, workout, signal, usage, send }) => {
  const client = new Anthropic();
  const cleaned = messages.map((m) =>
    typeof m.content === "string" ? m : { ...m, content: m.content.filter((b) => KNOWN.has(String(b.type))) },
  );
  try {
    usage.requests++;
    usage.model = MODEL;
    const stream = client.beta.messages.stream(
      {
        model: MODEL,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        system: [
          { type: "text", text: system, cache_control: { type: "ephemeral" } },
          { type: "text", text: context },
        ],
        tools: workout ? [PROPOSE_CHANGES] : [PROPOSE_ROUTINE, PROPOSE_PRIORITIES],
        messages: cleaned as BetaMessageParam[],
      },
      { signal },
    );

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        send({ type: "text", text: event.delta.text });
      }
    }
    const final = await stream.finalMessage();
    usage.model = final.model;
    usage.promptTokens +=
      final.usage.input_tokens + (final.usage.cache_creation_input_tokens ?? 0) + (final.usage.cache_read_input_tokens ?? 0);
    usage.completionTokens += final.usage.output_tokens;

    if (final.stop_reason === "refusal") {
      send({ type: "done", content: final.content, proposal: null, proposalError: "The coach couldn't help with that request." });
      return;
    }

    let proposal = null;
    let proposalError: string | undefined;
    const toolUse = final.content.find((b) => b.type === "tool_use" && b.name === PROPOSE_ROUTINE_NAME);
    if (toolUse && toolUse.type === "tool_use") {
      if (final.stop_reason === "max_tokens") {
        proposalError = "The plan was cut off. Ask the coach to send it again.";
      } else {
        const check = proposedRoutine.safeParse(toolUse.input);
        if (!check.success) proposalError = "The coach sent a plan the app couldn't read. Ask it to try again.";
        else {
          const named = checkExerciseNames(check.data, knownExercises);
          if (named.ok) proposal = named.proposal;
          else proposalError = `The plan used exercises the app doesn't know. Ask the coach to swap them. (${named.error.split(".")[0]})`;
        }
      }
    }
    let priorities = null;
    const prioUse = final.content.find((b) => b.type === "tool_use" && b.name === PROPOSE_PRIORITIES_NAME);
    if (prioUse && prioUse.type === "tool_use") {
      const result = normalizePriorities(prioUse.input);
      if (result.ok) priorities = result.priorities;
      else console.error("coach priorities invalid", result.error);
    }
    let changes = null;
    const changeUse = final.content.find((b) => b.type === "tool_use" && b.name === PROPOSE_CHANGES_NAME);
    if (workout && changeUse && changeUse.type === "tool_use") {
      const result = normalizeChanges(changeUse.input, workout, knownExercises);
      if (result.ok) changes = result.changes;
      else {
        console.error("coach changes invalid", result.error);
        proposalError = "The coach suggested a change that doesn't fit this workout. Ask it to try again.";
      }
    }
    send({ type: "done", content: final.content, proposal, proposalError, priorities, changes });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      send({ type: "error", status: 401, message: "The server's Anthropic API key is missing or invalid." });
    } else if (err instanceof Anthropic.RateLimitError) {
      send({ type: "error", status: 429, message: "The coach is busy. Try again in a minute." });
    } else if (err instanceof Anthropic.APIError) {
      send({ type: "error", status: err.status, message: `The coach hit an error (${err.status ?? "network"}).` });
    } else {
      throw err;
    }
  }
};
