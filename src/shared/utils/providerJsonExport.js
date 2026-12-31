/**
 * Convert stored API-key connections to the JSON shape accepted by the
 * provider detail JSON import flow.
 *
 * @param {Array<object>} connections
 * @returns {Array<{name: string, apiKey: string}>}
 */
export function toProviderJsonExport(connections) {
  return (Array.isArray(connections) ? connections : [])
    .filter((connection) => connection?.authType === "apikey")
    .filter((connection) => typeof connection.apiKey === "string" && connection.apiKey.length > 0)
    .map((connection) => ({
      name: connection.name || connection.provider || "API Key",
      apiKey: connection.apiKey,
    }));
}
