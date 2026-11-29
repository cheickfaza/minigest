import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

import { getAdminSession } from "@/server/auth/guard";
import { commerceRepository } from "@/server/commerce";

export interface OfflineOperation {
  id: string;
  type: "pos_sale" | "stock_movement";
  createdAt: string;
  payload: Record<string, unknown>;
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { operations?: OfflineOperation[] };
    const operations = Array.isArray(body.operations) ? body.operations : [];
    const repo = await commerceRepository();
    const syncedIds: string[] = [];

    for (const op of operations) {
      if (op.type === "pos_sale") {
        const p = op.payload as {
          storeId?: string | null;
          customerName?: string;
          customerPhone?: string;
          items: { productId: string; quantity: number; discountCents?: number }[];
          globalDiscountCents?: number;
          paymentMethod: "cash" | "card" | "mobile" | "transfer";
          amountReceivedCents?: number;
        };
        await repo.createPosSale(
          {
            ...p,
            offlineId: op.id,
          },
          session.email,
        );
        syncedIds.push(op.id);
      } else if (op.type === "stock_movement") {
        const p = op.payload as {
          productId: string;
          storeId?: string | null;
          type: "in" | "out" | "adjustment";
          quantity: number;
          reference?: string;
          reason?: string;
        };
        await repo.recordStockMovement(
          {
            ...p,
            reference: p.reference || `OFFLINE-${op.id.slice(0, 8)}`,
          },
          session.email,
        );
        syncedIds.push(op.id);
      }
    }

    revalidatePath("/[locale]/admin", "layout");
    return NextResponse.json({ ok: true, syncedCount: syncedIds.length, syncedIds });
  } catch (err) {
    console.error("[offline sync] error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "sync_failed" },
      { status: 500 },
    );
  }
}
