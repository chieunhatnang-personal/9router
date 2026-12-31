/**
 * Convert common provider credential JSON exports to the line format consumed
 * by AddApiKeyModal's existing bulk-add path.
 *
 * @param {string} text
 * @returns {string}
 */
export function jsonToBulkLines(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON file");
  }

  const records = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.accounts)
      ? parsed.accounts
      : Array.isArray(parsed?.keys)
        ? parsed.keys
        : [];

  const lines = records.map((record) => {
    if (typeof record === "string") return record.trim();
    if (!record || typeof record !== "object") return "";
    const key = record.apiKey ?? record.api_key ?? record.key ?? record.token ?? record.credential;
    if (!key || typeof key !== "string") return "";
    const name = record.name ?? record.label ?? record.accountName ?? record.account_name;
    return name ? `${String(name).trim()}|${key.trim()}` : key.trim();
  }).filter(Boolean);

  if (lines.length === 0) throw new Error("No API keys found in the JSON file");
  return lines.join("\n");
}
