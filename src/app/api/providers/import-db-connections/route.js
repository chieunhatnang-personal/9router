import { NextResponse } from "next/server";
import { createProviderConnection, getProviderConnections } from "@/models";

export const dynamic = "force-dynamic";

const DROP_KEYS = /^(id|createdAt|updatedAt|lastError|lastErrorAt|errorCode|backoffLevel|rateLimitedUntil|consecutiveUseCount|lastUsedAt|testStatus|modelLock_)/;

function clean(source, replaceExisting) {
  const out = {};
  for (const [key, value] of Object.entries(source || {})) {
    if (!DROP_KEYS.test(key) && value !== undefined && value !== null && value !== "") out[key] = value;
  }
  out.isActive = true;
  out.testStatus = "unknown";
  if (out.providerSpecificData) {
    const data = { ...out.providerSpecificData };
    delete data.proxyPoolId;
    delete data.connectionProxyEnabled;
    delete data.connectionProxyUrl;
    delete data.connectionNoProxy;
    out.providerSpecificData = data;
  }
  if (!replaceExisting) out.allowOverwrite = false;
  return out;
}

function fingerprint(connection) {
  const data = connection.providerSpecificData || {};
  if (connection.apiKey) return `${connection.provider}|key|${connection.apiKey}|${data.baseUrl || ""}`;
  return `${connection.provider}|oauth|${connection.email || ""}|${data.chatgptAccountId || data.username || data.accountId || connection.refreshToken || connection.accessToken || ""}`;
}

export async function POST(request) {
  try {
    const body = await request.json();
    const input = Array.isArray(body.connections) ? body.connections : [];
    const replaceExisting = body.replaceExisting === true;
    if (!input.length) return NextResponse.json({ error: "No connections selected" }, { status: 400 });

    const existing = await getProviderConnections();
    const existingByFingerprint = new Map(existing.map((connection) => [fingerprint(connection), connection]));
    const results = [];
    for (let index = 0; index < input.length; index += 1) {
      try {
        const cleaned = clean(input[index], replaceExisting);
        if (!cleaned.provider) throw new Error("Missing provider");
        const match = existingByFingerprint.get(fingerprint(cleaned));
        if (match && !replaceExisting) throw new Error("Duplicate connection already exists");
        if (match && replaceExisting) {
          const { updateProviderConnection } = await import("@/models");
          const updated = await updateProviderConnection(match.id, cleaned);
          results.push({ index, ok: true, id: updated.id, replaced: true });
        } else {
          const created = await createProviderConnection(cleaned);
          results.push({ index, ok: true, id: created.id, replaced: false });
        }
      } catch (error) { results.push({ index, ok: false, error: error.message || "Import failed" }); }
    }
    return NextResponse.json({ success: results.filter((item) => item.ok).length, failed: results.filter((item) => !item.ok).length, results });
  } catch (error) { return NextResponse.json({ error: error.message || "Invalid import payload" }, { status: 400 }); }
}
