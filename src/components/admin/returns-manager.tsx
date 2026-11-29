"use client";

import { CheckCircle2, Download, PackageCheck, RotateCcw } from "lucide-react";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { useCommerce } from "@/components/admin/commerce-context";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QrCodeSvg } from "@/components/ui/qr-barcode";
import { buildDocumentQrUrl, buildReturnQrUrl, formatMoneyCents, parseJsonArray, type ReturnLineItem } from "@/lib/commerce";
import { downloadQrProductsPdf } from "@/lib/pdf-export";
import { processProductReturnAction } from "@/server/commerce/actions";
import type { Product, ProductReturn, Sale } from "@/server/db/schema";

export function ReturnsManager({
  returnsList,
  sales,
  products,
}: {
  returnsList: ProductReturn[];
  sales: Sale[];
  products: Product[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const { activeStoreId, stores } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const [selectedSaleId, setSelectedSaleId] = useState(sales[0]?.id ?? "");
  const [receiptNumber, setReceiptNumber] = useState(sales[0]?.receiptNumber ?? "POS-2026-1001");
  const [customerName, setCustomerName] = useState(sales[0]?.customerName ?? "Client Comptoir");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("Article non conforme ou commandé en double");
  const [refundMethod, setRefundMethod] = useState<"card" | "cash" | "store_credit">("card");
  const [restockItems, setRestockItems] = useState(true);

  const selectedProduct = products.find((p) => p.id === productId);
  const refundTotalCents = (selectedProduct?.salePriceCents ?? 0) * Math.max(1, Number.parseInt(quantity, 10) || 1);

  const totalRefundedCents = returnsList.reduce((sum, r) => sum + r.refundAmountCents, 0);

  const handleSelectSale = (saleId: string) => {
    setSelectedSaleId(saleId);
    const found = sales.find((s) => s.id === saleId);
    if (found) {
      setReceiptNumber(found.receiptNumber);
      setCustomerName(found.customerName ?? "Client Comptoir");
    }
  };

  const handleSubmitReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !receiptNumber.trim() || !reason.trim()) return;
    const qty = Math.max(1, Number.parseInt(quantity, 10) || 1);

    startTransition(async () => {
      const res = await processProductReturnAction({
        saleId: selectedSaleId || null,
        receiptNumber,
        storeId: activeStoreId === "all" ? (stores[0]?.id ?? null) : activeStoreId,
        customerName,
        reason,
        refundMethod,
        restockItems,
        items: [
          {
            productId: selectedProduct.id,
            name: selectedProduct.name,
            quantity: qty,
            refundUnitCents: selectedProduct.salePriceCents,
          },
        ],
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(
        isFr
          ? `Retour ${res.data.returnNumber} validé (${restockItems ? "stock réintégré automatiquement" : "sans remise en stock"}) !`
          : `Return ${res.data.returnNumber} processed!`,
      );
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {isFr ? "Gestion des Retours, Avoirs & Remboursements" : "Product Returns, Credits & Refunds"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isFr
            ? "Traitement des retours clients, remboursement par carte/espèces/avoir et réintégration automatique en stock."
            : "Process customer returns, issue cash/card/store credit refunds, and automatically restock returned goods."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Retours Traités" : "Processed Returns"}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">{returnsList.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Total Remboursé / Avoirs" : "Total Refunded Volume"}
            </p>
            <p className="mt-1 text-2xl font-bold text-warning tabular-nums">
              {formatMoneyCents(totalRefundedCents, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Articles Remis en Stock" : "Restocked Returns"}
            </p>
            <p className="mt-1 text-2xl font-bold text-success tabular-nums">
              {returnsList.filter((r) => r.restockItems).length} / {returnsList.length}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Form to process a return */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RotateCcw aria-hidden="true" className="size-4 text-primary" />
              {isFr ? "Enregistrer un Retour & Remboursement" : "Process Return & Refund"}
            </CardTitle>
            <CardDescription>
              {isFr
                ? "Rattachez le retour à un ticket POS existant et choisissez si l'article est remis en rayon."
                : "Link the return to a POS receipt and decide whether items should return to inventory."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitReturn} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Sélectionner un ticket de caisse récent" : "Select Recent POS Receipt"}
                </label>
                <select
                  value={selectedSaleId}
                  onChange={(e) => handleSelectSale(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {sales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.receiptNumber} — {s.customerName} ({formatMoneyCents(s.totalCents, locale)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "N° Ticket *" : "Receipt # *"}
                  </label>
                  <Input
                    required
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "Nom du client" : "Customer Name"}
                  </label>
                  <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Article retourné *" : "Returned Product *"}
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({formatMoneyCents(p.salePriceCents, locale)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "Quantité retournée *" : "Returned Qty *"}
                  </label>
                  <Input type="number" min="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "Mode de remboursement" : "Refund Method"}
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value as "card" | "cash" | "store_credit")}
                    className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                  >
                    <option value="card">{isFr ? "Carte bancaire" : "Card Refund"}</option>
                    <option value="cash">{isFr ? "Espèces caisse" : "Cash Refund"}</option>
                    <option value="store_credit">{isFr ? "Avoir client" : "Store Credit"}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Motif du retour *" : "Return Reason *"}
                </label>
                <Input required value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-muted/50 p-3 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={restockItems}
                  onChange={(e) => setRestockItems(e.target.checked)}
                  className="size-4 accent-primary"
                />
                <span>
                  {isFr
                    ? "Réintégrer automatiquement la marchandise dans le stock disponible"
                    : "Automatically restock returned items into available inventory"}
                </span>
              </label>

              <div className="flex items-center justify-between rounded-lg bg-surface-muted px-3.5 py-2.5 text-sm font-bold">
                <span>{isFr ? "Montant à rembourser :" : "Refund Amount:"}</span>
                <span className="text-primary tabular-nums">{formatMoneyCents(refundTotalCents, locale)}</span>
              </div>

              <Button type="submit" variant="primary" className="w-full justify-center" disabled={isPending}>
                <CheckCircle2 aria-hidden="true" />
                {isFr ? "Valider le retour & Générer l'avoir" : "Confirm Return & Issue Refund"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Returns History */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle>{isFr ? "Registre des Retours & Avoirs" : "Returns & Refunds Registry"}</CardTitle>
            <CardDescription>
              {isFr
                ? "Historique vérifiable avec QR Code d'avoir et statut de remise en stock."
                : "Verifiable return history with credit QR Code and restock status."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {returnsList.map((ret) => {
              const items = parseJsonArray<ReturnLineItem>(ret.itemsJson);
              return (
                <div
                  key={ret.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-foreground">{ret.returnNumber}</span>
                      <Badge tone="neutral">{ret.receiptNumber}</Badge>
                      <Badge tone="warning">{ret.refundMethod.toUpperCase()}</Badge>
                      {ret.restockItems ? (
                        <Badge tone="success">
                          <PackageCheck aria-hidden="true" className="size-3" />
                          {isFr ? "Remis en stock" : "Restocked"}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-sm font-medium text-foreground">
                      {items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {ret.customerName} • {ret.reason}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(ret.createdAt).toLocaleString(locale)} • {ret.processedBy}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">{isFr ? "Remboursé" : "Refunded"}</p>
                      <p className="text-base font-bold text-foreground tabular-nums">
                        {formatMoneyCents(ret.refundAmountCents, locale)}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const liveUrl = buildReturnQrUrl(ret, items, locale);
                          downloadQrProductsPdf({
                            filename: `avoir-qr-${ret.returnNumber}.pdf`,
                            title: `AVOIR / RETOUR - ${ret.returnNumber}`,
                            subtitle: `Ticket source: ${ret.receiptNumber} | Motif: ${ret.reason}`,
                            reference: ret.returnNumber,
                            totalFormatted: formatMoneyCents(ret.refundAmountCents, locale),
                            mainQrUrl: liveUrl,
                            products: items.map((item, idx) => ({
                              sku: `RET-${idx + 1}`,
                              name: item.name,
                              barcode: ret.returnNumber,
                              quantity: item.quantity,
                              priceFormatted: formatMoneyCents(item.refundUnitCents * item.quantity, locale),
                              qrUrl: buildDocumentQrUrl(
                                "RETURN",
                                ret.returnNumber,
                                (item.refundUnitCents / 100).toFixed(2),
                                item.name,
                                locale,
                              ),
                            })),
                          });
                        }}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        <Download aria-hidden="true" className="size-3" />
                        PDF QR
                      </button>
                    </div>
                    <QrCodeSvg
                      value={buildReturnQrUrl(ret, items, locale)}
                      size={64}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
