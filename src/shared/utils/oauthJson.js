const R9_FORMAT = "9router-oauth-connections";
const R9_VERSION = 1;

const RUNTIME_FIELDS = new Set([
  "id", "createdAt", "updatedAt", "lastError", "lastErrorAt", "errorCode",
  "rateLimitedUntil", "consecutiveUseCount", "lastTested", "testStatus",
]);

export function toOAuthBackup(provider, connections) {
  return {
    format: R9_FORMAT,
    version: R9_VERSION,
    provider,
    connections: (connections || []).map((connection) => {
      const out = {};
      for (const [key, value] of Object.entries(connection)) {
        if (!RUNTIME_FIELDS.has(key) && value !== undefined && value !== null && value !== "") out[key] = value;
      }
      out.authType = connection.authType || "oauth";
      return out;
    }),
  };
}

export function normalizeOAuthImport(payload, provider) {
  if (payload?.format === R9_FORMAT) {
    if (payload.version !== R9_VERSION) throw new Error("Unsupported 9Router OAuth backup version");
    if (payload.provider !== provider) throw new Error(`This file belongs to ${payload.provider}, not ${provider}`);
    if (!Array.isArray(payload.connections) || payload.connections.length === 0) throw new Error("No OAuth connections found");
    return { kind: "9router", connections: payload.connections };
  }

  if (provider !== "codex") throw new Error("This provider only accepts 9Router OAuth backup format");
  const accounts = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.accounts) ? payload.accounts : [payload];
  if (!accounts.length || accounts.some((item) => !item || typeof item !== "object")) throw new Error("No OAuth accounts found");
  return {
    kind: "codex",
    connections: accounts.map((account) => ({ ...account, authType: "oauth", provider: "codex" })),
  };
}
