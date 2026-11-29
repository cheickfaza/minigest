"use client";

import {
  Building2,
  CheckCircle2,
  MapPin,
  Phone,
  Plus,
  Store as StoreIcon,
  User,
} from "lucide-react";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { useCommerce } from "@/components/admin/commerce-context";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoneyCents, parseStoreStocks } from "@/lib/commerce";
import { createStoreAction, toggleStoreActiveAction } from "@/server/commerce/actions";
import type { Product, Sale, Store } from "@/server/db/schema";

export function StoresManager({
  stores,
  products,
  sales,
}: {
  stores: Store[];
  products: Product[];
  sales: Sale[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const { activeStoreId, setActiveStoreId } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [managerName, setManagerName] = useState("");

  const handleCreateStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim() || !city.trim()) return;
    startTransition(async () => {
      const res = await createStoreAction({
        code,
        name,
        city,
        address,
        phone,
        managerName,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(isFr ? `Boutique ${res.data.name} créée !` : `Store ${res.data.name} created!`);
      setShowForm(false);
      setCode("");
      setName("");
      setCity("");
    });
  };

  const handleToggleActive = (store: Store) => {
    startTransition(async () => {
      const res = await toggleStoreActiveAction(store.id, !store.active);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Statut de ${store.name} mis à jour.`
          : `Status of ${store.name} updated.`,
      );
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Gestion Multi-Boutiques & Points de Vente" : "Multi-Store & POS Network Management"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Centralisation des boutiques et entrepôts, suivi du chiffre d'affaires et répartition des stocks par site."
              : "Centralize stores and warehouses, monitor per-site revenue, and manage distributed inventory."}
          </p>
        </div>

        <Button type="button" variant="primary" size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus aria-hidden="true" />
          {isFr ? "Nouvelle Boutique / Point de Vente" : "New Store / POS Location"}
        </Button>
      </div>

      {showForm ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{isFr ? "Ajouter un Point de Vente ou Entrepôt" : "Add Store or Warehouse"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateStore} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Code Boutique *" : "Store Code *"}
                </label>
                <Input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Ex. MRS-03"
                  className="font-mono uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Nom du point de vente *" : "Store Name *"}
                </label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex. Boutique Marseille Vieux-Port"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Ville *" : "City *"}
                </label>
                <Input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Marseille" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Responsable de site" : "Store Manager"}
                </label>
                <Input value={managerName} onChange={(e) => setManagerName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Téléphone" : "Phone"}
                </label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {isFr ? "Adresse" : "Address"}
                </label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="flex items-end gap-2 sm:col-span-3">
                <Button type="submit" variant="primary" disabled={isPending}>
                  {isFr ? "Créer le point de vente" : "Create Store"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  {isFr ? "Annuler" : "Cancel"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Stores Grid */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {stores.map((store) => {
          const isCurrent = activeStoreId === store.id;
          const storeSales = sales.filter((s) => s.storeId === store.id && s.status !== "refunded");
          const storeRevenueCents = storeSales.reduce((sum, s) => sum + s.totalCents, 0);

          let storeUnits = 0;
          let storeStockValueCents = 0;
          for (const p of products) {
            const map = parseStoreStocks(p.storeStocksJson);
            const qty = map[store.id] ?? 0;
            storeUnits += qty;
            storeStockValueCents += qty * p.salePriceCents;
          }

          return (
            <Card
              key={store.id}
              className={`flex flex-col justify-between transition-all ${
                isCurrent ? "border-primary ring-1 ring-primary/40" : ""
              }`}
            >
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="primary" className="font-mono">
                    {store.code}
                  </Badge>
                  <div className="flex items-center gap-1.5">
                    {store.isMain ? <Badge tone="neutral">{isFr ? "Siège" : "HQ"}</Badge> : null}
                    <Badge tone={store.active ? "success" : "danger"}>
                      {store.active ? (isFr ? "Ouvert" : "Active") : isFr ? "Fermé" : "Inactive"}
                    </Badge>
                  </div>
                </div>
                <CardTitle className="mt-2 flex items-center gap-2">
                  <Building2 aria-hidden="true" className="size-4 text-primary" />
                  {store.name}
                </CardTitle>
                <CardDescription>{store.city}</CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  {store.managerName ? (
                    <p className="flex items-center gap-2">
                      <User aria-hidden="true" className="size-3.5 text-primary" />
                      <span>
                        {isFr ? "Responsable :" : "Manager:"} <strong className="text-foreground">{store.managerName}</strong>
                      </span>
                    </p>
                  ) : null}
                  {store.address ? (
                    <p className="flex items-center gap-2">
                      <MapPin aria-hidden="true" className="size-3.5 text-primary" />
                      <span>{store.address}</span>
                    </p>
                  ) : null}
                  {store.phone ? (
                    <p className="flex items-center gap-2">
                      <Phone aria-hidden="true" className="size-3.5 text-primary" />
                      <span>{store.phone}</span>
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-muted p-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">{isFr ? "CA Encaissé" : "POS Revenue"}</p>
                    <p className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                      {formatMoneyCents(storeRevenueCents, locale)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {storeSales.length} {isFr ? "tickets" : "sales"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{isFr ? "Stock Local" : "Store Stock"}</p>
                    <p className="mt-0.5 text-sm font-bold text-primary tabular-nums">
                      {formatMoneyCents(storeStockValueCents, locale)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {storeUnits} {isFr ? "unités" : "units"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={isCurrent ? "primary" : "secondary"}
                    className="flex-1 justify-center"
                    onClick={() => {
                      setActiveStoreId(isCurrent ? "all" : store.id);
                      toast.success(
                        isCurrent
                          ? isFr
                            ? "Vue globale multi-boutiques activée"
                            : "Switched to All Stores view"
                          : isFr
                            ? `Boutique active : ${store.name}`
                            : `Active store: ${store.name}`,
                      );
                    }}
                  >
                    {isCurrent ? (
                      <>
                        <CheckCircle2 aria-hidden="true" className="size-3.5" />
                        {isFr ? "Boutique sélectionnée" : "Active Store"}
                      </>
                    ) : (
                      <>
                        <StoreIcon aria-hidden="true" className="size-3.5" />
                        {isFr ? "Piloter ce site" : "Select Store"}
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => handleToggleActive(store)}
                  >
                    {store.active ? (isFr ? "Suspendre" : "Disable") : isFr ? "Activer" : "Enable"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
