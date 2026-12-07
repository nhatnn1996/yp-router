import { describe, expect, it } from "vitest";
import codexRegistry from "../../open-sse/providers/registry/codex.js";
import { CodexExecutor } from "../../open-sse/executors/codex.js";
import { getCapabilitiesForModel } from "../../open-sse/providers/capabilities.js";
import { getThinkingLevels } from "../../open-sse/providers/thinkingLevels.js";
import { getPricingForModel } from "../../open-sse/providers/pricing.js";

describe("Codex GPT-6.2 Sol support", () => {
  it("registers gpt-6.2-sol and [1m] with CLI >= 0.166.0 and 10m refresh lead", () => {
    const sol = codexRegistry.models.find((m) => m.id === "gpt-6.2-sol");
    const sol1m = codexRegistry.models.find((m) => m.id === "gpt-6.2-sol[1m]");

    expect(sol).toMatchObject({ id: "gpt-6.2-sol", responsesLite: true });
    expect(sol1m).toMatchObject({ id: "gpt-6.2-sol[1m]", upstreamModelId: "gpt-6.2-sol", responsesLite: true });
    expect(codexRegistry.transport.headers.version).toBe("0.167.1");
    expect(codexRegistry.transport.headers["User-Agent"]).toBe("codex_cli_rs/0.167.1");
    expect(codexRegistry.oauth.refreshLeadMs).toBe(600000);
  });

  it("shapes gpt-6.2-sol requests using Responses Lite and sets the lite header", () => {
    const executor = new CodexExecutor();
    const body = {
      model: "gpt-6.2-sol",
      instructions: "Be concise.",
      input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }],
      tools: [{ type: "function", name: "lookup", parameters: { type: "object", properties: {} } }],
      stream: true,
    };

    const transformed = executor.transformRequest("gpt-6.2-sol", body, true, {
      connectionId: "conn-1",
      accessToken: "tok",
    });

    expect(transformed.model).toBe("gpt-6.2-sol");
    expect(transformed.instructions).toBe("");
    expect(transformed.tools).toBeNull();
    expect(transformed.parallel_tool_calls).toBe(false);
    expect(transformed.reasoning).toEqual({ effort: "medium", context: "all_turns" });
    expect(transformed.input[0]).toMatchObject({ type: "additional_tools", role: "developer" });
    expect(transformed.input[1]).toMatchObject({ type: "message", role: "developer" });

    const headers = executor.buildHeaders({ accessToken: "tok", connectionId: "conn-1" }, true, null, "gpt-6.2-sol", transformed);
    expect(headers["x-openai-internal-codex-responses-lite"]).toBe("true");
    expect(headers.version).toBe("0.167.1");
    expect(headers["User-Agent"]).toBe("codex_cli_rs/0.167.1");
  });

  it("maps gpt-6.2-sol[1m] upstreamModelId to gpt-6.2-sol and clamps none/minimal effort to low", () => {
    const executor = new CodexExecutor();
    const body = {
      model: "gpt-6.2-sol[1m]",
      reasoning_effort: "none",
      input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }],
      stream: true,
    };

    const transformed = executor.transformRequest("gpt-6.2-sol[1m]", body, true, {
      connectionId: "conn-1",
      accessToken: "tok",
    });

    expect(transformed.model).toBe("gpt-6.2-sol");
    expect(transformed.reasoning).toEqual({ effort: "low", context: "all_turns" });
  });

  it("exposes capabilities, thinking levels, and non-null pricing for gpt-6.2-sol variants", () => {
    expect(getCapabilitiesForModel("codex", "gpt-6.2-sol")).toMatchObject({
      vision: true,
      reasoning: true,
      contextWindow: 272000,
      maxOutput: 128000,
    });
    expect(getCapabilitiesForModel("cx", "gpt-6.2-sol[1m]")).toMatchObject({
      contextWindow: 872000,
      maxOutput: 128000,
    });
    expect(getThinkingLevels("codex", "gpt-6.2-sol")).toEqual(["low", "medium", "high", "xhigh", "max"]);
    expect(getThinkingLevels("cx", "gpt-6.2-sol")).toEqual(["low", "medium", "high", "xhigh", "max"]);

    for (const id of ["gpt-6.2-sol", "gpt-6.2-sol[1m]", "gpt-6.2-sol(high)"]) {
      const price = getPricingForModel("codex", id);
      expect(price).toMatchObject({ input: 2.0, output: 10.0, cached: 0.1 });
    }
  });
});
