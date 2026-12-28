import type { CoachEvent } from "./coach-schema";

// The browser side of /api/coach, shared by the Coach tab and the workout screen.

type Block = Record<string, unknown>;
type ApiMessage = { role: "user" | "assistant"; content: string | Block[] };

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  /** For assistant turns: the raw content blocks to send back next turn. */
  content?: Block[];
}

/**
 * Rebuilds the API conversation. Each tool call gets a tool_result, worded by
 * `toolResult`, saying what the user did with the card.
 */
export function toApiMessages<T extends ChatTurn>(turns: T[], toolResult: (tool: unknown, turn: T) => string): ApiMessage[] {
  return turns.map((t, i) => {
    if (t.role === "assistant") {
      return { role: "assistant", content: t.content?.length ? t.content : [{ type: "text", text: t.text || "…" }] };
    }
    const prev = turns[i - 1];
    const results = (prev?.role === "assistant" ? (prev.content ?? []) : [])
      .filter((b) => b.type === "tool_use")
      .map((b) => ({ type: "tool_result", tool_use_id: b.id as string, content: toolResult(b.name, prev) }));
    return { role: "user", content: results.length ? [...results, { type: "text", text: t.text }] : t.text };
  });
}

export type CoachReply = Omit<Extract<CoachEvent, { type: "done" }>, "type" | "content"> & { text: string; content: Block[] };

/** Sends a message and streams the reply: `onText` gets the text so far. Throws with a message to show the user. */
export async function askCoach(body: { messages: ApiMessage[]; context: Block }, onText: (soFar: string) => void): Promise<CoachReply> {
  const res = await fetch("/api/coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    window.location.assign(`/login?next=${window.location.pathname}`);
    throw new Error("You've been signed out. Sign in again to use the coach.");
  }
  if (!res.ok || !res.body) throw new Error(`The coach is unavailable (${res.status}).`);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  let streamed = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      const ev = JSON.parse(line) as CoachEvent;
      if (ev.type === "error") throw new Error(ev.message);
      if (ev.type === "text") {
        streamed += ev.text;
        onText(streamed);
        continue;
      }
      const { type: _, ...reply } = ev;
      const content = ev.content as Block[];
      // Prefer the final text: the server may have removed a plan that was written out as JSON.
      const text = content
        .filter((b) => b.type === "text" && b.text !== "…")
        .map((b) => b.text)
        .join("\n");
      return { ...reply, content, text: text || streamed };
    }
  }
  throw new Error("The coach stopped before finishing. Try again.");
}
