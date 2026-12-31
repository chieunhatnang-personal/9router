import { describe, expect, it } from "vitest";
import { toProviderJsonExport } from "@/shared/utils/providerJsonExport.js";

describe("toProviderJsonExport", () => {
  it("exports API-key connections in the shared import shape", () => {
    expect(toProviderJsonExport([
      { provider: "openai", authType: "apikey", name: "Main", apiKey: "sk-main" },
      { provider: "openai", authType: "oauth", name: "OAuth", apiKey: "ignored" },
      { provider: "openai", authType: "apikey", name: "Empty", apiKey: "" },
    ])).toEqual([{ name: "Main", apiKey: "sk-main" }]);
  });
});
