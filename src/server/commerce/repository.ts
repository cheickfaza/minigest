import { createHash } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";

import {
  ALL_PERMISSIONS,
  generateEan13,
  parseJsonArray,
  parseStoreStocks,
  ROLE_DEFAULT_PERMISSIONS,
  type PermissionKey,
  type PurchaseLineItem,
  type ReturnLineItem,
  type SaleLineItem,
  type StaffRole,
} from "@/lib/commerce";
import { hashPassword } from "@/server/auth/password";
import type { Database } from "@/server/db/factory";
import {
  auditLogs,
  backups,
  leads,
  productReturns,
  products,
  sales,
  staffUsers,
  stockMovements,
  stores,
  supplierPurchases,
  suppliers,
  type AuditLog,
  type BackupRecord,
  type Product,
  type ProductReturn,
  type Sale,
  type StaffUser,
  type StockMovement,
  type Store,
  type Supplier,
  type SupplierPurchase,
} from "@/server/db/schema";

export interface AuditInput {
  action: "CREATE" | "UPDATE" | "DELETE" | "VALIDATE" | "SYNC" | "BACKUP" | "RESTORE";
  module: "stock" | "products" | "pos" | "suppliers" | "returns" | "users" | "stores" | "backups" | "leads";
  entityId?: string;
  entityLabel: string;
  actorEmail: string;
  actorRole?: string;
  storeId?: string | null;
  details?: Record<string, unknown>;
}

export interface ProductForecastItem {
  product: Product;
  supplierName: string | null;
  soldLast30Days: number;
  dailyVelocity: number;
  projected30DaysUnits: number;
  projected30DaysRevenueCents: number;
  daysOfStockLeft: number | null;
  recommendedOrderQty: number;
  estimatedOrderCostCents: number;
  urgency: "critical" | "warning" | "healthy";
}

export interface ForecastOverview {
  totalRevenue30dCents: number;
  projectedNext7dCents: number;
  projectedNext30dCents: number;
  averageBasketCents: number;
  growthRatePct: number;
  dailyTrend: { date: string; revenueCents: number; projectedCents: number; ordersCount: number }[];
  productForecasts: ProductForecastItem[];
}

export function createCommerceRepository(db: Database) {
  async function logAudit(input: AuditInput): Promise<AuditLog> {
    const [entry] = await db
      .insert(auditLogs)
      .values({
        action: input.action,
        module: input.module,
        entityId: input.entityId ?? null,
        entityLabel: input.entityLabel.slice(0, 160),
        actorEmail: input.actorEmail,
        actorRole: input.actorRole ?? "owner",
        storeId: input.storeId ?? null,
        detailsJson: JSON.stringify(input.details ?? {}),
      })
      .returning();
    return entry!;
  }

  // ---------------------------------------------------------------------------
  // 1. MULTI-BOUTIQUES (STORES)
  // ---------------------------------------------------------------------------
  async function listStores(): Promise<Store[]> {
    return db.select().from(stores).orderBy(desc(stores.isMain), stores.name);
  }

  async function createStore(
    data: {
      code: string;
      name: string;
      city: string;
      address?: string;
      phone?: string;
      managerName?: string;
      isMain?: boolean;
    },
    actorEmail: string,
  ): Promise<Store> {
    const cleanCode = data.code.trim().toUpperCase().slice(0, 24);
    const [created] = await db
      .insert(stores)
      .values({
        code: cleanCode,
        name: data.name.trim(),
        city: data.city.trim(),
        address: data.address?.trim() || null,
        phone: data.phone?.trim() || null,
        managerName: data.managerName?.trim() || null,
        isMain: Boolean(data.isMain),
        active: true,
      })
      .returning();

    await logAudit({
      action: "CREATE",
      module: "stores",
      entityId: created!.id,
      entityLabel: `${created!.code} — ${created!.name}`,
      actorEmail,
      storeId: created!.id,
      details: { city: created!.city, manager: created!.managerName },
    });
    return created!;
  }

  async function toggleStoreActive(storeId: string, active: boolean, actorEmail: string): Promise<Store | null> {
    const [updated] = await db.update(stores).set({ active }).where(eq(stores.id, storeId)).returning();
    if (!updated) return null;
    await logAudit({
      action: "UPDATE",
      module: "stores",
      entityId: updated.id,
      entityLabel: `${updated.code} — ${updated.name}`,
      actorEmail,
      storeId: updated.id,
      details: { active },
    });
    return updated;
  }

  // ---------------------------------------------------------------------------
  // 2. CATALOGUE PRODUITS, CODES-BARRES & QR
  // ---------------------------------------------------------------------------
  async function listProducts(): Promise<Product[]> {
    return db.select().from(products).orderBy(products.name);
  }

  async function findProductByBarcodeOrSku(code: string): Promise<Product | null> {
    const trimmed = code.trim();
    if (!trimmed) return null;
    const rows = await db
      .select()
      .from(products)
      .where(sql`lower(${products.barcode}) = lower(${trimmed}) OR lower(${products.sku}) = lower(${trimmed})`)
      .limit(1);
    return rows[0] ?? null;
  }

  async function createProduct(
    data: {
      sku: string;
      barcode?: string;
      name: string;
      category: string;
      description?: string;
      unit?: string;
      costPriceCents: number;
      salePriceCents: number;
      taxRateBp?: number;
      stockQuantity: number;
      minStockThreshold: number;
      reorderQuantity?: number;
      supplierId?: string | null;
      storeId?: string | null;
    },
    actorEmail: string,
  ): Promise<Product> {
    const barcode = data.barcode?.trim() || generateEan13();
    const sku = data.sku.trim().toUpperCase();
    const allStores = await listStores();
    const targetStoreId = data.storeId || allStores[0]?.id;
    const storeMap: Record<string, number> = {};
    if (targetStoreId && data.stockQuantity > 0) {
      storeMap[targetStoreId] = data.stockQuantity;
    }

    const [created] = await db
      .insert(products)
      .values({
        sku,
        barcode,
        name: data.name.trim(),
        category: data.category.trim() || "Général",
        description: data.description?.trim() || null,
        unit: data.unit?.trim() || "unité",
        costPriceCents: Math.max(0, Math.round(data.costPriceCents)),
        salePriceCents: Math.max(0, Math.round(data.salePriceCents)),
        taxRateBp: data.taxRateBp ?? 2000,
        stockQuantity: Math.max(0, Math.round(data.stockQuantity)),
        minStockThreshold: Math.max(0, Math.round(data.minStockThreshold)),
        reorderQuantity: Math.max(1, Math.round(data.reorderQuantity ?? 20)),
        supplierId: data.supplierId || null,
        storeStocksJson: JSON.stringify(storeMap),
      })
      .returning();

    if (created!.stockQuantity > 0) {
      await db.insert(stockMovements).values({
        productId: created!.id,
        storeId: targetStoreId ?? null,
        type: "in",
        quantityDelta: created!.stockQuantity,
        previousStock: 0,
        newStock: created!.stockQuantity,
        unitCostCents: created!.costPriceCents,
        reference: "INIT-STOCK",
        reason: "Stock initial à la création produit",
        operatorEmail: actorEmail,
      });
    }

    await logAudit({
      action: "CREATE",
      module: "products",
      entityId: created!.id,
      entityLabel: `${created!.sku} — ${created!.name}`,
      actorEmail,
      storeId: targetStoreId ?? null,
      details: { barcode: created!.barcode, salePriceCents: created!.salePriceCents, stock: created!.stockQuantity },
    });

    return created!;
  }

  async function updateProduct(
    productId: string,
    data: Partial<{
      name: string;
      category: string;
      barcode: string;
      costPriceCents: number;
      salePriceCents: number;
      minStockThreshold: number;
      reorderQuantity: number;
      supplierId: string | null;
      active: boolean;
    }>,
    actorEmail: string,
  ): Promise<Product | null> {
    const [updated] = await db
      .update(products)
      .set({
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.category !== undefined ? { category: data.category.trim() } : {}),
        ...(data.barcode !== undefined ? { barcode: data.barcode.trim() } : {}),
        ...(data.costPriceCents !== undefined ? { costPriceCents: Math.max(0, Math.round(data.costPriceCents)) } : {}),
        ...(data.salePriceCents !== undefined ? { salePriceCents: Math.max(0, Math.round(data.salePriceCents)) } : {}),
        ...(data.minStockThreshold !== undefined
          ? { minStockThreshold: Math.max(0, Math.round(data.minStockThreshold)) }
          : {}),
        ...(data.reorderQuantity !== undefined
          ? { reorderQuantity: Math.max(1, Math.round(data.reorderQuantity)) }
          : {}),
        ...(data.supplierId !== undefined ? { supplierId: data.supplierId } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId))
      .returning();

    if (!updated) return null;

    await logAudit({
      action: "UPDATE",
      module: "products",
      entityId: updated.id,
      entityLabel: `${updated.sku} — ${updated.name}`,
      actorEmail,
      details: data as Record<string, unknown>,
    });
    return updated;
  }

  async function deleteProduct(productId: string, actorEmail: string): Promise<boolean> {
    const [deleted] = await db.delete(products).where(eq(products.id, productId)).returning();
    if (!deleted) return false;
    await logAudit({
      action: "DELETE",
      module: "products",
      entityId: deleted.id,
      entityLabel: `${deleted.sku} — ${deleted.name}`,
      actorEmail,
      details: { barcode: deleted.barcode },
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 3. GESTION DE STOCK AVANCÉE (ENTRÉES, SORTIES, INVENTAIRE, TRANSFERTS)
  // ---------------------------------------------------------------------------
  async function recordStockMovement(
    input: {
      productId: string;
      storeId?: string | null;
      targetStoreId?: string | null;
      type: "in" | "out" | "adjustment" | "transfer" | "sale" | "return";
      quantity: number;
      reference?: string;
      reason?: string;
      unitCostCents?: number;
    },
    actorEmail: string,
  ): Promise<{ product: Product; movement: StockMovement }> {
    const rows = await db.select().from(products).where(eq(products.id, input.productId)).limit(1);
    const product = rows[0];
    if (!product) throw new Error("Product not found");

    const storeMap = parseStoreStocks(product.storeStocksJson);
    const previousStock = product.stockQuantity;
    let quantityDelta = 0;
    let newStock = previousStock;

    if (input.type === "in" || input.type === "return") {
      quantityDelta = Math.abs(Math.round(input.quantity));
      newStock = previousStock + quantityDelta;
      if (input.storeId) {
        storeMap[input.storeId] = (storeMap[input.storeId] ?? 0) + quantityDelta;
      }
    } else if (input.type === "out" || input.type === "sale") {
      const qty = Math.abs(Math.round(input.quantity));
      quantityDelta = -qty;
      newStock = Math.max(0, previousStock - qty);
      if (input.storeId) {
        storeMap[input.storeId] = Math.max(0, (storeMap[input.storeId] ?? 0) - qty);
      }
    } else if (input.type === "adjustment") {
      // Exact inventory count adjustment
      newStock = Math.max(0, Math.round(input.quantity));
      quantityDelta = newStock - previousStock;
      if (input.storeId) {
        storeMap[input.storeId] = Math.max(0, (storeMap[input.storeId] ?? 0) + quantityDelta);
      }
    } else if (input.type === "transfer") {
      // Inter-store stock transfer (total global stock remains constant, store breakdown shifts)
      const qty = Math.abs(Math.round(input.quantity));
      quantityDelta = qty;
      newStock = previousStock;
      if (input.storeId) {
        storeMap[input.storeId] = Math.max(0, (storeMap[input.storeId] ?? 0) - qty);
      }
      if (input.targetStoreId) {
        storeMap[input.targetStoreId] = (storeMap[input.targetStoreId] ?? 0) + qty;
      }
    }

    const [updatedProduct] = await db
      .update(products)
      .set({
        stockQuantity: newStock,
        storeStocksJson: JSON.stringify(storeMap),
        updatedAt: new Date(),
      })
      .where(eq(products.id, product.id))
      .returning();

    const [movement] = await db
      .insert(stockMovements)
      .values({
        productId: product.id,
        storeId: input.storeId ?? null,
        type: input.type,
        quantityDelta: input.type === "transfer" ? 0 : quantityDelta,
        previousStock,
        newStock,
        unitCostCents: input.unitCostCents ?? product.costPriceCents,
        reference: input.reference?.trim() || null,
        reason:
          input.reason?.trim() ||
          (input.type === "transfer" ? `Transfert inter-boutiques (${input.quantity} u.)` : "Mouvement de stock"),
        operatorEmail: actorEmail,
      })
      .returning();

    if (input.type !== "sale") {
      await logAudit({
        action: input.type === "adjustment" ? "VALIDATE" : "UPDATE",
        module: "stock",
        entityId: movement!.id,
        entityLabel: `${product.sku} (${input.type.toUpperCase()} : ${previousStock} → ${newStock})`,
        actorEmail,
        storeId: input.storeId ?? null,
        details: {
          type: input.type,
          quantityDelta,
          previousStock,
          newStock,
          reason: input.reason,
          reference: input.reference,
        },
      });
    }

    return { product: updatedProduct!, movement: movement! };
  }

  async function listStockMovements(limit = 80): Promise<(StockMovement & { productName?: string; productSku?: string })[]> {
    const [moves, allProds] = await Promise.all([
      db.select().from(stockMovements).orderBy(desc(stockMovements.createdAt)).limit(limit),
      db.select().from(products),
    ]);
    const map = new Map(allProds.map((p) => [p.id, p]));
    return moves.map((m) => ({
      ...m,
      productName: map.get(m.productId)?.name,
      productSku: map.get(m.productId)?.sku,
    }));
  }

  // ---------------------------------------------------------------------------
  // 4. GESTION DES FOURNISSEURS, ACHATS & DETTES
  // ---------------------------------------------------------------------------
  async function listSuppliers(): Promise<Supplier[]> {
    return db.select().from(suppliers).orderBy(desc(suppliers.debtCents), suppliers.name);
  }

  async function listSupplierPurchases(): Promise<SupplierPurchase[]> {
    return db.select().from(supplierPurchases).orderBy(desc(supplierPurchases.createdAt));
  }

  async function createSupplier(
    data: {
      name: string;
      contactName?: string;
      email?: string;
      phone?: string;
      address?: string;
      category?: string;
      paymentTerms?: string;
      notes?: string;
    },
    actorEmail: string,
  ): Promise<Supplier> {
    const [created] = await db
      .insert(suppliers)
      .values({
        name: data.name.trim(),
        contactName: data.contactName?.trim() || null,
        email: data.email?.trim().toLowerCase() || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
        category: data.category?.trim() || "Général",
        paymentTerms: data.paymentTerms?.trim() || "Net 30",
        notes: data.notes?.trim() || null,
      })
      .returning();

    await logAudit({
      action: "CREATE",
      module: "suppliers",
      entityId: created!.id,
      entityLabel: created!.name,
      actorEmail,
      details: { contact: created!.contactName, email: created!.email, paymentTerms: created!.paymentTerms },
    });
    return created!;
  }

  async function recordSupplierPurchase(
    data: {
      supplierId: string;
      storeId?: string | null;
      status: "ordered" | "received";
      items: PurchaseLineItem[];
      paidCents: number;
      notes?: string;
    },
    actorEmail: string,
  ): Promise<SupplierPurchase> {
    const totalCents = data.items.reduce(
      (sum, item) => sum + Math.round(item.quantity) * Math.round(item.unitCostCents),
      0,
    );
    const paidCents = Math.min(totalCents, Math.max(0, Math.round(data.paidCents)));
    const debtDelta = Math.max(0, totalCents - paidCents);
    const reference = `PO-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const [purchase] = await db
      .insert(supplierPurchases)
      .values({
        reference,
        supplierId: data.supplierId,
        storeId: data.storeId ?? null,
        status: data.status,
        totalCents,
        paidCents,
        dueDate: new Date(Date.now() + 30 * 86_400_000),
        itemsJson: JSON.stringify(data.items),
        notes: data.notes?.trim() || null,
        createdBy: actorEmail,
      })
      .returning();

    // Update supplier financial totals & outstanding debt
    await db
      .update(suppliers)
      .set({
        totalPurchasedCents: sql`${suppliers.totalPurchasedCents} + ${totalCents}`,
        totalPaidCents: sql`${suppliers.totalPaidCents} + ${paidCents}`,
        debtCents: sql`${suppliers.debtCents} + ${debtDelta}`,
      })
      .where(eq(suppliers.id, data.supplierId));

    // If purchase order is received immediately, increment product stock automatically
    if (data.status === "received") {
      for (const item of data.items) {
        if (item.productId && item.quantity > 0) {
          await recordStockMovement(
            {
              productId: item.productId,
              storeId: data.storeId ?? null,
              type: "in",
              quantity: item.quantity,
              unitCostCents: item.unitCostCents,
              reference,
              reason: `Approvisionnement fournisseur (${reference})`,
            },
            actorEmail,
          );
        }
      }
    }

    await logAudit({
      action: "CREATE",
      module: "suppliers",
      entityId: purchase!.id,
      entityLabel: `Achat ${reference} (${data.status})`,
      actorEmail,
      storeId: data.storeId ?? null,
      details: { totalCents, paidCents, debtDelta, itemsCount: data.items.length },
    });

    return purchase!;
  }

  async function settleSupplierDebt(
    supplierId: string,
    amountCents: number,
    actorEmail: string,
  ): Promise<Supplier | null> {
    const rows = await db.select().from(suppliers).where(eq(suppliers.id, supplierId)).limit(1);
    const sup = rows[0];
    if (!sup) return null;

    const payment = Math.min(sup.debtCents, Math.max(0, Math.round(amountCents)));
    const [updated] = await db
      .update(suppliers)
      .set({
        totalPaidCents: sup.totalPaidCents + payment,
        debtCents: Math.max(0, sup.debtCents - payment),
      })
      .where(eq(suppliers.id, supplierId))
      .returning();

    await logAudit({
      action: "VALIDATE",
      module: "suppliers",
      entityId: sup.id,
      entityLabel: `Règlement dette fournisseur — ${sup.name}`,
      actorEmail,
      details: { amountPaidCents: payment, remainingDebtCents: updated?.debtCents ?? 0 },
    });
    return updated ?? null;
  }

  // ---------------------------------------------------------------------------
  // 5. POINT DE VENTE (POS / CAISSE) & SYNCHRONISATION HORS-LIGNE
  // ---------------------------------------------------------------------------
  async function listSales(limit = 60): Promise<Sale[]> {
    return db.select().from(sales).orderBy(desc(sales.createdAt)).limit(limit);
  }

  async function createPosSale(
    input: {
      storeId?: string | null;
      customerName?: string;
      customerPhone?: string;
      items: { productId: string; quantity: number; discountCents?: number }[];
      globalDiscountCents?: number;
      paymentMethod: "cash" | "card" | "mobile" | "transfer";
      amountReceivedCents?: number;
      offlineId?: string;
    },
    cashierEmail: string,
  ): Promise<Sale> {
    if (input.items.length === 0) {
      throw new Error("Sale must contain at least one item");
    }

    // Idempotency for offline synchronization
    if (input.offlineId) {
      const existing = await db.select().from(sales).where(eq(sales.offlineId, input.offlineId)).limit(1);
      if (existing[0]) return existing[0];
    }

    const allProducts = await db.select().from(products);
    const productMap = new Map(allProducts.map((p) => [p.id, p]));

    const lineItems: SaleLineItem[] = [];
    let subtotalCents = 0;
    let lineDiscountsCents = 0;
    let taxCents = 0;

    for (const reqItem of input.items) {
      const prod = productMap.get(reqItem.productId);
      if (!prod) throw new Error(`Product ${reqItem.productId} not found`);
      const qty = Math.max(1, Math.round(reqItem.quantity));
      const disc = Math.max(0, Math.round(reqItem.discountCents ?? 0));
      const gross = prod.salePriceCents * qty;
      const lineTotal = Math.max(0, gross - disc);

      subtotalCents += gross;
      lineDiscountsCents += disc;
      taxCents += Math.round((lineTotal * prod.taxRateBp) / (10000 + prod.taxRateBp));

      lineItems.push({
        productId: prod.id,
        sku: prod.sku,
        barcode: prod.barcode,
        name: prod.name,
        quantity: qty,
        unitPriceCents: prod.salePriceCents,
        discountCents: disc,
        lineTotalCents: lineTotal,
      });
    }

    const globalDiscount = Math.max(0, Math.round(input.globalDiscountCents ?? 0));
    const totalDiscountCents = lineDiscountsCents + globalDiscount;
    const totalCents = Math.max(0, subtotalCents - totalDiscountCents);
    const amountReceivedCents =
      input.amountReceivedCents !== undefined && input.amountReceivedCents >= totalCents
        ? Math.round(input.amountReceivedCents)
        : totalCents;
    const changeCents = Math.max(0, amountReceivedCents - totalCents);

    const receiptNumber = `POS-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}${Math.floor(10 + Math.random() * 89)}`;

    const [createdSale] = await db
      .insert(sales)
      .values({
        receiptNumber,
        storeId: input.storeId || null,
        customerName: input.customerName?.trim() || "Client Comptoir",
        customerPhone: input.customerPhone?.trim() || null,
        subtotalCents,
        discountCents: totalDiscountCents,
        taxCents,
        totalCents,
        amountReceivedCents,
        changeCents,
        paymentMethod: input.paymentMethod,
        status: "completed",
        itemsJson: JSON.stringify(lineItems),
        cashierEmail,
        offlineId: input.offlineId || null,
      })
      .returning();

    // Decrement stock for each sold item
    for (const line of lineItems) {
      await recordStockMovement(
        {
          productId: line.productId,
          storeId: input.storeId || null,
          type: "sale",
          quantity: line.quantity,
          unitCostCents: line.unitPriceCents,
          reference: receiptNumber,
          reason: `Vente POS ${receiptNumber}`,
        },
        cashierEmail,
      );
    }

    await logAudit({
      action: input.offlineId ? "SYNC" : "CREATE",
      module: "pos",
      entityId: createdSale!.id,
      entityLabel: `Ticket ${receiptNumber} (${createdSale!.customerName})`,
      actorEmail: cashierEmail,
      storeId: input.storeId || null,
      details: {
        receiptNumber,
        totalCents,
        paymentMethod: input.paymentMethod,
        itemsCount: lineItems.length,
        offlineSync: Boolean(input.offlineId),
      },
    });

    return createdSale!;
  }

  // ---------------------------------------------------------------------------
  // 6. GESTION DES RETOURS ET REMBOURSEMENTS
  // ---------------------------------------------------------------------------
  async function listReturns(): Promise<ProductReturn[]> {
    return db.select().from(productReturns).orderBy(desc(productReturns.createdAt));
  }

  async function processProductReturn(
    input: {
      saleId?: string | null;
      receiptNumber: string;
      storeId?: string | null;
      customerName?: string;
      reason: string;
      refundMethod: "cash" | "card" | "store_credit";
      restockItems: boolean;
      items: ReturnLineItem[];
    },
    actorEmail: string,
  ): Promise<ProductReturn> {
    const refundAmountCents = input.items.reduce(
      (sum, item) => sum + Math.max(1, Math.round(item.quantity)) * Math.max(0, Math.round(item.refundUnitCents)),
      0,
    );
    const returnNumber = `RET-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const [createdReturn] = await db
      .insert(productReturns)
      .values({
        returnNumber,
        saleId: input.saleId || null,
        receiptNumber: input.receiptNumber.trim().toUpperCase(),
        storeId: input.storeId || null,
        customerName: input.customerName?.trim() || "Client Comptoir",
        reason: input.reason.trim(),
        refundMethod: input.refundMethod,
        refundAmountCents,
        restockItems: input.restockItems,
        itemsJson: JSON.stringify(input.items),
        status: "approved",
        processedBy: actorEmail,
      })
      .returning();

    if (input.saleId) {
      await db.update(sales).set({ status: "partially_refunded" }).where(eq(sales.id, input.saleId));
    }

    if (input.restockItems) {
      for (const item of input.items) {
        if (item.productId && item.quantity > 0) {
          await recordStockMovement(
            {
              productId: item.productId,
              storeId: input.storeId || null,
              type: "return",
              quantity: item.quantity,
              unitCostCents: item.refundUnitCents,
              reference: returnNumber,
              reason: `Retour marchandise ${returnNumber} (${input.reason})`,
            },
            actorEmail,
          );
        }
      }
    }

    await logAudit({
      action: "VALIDATE",
      module: "returns",
      entityId: createdReturn!.id,
      entityLabel: `Retour ${returnNumber} sur ${input.receiptNumber}`,
      actorEmail,
      storeId: input.storeId || null,
      details: {
        refundAmountCents,
        refundMethod: input.refundMethod,
        restockItems: input.restockItems,
        reason: input.reason,
      },
    });

    return createdReturn!;
  }

  // ---------------------------------------------------------------------------
  // 7. PRÉVISIONS COMMERCIALES (VENTES, BESOINS EN STOCK & TENDANCES)
  // ---------------------------------------------------------------------------
  async function computeForecasts(now = new Date()): Promise<ForecastOverview> {
    const [allProducts, allSales, allSuppliers] = await Promise.all([
      listProducts(),
      db.select().from(sales).orderBy(desc(sales.createdAt)),
      listSuppliers(),
    ]);

    const supplierMap = new Map(allSuppliers.map((s) => [s.id, s.name]));
    const dayMs = 86_400_000;
    const cutoff30d = new Date(now.getTime() - 30 * dayMs);
    const cutoff14d = new Date(now.getTime() - 14 * dayMs);
    const cutoff7d = new Date(now.getTime() - 7 * dayMs);

    const sales30d = allSales.filter((s) => s.createdAt >= cutoff30d && s.status !== "refunded");
    const totalRevenue30dCents = sales30d.reduce((sum, s) => sum + s.totalCents, 0);
    const averageBasketCents = sales30d.length > 0 ? Math.round(totalRevenue30dCents / sales30d.length) : 0;

    const revLast7d = sales30d.filter((s) => s.createdAt >= cutoff7d).reduce((sum, s) => sum + s.totalCents, 0);
    const revPrev7d = sales30d
      .filter((s) => s.createdAt >= cutoff14d && s.createdAt < cutoff7d)
      .reduce((sum, s) => sum + s.totalCents, 0);

    const growthRatePct =
      revPrev7d > 0 ? Math.round(((revLast7d - revPrev7d) / revPrev7d) * 100) : revLast7d > 0 ? 18 : 0;

    // Weighted daily revenue velocity (giving 65% weight to recent 7 days, 35% to 30-day average)
    const dailyAvg7 = revLast7d / 7;
    const dailyAvg30 = totalRevenue30dCents / 30;
    const weightedDailyCents = Math.max(dailyAvg7 * 0.65 + dailyAvg30 * 0.35, dailyAvg30);

    const projectedNext7dCents = Math.round(weightedDailyCents * 7 * 1.05);
    const projectedNext30dCents = Math.round(weightedDailyCents * 30 * 1.08);

    // Build 14-day daily trend chart + projected baseline
    const dailyMap = new Map<string, { revenueCents: number; ordersCount: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * dayMs).toISOString().slice(0, 10);
      dailyMap.set(d, { revenueCents: 0, ordersCount: 0 });
    }
    for (const sale of sales30d) {
      const key = sale.createdAt.toISOString().slice(0, 10);
      const bucket = dailyMap.get(key);
      if (bucket) {
        bucket.revenueCents += sale.totalCents;
        bucket.ordersCount += 1;
      }
    }

    const dailyTrend = Array.from(dailyMap.entries()).map(([date, vals], idx) => ({
      date,
      revenueCents: vals.revenueCents,
      projectedCents: Math.round(weightedDailyCents * (0.9 + (idx / 14) * 0.25)),
      ordersCount: vals.ordersCount,
    }));

    // Per-product sales velocity & stockout prediction
    const unitsSoldMap = new Map<string, number>();
    for (const sale of sales30d) {
      const items = parseJsonArray<SaleLineItem>(sale.itemsJson);
      for (const item of items) {
        unitsSoldMap.set(item.productId, (unitsSoldMap.get(item.productId) ?? 0) + item.quantity);
      }
    }

    const productForecasts: ProductForecastItem[] = allProducts.map((product) => {
      const soldLast30Days = unitsSoldMap.get(product.id) ?? 0;
      // Minimum baseline velocity so low-stock items still show actionable autonomy estimates
      const dailyVelocity = Number(Math.max(0.15, soldLast30Days / 14).toFixed(2));
      const projected30DaysUnits = Math.ceil(dailyVelocity * 30);
      const projected30DaysRevenueCents = projected30DaysUnits * product.salePriceCents;
      const daysOfStockLeft = dailyVelocity > 0 ? Math.max(0, Math.floor(product.stockQuantity / dailyVelocity)) : null;

      const deficit = Math.max(0, projected30DaysUnits + product.minStockThreshold - product.stockQuantity);
      const recommendedOrderQty =
        product.stockQuantity <= product.minStockThreshold
          ? Math.max(product.reorderQuantity, deficit)
          : deficit > 0
            ? deficit
            : 0;

      const urgency: "critical" | "warning" | "healthy" =
        product.stockQuantity <= product.minStockThreshold || (daysOfStockLeft !== null && daysOfStockLeft <= 7)
          ? "critical"
          : daysOfStockLeft !== null && daysOfStockLeft <= 18
            ? "warning"
            : "healthy";

      return {
        product,
        supplierName: product.supplierId ? (supplierMap.get(product.supplierId) ?? null) : null,
        soldLast30Days,
        dailyVelocity,
        projected30DaysUnits,
        projected30DaysRevenueCents,
        daysOfStockLeft,
        recommendedOrderQty,
        estimatedOrderCostCents: recommendedOrderQty * product.costPriceCents,
        urgency,
      };
    });

    const urgencyRank = { critical: 0, warning: 1, healthy: 2 };
    productForecasts.sort(
      (a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency] || (a.daysOfStockLeft ?? 999) - (b.daysOfStockLeft ?? 999),
    );

    return {
      totalRevenue30dCents,
      projectedNext7dCents,
      projectedNext30dCents,
      averageBasketCents,
      growthRatePct,
      dailyTrend,
      productForecasts,
    };
  }

  // ---------------------------------------------------------------------------
  // 8. GESTION DES UTILISATEURS ET PERMISSIONS
  // ---------------------------------------------------------------------------
  async function listStaffUsers(): Promise<StaffUser[]> {
    return db.select().from(staffUsers).orderBy(staffUsers.fullName);
  }

  async function findStaffUserByEmail(email: string): Promise<StaffUser | null> {
    const clean = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(staffUsers)
      .where(sql`lower(${staffUsers.email}) = ${clean}`)
      .limit(1);
    return rows[0] ?? null;
  }

  async function createStaffUser(
    data: {
      fullName: string;
      email: string;
      role: StaffRole;
      password: string;
      storeId?: string | null;
      permissions?: PermissionKey[];
    },
    actorEmail: string,
  ): Promise<StaffUser> {
    const perms =
      data.permissions && data.permissions.length > 0
        ? data.permissions
        : (ROLE_DEFAULT_PERMISSIONS[data.role] ?? [...ALL_PERMISSIONS]);
    const passwordHash = await hashPassword(data.password || "MiniGest2026!");

    const [created] = await db
      .insert(staffUsers)
      .values({
        fullName: data.fullName.trim(),
        email: data.email.trim().toLowerCase(),
        role: data.role,
        passwordHash,
        storeId: data.storeId || null,
        permissionsJson: JSON.stringify(perms),
        active: true,
      })
      .returning();

    await logAudit({
      action: "CREATE",
      module: "users",
      entityId: created!.id,
      entityLabel: `${created!.fullName} (${created!.role})`,
      actorEmail,
      storeId: created!.storeId,
      details: { email: created!.email, role: created!.role, permissions: perms },
    });

    return created!;
  }

  async function updateStaffUserPermissions(
    userId: string,
    data: {
      role?: StaffRole;
      permissions?: PermissionKey[];
      storeId?: string | null;
      active?: boolean;
    },
    actorEmail: string,
  ): Promise<StaffUser | null> {
    const [updated] = await db
      .update(staffUsers)
      .set({
        ...(data.role !== undefined ? { role: data.role } : {}),
        ...(data.permissions !== undefined ? { permissionsJson: JSON.stringify(data.permissions) } : {}),
        ...(data.storeId !== undefined ? { storeId: data.storeId } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      })
      .where(eq(staffUsers.id, userId))
      .returning();

    if (!updated) return null;

    await logAudit({
      action: "UPDATE",
      module: "users",
      entityId: updated.id,
      entityLabel: `${updated.fullName} (${updated.email})`,
      actorEmail,
      storeId: updated.storeId,
      details: data as Record<string, unknown>,
    });

    return updated;
  }

  async function deleteStaffUser(userId: string, actorEmail: string): Promise<boolean> {
    const [deleted] = await db.delete(staffUsers).where(eq(staffUsers.id, userId)).returning();
    if (!deleted) return false;
    await logAudit({
      action: "DELETE",
      module: "users",
      entityId: deleted.id,
      entityLabel: `${deleted.fullName} (${deleted.email})`,
      actorEmail,
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 9. JOURNAL D'AUDIT
  // ---------------------------------------------------------------------------
  async function listAuditLogs(limit = 100): Promise<AuditLog[]> {
    return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit);
  }

  // ---------------------------------------------------------------------------
  // 10. SAUVEGARDE ET RESTAURATION AUTOMATIQUE DES DONNÉES
  // ---------------------------------------------------------------------------
  async function listBackups(): Promise<BackupRecord[]> {
    return db.select().from(backups).orderBy(desc(backups.createdAt));
  }

  async function createBackupSnapshot(
    label: string,
    trigger: "auto" | "manual" | "pre_restore",
    actorEmail: string,
  ): Promise<BackupRecord> {
    const [
      allStores,
      allSuppliers,
      allPurchases,
      allProducts,
      allMovements,
      allSales,
      allReturns,
      allUsers,
      allLeads,
    ] = await Promise.all([
      db.select().from(stores),
      db.select().from(suppliers),
      db.select().from(supplierPurchases),
      db.select().from(products),
      db.select().from(stockMovements),
      db.select().from(sales),
      db.select().from(productReturns),
      db.select().from(staffUsers),
      db.select().from(leads),
    ]);

    const snapshot = {
      version: "2.0.0",
      exportedAt: new Date().toISOString(),
      tables: {
        stores: allStores,
        suppliers: allSuppliers,
        supplierPurchases: allPurchases,
        products: allProducts,
        stockMovements: allMovements,
        sales: allSales,
        productReturns: allReturns,
        staffUsers: allUsers,
        leads: allLeads,
      },
    };

    const payloadJson = JSON.stringify(snapshot);
    const sizeBytes = Buffer.byteLength(payloadJson, "utf8");
    const recordsCount =
      allStores.length +
      allSuppliers.length +
      allPurchases.length +
      allProducts.length +
      allMovements.length +
      allSales.length +
      allReturns.length +
      allUsers.length +
      allLeads.length;
    const checksum = createHash("sha256").update(payloadJson).digest("hex").slice(0, 16);

    const [created] = await db
      .insert(backups)
      .values({
        label: label.trim() || "Sauvegarde complète MiniGest",
        trigger,
        sizeBytes,
        recordsCount,
        checksum,
        payloadJson,
        createdBy: actorEmail,
      })
      .returning();

    await logAudit({
      action: "BACKUP",
      module: "backups",
      entityId: created!.id,
      entityLabel: `${created!.label} (${recordsCount} enregistrements)`,
      actorEmail,
      details: { trigger, sizeBytes, recordsCount, checksum },
    });

    return created!;
  }

  async function restoreFromBackup(backupId: string, actorEmail: string): Promise<{ restoredRecords: number }> {
    const rows = await db.select().from(backups).where(eq(backups.id, backupId)).limit(1);
    const record = rows[0];
    if (!record) throw new Error("Backup not found");

    return restoreFromPayloadJson(record.payloadJson, record.label, actorEmail);
  }

  async function restoreFromPayloadJson(
    payloadJson: string,
    sourceLabel: string,
    actorEmail: string,
  ): Promise<{ restoredRecords: number }> {
    const parsed = JSON.parse(payloadJson) as {
      tables?: {
        stores?: Store[];
        suppliers?: Supplier[];
        products?: Product[];
      };
      stores?: Store[];
      suppliers?: Supplier[];
      products?: Product[];
    };

    // Automatic pre-restore safety snapshot
    await createBackupSnapshot(`Point de sécurité avant restauration (${sourceLabel})`, "pre_restore", actorEmail);

    const storesData = parsed.tables?.stores ?? parsed.stores ?? [];
    const suppliersData = parsed.tables?.suppliers ?? parsed.suppliers ?? [];
    const productsData = parsed.tables?.products ?? parsed.products ?? [];

    let restoredRecords = 0;

    for (const s of storesData) {
      await db
        .insert(stores)
        .values({
          id: s.id,
          code: s.code,
          name: s.name,
          city: s.city,
          address: s.address,
          phone: s.phone,
          managerName: s.managerName,
          isMain: s.isMain,
          active: s.active,
        })
        .onConflictDoUpdate({
          target: stores.id,
          set: { name: s.name, city: s.city, active: s.active, managerName: s.managerName },
        });
      restoredRecords++;
    }

    for (const sup of suppliersData) {
      await db
        .insert(suppliers)
        .values({
          id: sup.id,
          name: sup.name,
          contactName: sup.contactName,
          email: sup.email,
          phone: sup.phone,
          address: sup.address,
          category: sup.category,
          paymentTerms: sup.paymentTerms,
          totalPurchasedCents: sup.totalPurchasedCents,
          totalPaidCents: sup.totalPaidCents,
          debtCents: sup.debtCents,
          notes: sup.notes,
          active: sup.active,
        })
        .onConflictDoUpdate({
          target: suppliers.id,
          set: {
            name: sup.name,
            debtCents: sup.debtCents,
            totalPurchasedCents: sup.totalPurchasedCents,
            totalPaidCents: sup.totalPaidCents,
          },
        });
      restoredRecords++;
    }

    for (const prod of productsData) {
      await db
        .insert(products)
        .values({
          id: prod.id,
          sku: prod.sku,
          barcode: prod.barcode,
          name: prod.name,
          category: prod.category,
          description: prod.description,
          unit: prod.unit,
          costPriceCents: prod.costPriceCents,
          salePriceCents: prod.salePriceCents,
          taxRateBp: prod.taxRateBp,
          stockQuantity: prod.stockQuantity,
          minStockThreshold: prod.minStockThreshold,
          reorderQuantity: prod.reorderQuantity,
          supplierId: prod.supplierId,
          storeStocksJson: prod.storeStocksJson,
          active: prod.active,
        })
        .onConflictDoUpdate({
          target: products.id,
          set: {
            name: prod.name,
            stockQuantity: prod.stockQuantity,
            salePriceCents: prod.salePriceCents,
            costPriceCents: prod.costPriceCents,
            storeStocksJson: prod.storeStocksJson,
          },
        });
      restoredRecords++;
    }

    await logAudit({
      action: "RESTORE",
      module: "backups",
      entityLabel: `Restauration : ${sourceLabel} (${restoredRecords} entrées synchronisées)`,
      actorEmail,
      details: { sourceLabel, restoredRecords },
    });

    return { restoredRecords };
  }

  return {
    logAudit,
    listStores,
    createStore,
    toggleStoreActive,
    listProducts,
    findProductByBarcodeOrSku,
    createProduct,
    updateProduct,
    deleteProduct,
    recordStockMovement,
    listStockMovements,
    listSuppliers,
    listSupplierPurchases,
    createSupplier,
    recordSupplierPurchase,
    settleSupplierDebt,
    listSales,
    createPosSale,
    listReturns,
    processProductReturn,
    computeForecasts,
    listStaffUsers,
    findStaffUserByEmail,
    createStaffUser,
    updateStaffUserPermissions,
    deleteStaffUser,
    listAuditLogs,
    listBackups,
    createBackupSnapshot,
    restoreFromBackup,
    restoreFromPayloadJson,
  };
}

export type CommerceRepository = ReturnType<typeof createCommerceRepository>;
