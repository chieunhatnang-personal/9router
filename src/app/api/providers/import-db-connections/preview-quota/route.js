import { NextResponse } from "next/server";
import { getUsageForProvider } from "open-sse/services/usage.js";
import { getExecutor } from "open-sse/executors/index.js";

export const dynamic = "force-dynamic";

const AUTH_EXPIRED_PATTERNS = ["expired", "authentication", "unauthorized", "401", "re-authorize", "invalid token"];

function isAuthExpiredResult(result) {
  const text = [result?.error, result?.message].filter(Boolean).join(" ").toLowerCase();
  return AUTH_EXPIRED_PATTERNS.some((pattern) => text.includes(pattern));
}

async function refreshInMemory(connection, force = false) {
  if (connection.authType !== "oauth" || !connection.refreshToken) return connection;
  const executor = getExecutor(connection.provider);
  const credentials = {
    accessToken: connection.accessToken,
    refreshToken: connection.refreshToken,
    idToken: connection.idToken,
    expiresAt: connection.expiresAt || connection.tokenExpiresAt,
    lastRefreshAt: connection.lastRefreshAt,
    connectionId: connection.id,
    providerSpecificData: connection.providerSpecificData,
    copilotToken: connection.providerSpecificData?.copilotToken,
    copilotTokenExpiresAt: connection.providerSpecificData?.copilotTokenExpiresAt,
  };
  if (!force && !executor.needsRefresh(credentials)) return connection;
  const refreshed = await executor.refreshCredentials(credentials, console, null);
  if (!refreshed) return connection;
  return {
    ...connection,
    ...(refreshed.accessToken ? { accessToken: refreshed.accessToken } : {}),
    ...(refreshed.refreshToken ? { refreshToken: refreshed.refreshToken } : {}),
    ...(refreshed.idToken ? { idToken: refreshed.idToken } : {}),
    ...(refreshed.lastRefreshAt ? { lastRefreshAt: refreshed.lastRefreshAt } : {}),
    ...(refreshed.copilotToken || refreshed.copilotTokenExpiresAt ? {
      providerSpecificData: {
        ...(connection.providerSpecificData || {}),
        ...(refreshed.copilotToken ? { copilotToken: refreshed.copilotToken } : {}),
        ...(refreshed.copilotTokenExpiresAt ? { copilotTokenExpiresAt: refreshed.copilotTokenExpiresAt } : {}),
      },
    } : {}),
    ...(refreshed.providerSpecificData ? {
      providerSpecificData: { ...(connection.providerSpecificData || {}), ...refreshed.providerSpecificData },
    } : {}),
    ...(refreshed.expiresIn ? {
      expiresIn: refreshed.expiresIn,
      expiresAt: new Date(Date.now() + refreshed.expiresIn * 1000).toISOString(),
    } : {}),
    ...(refreshed.expiresAt ? { expiresAt: refreshed.expiresAt } : {}),
  };
}

export async function POST(request) {
  try {
    const body = await request.json();
    const connections = Array.isArray(body.connections) ? body.connections : [];
    const results = await Promise.all(connections.map(async (connection, index) => {
      try {
        if (!connection?.provider) throw new Error("Missing provider");
        let refreshedConnection = await refreshInMemory(connection);
        let quota = await getUsageForProvider(refreshedConnection, null, { force: true });
        if (isAuthExpiredResult(quota) && refreshedConnection.refreshToken) {
          refreshedConnection = await refreshInMemory(refreshedConnection, true);
          quota = await getUsageForProvider(refreshedConnection, null, { force: true });
        }
        return { index, ok: true, quota, connection: refreshedConnection };
      } catch (error) {
        return { index, ok: false, error: error.message || "Quota unavailable" };
      }
    }));
    return NextResponse.json({ results });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Invalid quota preview payload" }, { status: 400 });
  }
}
