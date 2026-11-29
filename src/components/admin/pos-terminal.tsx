"use client";

import {
  Banknote,
  Barcode,
  CheckCircle2,
  CloudOff,
  CreditCard,
  Download,
  ExternalLink,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useLocale } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { useCommerce } from "@/components/admin/commerce-context";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BarcodeSvg, QrCodeSvg } from "@/components/ui/qr-barcode";
import { Link } from "@/i18n/navigation";
import {
  buildProductQrUrl,
  buildReceiptQrUrl,
  formatMoneyCents,
  parseJsonArray,
  parseStoreStocks,
  type SaleLineItem,
} from "@/lib/commerce";
import { downloadQrProductsPdf } from "@/lib/pdf-export";
import { cn } from "@/lib/utils";
import { createPosSaleAction } from "@/server/commerce/actions";
import type { Product, Sale } from "@/server/db/schema";

interface CartItem {
  product: Product;
  quantity: number;
}

export function PosTerminal({
  products,
  initialSales,
}: {
  products: Product[];
  initialSales: Sale[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const { stores, activeStoreId, activeStore, isOffline, enqueueOfflineOp } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const [searchQuery, setSearchQuery] = useState("");
  const [scanInput, setScanInput] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountEuros, setDiscountEuros] = useState<string>("0");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "mobile" | "transfer">("card");
  const [cashReceivedEuros, setCashReceivedEuros] = useState<string>("");
  const [activeReceipt, setActiveReceipt] = useState<Sale | null>(initialSales[0] ?? null);
  const [tab, setTab] = useState<"terminal" | "history">("terminal");

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ["all", ...Array.from(set)];
  }, [products]);

  const getProductStoreStock = (product: Product): number => {
    if (activeStoreId === "all") return product.stockQuantity;
    const map = parseStoreStocks(product.storeStocksJson);
    return map[activeStoreId] ?? product.stockQuantity;
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      if (selectedCategory !== "all" && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, selectedCategory]);

  const addToCart = (product: Product) => {
    const available = getProductStoreStock(product);
    if (available <= 0) {
      toast.warning(
        isFr
          ? `Attention : ${product.name} est en rupture de stock.`
          : `Warning: ${product.name} is out of stock.`,
      );
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) => (i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.product.id === productId ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0),
    );
  };

  const handleBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim().toLowerCase();
    if (!code) return;
    const match = products.find(
      (p) => p.barcode.toLowerCase() === code || p.sku.toLowerCase() === code,
    );
    if (match) {
      addToCart(match);
      toast.success(isFr ? `Article ajouté : ${match.name}` : `Added: ${match.name}`);
      setScanInput("");
    } else {
      toast.error(
        isFr
          ? `Aucun produit trouvé pour le code "${scanInput}"`
          : `No product found for code "${scanInput}"`,
      );
    }
  };

  const subtotalCents = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.salePriceCents * item.quantity, 0),
    [cart],
  );
  const discountCents = Math.min(
    subtotalCents,
    Math.max(0, Math.round((Number.parseFloat(discountEuros) || 0) * 100)),
  );
  const totalCents = Math.max(0, subtotalCents - discountCents);

  const taxCents = useMemo(() => {
    if (subtotalCents === 0) return 0;
    const ratio = totalCents / subtotalCents;
    return cart.reduce((sum, item) => {
      const lineTotal = item.product.salePriceCents * item.quantity * ratio;
      return sum + Math.round((lineTotal * item.product.taxRateBp) / (10000 + item.product.taxRateBp));
    }, 0);
  }, [cart, subtotalCents, totalCents]);

  const receivedCents =
    paymentMethod === "cash" && cashReceivedEuros.trim()
      ? Math.max(totalCents, Math.round((Number.parseFloat(cashReceivedEuros) || 0) * 100))
      : totalCents;
  const changeCents = Math.max(0, receivedCents - totalCents);

  const handleCheckout = () => {
    if (cart.length === 0) {
      toast.error(isFr ? "Le panier est vide." : "Cart is empty.");
      return;
    }

    const targetStoreId = activeStoreId === "all" ? (stores[0]?.id ?? null) : activeStoreId;
    const payload = {
      storeId: targetStoreId,
      customerName: customerName.trim() || (isFr ? "Client Comptoir" : "Walk-in Customer"),
      customerPhone: customerPhone.trim() || undefined,
      items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      globalDiscountCents: discountCents,
      paymentMethod,
      amountReceivedCents: receivedCents,
    };

    if (isOffline) {
      const queued = enqueueOfflineOp(
        "pos_sale",
        `Vente POS (${formatMoneyCents(totalCents, locale)})`,
        payload,
      );
      const offlineReceipt: Sale = {
        id: queued.id,
        receiptNumber: `POS-${queued.id.slice(-6).toUpperCase()}`,
        storeId: targetStoreId,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone ?? null,
        subtotalCents,
        discountCents,
        taxCents,
        totalCents,
        amountReceivedCents: receivedCents,
        changeCents,
        paymentMethod,
        status: "completed",
        itemsJson: JSON.stringify(
          cart.map<SaleLineItem>((c) => ({
            productId: c.product.id,
            sku: c.product.sku,
            barcode: c.product.barcode,
            name: c.product.name,
            quantity: c.quantity,
            unitPriceCents: c.product.salePriceCents,
            discountCents: 0,
            lineTotalCents: c.product.salePriceCents * c.quantity,
          })),
        ),
        cashierEmail: "offline-cashier@minigest.local",
        offlineId: queued.id,
        createdAt: new Date(),
      };
      setActiveReceipt(offlineReceipt);
      setCart([]);
      setDiscountEuros("0");
      setCashReceivedEuros("");
      toast.success(
        isFr
          ? "Vente enregistrée hors-ligne ! Elle sera synchronisée dès le retour du réseau."
          : "Sale saved offline! It will sync automatically once back online.",
      );
      return;
    }

    startTransition(async () => {
      const res = await createPosSaleAction(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setActiveReceipt(res.data);
      setCart([]);
      setDiscountEuros("0");
      setCashReceivedEuros("");
      setCustomerName("");
      setCustomerPhone("");
      toast.success(
        isFr
          ? `Vente validée — Reçu ${res.data.receiptNumber} généré !`
          : `Sale completed — Receipt ${res.data.receiptNumber} generated!`,
      );
    });
  };

  const receiptItems = useMemo(
    () => (activeReceipt ? parseJsonArray<SaleLineItem>(activeReceipt.itemsJson) : []),
    [activeReceipt],
  );

  const activeReceiptLiveQrUrl = useMemo(() => {
    if (!activeReceipt) return "";
    return buildReceiptQrUrl(activeReceipt, receiptItems, locale);
  }, [activeReceipt, receiptItems, locale]);

  const handleDownloadReceiptPdf = (sale: Sale) => {
    const items = parseJsonArray<SaleLineItem>(sale.itemsJson);
    const liveUrl = buildReceiptQrUrl(sale, items, locale);

    downloadQrProductsPdf({
      filename: `recu-qr-${sale.receiptNumber}.pdf`,
      title: `RECU OFFICIEL POS - ${sale.receiptNumber}`,
      subtitle: `${sale.customerName ?? "Client"} | Paiement: ${sale.paymentMethod.toUpperCase()}`,
      reference: sale.receiptNumber,
      totalFormatted: formatMoneyCents(sale.totalCents, locale),
      mainQrUrl: liveUrl,
      products: items.map((item) => ({
        sku: item.sku,
        name: item.name,
        barcode: item.barcode,
        quantity: item.quantity,
        priceFormatted: formatMoneyCents(item.lineTotalCents, locale),
        qrUrl: buildProductQrUrl(
          {
            sku: item.sku,
            name: item.name,
            barcode: item.barcode,
            salePriceCents: item.unitPriceCents,
            stockQuantity: item.quantity,
          },
          locale,
        ),
      })),
    });

    toast.success(
      isFr
        ? `PDF généré (uniquement le QR Code et les ${items.length} produit(s) du reçu ${sale.receiptNumber}) !`
        : `PDF generated for receipt ${sale.receiptNumber}!`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {isFr ? "Point de Vente (POS / Caisse)" : "Point of Sale (POS Terminal)"}
            </h1>
            <Badge tone="primary">
              {activeStore ? `${activeStore.code} — ${activeStore.city}` : isFr ? "Boutique" : "Store"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Lecteur code-barres matériel ou saisie directe, encaissement rapide et export PDF du QR Code & des produits concernés."
              : "Hardware barcode scanner or direct input, fast checkout, and PDF export of the QR Code & concerned products."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={tab === "terminal" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("terminal")}
          >
            <ShoppingCart aria-hidden="true" />
            {isFr ? "Terminal Caisse" : "POS Terminal"}
          </Button>
          <Button
            type="button"
            variant={tab === "history" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("history")}
          >
            <Receipt aria-hidden="true" />
            {isFr ? `Historique Tickets (${initialSales.length})` : `Receipts History (${initialSales.length})`}
          </Button>
        </div>
      </div>

      {tab === "terminal" ? (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Left 7 columns: Barcode Scanner + Product Catalog Grid */}
          <div className="space-y-4 xl:col-span-7">
            {/* Hardware Barcode Scanner Bar */}
            <Card className="border-primary/30 bg-primary-soft/20">
              <CardContent className="py-3.5">
                <form onSubmit={handleBarcodeScan} className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px] flex-1">
                    <Barcode
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-primary"
                    />
                    <Input
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder={
                        isFr
                          ? "Scannez un code-barres avec votre douchette ou saisissez le SKU puis Entrée…"
                          : "Scan barcode with your scanner or enter SKU and press Enter…"
                      }
                      className="ps-9 font-mono text-xs sm:text-sm"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="primary">
                    {isFr ? "Valider Code" : "Add Code"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Search & Category Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isFr
                      ? "Rechercher par nom, référence ou code-barres…"
                      : "Search product by name, SKU, or barcode…"
                  }
                  className="ps-9"
                />
              </div>
              {categories.length > 2 ? (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                        selectedCategory === cat
                          ? "bg-primary text-primary-foreground"
                          : "bg-surface-muted text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {cat === "all" ? (isFr ? "Tous" : "All") : cat}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Product Tiles Grid */}
            {filteredProducts.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                  <Barcode aria-hidden="true" className="size-10 text-muted-foreground/50" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {isFr ? "Aucun produit dans le catalogue" : "No products in catalog yet"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {isFr
                        ? "Ajoutez vos produits dans le Catalogue pour commencer à encaisser vos ventes."
                        : "Add your products in the Catalog to start ringing up sales."}
                    </p>
                  </div>
                  <Button asChild variant="primary" size="sm">
                    <Link href="/admin/products">
                      <Plus aria-hidden="true" />
                      {isFr ? "Ajouter mes produits" : "Add Products"}
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((product) => {
                  const storeStock = getProductStoreStock(product);
                  const isLow = storeStock <= product.minStockThreshold;
                  const inCart = cart.find((c) => c.product.id === product.id)?.quantity ?? 0;

                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => addToCart(product)}
                      className={cn(
                        "group flex flex-col justify-between rounded-xl border bg-surface p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-md",
                        inCart > 0 ? "border-primary ring-1 ring-primary/40" : "border-border",
                      )}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] font-medium text-muted-foreground">{product.sku}</span>
                          <Badge tone={storeStock === 0 ? "danger" : isLow ? "warning" : "success"}>
                            {storeStock} {product.unit}
                          </Badge>
                        </div>
                        <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold text-foreground group-hover:text-primary">
                          {product.name}
                        </h3>
                        <p className="mt-1 font-mono text-[11px] text-muted-foreground">EAN {product.barcode}</p>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
                        <span className="text-base font-bold text-foreground tabular-nums">
                          {formatMoneyCents(product.salePriceCents, locale)}
                        </span>
                        {inCart > 0 ? (
                          <Badge tone="primary">× {inCart}</Badge>
                        ) : (
                          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary-soft text-primary group-hover:bg-primary group-hover:text-primary-foreground">
                            <Plus aria-hidden="true" className="size-4" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 5 columns: Active Cart + Checkout + Live Receipt with Scannable QR & PDF Export */}
          <div className="space-y-4 xl:col-span-5">
            <Card className="border-border-strong shadow-sm">
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ShoppingCart aria-hidden="true" className="size-4 text-primary" />
                    {isFr ? "Panier d'Encaissement" : "Checkout Cart"}
                  </CardTitle>
                  <CardDescription>
                    {cart.length === 0
                      ? isFr
                        ? "Cliquez sur un article ou scannez son code-barres."
                        : "Click a product or scan its barcode."
                      : isFr
                        ? `${cart.reduce((s, i) => s + i.quantity, 0)} article(s) sélectionné(s)`
                        : `${cart.reduce((s, i) => s + i.quantity, 0)} item(s) in cart`}
                  </CardDescription>
                </div>
                {cart.length > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCart([])}
                    className="text-danger hover:text-danger"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    {isFr ? "Vider" : "Clear"}
                  </Button>
                ) : null}
              </CardHeader>

              <CardContent className="space-y-4">
                {cart.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                    {isFr ? "Aucun article dans le ticket en cours." : "No items in current sale."}
                  </div>
                ) : (
                  <ul className="max-h-60 divide-y divide-border overflow-y-auto pr-1">
                    {cart.map(({ product, quantity }) => (
                      <li key={product.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {formatMoneyCents(product.salePriceCents, locale)} × {quantity}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, -1)}
                            aria-label="Decrease quantity"
                            className="flex size-7 items-center justify-center rounded-md border border-border bg-surface-muted hover:bg-border"
                          >
                            <Minus aria-hidden="true" className="size-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold tabular-nums">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, 1)}
                            aria-label="Increase quantity"
                            className="flex size-7 items-center justify-center rounded-md border border-border bg-surface-muted hover:bg-border"
                          >
                            <Plus aria-hidden="true" className="size-3.5" />
                          </button>
                          <span className="w-20 text-right text-sm font-semibold tabular-nums">
                            {formatMoneyCents(product.salePriceCents * quantity, locale)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Customer & Discount inputs */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      {isFr ? "Client (facultatif)" : "Customer (optional)"}
                    </label>
                    <Input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={isFr ? "Nom du client" : "Customer name"}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      {isFr ? "Remise globale (€)" : "Global Discount (€)"}
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.5"
                      value={discountEuros}
                      onChange={(e) => setDiscountEuros(e.target.value)}
                    />
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    {isFr ? "Mode de règlement" : "Payment Method"}
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: "card", label: isFr ? "Carte" : "Card", icon: CreditCard },
                        { id: "cash", label: isFr ? "Espèces" : "Cash", icon: Banknote },
                        { id: "mobile", label: "Mobile", icon: Smartphone },
                        { id: "transfer", label: isFr ? "Virement" : "Transfer", icon: Receipt },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className={cn(
                          "flex flex-col items-center justify-center gap-1 rounded-lg border py-2 text-xs font-medium transition-all",
                          paymentMethod === id
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-border bg-surface text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {paymentMethod === "cash" ? (
                  <div className="rounded-lg border border-border bg-surface-muted/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-foreground">
                        {isFr ? "Montant espèces reçu (€)" : "Cash Tendered (€)"}
                      </label>
                      <div className="flex gap-1">
                        {[10, 20, 50, 100].map((note) => (
                          <button
                            key={note}
                            type="button"
                            onClick={() => setCashReceivedEuros(String(note))}
                            className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold hover:border-primary"
                          >
                            {note}€
                          </button>
                        ))}
                      </div>
                    </div>
                    <Input
                      type="number"
                      min="0"
                      step="0.5"
                      value={cashReceivedEuros}
                      onChange={(e) => setCashReceivedEuros(e.target.value)}
                      placeholder={String((totalCents / 100).toFixed(2))}
                      className="mt-1.5"
                    />
                    <div className="mt-2 flex items-center justify-between text-xs font-semibold text-success">
                      <span>{isFr ? "Monnaie à rendre :" : "Change due:"}</span>
                      <span className="text-sm tabular-nums">{formatMoneyCents(changeCents, locale)}</span>
                    </div>
                  </div>
                ) : null}

                {/* Totals breakdown */}
                <div className="space-y-1.5 rounded-xl bg-surface-muted p-3.5 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>{isFr ? "Sous-total TTC" : "Subtotal"}</span>
                    <span className="tabular-nums">{formatMoneyCents(subtotalCents, locale)}</span>
                  </div>
                  {discountCents > 0 ? (
                    <div className="flex justify-between text-success">
                      <span>{isFr ? "Remise accordée" : "Discount"}</span>
                      <span className="tabular-nums">-{formatMoneyCents(discountCents, locale)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{isFr ? "Dont TVA incluse" : "Included VAT"}</span>
                    <span className="tabular-nums">{formatMoneyCents(taxCents, locale)}</span>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-2 text-lg font-bold text-foreground">
                    <span>{isFr ? "Net à payer" : "Total Due"}</span>
                    <span className="text-primary tabular-nums">{formatMoneyCents(totalCents, locale)}</span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full justify-center"
                  disabled={cart.length === 0 || isPending}
                  onClick={handleCheckout}
                >
                  {isOffline ? (
                    <>
                      <CloudOff aria-hidden="true" />
                      {isFr ? "Encaisser Hors-Ligne" : "Checkout (Offline Queue)"}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 aria-hidden="true" />
                      {isFr ? "Valider l'encaissement & Générer Reçu QR" : "Complete Sale & Generate QR Receipt"}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Generated Receipt Card with Live Scannable QR Code & Dedicated PDF Export */}
            {activeReceipt ? (
              <Card className="border-dashed border-border-strong bg-surface">
                <CardHeader className="flex-row items-center justify-between pb-3">
                  <div>
                    <Badge tone="success">{isFr ? "Reçu QR Vivant" : "Live QR Receipt"}</Badge>
                    <CardTitle className="mt-1 font-mono text-base">{activeReceipt.receiptNumber}</CardTitle>
                    <CardDescription>
                      {activeReceipt.customerName} • {new Date(activeReceipt.createdAt).toLocaleString(locale)}
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => handleDownloadReceiptPdf(activeReceipt)}
                  >
                    <Download aria-hidden="true" className="size-3.5" />
                    {isFr ? "Exporter PDF (QR & Produits)" : "Export PDF (QR & Products)"}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="divide-y divide-border border-y border-border py-2">
                    {receiptItems.map((item, idx) => (
                      <div key={`${item.productId}-${idx}`} className="flex justify-between py-1">
                        <span className="truncate pr-2">
                          {item.quantity}× {item.name}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {formatMoneyCents(item.lineTotalCents, locale)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-sm font-bold">
                    <span>TOTAL TTC ({activeReceipt.paymentMethod.toUpperCase()})</span>
                    <span className="tabular-nums">{formatMoneyCents(activeReceipt.totalCents, locale)}</span>
                  </div>

                  {/* Embedded Live Scannable QR Code & Barcode on the receipt */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-muted p-3">
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1 font-semibold text-foreground">
                        <QrCode aria-hidden="true" className="size-3.5 text-primary" />
                        {isFr ? "Scannable par tout smartphone" : "Scannable by any smartphone"}
                      </p>
                      <BarcodeSvg value={activeReceipt.receiptNumber} height={32} />
                      <a
                        href={activeReceiptLiveQrUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                      >
                        <ExternalLink aria-hidden="true" className="size-3" />
                        {isFr ? "Ouvrir la fiche reçue vivante" : "Open live receipt page"}
                      </a>
                    </div>
                    <QrCodeSvg value={activeReceiptLiveQrUrl} size={108} />
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>
        </div>
      ) : (
        /* Receipts History Table */
        <Card>
          <CardHeader>
            <CardTitle>{isFr ? "Journal des Ventes & Reçus Caisse" : "POS Sales & Receipts Journal"}</CardTitle>
            <CardDescription>
              {isFr
                ? "Exportez le PDF contenant uniquement le QR Code et les produits concernés pour n'importe quel ticket."
                : "Export the dedicated QR Code & concerned products PDF for any receipt."}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {initialSales.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {isFr ? "Aucune vente enregistrée pour le moment." : "No sales recorded yet."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-3">{isFr ? "N° Ticket" : "Receipt #"}</th>
                      <th className="px-4 py-3">{isFr ? "Client" : "Customer"}</th>
                      <th className="px-4 py-3">{isFr ? "Paiement" : "Payment"}</th>
                      <th className="px-4 py-3">{isFr ? "Statut" : "Status"}</th>
                      <th className="px-4 py-3 text-right">{isFr ? "Montant TTC" : "Total"}</th>
                      <th className="px-4 py-3 text-right">{isFr ? "QR & PDF" : "QR & PDF"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {initialSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-surface-muted/40">
                        <td className="px-4 py-3 font-mono font-semibold text-foreground">{sale.receiptNumber}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{sale.customerName}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(sale.createdAt).toLocaleString(locale)} • {sale.cashierEmail}
                          </p>
                        </td>
                        <td className="px-4 py-3 uppercase">
                          <Badge tone="neutral">{sale.paymentMethod}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={sale.status === "completed" ? "success" : "warning"}>{sale.status}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-foreground tabular-nums">
                          {formatMoneyCents(sale.totalCents, locale)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setActiveReceipt(sale);
                                setTab("terminal");
                              }}
                            >
                              <QrCode aria-hidden="true" className="size-4 text-primary" />
                              QR
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleDownloadReceiptPdf(sale)}
                            >
                              <Download aria-hidden="true" className="size-3.5" />
                              PDF
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
