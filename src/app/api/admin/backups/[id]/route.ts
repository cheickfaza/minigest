import { NextResponse, type NextRequest } from "next/server";

import { getAdminSession } from "@/server/auth/guard";
import { commerceRepository } from "@/server/commerce";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const repo = await commerceRepository();
  const list = await repo.listBackups();
  const found = list.find((b) => b.id === id);

  if (!found) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return new NextResponse(found.payloadJson, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="minigest-backup-${found.checksum}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
