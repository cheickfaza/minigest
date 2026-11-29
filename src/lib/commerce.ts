/**
 * Shared domain types, permissions matrix, formatting helpers, and forecasting algorithms.
 */

export const ALL_PERMISSIONS = [
  "pos",
  "stock",
  "products",
  "suppliers",
  "returns",
  "forecasts",
  "stores",
  "users",
  "audit",
  "backups",
  "leads",
] as const;

export type PermissionKey = (typeof ALL_PERMISSIONS)[number];

export type StaffRole = "owner" | "manager" | "cashier" | "stock_manager" | "auditor";

export const ROLE_DEFAULT_PERMISSIONS: Record<StaffRole, PermissionKey[]> = {
  owner: [...ALL_PERMISSIONS],
  manager: ["pos", "stock", "products", "suppliers", "returns", "forecasts", "stores", "leads", "audit"],
  cashier: ["pos", "products", "returns", "leads"],
  stock_manager: ["stock", "products", "suppliers", "forecasts", "stores"],
  auditor: ["audit", "forecasts", "backups"],
};

export interface SaleLineItem {
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  discountCents: number;
  lineTotalCents: number;
}

export interface PurchaseLineItem {
  productId?: string;
  productName: string;
  quantity: number;
  unitCostCents: number;
}

export interface ReturnLineItem {
  productId: string;
  name: string;
  quantity: number;
  refundUnitCents: number;
}

export function formatMoneyCents(cents: number, locale = "fr-FR", currency = "EUR"): string {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "fr-FR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function parseStoreStocks(json: string | null | undefined): Record<string, number> {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function parseJsonArray<T>(json: string | null | undefined): T[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/**
 * Generates a valid 13-digit EAN-13 barcode with checksum digit.
 */
export function generateEan13(seed?: number): string {
  const prefix = "376012"; // France GS1 prefix
  const middle = String(seed ?? Math.floor(100000 + Math.random() * 899999))
    .replace(/\D/g, "")
    .padStart(6, "0")
    .slice(0, 6);
  const digits12 = `${prefix}${middle}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(digits12[i]!);
    sum += i % 2 === 0 ? d : d * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${digits12}${check}`;
}
