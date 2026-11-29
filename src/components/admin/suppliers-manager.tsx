"use client";

import {
  CheckCircle2,
  Mail,
  MapPin,
  PackagePlus,
  Phone,
  Plus,
  Truck,
  Wallet,
} from "lucide-react";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { useCommerce } from "@/components/admin/commerce-context";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoneyCents, parseJsonArray, type PurchaseLineItem } from "@/lib/commerce";
import {
  createSupplierAction,
  recordSupplierPurchaseAction,
  settleSupplierDebtAction,
} from "@/server/commerce/actions";
import type { Product, Supplier, SupplierPurchase } from "@/server/db/schema";

export function SuppliersManager({
  suppliers,
  purchases,
  products,
}: {
  suppliers: Supplier[];
  purchases: SupplierPurchase[];
  products: Product[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const { activeStoreId, stores } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [showNewPurchase, setShowNewPurchase] = useState(false);
  const [payingSupplierId, setPayingSupplierId] = useState<string | null>(null);
  const [payAmountEuros, setPayAmountEuros] = useState("");

  // New supplier form
  const [supName, setSupName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState("Informatique & POS");
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [notes, setNotes] = useState("");

  // New purchase order form
  const [poSupplierId, setPoSupplierId] = useState(suppliers[0]?.id ?? "");
  const [poProductId, setPoProductId] = useState(products[0]?.id ?? "");
  const [poQty, setPoQty] = useState("15");
  const [poUnitCostEuros, setPoUnitCostEuros] = useState(
    products[0] ? (products[0].costPriceCents / 100).toFixed(2) : "25.00",
  );
  const [poPaidEuros, setPoPaidEuros] = useState("0");
  const [poStatus, setPoStatus] = useState<"received" | "ordered">("received");
  const [poNotes, setPoNotes] = useState("");

  const totalPurchasedCents = suppliers.reduce((s, sup) => s + sup.totalPurchasedCents, 0);
  const totalPaidCents = suppliers.reduce((s, sup) => s + sup.totalPaidCents, 0);
  const totalDebtCents = suppliers.reduce((s, sup) => s + sup.debtCents, 0);

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    startTransition(async () => {
      const res = await createSupplierAction({
        name: supName,
        contactName,
        email,
        phone,
        address,
        category,
        paymentTerms,
        notes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(isFr ? `Fournisseur ${res.data.name} créé !` : `Supplier ${res.data.name} created!`);
      setShowNewSupplier(false);
      setSupName("");
      setContactName("");
      setEmail("");
      setPhone("");
    });
  };

  const handleCreatePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === poProductId);
    if (!poSupplierId || !prod) return;
    const qty = Math.max(1, Number.parseInt(poQty, 10) || 1);
    const unitCostCents = Math.max(0, Math.round((Number.parseFloat(poUnitCostEuros) || 0) * 100));
    const paidCents = Math.max(0, Math.round((Number.parseFloat(poPaidEuros) || 0) * 100));

    startTransition(async () => {
      const res = await recordSupplierPurchaseAction({
        supplierId: poSupplierId,
        storeId: activeStoreId === "all" ? (stores[0]?.id ?? null) : activeStoreId,
        status: poStatus,
        items: [
          {
            productId: prod.id,
            productName: prod.name,
            quantity: qty,
            unitCostCents,
          },
        ],
        paidCents,
        notes: poNotes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Achat ${res.data.reference} enregistré (${poStatus === "received" ? "stock mis à jour automatiquement" : "en commande"}) !`
          : `Purchase ${res.data.reference} recorded!`,
      );
      setShowNewPurchase(false);
      setPoNotes("");
    });
  };

  const handleSettleDebt = (supplier: Supplier) => {
    const amountCents = Math.round((Number.parseFloat(payAmountEuros) || 0) * 100);
    if (amountCents <= 0) {
      toast.error(isFr ? "Montant invalide." : "Invalid amount.");
      return;
    }
    startTransition(async () => {
      const res = await settleSupplierDebtAction(supplier.id, amountCents);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Règlement de ${formatMoneyCents(amountCents, locale)} enregistré pour ${supplier.name}.`
          : `Debt payment of ${formatMoneyCents(amountCents, locale)} recorded for ${supplier.name}.`,
      );
      setPayingSupplierId(null);
      setPayAmountEuros("");
    });
  };

  const supplierMap = new Map(suppliers.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Gestion des Fournisseurs, Achats & Dettes" : "Suppliers, Purchase Orders & Debts"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Fiches fournisseurs, historique des approvisionnements, réceptions en stock et suivi des dettes."
              : "Supplier directory, purchase order history, automatic stock reception, and debt settlement."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowNewSupplier((v) => !v)}>
            <Plus aria-hidden="true" />
            {isFr ? "Nouveau Fournisseur" : "New Supplier"}
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={() => setShowNewPurchase((v) => !v)}>
            <PackagePlus aria-hidden="true" />
            {isFr ? "Enregistrer un Achat / Réception" : "Record Purchase Order"}
          </Button>
        </div>
      </div>

      {/* Financial Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Volume Total des Achats" : "Total Purchases Volume"}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
              {formatMoneyCents(totalPurchasedCents, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Total Réglé aux Fournisseurs" : "Total Paid to Suppliers"}
            </p>
            <p className="mt-1 text-2xl font-bold text-success tabular-nums">
              {formatMoneyCents(totalPaidCents, locale)}
            </p>
          </CardContent>
        </Card>
        <Card className={totalDebtCents > 0 ? "border-warning/50" : ""}>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                {isFr ? "Dettes Fournisseurs Restantes" : "Outstanding Supplier Debt"}
              </p>
              <p className="mt-1 text-2xl font-bold text-warning tabular-nums">
                {formatMoneyCents(totalDebtCents, locale)}
              </p>
            </div>
            <Wallet aria-hidden="true" className="size-7 text-warning" />
          </CardContent>
        </Card>
      </div>

      {/* Create Supplier Form */}
      {showNewSupplier ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{isFr ? "Nouvelle Fiche Fournisseur" : "New Supplier Record"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateSupplier} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Raison sociale *" : "Company Name *"}
                </label>
                <Input required value={supName} onChange={(e) => setSupName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Interlocuteur / Contact" : "Contact Person"}
                </label>
                <Input value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">E-mail</label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Téléphone" : "Phone"}
                </label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Adresse postale" : "Address"}
                </label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Catégorie" : "Category"}
                </label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Conditions de paiement" : "Payment Terms"}
                </label>
                <Input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">Notes</label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="flex items-end gap-2 sm:col-span-2">
                <Button type="submit" variant="primary" disabled={isPending}>
                  {isFr ? "Créer la fiche fournisseur" : "Save Supplier"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowNewSupplier(false)}>
                  {isFr ? "Annuler" : "Cancel"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Record Supplier Purchase Order Form */}
      {showNewPurchase ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>
              {isFr ? "Nouvel Achat / Réception Fournisseur" : "New Supplier Purchase Order"}
            </CardTitle>
            <CardDescription>
              {isFr
                ? "Si le statut est « Réceptionné », le stock du produit est augmenté immédiatement et la dette fournisseur est calculée."
                : "When marked as 'Received', product stock is incremented automatically and remaining balance is added to supplier debt."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreatePurchase} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Fournisseur *" : "Supplier *"}
                </label>
                <select
                  value={poSupplierId}
                  onChange={(e) => setPoSupplierId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Produit approvisionné *" : "Product *"}
                </label>
                <select
                  value={poProductId}
                  onChange={(e) => {
                    setPoProductId(e.target.value);
                    const p = products.find((item) => item.id === e.target.value);
                    if (p) setPoUnitCostEuros((p.costPriceCents / 100).toFixed(2));
                  }}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} (Stock actuel: {p.stockQuantity})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Statut livraison" : "Delivery Status"}
                </label>
                <select
                  value={poStatus}
                  onChange={(e) => setPoStatus(e.target.value as "received" | "ordered")}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  <option value="received">{isFr ? "Réceptionné (+ Stock)" : "Received (+ Stock)"}</option>
                  <option value="ordered">{isFr ? "En commande" : "Ordered"}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Quantité commandée *" : "Quantity *"}
                </label>
                <Input type="number" min="1" required value={poQty} onChange={(e) => setPoQty(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Prix unitaire HT (€) *" : "Unit Cost (€) *"}
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={poUnitCostEuros}
                  onChange={(e) => setPoUnitCostEuros(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Montant payé comptant (€)" : "Amount Paid Now (€)"}
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={poPaidEuros}
                  onChange={(e) => setPoPaidEuros(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Note</label>
                <Input value={poNotes} onChange={(e) => setPoNotes(e.target.value)} />
              </div>
              <div className="flex items-end gap-2 sm:col-span-4">
                <Button type="submit" variant="primary" disabled={isPending}>
                  {isFr ? "Valider l'achat fournisseur" : "Confirm Purchase Order"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowNewPurchase(false)}>
                  {isFr ? "Annuler" : "Cancel"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Suppliers Cards Directory */}
      <div className="grid gap-4 md:grid-cols-2">
        {suppliers.map((sup) => (
          <Card key={sup.id}>
            <CardHeader className="flex-row items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>{sup.name}</CardTitle>
                  <Badge tone="neutral">{sup.category}</Badge>
                </div>
                <CardDescription>
                  {sup.contactName ?? "Contact B2B"} • {sup.paymentTerms}
                </CardDescription>
              </div>
              <Badge tone={sup.debtCents > 0 ? "warning" : "success"}>
                {sup.debtCents > 0
                  ? `${isFr ? "Dette" : "Debt"}: ${formatMoneyCents(sup.debtCents, locale)}`
                  : isFr
                    ? "Solde à jour"
                    : "Settled"}
              </Badge>
            </CardHeader>

            <CardContent className="space-y-3 text-sm">
              <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                {sup.email ? (
                  <span className="flex items-center gap-1.5 truncate">
                    <Mail aria-hidden="true" className="size-3.5 text-primary" />
                    {sup.email}
                  </span>
                ) : null}
                {sup.phone ? (
                  <span className="flex items-center gap-1.5">
                    <Phone aria-hidden="true" className="size-3.5 text-primary" />
                    {sup.phone}
                  </span>
                ) : null}
                {sup.address ? (
                  <span className="flex items-center gap-1.5 truncate sm:col-span-2">
                    <MapPin aria-hidden="true" className="size-3.5 text-primary" />
                    {sup.address}
                  </span>
                ) : null}
              </div>

              {sup.notes ? <p className="rounded-lg bg-surface-muted p-2.5 text-xs text-muted-foreground">{sup.notes}</p> : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                <div className="space-x-3">
                  <span>
                    {isFr ? "Achats cumulés :" : "Purchased:"}{" "}
                    <strong className="text-foreground tabular-nums">
                      {formatMoneyCents(sup.totalPurchasedCents, locale)}
                    </strong>
                  </span>
                  <span>
                    {isFr ? "Réglé :" : "Paid:"}{" "}
                    <strong className="text-success tabular-nums">
                      {formatMoneyCents(sup.totalPaidCents, locale)}
                    </strong>
                  </span>
                </div>

                {sup.debtCents > 0 ? (
                  payingSupplierId === sup.id ? (
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        step="0.01"
                        value={payAmountEuros}
                        onChange={(e) => setPayAmountEuros(e.target.value)}
                        placeholder={String((sup.debtCents / 100).toFixed(2))}
                        className="h-8 w-28 text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        className="h-8 text-xs"
                        disabled={isPending}
                        onClick={() => handleSettleDebt(sup)}
                      >
                        <CheckCircle2 aria-hidden="true" className="size-3.5" />
                        OK
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 text-xs"
                      onClick={() => {
                        setPayingSupplierId(sup.id);
                        setPayAmountEuros((sup.debtCents / 100).toFixed(2));
                      }}
                    >
                      <Wallet aria-hidden="true" className="size-3.5" />
                      {isFr ? "Régler la dette" : "Pay Debt"}
                    </Button>
                  )
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Purchase Orders History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Truck aria-hidden="true" className="size-4 text-primary" />
            {isFr ? "Historique des Commandes & Réceptions Fournisseurs" : "Purchase Orders & Deliveries History"}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">{isFr ? "Référence" : "Reference"}</th>
                  <th className="px-4 py-3">{isFr ? "Fournisseur" : "Supplier"}</th>
                  <th className="px-4 py-3">{isFr ? "Articles" : "Items"}</th>
                  <th className="px-4 py-3">{isFr ? "Statut" : "Status"}</th>
                  <th className="px-4 py-3 text-right">{isFr ? "Montant Total" : "Total"}</th>
                  <th className="px-4 py-3 text-right">{isFr ? "Payé / Reste dû" : "Paid / Due"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {purchases.map((po) => {
                  const items = parseJsonArray<PurchaseLineItem>(po.itemsJson);
                  const due = Math.max(0, po.totalCents - po.paidCents);
                  return (
                    <tr key={po.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-foreground">{po.reference}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(po.createdAt).toLocaleDateString(locale)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        {supplierMap.get(po.supplierId) ?? po.supplierId}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {items.map((i, idx) => (
                          <div key={idx}>
                            {i.quantity}× {i.productName}
                          </div>
                        ))}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={po.status === "received" ? "success" : "warning"}>{po.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {formatMoneyCents(po.totalCents, locale)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">
                        <p className="font-semibold text-success">{formatMoneyCents(po.paidCents, locale)}</p>
                        {due > 0 ? (
                          <p className="text-warning">
                            {isFr ? "Reste" : "Due"}: {formatMoneyCents(due, locale)}
                          </p>
                        ) : null}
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
  );
}
