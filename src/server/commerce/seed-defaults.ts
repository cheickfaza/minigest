import { createHash } from "node:crypto";
import { count } from "drizzle-orm";

import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/commerce";
import { hashPassword } from "@/server/auth/password";
import type { Database } from "@/server/db/factory";
import {
  auditLogs,
  backups,
  productReturns,
  products,
  sales,
  staffUsers,
  stockMovements,
  stores,
  supplierPurchases,
  suppliers,
} from "@/server/db/schema";

const dayMs = 86_400_000;
const daysAgo = (d: number, hoursOffset = 2) => new Date(Date.now() - d * dayMs - hoursOffset * 3_600_000);

/**
 * Ensures the commerce database is populated with rich, realistic sample data
 * on first launch so every dashboard, POS, stock, supplier, forecast, and audit
 * screen is immediately interactive. Idempotent (runs only if `stores` is empty).
 */
export async function ensureCommerceSeeded(db: Database): Promise<void> {
  const existing = await db.select({ total: count() }).from(stores);
  if ((existing[0]?.total ?? 0) > 0) return;

  // 1. Stores (Multi-boutiques)
  const insertedStores = await db
    .insert(stores)
    .values([
      {
        code: "PAR-01",
        name: "Boutique Principale — Paris Opéra",
        city: "Paris",
        address: "24 Avenue de l'Opéra, 75001 Paris",
        phone: "+33 1 42 68 55 00",
        managerName: "Camille Laurent",
        isMain: true,
        active: true,
      },
      {
        code: "LYO-02",
        name: "Succursale Lyon Part-Dieu",
        city: "Lyon",
        address: "17 Rue du Docteur Bouchut, 69003 Lyon",
        phone: "+33 4 72 13 88 10",
        managerName: "Karim Benzarti",
        isMain: false,
        active: true,
      },
      {
        code: "ENT-NORD",
        name: "Entrepôt Logistique Nord",
        city: "Lille",
        address: "Zone Industrielle Pilaterie, 59700 Marcq-en-Barœul",
        phone: "+33 3 20 91 44 20",
        managerName: "Sophie Mercier",
        isMain: false,
        active: true,
      },
    ])
    .returning();

  const mainStore = insertedStores[0]!;
  const lyonStore = insertedStores[1]!;
  const warehouseStore = insertedStores[2]!;

  // 2. Suppliers
  const insertedSuppliers = await db
    .insert(suppliers)
    .values([
      {
        name: "TechDistri Europe",
        contactName: "Marc Delacroix",
        email: "commandes@techdistri.eu",
        phone: "+33 1 55 90 12 34",
        address: "110 Boulevard Haussmann, 75008 Paris",
        category: "Informatique & Périphériques",
        paymentTerms: "Net 30",
        totalPurchasedCents: 485000,
        totalPaidCents: 380000,
        debtCents: 105000,
        notes: "Fournisseur principal matériel bureautique et POS. Livraison 48h.",
      },
      {
        name: "AromaCafé & Terroirs",
        contactName: "Elena Rostova",
        email: "pro@aromacafe.fr",
        phone: "+33 4 78 52 19 00",
        address: "45 Quai Saint-Vincent, 69001 Lyon",
        category: "Épicerie & Boissons",
        paymentTerms: "Net 15",
        totalPurchasedCents: 192000,
        totalPaidCents: 192000,
        debtCents: 0,
        notes: "Torréfacteur artisanal bio, réapprovisionnement hebdomadaire.",
      },
      {
        name: "Maison Papeterie & Design",
        contactName: "Julien Vance",
        email: "b2b@maison-papeterie.fr",
        phone: "+33 2 40 89 31 12",
        address: "18 Rue Crébillon, 44000 Nantes",
        category: "Papeterie & Fournitures",
        paymentTerms: "Net 45",
        totalPurchasedCents: 264000,
        totalPaidCents: 180000,
        debtCents: 84000,
        notes: "Carnets premium, stylos et accessoires de bureau.",
      },
      {
        name: "Nordic Pack & Emballages",
        contactName: "Sven Lindholm",
        email: "sales@nordicpack.se",
        phone: "+46 8 501 22 90",
        address: "Sveavägen 44, Stockholm",
        category: "Consommables & Caisse",
        paymentTerms: "Comptant",
        totalPurchasedCents: 98000,
        totalPaidCents: 98000,
        debtCents: 0,
        notes: "Rouleaux thermiques 80mm sans BPA, sacs kraft recyclés.",
      },
    ])
    .returning();

  const supTech = insertedSuppliers[0]!;
  const supCafe = insertedSuppliers[1]!;
  const supPap = insertedSuppliers[2]!;
  const supPack = insertedSuppliers[3]!;

  // 3. Products catalog with EAN-13 barcodes and per-store stock breakdown
  const makeStoreMap = (p: number, l: number, w: number) =>
    JSON.stringify({
      [mainStore.id]: p,
      [lyonStore.id]: l,
      [warehouseStore.id]: w,
    });

  const insertedProducts = await db
    .insert(products)
    .values([
      {
        sku: "TECH-SCAN-2D",
        barcode: "3760123450015",
        name: "Douchette Scanner Code-Barres & QR 2D Sans Fil",
        category: "Matériel POS",
        description: "Lecteur optique 1D/2D Bluetooth + USB haute vitesse avec socle de charge.",
        unit: "unité",
        costPriceCents: 4200,
        salePriceCents: 7900,
        taxRateBp: 2000,
        stockQuantity: 24,
        minStockThreshold: 8,
        reorderQuantity: 15,
        supplierId: supTech.id,
        storeStocksJson: makeStoreMap(9, 5, 10),
      },
      {
        sku: "TECH-PRN-80",
        barcode: "3760123450022",
        name: "Imprimante Ticket Thermique 80mm USB/LAN",
        category: "Matériel POS",
        description: "Impression ultra-rapide 260 mm/s avec massicot automatique.",
        unit: "unité",
        costPriceCents: 7800,
        salePriceCents: 13900,
        taxRateBp: 2000,
        stockQuantity: 6,
        minStockThreshold: 8,
        reorderQuantity: 12,
        supplierId: supTech.id,
        storeStocksJson: makeStoreMap(2, 1, 3),
      },
      {
        sku: "TECH-HUB-USBC",
        barcode: "3760123450039",
        name: "Station d'Accueil USB-C Dual 4K & Power Delivery",
        category: "Informatique",
        description: "Hub aluminium 8-en-1 HDMI 4K, Ethernet Gigabit, 100W PD.",
        unit: "unité",
        costPriceCents: 2800,
        salePriceCents: 5490,
        taxRateBp: 2000,
        stockQuantity: 38,
        minStockThreshold: 10,
        reorderQuantity: 25,
        supplierId: supTech.id,
        storeStocksJson: makeStoreMap(16, 10, 12),
      },
      {
        sku: "CAFE-ETH-1KG",
        barcode: "3760123450046",
        name: "Café Grains Éthiopie Moka Sidamo Bio (1 kg)",
        category: "Épicerie & Café",
        description: "Arabica pure origine torréfié artisanalement, notes florales et cacao.",
        unit: "sachet",
        costPriceCents: 1450,
        salePriceCents: 2690,
        taxRateBp: 550,
        stockQuantity: 5,
        minStockThreshold: 12,
        reorderQuantity: 30,
        supplierId: supCafe.id,
        storeStocksJson: makeStoreMap(3, 2, 0),
      },
      {
        sku: "CAFE-ESP-250",
        barcode: "3760123450053",
        name: "Coffret Espresso Assemblage Grand Cru (250 g)",
        category: "Épicerie & Café",
        description: "Mouture fine spéciale machine expresso, boîte métal hermétique.",
        unit: "boîte",
        costPriceCents: 490,
        salePriceCents: 990,
        taxRateBp: 550,
        stockQuantity: 54,
        minStockThreshold: 15,
        reorderQuantity: 40,
        supplierId: supCafe.id,
        storeStocksJson: makeStoreMap(24, 15, 15),
      },
      {
        sku: "PAP-CARNET-A5",
        barcode: "3760123450060",
        name: "Carnet Exécutif A5 Pointillés Cuir Végétal",
        category: "Papeterie",
        description: "Papier ivoire 120g/m² certifié FSC, 192 pages numérotées.",
        unit: "unité",
        costPriceCents: 720,
        salePriceCents: 1650,
        taxRateBp: 2000,
        stockQuantity: 62,
        minStockThreshold: 15,
        reorderQuantity: 40,
        supplierId: supPap.id,
        storeStocksJson: makeStoreMap(28, 18, 16),
      },
      {
        sku: "PAP-STYLO-ALU",
        barcode: "3760123450077",
        name: "Stylo Roller Aluminium Brossé Encre Gel Noire",
        category: "Papeterie",
        description: "Corps ergonomique anodisé avec recharge métal haute capacité.",
        unit: "unité",
        costPriceCents: 410,
        salePriceCents: 1190,
        taxRateBp: 2000,
        stockQuantity: 4,
        minStockThreshold: 10,
        reorderQuantity: 30,
        supplierId: supPap.id,
        storeStocksJson: makeStoreMap(2, 2, 0),
      },
      {
        sku: "PACK-THERM-20",
        barcode: "3760123450084",
        name: "Pack 20 Bobines Thermiques 80x80mm Sans BPA",
        category: "Consommables",
        description: "Papier thermique haute sensibilité longue conservation 10 ans.",
        unit: "carton",
        costPriceCents: 1650,
        salePriceCents: 2990,
        taxRateBp: 2000,
        stockQuantity: 3,
        minStockThreshold: 10,
        reorderQuantity: 25,
        supplierId: supPack.id,
        storeStocksJson: makeStoreMap(1, 1, 1),
      },
    ])
    .returning();

  // 4. Supplier Purchase Orders
  await db.insert(supplierPurchases).values([
    {
      reference: "PO-2026-0101",
      supplierId: supTech.id,
      storeId: warehouseStore.id,
      status: "received",
      totalCents: 285000,
      paidCents: 180000,
      dueDate: daysAgo(-14),
      itemsJson: JSON.stringify([
        {
          productId: insertedProducts[0]!.id,
          productName: insertedProducts[0]!.name,
          quantity: 25,
          unitCostCents: 4200,
        },
        {
          productId: insertedProducts[1]!.id,
          productName: insertedProducts[1]!.name,
          quantity: 12,
          unitCostCents: 7800,
        },
      ]),
      notes: "Livraison partiellement réglée, solde à 30 jours.",
      createdBy: "admin@minigest.local",
      createdAt: daysAgo(12),
    },
    {
      reference: "PO-2026-0102",
      supplierId: supCafe.id,
      storeId: mainStore.id,
      status: "received",
      totalCents: 112000,
      paidCents: 112000,
      dueDate: daysAgo(2),
      itemsJson: JSON.stringify([
        {
          productId: insertedProducts[3]!.id,
          productName: insertedProducts[3]!.name,
          quantity: 40,
          unitCostCents: 1450,
        },
        {
          productId: insertedProducts[4]!.id,
          productName: insertedProducts[4]!.name,
          quantity: 60,
          unitCostCents: 490,
        },
      ]),
      notes: "Facture acquittée par virement.",
      createdBy: "admin@minigest.local",
      createdAt: daysAgo(8),
    },
    {
      reference: "PO-2026-0103",
      supplierId: supPap.id,
      storeId: lyonStore.id,
      status: "ordered",
      totalCents: 144000,
      paidCents: 60000,
      dueDate: daysAgo(-21),
      itemsJson: JSON.stringify([
        {
          productId: insertedProducts[5]!.id,
          productName: insertedProducts[5]!.name,
          quantity: 100,
          unitCostCents: 720,
        },
        {
          productId: insertedProducts[6]!.id,
          productName: insertedProducts[6]!.name,
          quantity: 120,
          unitCostCents: 410,
        },
      ]),
      notes: "Acompte versé, réception attendue sous 48h.",
      createdBy: "camille.laurent@minigest.local",
      createdAt: daysAgo(3),
    },
  ]);

  // 5. Recent POS Sales across the last 10 days for rich analytics & forecasting
  const p0 = insertedProducts[0]!;
  const p2 = insertedProducts[2]!;
  const p3 = insertedProducts[3]!;
  const p4 = insertedProducts[4]!;
  const p5 = insertedProducts[5]!;
  const p6 = insertedProducts[6]!;
  const p7 = insertedProducts[7]!;

  const sampleSales = [
    {
      receiptNumber: "POS-2026-1001",
      storeId: mainStore.id,
      customerName: "Atelier Lumière SAS",
      customerPhone: "+33611223344",
      subtotalCents: 21280,
      discountCents: 1000,
      taxCents: 4056,
      totalCents: 20280,
      amountReceivedCents: 20280,
      changeCents: 0,
      paymentMethod: "card",
      status: "completed",
      itemsJson: JSON.stringify([
        {
          productId: p0.id,
          sku: p0.sku,
          barcode: p0.barcode,
          name: p0.name,
          quantity: 2,
          unitPriceCents: p0.salePriceCents,
          discountCents: 1000,
          lineTotalCents: p0.salePriceCents * 2 - 1000,
        },
        {
          productId: p2.id,
          sku: p2.sku,
          barcode: p2.barcode,
          name: p2.name,
          quantity: 1,
          unitPriceCents: p2.salePriceCents,
          discountCents: 0,
          lineTotalCents: p2.salePriceCents,
        },
      ]),
      cashierEmail: "camille.laurent@minigest.local",
      createdAt: daysAgo(0, 1),
    },
    {
      receiptNumber: "POS-2026-1002",
      storeId: mainStore.id,
      customerName: "Client Comptoir",
      customerPhone: null,
      subtotalCents: 7020,
      discountCents: 0,
      taxCents: 685,
      totalCents: 7020,
      amountReceivedCents: 8000,
      changeCents: 980,
      paymentMethod: "cash",
      status: "completed",
      itemsJson: JSON.stringify([
        {
          productId: p3.id,
          sku: p3.sku,
          barcode: p3.barcode,
          name: p3.name,
          quantity: 2,
          unitPriceCents: p3.salePriceCents,
          discountCents: 0,
          lineTotalCents: p3.salePriceCents * 2,
        },
        {
          productId: p5.id,
          sku: p5.sku,
          barcode: p5.barcode,
          name: p5.name,
          quantity: 1,
          unitPriceCents: p5.salePriceCents,
          discountCents: 0,
          lineTotalCents: p5.salePriceCents,
        },
      ]),
      cashierEmail: "lucas.moreau@minigest.local",
      createdAt: daysAgo(1, 3),
    },
    {
      receiptNumber: "POS-2026-1003",
      storeId: lyonStore.id,
      customerName: "Cabinet Horizon Lyon",
      customerPhone: "+33472001122",
      subtotalCents: 11920,
      discountCents: 0,
      taxCents: 2384,
      totalCents: 11920,
      amountReceivedCents: 11920,
      changeCents: 0,
      paymentMethod: "card",
      status: "partially_refunded",
      itemsJson: JSON.stringify([
        {
          productId: p5.id,
          sku: p5.sku,
          barcode: p5.barcode,
          name: p5.name,
          quantity: 4,
          unitPriceCents: p5.salePriceCents,
          discountCents: 0,
          lineTotalCents: p5.salePriceCents * 4,
        },
        {
          productId: p6.id,
          sku: p6.sku,
          barcode: p6.barcode,
          name: p6.name,
          quantity: 2,
          unitPriceCents: p6.salePriceCents,
          discountCents: 0,
          lineTotalCents: p6.salePriceCents * 2,
        },
        {
          productId: p7.id,
          sku: p7.sku,
          barcode: p7.barcode,
          name: p7.name,
          quantity: 1,
          unitPriceCents: p7.salePriceCents,
          discountCents: 0,
          lineTotalCents: p7.salePriceCents,
        },
      ]),
      cashierEmail: "karim.benzarti@minigest.local",
      createdAt: daysAgo(2, 4),
    },
    {
      receiptNumber: "POS-2026-1004",
      storeId: mainStore.id,
      customerName: "Bistro Saint-Germain",
      customerPhone: "+33145009988",
      subtotalCents: 16330,
      discountCents: 500,
      taxCents: 1640,
      totalCents: 15830,
      amountReceivedCents: 15830,
      changeCents: 0,
      paymentMethod: "mobile",
      status: "completed",
      itemsJson: JSON.stringify([
        {
          productId: p3.id,
          sku: p3.sku,
          barcode: p3.barcode,
          name: p3.name,
          quantity: 4,
          unitPriceCents: p3.salePriceCents,
          discountCents: 500,
          lineTotalCents: p3.salePriceCents * 4 - 500,
        },
        {
          productId: p4.id,
          sku: p4.sku,
          barcode: p4.barcode,
          name: p4.name,
          quantity: 3,
          unitPriceCents: p4.salePriceCents,
          discountCents: 0,
          lineTotalCents: p4.salePriceCents * 3,
        },
        {
          productId: p7.id,
          sku: p7.sku,
          barcode: p7.barcode,
          name: p7.name,
          quantity: 1,
          unitPriceCents: p7.salePriceCents,
          discountCents: 0,
          lineTotalCents: p7.salePriceCents,
        },
      ]),
      cashierEmail: "camille.laurent@minigest.local",
      createdAt: daysAgo(4, 2),
    },
    {
      receiptNumber: "POS-2026-1005",
      storeId: lyonStore.id,
      customerName: "StartUp Nova",
      customerPhone: "+33699887766",
      subtotalCents: 18880,
      discountCents: 0,
      taxCents: 3776,
      totalCents: 18880,
      amountReceivedCents: 18880,
      changeCents: 0,
      paymentMethod: "transfer",
      status: "completed",
      itemsJson: JSON.stringify([
        {
          productId: p2.id,
          sku: p2.sku,
          barcode: p2.barcode,
          name: p2.name,
          quantity: 2,
          unitPriceCents: p2.salePriceCents,
          discountCents: 0,
          lineTotalCents: p2.salePriceCents * 2,
        },
        {
          productId: p0.id,
          sku: p0.sku,
          barcode: p0.barcode,
          name: p0.name,
          quantity: 1,
          unitPriceCents: p0.salePriceCents,
          discountCents: 0,
          lineTotalCents: p0.salePriceCents,
        },
      ]),
      cashierEmail: "karim.benzarti@minigest.local",
      createdAt: daysAgo(6, 5),
    },
  ];

  const insertedSales = await db.insert(sales).values(sampleSales).returning();

  // 6. Stock movements
  await db.insert(stockMovements).values([
    {
      productId: p0.id,
      storeId: warehouseStore.id,
      type: "in",
      quantityDelta: 25,
      previousStock: 2,
      newStock: 27,
      unitCostCents: p0.costPriceCents,
      reference: "PO-2026-0101",
      reason: "Réception commande fournisseur TechDistri Europe",
      operatorEmail: "sophie.mercier@minigest.local",
      createdAt: daysAgo(12),
    },
    {
      productId: p3.id,
      storeId: mainStore.id,
      type: "in",
      quantityDelta: 15,
      previousStock: 0,
      newStock: 15,
      unitCostCents: p3.costPriceCents,
      reference: "PO-2026-0102",
      reason: "Approvisionnement AromaCafé & Terroirs",
      operatorEmail: "camille.laurent@minigest.local",
      createdAt: daysAgo(8),
    },
    {
      productId: p3.id,
      storeId: mainStore.id,
      type: "sale",
      quantityDelta: -4,
      previousStock: 9,
      newStock: 5,
      unitCostCents: p3.salePriceCents,
      reference: "POS-2026-1004",
      reason: "Vente caisse POS-2026-1004",
      operatorEmail: "camille.laurent@minigest.local",
      createdAt: daysAgo(4),
    },
    {
      productId: p5.id,
      storeId: lyonStore.id,
      type: "return",
      quantityDelta: 1,
      previousStock: 61,
      newStock: 62,
      unitCostCents: p5.salePriceCents,
      reference: "RET-2026-001",
      reason: "Retour client — article neuf remis en stock",
      operatorEmail: "karim.benzarti@minigest.local",
      createdAt: daysAgo(1),
    },
    {
      productId: p0.id,
      storeId: mainStore.id,
      type: "sale",
      quantityDelta: -2,
      previousStock: 11,
      newStock: 9,
      unitCostCents: p0.salePriceCents,
      reference: "POS-2026-1001",
      reason: "Vente caisse POS-2026-1001",
      operatorEmail: "camille.laurent@minigest.local",
      createdAt: daysAgo(0, 1),
    },
  ]);

  // 7. Sample Return
  await db.insert(productReturns).values([
    {
      returnNumber: "RET-2026-001",
      saleId: insertedSales[2]!.id,
      receiptNumber: "POS-2026-1003",
      storeId: lyonStore.id,
      customerName: "Cabinet Horizon Lyon",
      reason: "Couleur de couverture commandée en double (article scellé).",
      refundMethod: "card",
      refundAmountCents: p5.salePriceCents,
      restockItems: true,
      itemsJson: JSON.stringify([
        {
          productId: p5.id,
          name: p5.name,
          quantity: 1,
          refundUnitCents: p5.salePriceCents,
        },
      ]),
      status: "approved",
      processedBy: "karim.benzarti@minigest.local",
      createdAt: daysAgo(1, 2),
    },
  ]);

  // 8. Staff Users & Permissions
  const defaultPassHash = await hashPassword("MiniGest2026!");
  await db.insert(staffUsers).values([
    {
      fullName: "Camille Laurent",
      email: "camille.laurent@minigest.local",
      role: "owner",
      passwordHash: defaultPassHash,
      storeId: mainStore.id,
      permissionsJson: JSON.stringify(ROLE_DEFAULT_PERMISSIONS.owner),
      active: true,
      lastLoginAt: daysAgo(0, 1),
    },
    {
      fullName: "Karim Benzarti",
      email: "karim.benzarti@minigest.local",
      role: "manager",
      passwordHash: defaultPassHash,
      storeId: lyonStore.id,
      permissionsJson: JSON.stringify(ROLE_DEFAULT_PERMISSIONS.manager),
      active: true,
      lastLoginAt: daysAgo(1, 2),
    },
    {
      fullName: "Lucas Moreau",
      email: "lucas.moreau@minigest.local",
      role: "cashier",
      passwordHash: defaultPassHash,
      storeId: mainStore.id,
      permissionsJson: JSON.stringify(ROLE_DEFAULT_PERMISSIONS.cashier),
      active: true,
      lastLoginAt: daysAgo(0, 4),
    },
    {
      fullName: "Sophie Mercier",
      email: "sophie.mercier@minigest.local",
      role: "stock_manager",
      passwordHash: defaultPassHash,
      storeId: warehouseStore.id,
      permissionsJson: JSON.stringify(ROLE_DEFAULT_PERMISSIONS.stock_manager),
      active: true,
      lastLoginAt: daysAgo(2, 1),
    },
  ]);

  // 9. Initial Audit Trail
  await db.insert(auditLogs).values([
    {
      action: "CREATE",
      module: "stores",
      entityId: mainStore.id,
      entityLabel: `${mainStore.code} — ${mainStore.name}`,
      actorEmail: "admin@minigest.local",
      actorRole: "owner",
      storeId: mainStore.id,
      detailsJson: JSON.stringify({ city: mainStore.city, isMain: true }),
      createdAt: daysAgo(14),
    },
    {
      action: "VALIDATE",
      module: "suppliers",
      entityId: "PO-2026-0101",
      entityLabel: "Réception PO-2026-0101 (TechDistri Europe)",
      actorEmail: "sophie.mercier@minigest.local",
      actorRole: "stock_manager",
      storeId: warehouseStore.id,
      detailsJson: JSON.stringify({ totalCents: 285000, paidCents: 180000 }),
      createdAt: daysAgo(12),
    },
    {
      action: "VALIDATE",
      module: "returns",
      entityId: "RET-2026-001",
      entityLabel: "Remboursement RET-2026-001 sur ticket POS-2026-1003",
      actorEmail: "karim.benzarti@minigest.local",
      actorRole: "manager",
      storeId: lyonStore.id,
      detailsJson: JSON.stringify({ refundAmountCents: p5.salePriceCents, restocked: true }),
      createdAt: daysAgo(1, 2),
    },
    {
      action: "CREATE",
      module: "pos",
      entityId: "POS-2026-1001",
      entityLabel: "Vente POS-2026-1001 — Atelier Lumière SAS",
      actorEmail: "camille.laurent@minigest.local",
      actorRole: "owner",
      storeId: mainStore.id,
      detailsJson: JSON.stringify({ totalCents: 20280, paymentMethod: "card" }),
      createdAt: daysAgo(0, 1),
    },
  ]);

  // 10. Initial Automated Backup Snapshot
  const snapshotPayload = JSON.stringify({
    version: "2.0.0",
    exportedAt: new Date().toISOString(),
    stores: insertedStores,
    suppliers: insertedSuppliers,
    products: insertedProducts,
  });
  const checksum = createHash("sha256").update(snapshotPayload).digest("hex").slice(0, 16);
  await db.insert(backups).values({
    label: "Sauvegarde automatique initiale — MiniGest v2",
    trigger: "auto",
    sizeBytes: Buffer.byteLength(snapshotPayload, "utf8"),
    recordsCount: insertedStores.length + insertedSuppliers.length + insertedProducts.length + insertedSales.length,
    checksum,
    payloadJson: snapshotPayload,
    createdBy: "system@minigest.local",
    createdAt: daysAgo(0, 2),
  });
}
