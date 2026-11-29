"use client";

import {
  CheckSquare,
  Download,
  ExternalLink,
  FileText,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  Square,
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
import {
  buildDocumentQrUrl,
  buildProductQrUrl,
  formatMoneyCents,
  generateEan13,
  parseStoreStocks,
} from "@/lib/commerce";
import { downloadQrProductsPdf, type PdfQrProductCard } from "@/lib/pdf-export";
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
  const [showCreateForm, setShowCreateForm] = useState(products.length === 0);
  const [selectedForLabel, setSelectedForLabel] = useState<Product | null>(products[0] ?? null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  // Custom QR Studio state (Products, Invoices, Receipts, References)
  const [qrType, setQrType] = useState<"product" | "invoice" | "receipt" | "reference">("product");
  const [customQrRef, setCustomQrRef] = useState("");
  const [customQrAmount, setCustomQrAmount] = useState("");
  const [customQrNote, setCustomQrNote] = useState("");

  // New product form fields
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState(() => generateEan13());
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Général");
  const [costEuros, setCostEuros] = useState("");
  const [saleEuros, setSaleEuros] = useState("");
  const [stockQty, setStockQty] = useState("10");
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

  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleSelectAllFiltered = () => {
    if (selectedProductIds.length === filtered.length) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(filtered.map((p) => p.id));
    }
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
      setCostEuros("");
      setSaleEuros("");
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
      if (selectedForLabel?.id === prod.id) {
        setSelectedForLabel(null);
      }
      setSelectedProductIds((prev) => prev.filter((id) => id !== prod.id));
      toast.success(isFr ? `Produit ${prod.sku} supprimé.` : `Product ${prod.sku} deleted.`);
    });
  };

  // Live Scannable Vercel URL for the active QR code
  const activeLiveQrUrl = useMemo(() => {
    if (qrType === "product" && selectedForLabel) {
      return buildProductQrUrl(selectedForLabel, locale);
    }
    return buildDocumentQrUrl(
      qrType.toUpperCase(),
      customQrRef.trim() || "REF-001",
      customQrAmount.trim() || "0.00",
      customQrNote.trim() || (selectedForLabel?.name ?? "Document MiniGest"),
      locale,
    );
  }, [qrType, selectedForLabel, customQrRef, customQrAmount, customQrNote, locale]);

  // Export PDF strictly for the active QR Code & its concerned product(s)
  const handleDownloadActiveQrPdf = () => {
    if (qrType === "product") {
      const targetProducts =
        selectedProductIds.length > 0
          ? products.filter((p) => selectedProductIds.includes(p.id))
          : selectedForLabel
            ? [selectedForLabel]
            : [];

      if (targetProducts.length === 0) {
        toast.error(
          isFr
            ? "Sélectionnez ou créez au moins un produit pour générer le PDF QR."
            : "Select or create at least one product to generate the QR PDF.",
        );
        return;
      }

      const cards: PdfQrProductCard[] = targetProducts.map((p) => ({
        sku: p.sku,
        name: p.name,
        barcode: p.barcode,
        category: p.category,
        priceFormatted: formatMoneyCents(p.salePriceCents, locale),
        qrUrl: buildProductQrUrl(p, locale),
      }));

      downloadQrProductsPdf({
        filename:
          targetProducts.length === 1
            ? `qr-produit-${targetProducts[0]!.sku}.pdf`
            : `qr-produits-selection-${targetProducts.length}.pdf`,
        title:
          targetProducts.length === 1
            ? `FICHE QR PRODUIT - ${targetProducts[0]!.name}`
            : `CATALOGUE QR CODES PRODUITS (${targetProducts.length} REFERENCES)`,
        subtitle: isFr
          ? "QR Codes vivants scannables par tout smartphone - Uniquement les produits concernes"
          : "Live scannable QR Codes - Strictly the concerned products",
        reference: targetProducts.length === 1 ? targetProducts[0]!.sku : `${targetProducts.length} PRODUITS`,
        products: cards,
      });

      toast.success(
        isFr
          ? `PDF généré avec uniquement le(s) QR Code(s) et ${targetProducts.length} produit(s) concerné(s) !`
          : `PDF downloaded with QR Code(s) and ${targetProducts.length} product(s)!`,
      );
      return;
    }

    // Custom Invoice / Receipt / Reference PDF with concerned products
    const concernedProducts =
      selectedProductIds.length > 0
        ? products.filter((p) => selectedProductIds.includes(p.id))
        : selectedForLabel
          ? [selectedForLabel]
          : [];

    const cards: PdfQrProductCard[] =
      concernedProducts.length > 0
        ? concernedProducts.map((p) => ({
            sku: p.sku,
            name: p.name,
            barcode: p.barcode,
            category: p.category,
            priceFormatted: formatMoneyCents(p.salePriceCents, locale),
            qrUrl: buildProductQrUrl(p, locale),
          }))
        : [
            {
              sku: customQrRef.trim() || "REF-001",
              name: customQrNote.trim() || "Document certifié MiniGest",
              barcode: customQrRef.trim() || "REF-001",
              priceFormatted: `${customQrAmount.trim() || "0.00"} EUR`,
              qrUrl: activeLiveQrUrl,
            },
          ];

    downloadQrProductsPdf({
      filename: `qr-${qrType}-${customQrRef.trim() || "document"}.pdf`,
      title: `${qrType.toUpperCase()} QR CERTIFIE - ${customQrRef.trim() || "REF-001"}`,
      subtitle: customQrNote.trim() || "QR Code vivant & produits concernes",
      reference: customQrRef.trim() || "REF-001",
      totalFormatted: customQrAmount.trim() ? `${customQrAmount.trim()} EUR` : undefined,
      mainQrUrl: activeLiveQrUrl,
      products: cards,
    });
    toast.success(isFr ? "PDF QR Code & produits concernés téléchargé !" : "QR Code & products PDF downloaded!");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Catalogue Produits, Codes-Barres & QR Codes Vivants" : "Product Catalog, Barcodes & Live QR Codes"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Chaque QR Code pointe vers un lien vivant scannable par n'importe quel téléphone et s'exporte en PDF dédié."
              : "Every QR Code encodes a live URL scannable by any smartphone and exports to a dedicated PDF."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedProductIds.length > 0 ? (
            <Button type="button" variant="secondary" size="sm" onClick={handleDownloadActiveQrPdf}>
              <Download aria-hidden="true" className="size-4 text-primary" />
              {isFr
                ? `Exporter PDF Sélection (${selectedProductIds.length} produit(s))`
                : `Export Selected PDF (${selectedProductIds.length})`}
            </Button>
          ) : null}
          <Button type="button" variant="primary" size="sm" onClick={() => setShowCreateForm((v) => !v)}>
            <Plus aria-hidden="true" />
            {isFr ? "Ajouter un Produit" : "Add Product"}
          </Button>
        </div>
      </div>

      {/* Create Product Card */}
      {showCreateForm ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{isFr ? "Créer votre produit" : "Create Product"}</CardTitle>
            <CardDescription>
              {isFr
                ? "Un code-barres EAN-13 et un QR Code vivant (scannable par tout smartphone) seront associés automatiquement."
                : "An EAN-13 barcode and a live QR Code (scannable by any smartphone) will be generated automatically."}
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
                  placeholder="Ex. PROD-001"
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
                    {isFr ? "Nouveau code" : "Generate"}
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
                  {isFr ? "Nom du produit *" : "Product Name *"}
                </label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isFr ? "Saisissez le nom exact de votre article" : "Enter your product name"}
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
                  {isFr ? "Prix d'achat (€) *" : "Cost Price (€) *"}
                </label>
                <Input
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={costEuros}
                  onChange={(e) => setCostEuros(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Prix de vente TTC (€) *" : "Sale Price (€) *"}
                </label>
                <Input
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={saleEuros}
                  onChange={(e) => setSaleEuros(e.target.value)}
                />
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
                  {isFr ? "Enregistrer le produit" : "Save Product"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowCreateForm(false)}>
                  {isFr ? "Fermer" : "Close"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left 7 columns: Search + Products Table with Selection for PDF Export */}
        <div className="space-y-4 xl:col-span-7">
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
            {categories.length > 2 ? (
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
                    {cat === "all" ? (isFr ? "Tous" : "All") : cat}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between py-3">
              <p className="text-xs font-medium text-muted-foreground">
                {isFr
                  ? "Cochez les produits que vous souhaitez inclure dans votre PDF de QR Codes."
                  : "Tick the products you want to include in your QR Code PDF."}
              </p>
              {filtered.length > 0 ? (
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  {selectedProductIds.length === filtered.length ? (
                    <>
                      <CheckSquare aria-hidden="true" className="size-3.5" />
                      {isFr ? "Tout désélectionner" : "Unselect All"}
                    </>
                  ) : (
                    <>
                      <Square aria-hidden="true" className="size-3.5" />
                      {isFr ? "Tout sélectionner pour PDF" : "Select All for PDF"}
                    </>
                  )}
                </button>
              ) : null}
            </CardHeader>
            <CardContent className="p-0">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                  <QrCode aria-hidden="true" className="size-10 text-muted-foreground/50" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {isFr ? "Votre catalogue est prêt à recevoir vos produits" : "Your catalog is empty"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {isFr
                        ? "Ajoutez votre premier article ci-dessus pour générer son code-barres et son QR Code vivant."
                        : "Add your first product above to generate its barcode and live QR Code."}
                    </p>
                  </div>
                  {!showCreateForm ? (
                    <Button type="button" size="sm" variant="primary" onClick={() => setShowCreateForm(true)}>
                      <Plus aria-hidden="true" />
                      {isFr ? "Créer mon premier produit" : "Create First Product"}
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                      <tr>
                        <th className="w-10 px-3 py-3 text-center">PDF</th>
                        <th className="px-3 py-3">{isFr ? "Produit & SKU" : "Product & SKU"}</th>
                        <th className="px-3 py-3 text-right">{isFr ? "Prix TTC" : "Price"}</th>
                        <th className="px-3 py-3 text-center">
                          {activeStore ? `Stock (${activeStore.code})` : "Stock"}
                        </th>
                        <th className="px-3 py-3 text-right">{isFr ? "Actions" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filtered.map((prod) => {
                        const stock = getStoreStock(prod);
                        const isLow = stock <= prod.minStockThreshold;
                        const isSelected = selectedForLabel?.id === prod.id;
                        const isChecked = selectedProductIds.includes(prod.id);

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
                            <td
                              className="px-3 py-3 text-center"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSelectProduct(prod.id);
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                aria-label={`Select ${prod.name} for PDF`}
                                className="size-4 cursor-pointer accent-primary"
                              />
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-primary">{prod.sku}</span>
                                <Badge tone="neutral">{prod.category}</Badge>
                              </div>
                              <p className="mt-0.5 font-medium text-foreground">{prod.name}</p>
                              <p className="font-mono text-[11px] text-muted-foreground">EAN {prod.barcode}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-bold text-foreground tabular-nums">
                              {formatMoneyCents(prod.salePriceCents, locale)}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <Badge tone={stock === 0 ? "danger" : isLow ? "warning" : "success"}>
                                {stock} {prod.unit}
                              </Badge>
                            </td>
                            <td className="px-3 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title={isFr ? "Exporter PDF QR de ce produit" : "Export QR PDF for this product"}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const url = buildProductQrUrl(prod, locale);
                                    downloadQrProductsPdf({
                                      filename: `qr-produit-${prod.sku}.pdf`,
                                      title: `FICHE QR PRODUIT - ${prod.name}`,
                                      subtitle: `SKU: ${prod.sku} | EAN: ${prod.barcode}`,
                                      reference: prod.sku,
                                      products: [
                                        {
                                          sku: prod.sku,
                                          name: prod.name,
                                          barcode: prod.barcode,
                                          category: prod.category,
                                          priceFormatted: formatMoneyCents(prod.salePriceCents, locale),
                                          qrUrl: url,
                                        },
                                      ],
                                    });
                                    toast.success(
                                      isFr
                                        ? `PDF QR Code généré pour ${prod.name} !`
                                        : `QR PDF generated for ${prod.name}!`,
                                    );
                                  }}
                                >
                                  <FileText aria-hidden="true" className="size-4 text-primary" />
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
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right 5 columns: Live QR Code & PDF Generator Studio */}
        <div className="space-y-4 xl:col-span-5">
          <Card className="border-primary/40 shadow-sm">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="primary">
                  <Sparkles aria-hidden="true" className="size-3" />
                  {isFr ? "QR Code Vivant & Export PDF" : "Live QR & PDF Export"}
                </Badge>
                <Button type="button" variant="primary" size="sm" onClick={handleDownloadActiveQrPdf}>
                  <Download aria-hidden="true" className="size-3.5" />
                  {isFr
                    ? selectedProductIds.length > 0
                      ? `Télécharger PDF (${selectedProductIds.length} produits)`
                      : "Télécharger PDF (QR & Produit)"
                    : "Download PDF (QR & Product)"}
                </Button>
              </div>
              <CardTitle className="mt-1">
                {isFr ? "Studio QR Code Vivant (Scannable Mobile)" : "Live Scannable QR Code Studio"}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? "Scannez ce QR Code avec l'appareil photo de n'importe quel autre téléphone : il ouvre directement la fiche certifiée sur Vercel."
                  : "Scan this QR Code with any smartphone camera: it opens the live verified product or receipt page on Vercel."}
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
                      placeholder="Ex. FAC-2026-001"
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
                        placeholder="0.00"
                        className="text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-foreground">
                        {isFr ? "Produits / Client" : "Products / Client"}
                      </label>
                      <Input
                        value={customQrNote}
                        onChange={(e) => setCustomQrNote(e.target.value)}
                        placeholder={isFr ? "Détail ou nom du client" : "Client or product note"}
                        className="text-xs"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Live Scannable Card Preview */}
              <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-indigo-500/40 bg-white p-6 text-center text-slate-950 shadow-xs">
                <span className="rounded-full bg-indigo-50 px-3 py-0.5 text-[10px] font-bold tracking-widest text-indigo-700 uppercase">
                  MINIGEST • QR CODE VIVANT ({qrType.toUpperCase()})
                </span>
                <h3 className="mt-2 line-clamp-2 text-base font-bold text-slate-900">
                  {qrType === "product"
                    ? (selectedForLabel?.name ??
                      (isFr ? "Créez ou cliquez sur un produit" : "Create or click a product"))
                    : `${customQrRef || "REF-001"}${customQrNote ? ` — ${customQrNote}` : ""}`}
                </h3>

                {qrType === "product" && selectedForLabel ? (
                  <p className="mt-1 text-xl font-extrabold text-indigo-700 tabular-nums">
                    {formatMoneyCents(selectedForLabel.salePriceCents, locale)}
                  </p>
                ) : customQrAmount ? (
                  <p className="mt-1 text-xl font-extrabold text-indigo-700 tabular-nums">{customQrAmount} €</p>
                ) : null}

                <div className="my-4 flex items-center justify-center">
                  <QrCodeSvg value={activeLiveQrUrl} size={172} />
                </div>

                <BarcodeSvg
                  value={qrType === "product" ? (selectedForLabel?.barcode ?? "3760120000000") : (customQrRef || "REF-001")}
                  height={36}
                  className="border-none shadow-none"
                />

                <a
                  href={activeLiveQrUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex max-w-full items-center gap-1.5 truncate rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 hover:underline"
                >
                  <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{activeLiveQrUrl}</span>
                </a>
              </div>

              <Button
                type="button"
                variant="primary"
                className="w-full justify-center"
                onClick={handleDownloadActiveQrPdf}
              >
                <Download aria-hidden="true" />
                {isFr
                  ? "Générer le PDF (Uniquement QR Code & Produits concernés)"
                  : "Generate PDF (Strictly QR Code & Concerned Products)"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
