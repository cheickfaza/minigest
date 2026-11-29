import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * A lead is a prospect who submitted the public contact form.
 * Only an authenticated administrator can mark a lead as contacted.
 */
export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: varchar("full_name", { length: 80 }).notNull(),
    /** Always stored lower-cased (normalised in the domain layer). */
    email: varchar("email", { length: 254 }).notNull(),
    /** E.164 format (e.g. +33612345678) or null. */
    phone: varchar("phone", { length: 20 }),
    company: varchar("company", { length: 120 }),
    message: text("message"),
    /** BCP 47 locale the visitor used when submitting (fr, en). */
    locale: varchar("locale", { length: 10 }).notNull().default("fr"),
    /** GDPR: explicit consent timestamp. */
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),

    contacted: boolean("contacted").notNull().default(false),
    contactedAt: timestamp("contacted_at", { withTimezone: true }),
    contactedBy: varchar("contacted_by", { length: 254 }),
    /** Internal note, visible to administrators only. */
    adminNote: text("admin_note"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("leads_email_unique").on(sql`lower(${t.email})`),
    index("leads_created_at_idx").on(t.createdAt),
    index("leads_contacted_idx").on(t.contacted),
  ],
);

export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;

/**
 * Multi-store points of sale / warehouses.
 */
export const stores = pgTable(
  "stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: varchar("code", { length: 24 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    city: varchar("city", { length: 80 }).notNull(),
    address: varchar("address", { length: 200 }),
    phone: varchar("phone", { length: 30 }),
    managerName: varchar("manager_name", { length: 80 }),
    isMain: boolean("is_main").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("stores_code_unique").on(t.code)],
);

export type Store = typeof stores.$inferSelect;
export type NewStore = typeof stores.$inferInsert;

/**
 * Suppliers directory with purchase totals and outstanding debt tracking.
 */
export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    contactName: varchar("contact_name", { length: 100 }),
    email: varchar("email", { length: 254 }),
    phone: varchar("phone", { length: 30 }),
    address: varchar("address", { length: 200 }),
    category: varchar("category", { length: 80 }).notNull().default("Général"),
    paymentTerms: varchar("payment_terms", { length: 80 }).notNull().default("Net 30"),
    totalPurchasedCents: integer("total_purchased_cents").notNull().default(0),
    totalPaidCents: integer("total_paid_cents").notNull().default(0),
    debtCents: integer("debt_cents").notNull().default(0),
    notes: text("notes"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("suppliers_name_idx").on(t.name)],
);

export type Supplier = typeof suppliers.$inferSelect;
export type NewSupplier = typeof suppliers.$inferInsert;

/**
 * Purchase orders and supplier deliveries.
 */
export const supplierPurchases = pgTable(
  "supplier_purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: varchar("reference", { length: 40 }).notNull(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    status: varchar("status", { length: 24 }).notNull().default("received"),
    totalCents: integer("total_cents").notNull(),
    paidCents: integer("paid_cents").notNull().default(0),
    dueDate: timestamp("due_date", { withTimezone: true }),
    itemsJson: text("items_json").notNull().default("[]"),
    notes: text("notes"),
    createdBy: varchar("created_by", { length: 254 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("supplier_purchases_ref_unique").on(t.reference),
    index("supplier_purchases_supplier_idx").on(t.supplierId),
  ],
);

export type SupplierPurchase = typeof supplierPurchases.$inferSelect;
export type NewSupplierPurchase = typeof supplierPurchases.$inferInsert;

/**
 * Product catalog with barcode, QR reference, alert thresholds, and per-store stock map.
 */
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sku: varchar("sku", { length: 40 }).notNull(),
    barcode: varchar("barcode", { length: 64 }).notNull(),
    name: varchar("name", { length: 140 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    description: text("description"),
    unit: varchar("unit", { length: 24 }).notNull().default("unité"),
    costPriceCents: integer("cost_price_cents").notNull(),
    salePriceCents: integer("sale_price_cents").notNull(),
    taxRateBp: integer("tax_rate_bp").notNull().default(2000),
    stockQuantity: integer("stock_quantity").notNull().default(0),
    minStockThreshold: integer("min_stock_threshold").notNull().default(5),
    reorderQuantity: integer("reorder_quantity").notNull().default(20),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    storeStocksJson: text("store_stocks_json").notNull().default("{}"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("products_sku_unique").on(t.sku),
    uniqueIndex("products_barcode_unique").on(t.barcode),
    index("products_category_idx").on(t.category),
  ],
);

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;

/**
 * Granular stock movement history (entries, exits, inventory adjustments, sales, returns, transfers).
 */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    type: varchar("type", { length: 24 }).notNull(),
    quantityDelta: integer("quantity_delta").notNull(),
    previousStock: integer("previous_stock").notNull(),
    newStock: integer("new_stock").notNull(),
    unitCostCents: integer("unit_cost_cents"),
    reference: varchar("reference", { length: 64 }),
    reason: varchar("reason", { length: 200 }),
    operatorEmail: varchar("operator_email", { length: 254 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("stock_movements_product_idx").on(t.productId),
    index("stock_movements_created_at_idx").on(t.createdAt),
  ],
);

export type StockMovement = typeof stockMovements.$inferSelect;
export type NewStockMovement = typeof stockMovements.$inferInsert;

/**
 * Point of Sale (POS) transactions & receipts.
 */
export const sales = pgTable(
  "sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    receiptNumber: varchar("receipt_number", { length: 40 }).notNull(),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    customerName: varchar("customer_name", { length: 120 }),
    customerPhone: varchar("customer_phone", { length: 30 }),
    subtotalCents: integer("subtotal_cents").notNull(),
    discountCents: integer("discount_cents").notNull().default(0),
    taxCents: integer("tax_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    amountReceivedCents: integer("amount_received_cents").notNull(),
    changeCents: integer("change_cents").notNull().default(0),
    paymentMethod: varchar("payment_method", { length: 24 }).notNull().default("cash"),
    status: varchar("status", { length: 24 }).notNull().default("completed"),
    itemsJson: text("items_json").notNull(),
    cashierEmail: varchar("cashier_email", { length: 254 }).notNull(),
    offlineId: varchar("offline_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("sales_receipt_unique").on(t.receiptNumber),
    index("sales_created_at_idx").on(t.createdAt),
    index("sales_store_idx").on(t.storeId),
  ],
);

export type Sale = typeof sales.$inferSelect;
export type NewSale = typeof sales.$inferInsert;

/**
 * Customer returns, refunds, and automatic stock restocking records.
 */
export const productReturns = pgTable(
  "product_returns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    returnNumber: varchar("return_number", { length: 40 }).notNull(),
    saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
    receiptNumber: varchar("receipt_number", { length: 40 }).notNull(),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    customerName: varchar("customer_name", { length: 120 }),
    reason: varchar("reason", { length: 200 }).notNull(),
    refundMethod: varchar("refund_method", { length: 24 }).notNull().default("cash"),
    refundAmountCents: integer("refund_amount_cents").notNull(),
    restockItems: boolean("restock_items").notNull().default(true),
    itemsJson: text("items_json").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("approved"),
    processedBy: varchar("processed_by", { length: 254 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("product_returns_number_unique").on(t.returnNumber),
    index("product_returns_created_at_idx").on(t.createdAt),
  ],
);

export type ProductReturn = typeof productReturns.$inferSelect;
export type NewProductReturn = typeof productReturns.$inferInsert;

/**
 * Staff accounts, roles, and granular permission matrix.
 */
export const staffUsers = pgTable(
  "staff_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: varchar("full_name", { length: 100 }).notNull(),
    email: varchar("email", { length: 254 }).notNull(),
    role: varchar("role", { length: 32 }).notNull().default("cashier"),
    passwordHash: text("password_hash").notNull(),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    permissionsJson: text("permissions_json").notNull().default("[]"),
    active: boolean("active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("staff_users_email_unique").on(sql`lower(${t.email})`)],
);

export type StaffUser = typeof staffUsers.$inferSelect;
export type NewStaffUser = typeof staffUsers.$inferInsert;

/**
 * Immutable audit trail of operations (CREATE, UPDATE, DELETE, VALIDATE, SYNC, BACKUP, RESTORE).
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    action: varchar("action", { length: 24 }).notNull(),
    module: varchar("module", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 80 }),
    entityLabel: varchar("entity_label", { length: 160 }).notNull(),
    actorEmail: varchar("actor_email", { length: 254 }).notNull(),
    actorRole: varchar("actor_role", { length: 32 }).notNull().default("owner"),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    detailsJson: text("details_json").notNull().default("{}"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_logs_created_at_idx").on(t.createdAt),
    index("audit_logs_module_idx").on(t.module),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

/**
 * Automated and manual full-database backups for instant point-in-time restoration.
 */
export const backups = pgTable(
  "backups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    label: varchar("label", { length: 120 }).notNull(),
    trigger: varchar("trigger", { length: 24 }).notNull().default("manual"),
    sizeBytes: integer("size_bytes").notNull(),
    recordsCount: integer("records_count").notNull(),
    checksum: varchar("checksum", { length: 64 }).notNull(),
    payloadJson: text("payload_json").notNull(),
    createdBy: varchar("created_by", { length: 254 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("backups_created_at_idx").on(t.createdAt)],
);

export type BackupRecord = typeof backups.$inferSelect;
export type NewBackupRecord = typeof backups.$inferInsert;
