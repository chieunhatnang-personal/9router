import { NextResponse } from "next/server";
import { createProviderConnection } from "@/models";
import { decodeXaiIdTokenEmail, extractEmailFromAccessToken } from "@/lib/oauth/providerHelpers";

/**
 * POST /api/oauth/grok-cli/bulk-import
 * Bulk import multiple Grok CLI (OAuth/Device) account JSON objects in one call.
 *
 * Body accepts any of:
 *   - Array:    [{...}, {...}]
 *   - Single:   {...}
 *   - Wrapped:  { accounts: [{...}, ...] }
 *
 * Each item accepts snake_case or camelCase:
 *   access_token / accessToken
 *   refresh_token / refreshToken
 *   id_token / idToken
 *   email
 *   expires_in / expiresIn / expires_at / expiresAt
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch (err) {
    return NextResponse.json(
      { error: `Invalid JSON body: ${err.message}` },
      { status: 400 }
    );
  }

  let accounts;
  if (Array.isArray(body)) {
    accounts = body;
  } else if (body && typeof body === "object" && Array.isArray(body.accounts)) {
    accounts = body.accounts;
  } else if (body && typeof body === "object") {
    accounts = [body];
  } else {
    accounts = null;
  }

  if (!Array.isArray(accounts) || accounts.length === 0) {
    return NextResponse.json(
      { error: "No accounts provided" },
      { status: 400 }
    );
  }

  const results = [];
  let success = 0;
  let failed = 0;

  for (let i = 0; i < accounts.length; i++) {
    const raw = accounts[i];
    try {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new Error("Item is not an object");
      }

      // Accept both the native Grok bulk format and a full 9Router
      // providerConnections record. Keep every credential/identity field that
      // the Grok CLI executor may need for its request headers and refresh flow.
      const source = raw.connection && typeof raw.connection === "object" ? raw.connection : raw;
      const accessToken = source.access_token || source.accessToken;
      const refreshToken = source.refresh_token || source.refreshToken || null;
      const idToken = source.id_token || source.idToken || source.providerSpecificData?.idToken || null;
      let email = source.email || source.providerSpecificData?.email || null;

      if (!accessToken || typeof accessToken !== "string") {
        throw new Error("Missing access_token / accessToken");
      }

      if (!email) {
        email =
          decodeXaiIdTokenEmail(idToken) ||
          extractEmailFromAccessToken(accessToken) ||
          null;
      }

      let expiresAt = source.expires_at || source.expiresAt || null;
      const expiresIn = source.expires_in || source.expiresIn;
      if (!expiresAt && typeof expiresIn === "number" && expiresIn > 0) {
        expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
      }

      const sourcePsd = source.providerSpecificData || {};
      const psd = {
        // These identity fields are required by the Grok CLI request headers.
        // Native exports may keep them at the top level; DB backups keep them
        // under providerSpecificData. Normalize both forms.
        authMethod: sourcePsd.authMethod || source.authMethod || "device_code",
        ...(idToken ? { idToken } : {}),
        ...(email ? { email } : {}),
        ...(sourcePsd.userId || source.userId ? { userId: sourcePsd.userId || source.userId } : {}),
        ...(sourcePsd.deviceId || source.deviceId ? { deviceId: sourcePsd.deviceId || source.deviceId } : {}),
        ...(sourcePsd.agentId || source.agentId ? { agentId: sourcePsd.agentId || source.agentId } : {}),
        ...(sourcePsd.hasGrokCodeAccess !== undefined || source.hasGrokCodeAccess !== undefined
          ? { hasGrokCodeAccess: sourcePsd.hasGrokCodeAccess ?? source.hasGrokCodeAccess }
          : {}),
        ...(sourcePsd.subscriptionTier !== undefined || source.subscriptionTier !== undefined
          ? { subscriptionTier: sourcePsd.subscriptionTier ?? source.subscriptionTier }
          : {}),
        ...sourcePsd,
      };

      const created = await createProviderConnection({
        provider: "grok-cli",
        authType: "oauth",
        accessToken,
        refreshToken,
        expiresAt,
        ...(expiresIn ? { expiresIn } : {}),
        ...(source.tokenType ? { tokenType: source.tokenType } : {}),
        ...(source.scope ? { scope: source.scope } : {}),
        ...(source.lastRefreshAt ? { lastRefreshAt: source.lastRefreshAt } : {}),
        email,
        displayName: source.displayName || source.name || undefined,
        providerSpecificData: psd,
        testStatus: "active",
      });

      success++;
      results.push({ index: i, ok: true, id: created.id, email: created.email });
    } catch (err) {
      failed++;
      results.push({ index: i, ok: false, error: err.message });
    }
  }

  return NextResponse.json({
    total: accounts.length,
    success,
    failed,
    results,
  });
}
