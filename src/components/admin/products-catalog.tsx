"use client";

import {
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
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
import { formatMoneyCents, generateEan13, parseStoreStocks } from "@/lib/commerce";
import { createProductAction, deleteProductAction } from "@/server/commerce/actions";
import type { Product, Supplier } from "@/server/db/schema";

export function ProductsCatalog({
  products,
  suppliers,
}: {
  products: Product[];
  suppliers: Supplier[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const { activeStoreId, activeStore, stores } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedForLabel, setSelectedForLabel] = useState<Product | null>(products[0] ?? null);

  // Custom QR Studio state (Products, Invoices, Receipts, References)
  const [qrType, setQrType] = useState<"product" | "invoice" | "receipt" | "reference">("product");
  const [customQrRef, setCustomQrRef] = useState("FAC-2026-0842");
  const [customQrAmount, setCustomQrAmount] = useState("450.00");
  const [customQrNote, setCustomQrNote] = useState("Client Horizon Conseil");

  // New product form fields
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState(() => generateEan13());
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Matériel POS");
  const [costEuros, setCostEuros] = useState("25.00");
  const [saleEuros, setSaleEuros] = useState("49.00");
  const [stockQty, setStockQty] = useState("20");
  const [minThreshold, setMinThreshold] = useState("5");
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");

  const categories = useMemo(
    () => ["all", ...Array.from(new Set(products.map((p) => p.category)))],
    [products],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, query, categoryFilter]);

  const getStoreStock = (p: Product) => {
    if (activeStoreId === "all") return p.stockQuantity;
    const map = parseStoreStocks(p.storeStocksJson);
    return map[activeStoreId] ?? p.stockQuantity;
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim()) {
      toast.error(isFr ? "Veuillez renseigner le SKU et le nom du produit." : "Please provide SKU and product name.");
      return;
    }

    startTransition(async () => {
      const res = await createProductAction({
        sku,
        barcode,
        name,
        category,
        costPriceCents: Math.round((Number.parseFloat(costEuros) || 0) * 100),
        salePriceCents: Math.round((Number.parseFloat(saleEuros) || 0) * 100),
        stockQuantity: Number.parseInt(stockQty, 10) || 0,
        minStockThreshold: Number.parseInt(minThreshold, 10) || 5,
        supplierId: supplierId || null,
        storeId: activeStoreId === "all" ? (stores[0]?.id ?? null) : activeStoreId,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(isFr ? `Produit ${res.data.name} ajouté au catalogue !` : `Product ${res.data.name} created!`);
      setSelectedForLabel(res.data);
      setShowCreateForm(false);
      setSku("");
      setName("");
      setBarcode(generateEan13());
    });
  };

  const handleDelete = (prod: Product) => {
    startTransition(async () => {
      const res = await deleteProductAction(prod.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(isFr ? `Produit ${prod.sku} supprimé.` : `Product ${prod.sku} deleted.`);
    });
  };

  const qrStudioPayload = useMemo(() => {
    if (qrType === "product" && selectedForLabel) {
      return `MINIGEST|PROD|SKU:${selectedForLabel.sku}|EAN:${selectedForLabel.barcode}|PRICE:${(selectedForLabel.salePriceCents / 100).toFixed(2)}EUR`;
    }
    return `MINIGEST|${qrType.toUpperCase()}|REF:${customQrRef}|AMOUNT:${customQrAmount}EUR|NOTE:${customQrNote}`;
  }, [qrType, selectedForLabel, customQrRef, customQrAmount, customQrNote]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Catalogue Produits, Codes-Barres & QR Codes" : "Product Catalog, Barcodes & QR Generator"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Gestion des références EAN-13, scan rapide, tarification et génération de QR codes (produits, factures, reçus)."
              : "EAN-13 barcode catalog, instant scan search, pricing, and QR code generator for products, invoices, and receipts."}
          </p>
        </div>

        <Button type="button" variant="primary" size="sm" onClick={() => setShowCreateForm((v) => !v)}>
          <Plus aria-hidden="true" />
          {isFr ? "Nouveau Produit (Code-barres)" : "New Product (Barcode)"}
        </Button>
      </div>

      {/* Create Product Drawer/Card */}
      {showCreateForm ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{isFr ? "Ajouter une référence au catalogue" : "Add Product to Catalog"}</CardTitle>
            <CardDescription>
              {isFr
                ? "Un code-barres EAN-13 normalisé et un QR Code sont générés automatiquement."
                : "A standard EAN-13 barcode and QR Code are generated automatically."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProduct} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">SKU / Référence *</label>
                <Input
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Ex. TECH-KB-PRO"
                  className="font-mono"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-medium text-foreground">
                  <span>Code-barres EAN-13 *</span>
                  <button
                    type="button"
                    onClick={() => setBarcode(generateEan13())}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <RefreshCw aria-hidden="true" className="size-3" />
                    Générer
                  </button>
                </label>
                <Input
                  required
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Désignation commerciale *" : "Product Name *"}
                </label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isFr ? "Ex. Clavier Mécanique Sans Fil" : "e.g. Wireless Mechanical Keyboard"}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Catégorie" : "Category"}
                </label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Prix d'achat HT (€)" : "Cost Price (€)"}
                </label>
                <Input type="number" step="0.01" min="0" value={costEuros} onChange={(e) => setCostEuros(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Prix de vente TTC (€)" : "Sale Price (€)"}
                </label>
                <Input type="number" step="0.01" min="0" value={saleEuros} onChange={(e) => setSaleEuros(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Fournisseur associé" : "Supplier"}
                </label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  <option value="">{isFr ? "Aucun fournisseur" : "No supplier"}</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Stock initial" : "Initial Stock"}
                </label>
                <Input type="number" min="0" value={stockQty} onChange={(e) => setStockQty(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Seuil d'alerte stock" : "Low-stock Alert Threshold"}
                </label>
                <Input type="number" min="0" value={minThreshold} onChange={(e) => setMinThreshold(e.target.value)} />
              </div>
              <div className="flex items-end gap-2 sm:col-span-2">
                <Button type="submit" variant="primary" disabled={isPending}>
                  {isFr ? "Enregistrer au catalogue" : "Save Product"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowCreateForm(false)}>
                  {isFr ? "Annuler" : "Cancel"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left 8 columns: Search + Products Table with Barcodes */}
        <div className="space-y-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isFr
                    ? "Scanner ou rechercher par code-barres EAN, SKU, désignation…"
                    : "Scan or search by EAN barcode, SKU, product name…"
                }
                className="ps-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cat === "all" ? (isFr ? "Toutes catégories" : "All categories") : cat}
                </button>
              ))}
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-3">{isFr ? "Produit & SKU" : "Product & SKU"}</th>
                      <th className="px-4 py-3">{isFr ? "Code-Barres EAN" : "EAN Barcode"}</th>
                      <th className="px-4 py-3 text-right">{isFr ? "Achat / Vente" : "Cost / Price"}</th>
                      <th className="px-4 py-3 text-center">
                        {activeStore ? `Stock (${activeStore.code})` : isFr ? "Stock Global" : "Total Stock"}
                      </th>
                      <th className="px-4 py-3 text-right">{isFr ? "Étiquette QR" : "QR Label"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.map((prod) => {
                      const stock = getStoreStock(prod);
                      const isLow = stock <= prod.minStockThreshold;
                      const isSelected = selectedForLabel?.id === prod.id;
                      const marginPct =
                        prod.salePriceCents > 0
                          ? Math.round(((prod.salePriceCents - prod.costPriceCents) / prod.salePriceCents) * 100)
                          : 0;

                      return (
                        <tr
                          key={prod.id}
                          onClick={() => {
                            setSelectedForLabel(prod);
                            setQrType("product");
                          }}
                          className={`cursor-pointer transition-colors hover:bg-surface-muted/50 ${
                            isSelected ? "bg-primary-soft/30" : ""
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-primary">{prod.sku}</span>
                              <Badge tone="neutral">{prod.category}</Badge>
                            </div>
                            <p className="mt-0.5 font-medium text-foreground">{prod.name}</p>
                          </td>
                          <td className="px-4 py-3">
                            <BarcodeSvg value={prod.barcode} height={28} />
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <p className="font-bold text-foreground">{formatMoneyCents(prod.salePriceCents, locale)}</p>
                            <p className="text-xs text-muted-foreground">
                              {isFr ? "Coût" : "Cost"}: {formatMoneyCents(prod.costPriceCents, locale)} ({marginPct}%)
                            </p>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Badge tone={stock === 0 ? "danger" : isLow ? "warning" : "success"}>
                              {stock} {prod.unit}
                            </Badge>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {isFr ? `Seuil: ${prod.minStockThreshold}` : `Min: ${prod.minStockThreshold}`}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedForLabel(prod);
                                  setQrType("product");
                                }}
                              >
                                <QrCode aria-hidden="true" className="size-4 text-primary" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDelete(prod);
                                }}
                                aria-label="Delete product"
                              >
                                <Trash2 aria-hidden="true" className="size-4 text-muted-foreground hover:text-danger" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right 4 columns: QR Code & Barcode Studio (Products, Invoices, Receipts, References) */}
        <div className="space-y-4 xl:col-span-4">
          <Card className="border-primary/40 shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between">
                <Badge tone="primary">
                  <Sparkles aria-hidden="true" className="size-3" />
                  Studio QR & Code-Barres
                </Badge>
                <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
                  <Printer aria-hidden="true" className="size-3.5" />
                  {isFr ? "Imprimer" : "Print"}
                </Button>
              </div>
              <CardTitle className="mt-1">
                {isFr ? "Générateur de QR Codes & Étiquettes" : "QR Code & Barcode Label Studio"}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? "Générez des QR Codes normalisés pour vos produits, factures, reçus et références."
                  : "Generate standard QR Codes for products, invoices, receipts, and references."}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Type selector: Product / Invoice / Receipt / Reference */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: "product", label: isFr ? "Produit" : "Product" },
                    { id: "invoice", label: isFr ? "Facture" : "Invoice" },
                    { id: "receipt", label: isFr ? "Reçu" : "Receipt" },
                    { id: "reference", label: isFr ? "Référence" : "Reference" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setQrType(item.id)}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-all ${
                      qrType === item.id
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {qrType !== "product" ? (
                <div className="space-y-2.5 rounded-lg border border-border bg-surface-muted/50 p-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      {isFr ? "Numéro / Référence *" : "Reference Number *"}
                    </label>
                    <Input
                      value={customQrRef}
                      onChange={(e) => setCustomQrRef(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-foreground">
                        {isFr ? "Montant TTC (€)" : "Amount (€)"}
                      </label>
                      <Input
                        value={customQrAmount}
                        onChange={(e) => setCustomQrAmount(e.target.value)}
                        className="text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-foreground">
                        {isFr ? "Tiers / Client" : "Client / Note"}
                      </label>
                      <Input
                        value={customQrNote}
                        onChange={(e) => setCustomQrNote(e.target.value)}
                        className="text-xs"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Printable Label Preview */}
              <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-border-strong bg-white p-5 text-center text-slate-950">
                <p className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">
                  MINIGEST • {qrType.toUpperCase()}
                </p>
                <h3 className="mt-1 line-clamp-2 text-sm font-bold text-slate-900">
                  {qrType === "product"
                    ? (selectedForLabel?.name ?? "Sélectionnez un produit")
                    : `${customQrRef} — ${customQrNote}`}
                </h3>
                <p className="mt-1 text-lg font-extrabold text-indigo-700 tabular-nums">
                  {qrType === "product" && selectedForLabel
                    ? formatMoneyCents(selectedForLabel.salePriceCents, locale)
                    : `${customQrAmount} €`}
                </p>

                <div className="my-3 flex items-center justify-center">
                  <QrCodeSvg value={qrStudioPayload} size={136} />
                </div>

                <BarcodeSvg
                  value={qrType === "product" ? (selectedForLabel?.barcode ?? "3760123450015") : customQrRef}
                  height={36}
                  className="border-none shadow-none"
                />

                <p className="mt-2 max-w-full truncate font-mono text-[10px] text-slate-500">{qrStudioPayload}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
