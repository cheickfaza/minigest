import {
  ArrowRight,
  Barcode,
  Building2,
  DatabaseBackup,
  PackageCheck,
  QrCode,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Truck,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { LeadForm } from "@/components/public/lead-form";
import { StorefrontVerifier } from "@/components/public/storefront-verifier";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("public.hero");
  const isFr = locale === "fr";

  const repo = await commerceRepository();
  const [products, stores] = await Promise.all([repo.listProducts(), repo.listStores()]);

  const storeCapabilities = [
    {
      href: "/admin/pos",
      icon: ShoppingCart,
      title: isFr ? "Caisse POS & Reçus QR" : "POS Terminal & QR Receipts",
      desc: isFr
        ? "Encaissement ultra-rapide, scan code-barres et génération PDF du reçu QR."
        : "Fast checkout, barcode scanning, and dedicated QR receipt PDF export.",
    },
    {
      href: "/admin/products",
      icon: QrCode,
      title: isFr ? "Catalogue, Codes-barres & PDF QR" : "Catalog, Barcodes & QR PDF",
      desc: isFr
        ? "QR Codes vivants scannables par n'importe quel smartphone et export PDF."
        : "Live QR Codes scannable by any smartphone with dedicated PDF export.",
    },
    {
      href: "/admin/stock",
      icon: PackageCheck,
      title: isFr ? "Gestion de Stock Avancée" : "Advanced Stock Control",
      desc: isFr
        ? "Entrées, sorties, seuils d'alerte, inventaire et historique des mouvements."
        : "Entries, exits, low-stock alerts, inventory counts, and full movement history.",
    },
    {
      href: "/admin/suppliers",
      icon: Truck,
      title: isFr ? "Fournisseurs & Dettes" : "Suppliers & Debts",
      desc: isFr
        ? "Fiches fournisseurs, réceptions automatiques en stock et suivi des dettes."
        : "Supplier directory, automated stock deliveries, and debt tracking.",
    },
    {
      href: "/admin/returns",
      icon: RotateCcw,
      title: isFr ? "Retours & Remboursements" : "Returns & Refunds",
      desc: isFr
        ? "Traitement des retours de marchandises, avoirs QR et remise en stock."
        : "Process product returns, issue QR credit notes, and auto-restock.",
    },
    {
      href: "/admin/forecasts",
      icon: TrendingUp,
      title: isFr ? "Prévisions Commerciales" : "Sales Forecasts",
      desc: isFr
        ? "Estimation des ventes, autonomie en jours avant rupture et besoins en stock."
        : "Revenue projections, days of stock autonomy, and restock recommendations.",
    },
    {
      href: "/admin/stores",
      icon: Building2,
      title: isFr ? "Multi-Boutiques & RBAC" : "Multi-Store & Permissions",
      desc: isFr
        ? "Centralisation des points de vente, comptes employés et journal d'audit."
        : "Centralize multiple stores, employee permissions, and immutable audit logs.",
    },
    {
      href: "/admin/backups",
      icon: DatabaseBackup,
      title: isFr ? "Sauvegardes & Hors-Ligne" : "Backups & Offline Mode",
      desc: isFr
        ? "Sauvegarde/restauration SHA-256 et continuité des opérations sans Internet."
        : "SHA-256 automated backups and offline operations with deferred sync.",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 lg:py-14">
      {/* Global Store Management Hero */}
      <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Badge tone="primary" className="px-3 py-1 text-xs">
            {isFr
              ? "MiniGest ERP & POS • Gestion de Boutique Nouvelle Génération"
              : "MiniGest ERP & POS • Next-Gen Store Management"}
          </Badge>
          {stores.length > 0 ? (
            <Badge tone="success">
              {stores.length} {isFr ? "boutique(s) active(s)" : "active store(s)"}
            </Badge>
          ) : null}
        </div>

        <div className="mt-5 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              {isFr
                ? "Pilotez votre boutique, votre stock et vos QR Codes en temps réel."
                : "Manage your store, inventory, POS, and live QR Codes in real time."}
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
              {isFr
                ? "Caisse POS fluide, gestion de stock avancée, fournisseurs, multi-boutiques, prévisions commerciales, mode hors-ligne et génération de PDF dédiés à vos QR Codes vivants."
                : "Fluid POS checkout, advanced inventory, suppliers, multi-store hub, sales forecasts, offline sync, and dedicated PDF exports for your live QR Codes."}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button asChild variant="primary" size="lg">
                <Link href="/admin">
                  <ShieldCheck aria-hidden="true" />
                  {isFr ? "Gérer ma Boutique (Espace Admin)" : "Manage My Store (Admin Hub)"}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/admin/pos">
                  <ShoppingCart aria-hidden="true" />
                  {isFr ? "Ouvrir la Caisse POS" : "Open POS Terminal"}
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link href="/admin/products">
                  <Barcode aria-hidden="true" />
                  {isFr ? "Studio QR & Produits" : "QR & Products Studio"}
                </Link>
              </Button>
            </div>
          </div>

          {/* Direct Store Modules Grid */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            {storeCapabilities.slice(0, 4).map((cap) => {
              const Icon = cap.icon;
              return (
                <Link
                  key={cap.href}
                  href={cap.href}
                  className="group rounded-2xl border border-border bg-surface-muted/50 p-4 transition-all hover:-translate-y-0.5 hover:border-primary hover:bg-surface hover:shadow-md"
                >
                  <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <h2 className="mt-3 text-sm font-bold text-foreground group-hover:text-primary">{cap.title}</h2>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{cap.desc}</p>
                </Link>
              );
            })}
          </div>
        </div>

        {/* All 8 Store Management Modules strip */}
        <div className="mt-8 grid gap-3 border-t border-border pt-6 sm:grid-cols-2 lg:grid-cols-4">
          {storeCapabilities.slice(4).map((cap) => {
            const Icon = cap.icon;
            return (
              <Link
                key={cap.href}
                href={cap.href}
                className="group flex items-start gap-3 rounded-xl border border-border bg-surface p-3.5 transition-all hover:border-primary/50 hover:shadow-xs"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <h3 className="text-xs font-bold text-foreground group-hover:text-primary">{cap.title}</h3>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{cap.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Live QR Code Verifier & Public Storefront Catalog */}
      <section>
        <StorefrontVerifier locale={locale} products={products} />
      </section>

      {/* Client Contact & Order Inquiry Section */}
      <section className="grid items-start gap-10 border-t border-border pt-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-4 lg:col-span-5 lg:pt-4">
          <span className="inline-flex items-center rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            {t("eyebrow")}
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{t("subtitle")}</p>
        </div>

        <div className="lg:col-span-7">
          <LeadForm />
        </div>
      </section>
    </div>
  );
}
