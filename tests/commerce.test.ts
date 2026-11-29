import { beforeEach, describe, expect, it } from "vitest";

import { buildProductQrUrl, buildReceiptQrUrl, generateEan13 } from "@/lib/commerce";
import { buildQrProductsPdfBytes } from "@/lib/pdf-export";
import { generateCode128Bits, generateQrMatrix } from "@/lib/qrcode";
import { createCommerceRepository, type CommerceRepository } from "@/server/commerce/repository";
import { createDatabase, type Database } from "@/server/db/factory";

let db: Database;
let repo: CommerceRepository;

beforeEach(async () => {
  db = await createDatabase({ localDir: "memory://", migrateLocal: true });
  repo = createCommerceRepository(db);
});

describe("QR Code, Barcode & Dedicated PDF engines", () => {
  it("generates live scannable Vercel QR URLs, ISO QR matrices, Code-128 barcodes, and vector PDFs", () => {
    const liveProductUrl = buildProductQrUrl(
      {
        sku: "PROD-01",
        name: "Scanner Pro 2D",
        barcode: "3760123450015",
        salePriceCents: 7900,
        stockQuantity: 15,
        category: "POS",
      },
      "fr",
    );
    expect(liveProductUrl).toContain("https://minigest-ruby.vercel.app/fr/v/p/PROD-01");

    const liveReceiptUrl = buildReceiptQrUrl(
      { receiptNumber: "POS-2026-1001", totalCents: 7900, paymentMethod: "card", customerName: "Client" },
      [{ name: "Scanner Pro 2D", quantity: 1 }],
      "fr",
    );
    expect(liveReceiptUrl).toContain("https://minigest-ruby.vercel.app/fr/v/r/POS-2026-1001");

    const matrix = generateQrMatrix(liveProductUrl);
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix[0]?.[0]).toBe(true);
    expect(matrix[0]?.[6]).toBe(true);

    const bits = generateCode128Bits("3760123450015");
    expect(bits).toMatch(/^[01]+$/);
    expect(bits.length).toBeGreaterThan(100);

    const ean = generateEan13(123456);
    expect(ean).toHaveLength(13);
    expect(ean).toMatch(/^\d{13}$/);

    const pdfBytes = buildQrProductsPdfBytes({
      filename: "qr-produit-PROD-01.pdf",
      title: "FICHE QR PRODUIT",
      reference: "PROD-01",
      products: [
        {
          sku: "PROD-01",
          name: "Scanner Pro 2D",
          barcode: "3760123450015",
          priceFormatted: "79,00 EUR",
          qrUrl: liveProductUrl,
        },
      ],
    });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("Scanner Pro 2D");
    expect(pdfText).toContain("PROD-01");
  });
});

describe("Multi-store, Catalog, Stock, Suppliers, POS, Returns, Forecasts, Users, Audit & Backups", () => {
  it("manages multi-store points of sale, products with barcodes, stock movements, and inter-store transfers", async () => {
    const paris = await repo.createStore(
      { code: "PAR-01", name: "Paris Opéra", city: "Paris", isMain: true },
      "admin@minigest.local",
    );
    const lyon = await repo.createStore(
      { code: "LYO-02", name: "Lyon Part-Dieu", city: "Lyon" },
      "admin@minigest.local",
    );

    const prod = await repo.createProduct(
      {
        sku: "SCAN-2D",
        barcode: "3760123450015",
        name: "Scanner 2D",
        category: "POS",
        costPriceCents: 4000,
        salePriceCents: 8000,
        stockQuantity: 20,
        minStockThreshold: 5,
        storeId: paris.id,
      },
      "admin@minigest.local",
    );

    expect(prod.stockQuantity).toBe(20);
    expect((await repo.findProductByBarcodeOrSku("3760123450015"))?.id).toBe(prod.id);

    // Stock entry (+10)
    const afterIn = await repo.recordStockMovement(
      { productId: prod.id, storeId: paris.id, type: "in", quantity: 10, reason: "Livraison" },
      "admin@minigest.local",
    );
    expect(afterIn.product.stockQuantity).toBe(30);

    // Inter-store transfer (5 units from Paris to Lyon)
    const afterTransfer = await repo.recordStockMovement(
      {
        productId: prod.id,
        storeId: paris.id,
        targetStoreId: lyon.id,
        type: "transfer",
        quantity: 5,
      },
      "admin@minigest.local",
    );
    expect(afterTransfer.product.stockQuantity).toBe(30);

    // Physical inventory count adjustment (=24)
    const afterAdj = await repo.recordStockMovement(
      { productId: prod.id, storeId: paris.id, type: "adjustment", quantity: 24, reason: "Inventaire annuel" },
      "admin@minigest.local",
    );
    expect(afterAdj.product.stockQuantity).toBe(24);

    const movements = await repo.listStockMovements();
    expect(movements.length).toBe(4);
  });

  it("tracks supplier purchases, automatic stock reception, and supplier debt settlement", async () => {
    const store = await repo.createStore(
      { code: "PAR-01", name: "Paris", city: "Paris" },
      "admin@minigest.local",
    );
    const sup = await repo.createSupplier(
      { name: "TechDistri", email: "contact@techdistri.eu", paymentTerms: "Net 30" },
      "admin@minigest.local",
    );
    const prod = await repo.createProduct(
      {
        sku: "PRN-80",
        name: "Imprimante 80mm",
        category: "POS",
        costPriceCents: 5000,
        salePriceCents: 10000,
        stockQuantity: 2,
        minStockThreshold: 5,
        supplierId: sup.id,
        storeId: store.id,
      },
      "admin@minigest.local",
    );

    // Purchase 10 units @ 50.00€ = 500.00€ total, pay 200.00€ now => 300.00€ debt
    const po = await repo.recordSupplierPurchase(
      {
        supplierId: sup.id,
        storeId: store.id,
        status: "received",
        items: [{ productId: prod.id, productName: prod.name, quantity: 10, unitCostCents: 5000 }],
        paidCents: 20000,
      },
      "admin@minigest.local",
    );
    expect(po.totalCents).toBe(50000);

    const updatedProd = await repo.findProductByBarcodeOrSku("PRN-80");
    expect(updatedProd?.stockQuantity).toBe(12); // 2 + 10 received

    const [supWithDebt] = await repo.listSuppliers();
    expect(supWithDebt?.debtCents).toBe(30000);

    // Pay 150.00€ towards supplier debt
    const settled = await repo.settleSupplierDebt(sup.id, 15000, "admin@minigest.local");
    expect(settled?.debtCents).toBe(15000);
  });

  it("processes POS sales (with offline idempotency), customer returns with auto-restock, and sales forecasts", async () => {
    const store = await repo.createStore({ code: "PAR-01", name: "Paris", city: "Paris" }, "admin@minigest.local");
    const prod = await repo.createProduct(
      {
        sku: "CAFE-1KG",
        name: "Café Bio 1kg",
        category: "Café",
        costPriceCents: 1200,
        salePriceCents: 2500,
        stockQuantity: 10,
        minStockThreshold: 8,
        storeId: store.id,
      },
      "admin@minigest.local",
    );

    const sale = await repo.createPosSale(
      {
        storeId: store.id,
        customerName: "Client VIP",
        items: [{ productId: prod.id, quantity: 3 }],
        globalDiscountCents: 500,
        paymentMethod: "cash",
        amountReceivedCents: 8000,
        offlineId: "off_sync_123",
      },
      "cashier@minigest.local",
    );

    expect(sale.totalCents).toBe(7000); // 3 * 2500 - 500
    expect(sale.changeCents).toBe(1000);
    expect((await repo.findProductByBarcodeOrSku("CAFE-1KG"))?.stockQuantity).toBe(7);

    // Idempotent offline sync retry does not duplicate sale
    const retrySale = await repo.createPosSale(
      {
        storeId: store.id,
        items: [{ productId: prod.id, quantity: 3 }],
        paymentMethod: "cash",
        offlineId: "off_sync_123",
      },
      "cashier@minigest.local",
    );
    expect(retrySale.id).toBe(sale.id);

    // Return 1 item and restock automatically
    const ret = await repo.processProductReturn(
      {
        saleId: sale.id,
        receiptNumber: sale.receiptNumber,
        storeId: store.id,
        reason: "Sachet en trop",
        refundMethod: "cash",
        restockItems: true,
        items: [{ productId: prod.id, name: prod.name, quantity: 1, refundUnitCents: 2500 }],
      },
      "cashier@minigest.local",
    );
    expect(ret.refundAmountCents).toBe(2500);
    expect((await repo.findProductByBarcodeOrSku("CAFE-1KG"))?.stockQuantity).toBe(8);

    // Compute forecasts
    const forecasts = await repo.computeForecasts();
    expect(forecasts.totalRevenue30dCents).toBe(7000);
    expect(forecasts.productForecasts[0]?.product.sku).toBe("CAFE-1KG");
  });

  it("manages staff users with custom permissions, writes audit logs, and creates/restores backups", async () => {
    const user = await repo.createStaffUser(
      {
        fullName: "Lucas Moreau",
        email: "lucas@minigest.local",
        role: "cashier",
        password: "SecretPassword123!",
        permissions: ["pos", "returns"],
      },
      "admin@minigest.local",
    );
    expect(user.role).toBe("cashier");

    const updated = await repo.updateStaffUserPermissions(
      user.id,
      { permissions: ["pos", "returns", "stock"] },
      "admin@minigest.local",
    );
    expect(updated?.permissionsJson).toContain("stock");

    // Create a backup snapshot and restore it
    const backup = await repo.createBackupSnapshot("Test Backup", "manual", "admin@minigest.local");
    expect(backup.checksum).toHaveLength(16);

    const restored = await repo.restoreFromBackup(backup.id, "admin@minigest.local");
    expect(restored.restoredRecords).toBeGreaterThanOrEqual(0);

    const logs = await repo.listAuditLogs();
    expect(logs.length).toBeGreaterThanOrEqual(3);
  });
});
