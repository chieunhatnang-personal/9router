import { describe, expect, it } from "vitest";
import { jsonToBulkLines } from "@/shared/utils/providerJsonImport.js";

describe("jsonToBulkLines", () => {
  it("converts named API-key records to bulk-add lines", () => {
    expect(jsonToBulkLines(JSON.stringify([
      { name: "Production", apiKey: "sk-prod" },
      { name: "Backup", api_key: "sk-backup" },
    ]))).toBe("Production|sk-prod\nBackup|sk-backup");
  });

  it("accepts a plain array of keys", () => {
    expect(jsonToBulkLines(JSON.stringify(["sk-one", "sk-two"]))).toBe("sk-one\nsk-two");
  });

  it("rejects JSON that has no importable credentials", () => {
    expect(() => jsonToBulkLines(JSON.stringify({ provider: "openai" }))).toThrow("No API keys");
  });
});
