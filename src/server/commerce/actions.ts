"use server";

import { revalidatePath } from "next/cache";

import type { PermissionKey, PurchaseLineItem, ReturnLineItem, StaffRole } from "@/lib/commerce";
import { requireAdmin } from "@/server/auth/guard";
import type { BackupRecord, Product, ProductReturn, Sale, StaffUser, Store, Supplier } from "@/server/db/schema";
import { commerceRepository } from "./index";

export type CommerceActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

async function withAdmin<T>(fn: (adminEmail: string) => Promise<T>): Promise<CommerceActionResult<T>> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return { ok: false, error: "unauthorized" };
  }
  try {
    const data = await fn(admin.email);
    revalidatePath("/[locale]/admin", "layout");
    return { ok: true, data };
  } catch (err) {
    console.error("[commerce action] error:", err);
    return { ok: false, error: err instanceof Error ? err.message : "server_error" };
  }
}

// ---------------------------------------------------------------------------
// STORES (MULTI-BOUTIQUES)
// ---------------------------------------------------------------------------
export async function createStoreAction(input: {
  code: string;
  name: string;
  city: string;
  address?: string;
  phone?: string;
  managerName?: string;
  isMain?: boolean;
}): Promise<CommerceActionResult<Store>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.createStore(input, actor);
  });
}

export async function toggleStoreActiveAction(
  storeId: string,
  active: boolean,
): Promise<CommerceActionResult<Store | null>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.toggleStoreActive(storeId, active, actor);
  });
}

// ---------------------------------------------------------------------------
// PRODUCTS & BARCODES
// ---------------------------------------------------------------------------
export async function createProductAction(input: {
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
}): Promise<CommerceActionResult<Product>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.createProduct(input, actor);
  });
}

export async function updateProductAction(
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
): Promise<CommerceActionResult<Product | null>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.updateProduct(productId, data, actor);
  });
}

export async function deleteProductAction(productId: string): Promise<CommerceActionResult<boolean>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.deleteProduct(productId, actor);
  });
}

// ---------------------------------------------------------------------------
// STOCK MOVEMENTS & INVENTORY
// ---------------------------------------------------------------------------
export async function recordStockMovementAction(input: {
  productId: string;
  storeId?: string | null;
  targetStoreId?: string | null;
  type: "in" | "out" | "adjustment" | "transfer";
  quantity: number;
  reference?: string;
  reason?: string;
  unitCostCents?: number;
}): Promise<CommerceActionResult<{ newStock: number }>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    const res = await repo.recordStockMovement(input, actor);
    return { newStock: res.product.stockQuantity };
  });
}

// ---------------------------------------------------------------------------
// SUPPLIERS, PURCHASES & DEBTS
// ---------------------------------------------------------------------------
export async function createSupplierAction(input: {
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  category?: string;
  paymentTerms?: string;
  notes?: string;
}): Promise<CommerceActionResult<Supplier>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.createSupplier(input, actor);
  });
}

export async function recordSupplierPurchaseAction(input: {
  supplierId: string;
  storeId?: string | null;
  status: "ordered" | "received";
  items: PurchaseLineItem[];
  paidCents: number;
  notes?: string;
}): Promise<CommerceActionResult<{ reference: string }>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    const purchase = await repo.recordSupplierPurchase(input, actor);
    return { reference: purchase.reference };
  });
}

export async function settleSupplierDebtAction(
  supplierId: string,
  amountCents: number,
): Promise<CommerceActionResult<Supplier | null>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.settleSupplierDebt(supplierId, amountCents, actor);
  });
}

// ---------------------------------------------------------------------------
// POS / CAISSE
// ---------------------------------------------------------------------------
export async function createPosSaleAction(input: {
  storeId?: string | null;
  customerName?: string;
  customerPhone?: string;
  items: { productId: string; quantity: number; discountCents?: number }[];
  globalDiscountCents?: number;
  paymentMethod: "cash" | "card" | "mobile" | "transfer";
  amountReceivedCents?: number;
  offlineId?: string;
}): Promise<CommerceActionResult<Sale>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.createPosSale(input, actor);
  });
}

// ---------------------------------------------------------------------------
// RETURNS & REFUNDS
// ---------------------------------------------------------------------------
export async function processProductReturnAction(input: {
  saleId?: string | null;
  receiptNumber: string;
  storeId?: string | null;
  customerName?: string;
  reason: string;
  refundMethod: "cash" | "card" | "store_credit";
  restockItems: boolean;
  items: ReturnLineItem[];
}): Promise<CommerceActionResult<ProductReturn>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.processProductReturn(input, actor);
  });
}

// ---------------------------------------------------------------------------
// STAFF USERS & PERMISSIONS
// ---------------------------------------------------------------------------
export async function createStaffUserAction(input: {
  fullName: string;
  email: string;
  role: StaffRole;
  password: string;
  storeId?: string | null;
  permissions?: PermissionKey[];
}): Promise<CommerceActionResult<StaffUser>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.createStaffUser(input, actor);
  });
}

export async function updateStaffUserPermissionsAction(
  userId: string,
  input: {
    role?: StaffRole;
    permissions?: PermissionKey[];
    storeId?: string | null;
    active?: boolean;
  },
): Promise<CommerceActionResult<StaffUser | null>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.updateStaffUserPermissions(userId, input, actor);
  });
}

export async function deleteStaffUserAction(userId: string): Promise<CommerceActionResult<boolean>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.deleteStaffUser(userId, actor);
  });
}

// ---------------------------------------------------------------------------
// BACKUPS & RESTORATION
// ---------------------------------------------------------------------------
export async function createBackupAction(
  label: string,
  trigger: "auto" | "manual" = "manual",
): Promise<CommerceActionResult<BackupRecord>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.createBackupSnapshot(label, trigger, actor);
  });
}

export async function restoreBackupAction(
  backupId: string,
): Promise<CommerceActionResult<{ restoredRecords: number }>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.restoreFromBackup(backupId, actor);
  });
}

export async function restoreFromJsonAction(
  payloadJson: string,
  fileName: string,
): Promise<CommerceActionResult<{ restoredRecords: number }>> {
  return withAdmin(async (actor) => {
    const repo = await commerceRepository();
    return repo.restoreFromPayloadJson(payloadJson, fileName, actor);
  });
}
