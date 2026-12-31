import { NextResponse } from "next/server";
import { createProviderConnection } from "@/models";
import { normalizeOAuthImport } from "@/shared/utils/oauthJson.js";

export const dynamic = "force-dynamic";

const IMPORT_FIELDS = [
  "name", "email", "accessToken", "refreshToken", "idToken", "expiresAt",
  "expiresIn", "tokenType", "scope", "projectId", "apiKey", "providerSpecificData",
];

export async function POST(request, { params }) {
  try {
    const { provider } = await params;
    const payload = await request.json();
    const normalized = normalizeOAuthImport(payload, provider);
    const results = [];

    for (let index = 0; index < normalized.connections.length; index += 1) {
      const source = normalized.connections[index];
      try {
        const data = { provider, authType: "oauth", isActive: true, testStatus: "unknown" };
        for (const field of IMPORT_FIELDS) {
          if (source[field] !== undefined && source[field] !== null) data[field] = source[field];
        }
        if (!data.accessToken && !data.refreshToken && !data.apiKey) throw new Error("Missing OAuth credential");
        const created = await createProviderConnection(data);
        results.push({ index, ok: true, id: created.id });
      } catch (error) {
        results.push({ index, ok: false, error: error.message || "Import failed" });
      }
    }

    return NextResponse.json({
      success: results.filter((item) => item.ok).length,
      failed: results.filter((item) => !item.ok).length,
      results,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Invalid OAuth backup" }, { status: 400 });
  }
}
