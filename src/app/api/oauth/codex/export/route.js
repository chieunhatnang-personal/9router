import { NextResponse } from "next/server";
import { getProviderConnections } from "@/models";

export const dynamic = "force-dynamic";

// Export Codex OAuth records in the shape accepted by /bulk-import.
// This is intentionally a provider-specific endpoint because Codex uses OAuth
// account objects, not the API-key bulk-add format used by other providers.
export async function GET() {
  try {
    const connections = await getProviderConnections();
    const accounts = connections
      .filter((connection) => connection.provider === "codex" && connection.authType === "oauth")
      .map((connection) => {
        const account = {
          accessToken: connection.accessToken,
          refreshToken: connection.refreshToken,
          idToken: connection.idToken,
          email: connection.email,
          expiresAt: connection.expiresAt,
          providerSpecificData: connection.providerSpecificData,
        };
        return Object.fromEntries(Object.entries(account).filter(([, value]) => value !== undefined && value !== null && value !== ""));
      });

    return NextResponse.json({ accounts });
  } catch (error) {
    console.log("Error exporting Codex accounts:", error);
    return NextResponse.json({ error: "Failed to export Codex accounts" }, { status: 500 });
  }
}
