import { MockLanguageModelV4 } from 'ai/test';

/**
 * Offline "smoke" model used to test the agent pipeline without API keys.
 * Turn 1: finds the "Full name" textbox ref in the snapshot and types into it.
 * Turn 2: calls done(success=false). It never solves a task; it proves that
 * snapshots, refs, tool execution and result recording all work.
 */
export function createSmokeModel() {
  let turn = 0;
  const usage = {
    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 5, text: 5, reasoning: 0 },
  };
  return new MockLanguageModelV4({
    provider: 'mock',
    modelId: 'smoke',
    doGenerate: async (options) => {
      turn++;
      const text = JSON.stringify(options.prompt);
      const match = text.match(/textbox \\"Full name\\"[^\n]*?\[ref=(e\d+)\]/) ?? text.match(/textbox[^\n]*?\[ref=(e\d+)\]/);
      const call =
        turn === 1 && match
          ? { toolName: 'type', input: JSON.stringify({ ref: match[1], text: 'Smoke Test' }) }
          : { toolName: 'done', input: JSON.stringify({ success: false, summary: 'smoke model stops here' }) };
      return {
        content: [{ type: 'tool-call', toolCallId: `call-${turn}`, ...call }],
        finishReason: { unified: 'tool-calls', raw: 'tool_use' },
        usage,
        warnings: [],
      };
    },
  });
}
