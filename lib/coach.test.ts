import { test } from "node:test";
import assert from "node:assert/strict";
import { extractPlanFromText, normalizePriorities, normalizeProposal } from "./coach-normalize.ts";
import { applySseLine, newStreamState, rateLimitKind, safeToolId, toOpenAIMessages } from "./coach-openrouter.ts";

const CLEAN = {
  summary: "Shoulders and arms.",
  routines: [
    {
      name: "Monday",
      subtitle: null,
      exercises: [
        { name: "Squat (Barbell)", station: "rack", sets: 3, repMin: 6, repMax: 10, measure: "reps", superset: null, notes: null },
      ],
    },
  ],
};

test("normalizeProposal accepts a clean plan unchanged", () => {
  const r = normalizeProposal(CLEAN);
  assert.ok(r.ok);
  assert.deepEqual(r.proposal, CLEAN);
});

test("normalizeProposal fixes common slips from smaller models", () => {
  const sloppy = JSON.stringify({
    routines: [
      {
        name: "Upper A",
        exercises: [
          { name: "Lateral Raise (Dumbbell)", station: "Bench", sets: "4", reps: "12-15", superset: "a", notes: "" },
          { name: "Triceps Extension (Cable)", sets: 3, repMin: "12", repMax: "8" },
          { name: "Plank", sets: 3, repMin: 45, measure: "Seconds" },
          { name: "Pull Up", sets: 3, reps: "8 AMRAP" },
        ],
      },
    ],
  });
  const r = normalizeProposal("```json\n" + sloppy + "\n```");
  assert.ok(r.ok, r.ok ? "" : r.error);
  const [lat, tri, plank, pull] = r.proposal.routines[0].exercises;
  assert.deepEqual(
    { station: lat.station, sets: lat.sets, repMin: lat.repMin, repMax: lat.repMax, superset: lat.superset, notes: lat.notes },
    { station: "bench", sets: 4, repMin: 12, repMax: 15, superset: "A", notes: null },
  );
  assert.equal(tri.station, "rack"); // inferred from "(Cable)"
  assert.deepEqual([tri.repMin, tri.repMax], [8, 12]); // swapped
  assert.equal(plank.measure, "seconds");
  assert.equal(plank.repMax, 45);
  assert.equal(pull.station, "rack");
  assert.equal(pull.repMax, null);
  assert.equal(r.proposal.routines[0].subtitle, null);
  assert.equal(r.proposal.summary, "");
});

test("normalizeProposal reports what is wrong", () => {
  const r = normalizeProposal({ routines: [{ name: "Monday", exercises: [] }] });
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : r.error, /exercises/);
  assert.equal(normalizeProposal("not json").ok, false);
});

test("extractPlanFromText pulls a JSON plan out of a message", () => {
  const text = `Here's your plan.\n\n\`\`\`json\n${JSON.stringify(CLEAN)}\n\`\`\`\n\nSave it if it looks good.`;
  const found = extractPlanFromText(text);
  assert.ok(found);
  assert.equal(found.proposal.routines[0].name, "Monday");
  assert.equal(found.text.includes("routines"), false);
  assert.equal(extractPlanFromText("How many days a week can you train?"), null);
});

test("toOpenAIMessages converts tool use and results", () => {
  const out = toOpenAIMessages("sys", [
    { role: "user", content: "Make me a plan" },
    {
      role: "assistant",
      content: [
        { type: "thinking", thinking: "…", signature: "x" },
        { type: "text", text: "Here it is." },
        { type: "tool_use", id: "toolu_1", name: "propose_routine", input: CLEAN },
      ],
    },
    {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "toolu_1", content: "Shown to the user as cards. Not saved yet." },
        { type: "text", text: "Fewer squats please" },
      ],
    },
  ]);
  assert.deepEqual(
    out.map((m) => m.role),
    ["system", "user", "assistant", "tool", "user"],
  );
  const a = out[2] as { content: string; tool_calls: { id: string; function: { arguments: string } }[] };
  assert.equal(a.content, "Here it is.");
  assert.equal(a.tool_calls[0].id, "toolu_1");
  assert.deepEqual(JSON.parse(a.tool_calls[0].function.arguments), CLEAN);
  assert.deepEqual(out[3], { role: "tool", tool_call_id: "toolu_1", content: "Shown to the user as cards. Not saved yet." });
});

test("applySseLine assembles streamed text and tool calls", () => {
  const s = newStreamState();
  const lines = [
    ": OPENROUTER PROCESSING",
    'data: {"choices":[{"delta":{"content":"Here "}}]}',
    'data: {"choices":[{"delta":{"content":"you go."}}]}',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"propose_routine","arguments":"{\\"summ"}}]}}]}',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"ary\\":\\"x\\"}"}}]}}]}',
    'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}',
    "data: [DONE]",
  ];
  const shown = lines.map((l) => applySseLine(s, l)).join("");
  assert.equal(shown, "Here you go.");
  assert.equal(s.toolCalls[0].name, "propose_routine");
  assert.deepEqual(JSON.parse(s.toolCalls[0].arguments), { summary: "x" });
  assert.equal(s.finishReason, "tool_calls");
});

test("applySseLine keeps the model and token counts from the last chunk", () => {
  const s = newStreamState();
  applySseLine(s, 'data: {"model":"a/b:free","choices":[{"delta":{"content":"Hi"}}]}');
  applySseLine(s, 'data: {"model":"a/b:free","choices":[],"usage":{"prompt_tokens":120,"completion_tokens":8}}');
  assert.equal(s.text, "Hi");
  assert.equal(s.model, "a/b:free");
  assert.deepEqual(s.usage, { prompt_tokens: 120, completion_tokens: 8 });
});

test("applySseLine records mid-stream errors", () => {
  const s = newStreamState();
  applySseLine(s, 'data: {"error":{"message":"Rate limit exceeded","code":429}}');
  assert.deepEqual(s.error, { message: "Rate limit exceeded", code: 429 });
});

test("rateLimitKind tells the account's caps from an overloaded model", () => {
  const body = (message: string, limit_source?: string) => JSON.stringify({ error: { message, code: 429, metadata: { limit_source } } });
  assert.equal(rateLimitKind(body("Rate limit exceeded: free-models-per-min. ", "openrouter_free_tier_per_minute")), "minute");
  assert.equal(rateLimitKind(body("Rate limit exceeded: free-models-per-day. Add 10 credits")), "day");
  assert.equal(rateLimitKind(body("Rate limit exceeded", "openrouter_free_tier_daily")), "day");
  assert.equal(rateLimitKind(body("Provider returned error", "upstream_provider_shared_pool")), "busy");
  assert.equal(rateLimitKind(""), "busy");
});

test("safeToolId keeps ids Claude accepts", () => {
  assert.equal(safeToolId("call:abc.1", "x"), "callabc1");
  assert.equal(safeToolId("", "fallback"), "fallback");
});

test("normalizePriorities accepts nicknames and rejects unknown muscles", () => {
  const ok = normalizePriorities('{"muscles":["shoulders","Arms","lats","Shoulders"],"reason":"Bigger upper body"}');
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.priorities.muscles, ["Shoulders", "Biceps", "Triceps", "Back"]);
  const none = normalizePriorities({ muscles: [], reason: "" });
  assert.ok(none.ok);
  const bad = normalizePriorities({ muscles: ["wings"], reason: "" });
  assert.equal(bad.ok, false);
});
