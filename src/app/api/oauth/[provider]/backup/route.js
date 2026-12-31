import { NextResponse } from "next/server";
import { getProviderConnections } from "@/models";
import { toOAuthBackup } from "@/shared/utils/oauthJson.js";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const { provider } = await params;
    const connections = await getProviderConnections({ provider });
    const oauthConnections = connections.filter((connection) => ["oauth", "access_token"].includes(connection.authType));
    return NextResponse.json(toOAuthBackup(provider, oauthConnections));
  } catch (error) {
    console.log("Error exporting OAuth backup:", error);
    return NextResponse.json({ error: "Failed to export OAuth backup" }, { status: 500 });
  }
}
