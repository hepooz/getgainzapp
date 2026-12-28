// Helpers for talking to OpenRouter's OpenAI-style chat completions API.
//
// The browser keeps the conversation in Claude's message shape (text, tool_use
// and tool_result blocks) whichever provider is active, so a chat can carry on
// after switching providers. These helpers translate to and from that shape.

type Block = Record<string, unknown>;
export type CoachMessage = { role: "user" | "assistant"; content: string | Block[] };

export type OpenAIToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type OpenAIMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: OpenAIToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

function textOf(blocks: Block[]): string {
  return blocks
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("\n")
    .trim();
}

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return textOf(content as Block[]);
  return "";
}

/** Converts Claude-shaped messages to OpenAI chat messages. Thinking blocks are dropped. */
export function toOpenAIMessages(system: string, messages: CoachMessage[]): OpenAIMessage[] {
  const out: OpenAIMessage[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push({ role: m.role, content: m.content } as OpenAIMessage);
      continue;
    }
    if (m.role === "assistant") {
      const calls: OpenAIToolCall[] = m.content
        .filter((b) => b.type === "tool_use")
        .map((b) => ({
          id: String(b.id),
          type: "function",
          function: { name: String(b.name), arguments: JSON.stringify(b.input ?? {}) },
        }));
      const text = textOf(m.content);
      out.push(
        calls.length ? { role: "assistant", content: text || null, tool_calls: calls } : { role: "assistant", content: text || "…" },
      );
      continue;
    }
    for (const b of m.content) {
      if (b.type === "tool_result") {
        out.push({ role: "tool", tool_call_id: String(b.tool_use_id), content: toolResultText(b.content) || "OK" });
      }
    }
    const text = textOf(m.content);
    if (text) out.push({ role: "user", content: text });
  }
  return out;
}

/** Claude only accepts tool ids made of letters, digits, _ and -. */
export function safeToolId(id: string | undefined, fallback: string): string {
  const clean = (id ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
  return clean || fallback;
}

export interface StreamState {
  text: string;
  toolCalls: { id: string; name: string; arguments: string }[];
  finishReason: string | null;
  error: { message: string; code?: number } | null;
  /** The model that answered, which can differ from the one asked for. */
  model: string | null;
  usage: OpenAIUsage | null;
}

export type OpenAIUsage = { prompt_tokens?: number; completion_tokens?: number };

export function newStreamState(): StreamState {
  return { text: "", toolCalls: [], finishReason: null, error: null, model: null, usage: null };
}

/**
 * Applies one server-sent-events line from a streamed chat completion.
 * Returns any new visible text so the caller can forward it.
 */
export function applySseLine(state: StreamState, line: string): string {
  if (!line.startsWith("data:")) return ""; // blank lines and ": OPENROUTER PROCESSING" keep-alives
  const data = line.slice(5).trim();
  if (!data || data === "[DONE]") return "";
  let chunk: {
    model?: string;
    usage?: OpenAIUsage | null;
    error?: { message?: string; code?: number };
    choices?: {
      delta?: { content?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] };
      finish_reason?: string | null;
      error?: { message?: string; code?: number };
    }[];
  };
  try {
    chunk = JSON.parse(data);
  } catch {
    return "";
  }
  if (chunk.model) state.model = chunk.model;
  if (chunk.usage) state.usage = chunk.usage; // sent once, at the end
  const err = chunk.error ?? chunk.choices?.[0]?.error;
  if (err) {
    state.error = { message: err.message ?? "Unknown error", code: err.code };
    return "";
  }
  const choice = chunk.choices?.[0];
  if (!choice) return "";
  if (choice.finish_reason) state.finishReason = choice.finish_reason;
  const delta = choice.delta;
  for (const tc of delta?.tool_calls ?? []) {
    const i = tc.index ?? state.toolCalls.length;
    const slot = (state.toolCalls[i] ??= { id: "", name: "", arguments: "" });
    if (tc.id) slot.id = tc.id;
    if (tc.function?.name) slot.name = tc.function.name;
    if (tc.function?.arguments) slot.arguments += tc.function.arguments;
  }
  const text = delta?.content ?? "";
  state.text += text;
  return text;
}

export type RateLimit = "minute" | "day" | "busy";

/**
 * Says why OpenRouter answered 429, from the error's body or message. "minute" and "day"
 * are the account's own caps, shared by every free model. "busy" means the model's
 * provider is out of capacity, so a different model may still answer.
 */
export function rateLimitKind(detail: string): RateLimit {
  if (/free_tier_per_minute|free-models-per-min/i.test(detail)) return "minute";
  if (/free_tier_daily|free-models-per-day/i.test(detail)) return "day";
  return "busy";
}
