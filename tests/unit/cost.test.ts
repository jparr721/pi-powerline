import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, type ToolResultMessage, type Usage } from "@earendil-works/pi-ai";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it } from "vitest";
import { formatCost, sessionCost } from "../../src/index.js";

const temporaryPaths: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryPaths.splice(0).map((path) => rm(path, { recursive: true, force: true })),
  );
});

function usage(total: number): Usage {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total },
  };
}

async function createSession(): Promise<SessionManager> {
  const directory = await mkdtemp(join(tmpdir(), "pi-powerline-cost-"));
  temporaryPaths.push(directory);
  return SessionManager.create(directory);
}

describe("formatCost", () => {
  it("formats prices with three decimal places", () => {
    expect(formatCost(0)).toBe("$0.000");
    expect(formatCost(0.125)).toBe("$0.125");
    expect(formatCost(1.23456)).toBe("$1.235");
  });
});

describe("sessionCost", () => {
  it("returns zero for an empty session", async () => {
    const session = await createSession();

    expect(sessionCost(session.getEntries())).toBe(0);
  });

  it("sums usage entries, assistant messages, tool results, and compactions", async () => {
    const session = await createSession();
    session.appendUsage("cache_warm", "openrouter", "amazon/ergo-1.0", usage(0.01));

    const assistant = fauxAssistantMessage("done");
    assistant.usage = usage(0.02);
    session.appendMessage(assistant);

    const toolResult: ToolResultMessage = {
      role: "toolResult",
      toolCallId: "call-1",
      toolName: "read",
      content: [{ type: "text", text: "done" }],
      usage: usage(0.04),
      isError: false,
      timestamp: Date.now(),
    };
    session.appendMessage(toolResult);

    session.appendCompaction("summary", null, 100, undefined, false, usage(0.08));

    expect(sessionCost(session.getEntries())).toBeCloseTo(0.15, 10);
  });
});
