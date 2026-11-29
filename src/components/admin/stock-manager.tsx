"use client";

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ClipboardCheck,
  CloudOff,
  History,
  PackageCheck,
  Search,
} from "lucide-react";
import { useLocale } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { useCommerce } from "@/components/admin/commerce-context";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoneyCents, parseStoreStocks } from "@/lib/commerce";
import { recordStockMovementAction } from "@/server/commerce/actions";
import type { Product, StockMovement } from "@/server/db/schema";

type EnhancedMovement = StockMovement & { productName?: string; productSku?: string };

export function StockManager({
  products,
  movements,
}: {
  products: Product[];
  movements: EnhancedMovement[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const { stores, activeStoreId, activeStore, isOffline, enqueueOfflineOp } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const [filterAlertOnly, setFilterAlertOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? "");
  const [moveType, setMoveType] = useState<"in" | "out" | "adjustment" | "transfer">("in");
  const [quantity, setQuantity] = useState("10");
  const [sourceStoreId, setSourceStoreId] = useState(stores[0]?.id ?? "");
  const [targetStoreId, setTargetStoreId] = useState(stores[1]?.id ?? stores[0]?.id ?? "");
  const [reference, setReference] = useState("BON-2026-01");
  const [reason, setReason] = useState("");

  const getStoreStock = (p: Product) => {
    if (activeStoreId === "all") return p.stockQuantity;
    const map = parseStoreStocks(p.storeStocksJson);
    return map[activeStoreId] ?? p.stockQuantity;
  };

  const lowStockList = useMemo(
    () => products.filter((p) => getStoreStock(p) <= p.minStockThreshold),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products, activeStoreId],
  );

  const totalCostValuationCents = useMemo(
    () => products.reduce((sum, p) => sum + getStoreStock(p) * p.costPriceCents, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products, activeStoreId],
  );

  const totalRetailValuationCents = useMemo(
    () => products.reduce((sum, p) => sum + getStoreStock(p) * p.salePriceCents, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products, activeStoreId],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const st = getStoreStock(p);
      if (filterAlertOnly && st > p.minStockThreshold) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, searchQuery, filterAlertOnly, activeStoreId]);

  const handleRecordMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number.parseInt(quantity, 10);
    if (!selectedProductId || Number.isNaN(qty) || qty < 0) {
      toast.error(isFr ? "Veuillez saisir une quantité valide." : "Please enter a valid quantity.");
      return;
    }

    const prod = products.find((p) => p.id === selectedProductId);
    const effectiveStoreId =
      moveType === "transfer"
        ? sourceStoreId
        : activeStoreId === "all"
          ? (stores[0]?.id ?? null)
          : activeStoreId;

    const payload = {
      productId: selectedProductId,
      storeId: effectiveStoreId,
      targetStoreId: moveType === "transfer" ? targetStoreId : null,
      type: moveType,
      quantity: qty,
      reference: reference.trim() || undefined,
      reason:
        reason.trim() ||
        (moveType === "in"
          ? "Entrée de stock manuelle"
          : moveType === "out"
            ? "Sortie de stock"
            : moveType === "adjustment"
              ? "Comptage d'inventaire physique"
              : "Transfert inter-boutiques"),
    };

    if (isOffline && moveType !== "transfer") {
      enqueueOfflineOp("stock_movement", `Stock ${moveType.toUpperCase()} — ${prod?.sku ?? ""} (${qty})`, payload);
      toast.success(
        isFr
          ? "Mouvement de stock enregistré hors-ligne (synchronisation différée)."
          : "Stock movement queued in Offline Mode.",
      );
      setReason("");
      return;
    }

    startTransition(async () => {
      const res = await recordStockMovementAction(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Mouvement validé ! Nouveau stock global : ${res.data.newStock}`
          : `Stock updated! New total stock: ${res.data.newStock}`,
      );
      setReason("");
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {isFr ? "Gestion de Stock Avancée & Inventaire" : "Advanced Stock & Inventory Management"}
            </h1>
            {activeStore ? <Badge tone="primary">{activeStore.code}</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Entrées, sorties, seuils d'alerte, comptage d'inventaire, transferts inter-boutiques et historique complet."
              : "Stock entries, exits, alert thresholds, physical inventory counts, store transfers, and full audit history."}
          </p>
        </div>
      </div>

      {/* Stock Valuation & Alert KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Valeur Stock (Coût d'achat)" : "Stock Cost Valuation"}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
              {formatMoneyCents(totalCostValuationCents, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Valeur Stock (Prix de vente TTC)" : "Stock Retail Valuation"}
            </p>
            <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
              {formatMoneyCents(totalRetailValuationCents, locale)}
            </p>
          </CardContent>
        </Card>
        <Card className={lowStockList.length > 0 ? "border-danger/40" : ""}>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                {isFr ? "Articles sous seuil d'alerte" : "Below Alert Threshold"}
              </p>
              <p className="mt-1 text-2xl font-bold text-danger tabular-nums">{lowStockList.length}</p>
            </div>
            <AlertTriangle aria-hidden="true" className="size-7 text-danger" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Mouvements tracés" : "Tracked Movements"}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">{movements.length}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left 5 columns: Record Stock Operation / Inventory Count / Transfer */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PackageCheck aria-hidden="true" className="size-4 text-primary" />
              {isFr ? "Enregistrer un Mouvement / Inventaire" : "Record Stock Movement / Inventory"}
            </CardTitle>
            <CardDescription>
              {isFr
                ? "Choisissez le type d'opération : entrée, sortie, ajustement d'inventaire ou transfert inter-boutiques."
                : "Select operation type: entry, exit, physical inventory adjustment, or inter-store transfer."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRecordMovement} className="space-y-4">
              {/* Operation Type selector */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: "in", label: isFr ? "Entrée (+)" : "Entry (+)", icon: ArrowDownLeft },
                    { id: "out", label: isFr ? "Sortie (-)" : "Exit (-)", icon: ArrowUpRight },
                    { id: "adjustment", label: isFr ? "Inventaire (=)" : "Inventory (=)", icon: ClipboardCheck },
                    { id: "transfer", label: isFr ? "Transfert" : "Transfer", icon: ArrowLeftRight },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMoveType(id)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-2 text-xs font-semibold transition-all ${
                      moveType === id
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    {label}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Produit concerné *" : "Product *"}
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} (Stock: {p.stockQuantity})
                    </option>
                  ))}
                </select>
              </div>

              {moveType === "transfer" ? (
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-muted/50 p-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      {isFr ? "Boutique source" : "Source Store"}
                    </label>
                    <select
                      value={sourceStoreId}
                      onChange={(e) => setSourceStoreId(e.target.value)}
                      className="h-9 w-full rounded-md border border-border bg-surface px-2 text-xs text-foreground"
                    >
                      {stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      {isFr ? "Boutique destination" : "Destination Store"}
                    </label>
                    <select
                      value={targetStoreId}
                      onChange={(e) => setTargetStoreId(e.target.value)}
                      className="h-9 w-full rounded-md border border-border bg-surface px-2 text-xs text-foreground"
                    >
                      {stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {moveType === "adjustment"
                      ? isFr
                        ? "Nouveau stock réel constaté *"
                        : "New Physical Count *"
                      : isFr
                        ? "Quantité *"
                        : "Quantity *"}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "Référence / Bon" : "Reference / Document"}
                  </label>
                  <Input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Ex. INV-2026-11"
                    className="font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Motif / Observation" : "Reason / Note"}
                </label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    isFr
                      ? "Ex. Réception palette, casse, ajustement inventaire mensuel…"
                      : "e.g. Delivery received, damage, monthly inventory count…"
                  }
                />
              </div>

              <Button type="submit" variant="primary" className="w-full justify-center" disabled={isPending}>
                {isOffline && moveType !== "transfer" ? (
                  <>
                    <CloudOff aria-hidden="true" />
                    {isFr ? "Enregistrer en file Hors-Ligne" : "Save to Offline Queue"}
                  </>
                ) : (
                  <>
                    <PackageCheck aria-hidden="true" />
                    {isFr ? "Valider le mouvement de stock" : "Confirm Stock Movement"}
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right 7 columns: Current Inventory & Thresholds Table */}
        <Card className="xl:col-span-7">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{isFr ? "État des Stocks & Seuils d'Alerte" : "Current Stock & Alert Thresholds"}</CardTitle>
              <CardDescription>
                {isFr
                  ? "Cliquez sur une ligne pour pré-remplir un mouvement ou un comptage d'inventaire."
                  : "Click any row to pre-fill a stock movement or inventory count."}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={filterAlertOnly ? "danger" : "secondary"}
                onClick={() => setFilterAlertOnly((v) => !v)}
              >
                <AlertTriangle aria-hidden="true" className="size-3.5" />
                {isFr ? `Seuils d'alerte (${lowStockList.length})` : `Alerts Only (${lowStockList.length})`}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFr ? "Filtrer par produit, SKU ou code-barres…" : "Filter by product, SKU, or barcode…"}
                className="ps-9"
              />
            </div>

            <div className="max-h-96 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 border-b border-border bg-surface-muted text-xs font-semibold text-muted-foreground uppercase">
                  <tr>
                    <th className="px-3.5 py-2.5">{isFr ? "Référence" : "Product"}</th>
                    <th className="px-3.5 py-2.5 text-center">{isFr ? "Stock Actuel" : "In Stock"}</th>
                    <th className="px-3.5 py-2.5 text-center">{isFr ? "Seuil Alerte" : "Alert Min"}</th>
                    <th className="px-3.5 py-2.5 text-right">{isFr ? "Valorisation" : "Value"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredProducts.map((p) => {
                    const st = getStoreStock(p);
                    const isLow = st <= p.minStockThreshold;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedProductId(p.id)}
                        className={`cursor-pointer hover:bg-surface-muted/60 ${
                          selectedProductId === p.id ? "bg-primary-soft/30" : ""
                        }`}
                      >
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-foreground">{p.name}</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {p.sku} • EAN {p.barcode}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <Badge tone={st === 0 ? "danger" : isLow ? "warning" : "success"}>
                            {st} {p.unit}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-2.5 text-center font-mono text-xs text-muted-foreground">
                          {p.minStockThreshold} {p.unit}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                          {formatMoneyCents(st * p.costPriceCents, locale)}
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

      {/* Historical Stock Movements Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History aria-hidden="true" className="size-4 text-primary" />
            {isFr ? "Historique Complet des Mouvements de Stock" : "Complete Stock Movements History"}
          </CardTitle>
          <CardDescription>
            {isFr
              ? "Traçabilité horodatée de chaque entrée, sortie, vente POS, retour client et inventaire."
              : "Timestamped audit trail of every stock entry, exit, POS sale, customer return, and inventory count."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">{isFr ? "Date & Heure" : "Date & Time"}</th>
                  <th className="px-4 py-3">{isFr ? "Type" : "Type"}</th>
                  <th className="px-4 py-3">{isFr ? "Produit" : "Product"}</th>
                  <th className="px-4 py-3 text-center">{isFr ? "Variation" : "Delta"}</th>
                  <th className="px-4 py-3 text-center">{isFr ? "Avant → Après" : "Before → After"}</th>
                  <th className="px-4 py-3">{isFr ? "Réf & Motif" : "Reference & Reason"}</th>
                  <th className="px-4 py-3">{isFr ? "Opérateur" : "Operator"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                      {new Date(m.createdAt).toLocaleString(locale)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          m.type === "in" || m.type === "return"
                            ? "success"
                            : m.type === "out" || m.type === "sale"
                              ? "warning"
                              : "primary"
                        }
                      >
                        {m.type.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{m.productName ?? m.productId}</p>
                      <p className="font-mono text-xs text-muted-foreground">{m.productSku}</p>
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold tabular-nums">
                      <span className={m.quantityDelta >= 0 ? "text-success" : "text-danger"}>
                        {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs text-muted-foreground tabular-nums">
                      {m.previousStock} → <strong className="text-foreground">{m.newStock}</strong>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-foreground">{m.reason}</p>
                      {m.reference ? <p className="font-mono text-[11px] text-primary">{m.reference}</p> : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{m.operatorEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
