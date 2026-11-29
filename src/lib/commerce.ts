/**
 * Shared domain types, permissions matrix, formatting helpers, and live QR Code URL builders.
 */

export const PUBLIC_VERCEL_ORIGIN =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_APP_URL) ||
  "https://minigest-ruby.vercel.app";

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

/**
 * Builds a live, scannable Vercel URL for a Product QR Code so any smartphone camera
 * immediately opens the live verified product card on https://minigest-ruby.vercel.app.
 */
export function buildProductQrUrl(
  product: {
    sku: string;
    name: string;
    barcode: string;
    salePriceCents: number;
    stockQuantity: number;
    category?: string;
  },
  locale = "fr",
): string {
  const params = new URLSearchParams({
    n: product.name.slice(0, 48),
    p: String(product.salePriceCents),
    b: product.barcode,
    s: String(product.stockQuantity),
  });
  if (product.category) params.set("c", product.category.slice(0, 24));
  return `${PUBLIC_VERCEL_ORIGIN}/${locale}/v/p/${encodeURIComponent(product.sku)}?${params.toString()}`;
}

/**
 * Builds a live, scannable Vercel URL for a POS Receipt QR Code containing the receipt
 * reference and the concerned products.
 */
export function buildReceiptQrUrl(
  sale: {
    receiptNumber: string;
    totalCents: number;
    paymentMethod: string;
    customerName?: string | null;
  },
  items: { name: string; quantity: number; lineTotalCents?: number }[],
  locale = "fr",
): string {
  const summary = items
    .map((item) => `${item.quantity}x ${item.name.slice(0, 24)}`)
    .join(" | ")
    .slice(0, 85);
  const params = new URLSearchParams({
    t: String(sale.totalCents),
    m: sale.paymentMethod,
    c: (sale.customerName || "Client").slice(0, 28),
    i: summary,
  });
  return `${PUBLIC_VERCEL_ORIGIN}/${locale}/v/r/${encodeURIComponent(sale.receiptNumber)}?${params.toString()}`;
}

/**
 * Builds a live, scannable Vercel URL for a Return / Credit Note QR Code.
 */
export function buildReturnQrUrl(
  ret: {
    returnNumber: string;
    receiptNumber: string;
    refundAmountCents: number;
  },
  items: { name: string; quantity: number }[],
  locale = "fr",
): string {
  const summary = items
    .map((item) => `${item.quantity}x ${item.name.slice(0, 24)}`)
    .join(" | ")
    .slice(0, 85);
  const params = new URLSearchParams({
    r: ret.receiptNumber,
    t: String(ret.refundAmountCents),
    i: summary,
  });
  return `${PUBLIC_VERCEL_ORIGIN}/${locale}/v/ret/${encodeURIComponent(ret.returnNumber)}?${params.toString()}`;
}

/**
 * Builds a live, scannable Vercel URL for a Custom Document / Invoice / Reference QR Code.
 */
export function buildDocumentQrUrl(
  docType: string,
  ref: string,
  amountEuros: string,
  clientOrProducts: string,
  locale = "fr",
): string {
  const params = new URLSearchParams({
    k: docType,
    a: amountEuros,
    i: clientOrProducts.slice(0, 85),
  });
  return `${PUBLIC_VERCEL_ORIGIN}/${locale}/v/doc/${encodeURIComponent(ref || "REF")}?${params.toString()}`;
}
