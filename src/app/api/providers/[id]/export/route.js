import { NextResponse } from "next/server";
import { getProviderConnections } from "@/models";
import { toProviderJsonExport } from "@/shared/utils/providerJsonExport.js";

export const dynamic = "force-dynamic";

// Export API-key connections for one provider in the shape consumed by
// AddApiKeyModal's JSON import flow. OAuth providers use their own export
// format and endpoint, so they are intentionally excluded here.
async function exportSelected(request, { params }) {
  try {
    const { id: provider } = await params;
    const body = await request.json().catch(() => ({}));
    const connectionIds = Array.isArray(body.connectionIds)
      ? [...new Set(body.connectionIds.filter((id) => typeof id === "string" && id))]
      : [];
    if (connectionIds.length === 0) {
      return NextResponse.json({ error: "At least one connection is required" }, { status: 400 });
    }
    const selected = new Set(connectionIds);
    const connections = await getProviderConnections({ provider });
    const records = toProviderJsonExport(connections.filter((connection) => selected.has(connection.id)));
    return NextResponse.json({ records });
  } catch (error) {
    console.log("Error exporting provider API keys:", error);
    return NextResponse.json({ error: "Failed to export provider API keys" }, { status: 500 });
  }
}

export async function POST(request, context) {
  return exportSelected(request, context);
}

export async function GET() {
  return NextResponse.json({ error: "Select at least one connection to export" }, { status: 400 });
}
