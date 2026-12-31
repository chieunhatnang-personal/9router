import { describe, expect, it } from "vitest";

function exportRecords(connections, providerIds) {
  const selected = new Set(providerIds);
  return connections
    .filter((connection) => selected.has(connection.provider) && connection.authType === "apikey")
    .filter((connection) => typeof connection.apiKey === "string" && connection.apiKey.length > 0)
    .map((connection) => ({ name: connection.name || connection.provider, apiKey: connection.apiKey }));
}

describe("provider JSON export", () => {
  it("exports only selected API-key connections in import format", () => {
    expect(exportRecords([
      { provider: "openai", authType: "apikey", name: "Main", apiKey: "sk-main" },
      { provider: "openai", authType: "oauth", name: "OAuth", apiKey: "ignored" },
      { provider: "anthropic", authType: "apikey", name: "Other", apiKey: "sk-other" },
    ], ["openai"])).toEqual([{ name: "Main", apiKey: "sk-main" }]);
  });
});
