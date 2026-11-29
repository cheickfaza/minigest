import { inArray } from "drizzle-orm";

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
} from "@/server/db/schema";

const DEMO_STORE_CODES = ["PAR-01", "LYO-02", "ENT-NORD"];
const DEMO_SUPPLIER_NAMES = [
  "TechDistri Europe",
  "AromaCafé & Terroirs",
  "Maison Papeterie & Design",
  "Nordic Pack & Emballages",
];
const DEMO_PRODUCT_SKUS = [
  "TECH-SCAN-2D",
  "TECH-PRN-80",
  "TECH-HUB-USBC",
  "CAFE-ETH-1KG",
  "CAFE-ESP-250",
  "PAP-CARNET-A5",
  "PAP-STYLO-ALU",
  "PACK-THERM-20",
];
const DEMO_RECEIPTS = [
  "POS-2026-1001",
  "POS-2026-1002",
  "POS-2026-1003",
  "POS-2026-1004",
  "POS-2026-1005",
];
const DEMO_PO_REFS = ["PO-2026-0101", "PO-2026-0102", "PO-2026-0103"];
const DEMO_RETURNS = ["RET-2026-001"];
const DEMO_STAFF_EMAILS = [
  "camille.laurent@minigest.local",
  "karim.benzarti@minigest.local",
  "lucas.moreau@minigest.local",
  "sophie.mercier@minigest.local",
];
const DEMO_LEAD_EMAILS = [
  "awa.diallo@horizon-conseil.fr",
  "m.chen@northstar-labs.io",
  "koffi.mensah@abidjan-tech.ci",
  "clara@nordicstudio.se",
  "y.benali@atlas-logistique.ma",
];

/**
 * Purges any previously seeded fictional demo records so the workspace starts
 * completely clean for real business data. Never touches user-created records.
 */
export async function purgeDemoDataIfPresent(db: Database): Promise<void> {
  await db.delete(productReturns).where(inArray(productReturns.returnNumber, DEMO_RETURNS));
  await db.delete(sales).where(inArray(sales.receiptNumber, DEMO_RECEIPTS));
  await db.delete(supplierPurchases).where(inArray(supplierPurchases.reference, DEMO_PO_REFS));
  await db
    .delete(stockMovements)
    .where(inArray(stockMovements.reference, [...DEMO_PO_REFS, ...DEMO_RECEIPTS, ...DEMO_RETURNS]));
  await db.delete(products).where(inArray(products.sku, DEMO_PRODUCT_SKUS));
  await db.delete(suppliers).where(inArray(suppliers.name, DEMO_SUPPLIER_NAMES));
  await db.delete(staffUsers).where(inArray(staffUsers.email, DEMO_STAFF_EMAILS));
  await db.delete(stores).where(inArray(stores.code, DEMO_STORE_CODES));
  await db.delete(leads).where(inArray(leads.email, DEMO_LEAD_EMAILS));
  await db
    .delete(backups)
    .where(inArray(backups.label, ["Sauvegarde automatique initiale — MiniGest v2"]));
  await db
    .delete(auditLogs)
    .where(
      inArray(auditLogs.actorEmail, [
        ...DEMO_STAFF_EMAILS,
        "system@minigest.local",
      ]),
    );
  await db
    .delete(auditLogs)
    .where(inArray(auditLogs.entityId, ["PO-2026-0101", "RET-2026-001", "POS-2026-1001"]));
}
