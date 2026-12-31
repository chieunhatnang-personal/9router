import { NextResponse } from "next/server";
import { getProviderConnections } from "@/models";

export const dynamic = "force-dynamic";

// Export only API-key connections. OAuth refresh/access tokens are deliberately
// excluded because this JSON is intended for the API-key bulk-import flow.
export async function POST(request) {
  try {
    const body = await request.json();
    const providerIds = Array.isArray(body.providerIds)
      ? [...new Set(body.providerIds.filter((id) => typeof id === "string" && id.trim()))]
      : [];

    if (providerIds.length === 0) {
      return NextResponse.json({ error: "At least one provider is required" }, { status: 400 });
    }

    const selected = new Set(providerIds);
    const connections = await getProviderConnections();
    const records = connections
      .filter((connection) => selected.has(connection.provider) && connection.authType === "apikey")
      .filter((connection) => typeof connection.apiKey === "string" && connection.apiKey.length > 0)
      .map((connection) => ({
        name: connection.name || connection.provider,
        apiKey: connection.apiKey,
      }));

    return NextResponse.json({ records });
  } catch (error) {
    console.log("Error exporting providers:", error);
    return NextResponse.json({ error: "Failed to export providers" }, { status: 500 });
  }
}
