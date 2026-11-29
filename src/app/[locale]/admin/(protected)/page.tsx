import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Barcode,
  Building2,
  CheckCircle2,
  DatabaseBackup,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";

import { ContactedToggle } from "@/components/admin/contacted-toggle";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { formatMoneyCents } from "@/lib/commerce";
import { initials } from "@/lib/utils";
import { commerceRepository } from "@/server/commerce";
import { leadRepository } from "@/server/leads";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin.dashboard");
  const format = await getFormatter();
  const isFr = locale === "fr";

  const [leadRepo, commRepo] = await Promise.all([leadRepository(), commerceRepository()]);
  const [stats, pendingQueue, products, suppliers, stores, forecasts, recentAudit] = await Promise.all([
    leadRepo.stats(),
    leadRepo.list({ status: "pending", sort: "oldest", pageSize: 4 }),
    commRepo.listProducts(),
    commRepo.listSuppliers(),
    commRepo.listStores(),
    commRepo.computeForecasts(),
    commRepo.listAuditLogs(6),
  ]);

  const lowStockProducts = products.filter((p) => p.stockQuantity <= p.minStockThreshold);
  const stockRetailValueCents = products.reduce((sum, p) => sum + p.stockQuantity * p.salePriceCents, 0);
  const totalSupplierDebtCents = suppliers.reduce((sum, s) => sum + s.debtCents, 0);

  const maxRevDay = Math.max(1000, ...forecasts.dailyTrend.map((d) => Math.max(d.revenueCents, d.projectedCents)));

  const executiveKpis = [
    {
      label: isFr ? "CA Ventes (30 j)" : "Sales Revenue (30d)",
      value: formatMoneyCents(forecasts.totalRevenue30dCents, locale),
      sub: isFr
        ? `Prévision 30j : ${formatMoneyCents(forecasts.projectedNext30dCents, locale)}`
        : `30d Forecast: ${formatMoneyCents(forecasts.projectedNext30dCents, locale)}`,
      icon: TrendingUp,
      tone: "text-primary bg-primary-soft",
      href: "/admin/forecasts",
    },
    {
      label: isFr ? "Valeur Marchande Stock" : "Inventory Retail Value",
      value: formatMoneyCents(stockRetailValueCents, locale),
      sub: isFr
        ? `${products.length} références • ${stores.length} boutiques`
        : `${products.length} SKUs • ${stores.length} stores`,
      icon: PackageCheck,
      tone: "text-success bg-success-soft",
      href: "/admin/stock",
    },
    {
      label: isFr ? "Alertes Rupture / Seuil" : "Low Stock Alerts",
      value: format.number(lowStockProducts.length),
      sub:
        lowStockProducts.length > 0
          ? isFr
            ? "Réapprovisionnement requis"
            : "Restock required"
          : isFr
            ? "Tous les seuils sont respectés"
            : "All thresholds healthy",
      icon: AlertTriangle,
      tone: lowStockProducts.length > 0 ? "text-danger bg-danger-soft" : "text-success bg-success-soft",
      href: "/admin/stock",
    },
    {
      label: isFr ? "Encours & Dettes Fournisseurs" : "Supplier Outstanding Debt",
      value: formatMoneyCents(totalSupplierDebtCents, locale),
      sub: isFr ? `${suppliers.length} fournisseurs actifs` : `${suppliers.length} active suppliers`,
      icon: Wallet,
      tone: totalSupplierDebtCents > 0 ? "text-warning bg-warning-soft" : "text-success bg-success-soft",
      href: "/admin/suppliers",
    },
  ];

  const quickModules = [
    {
      href: "/admin/pos",
      title: isFr ? "Point de Vente (POS)" : "Point of Sale (POS)",
      desc: isFr ? "Encaissement rapide, scan code-barres & ticket QR" : "Fast checkout, barcode scan & QR receipt",
      icon: ShoppingCart,
      badge: "Caisse",
      tone: "primary" as const,
    },
    {
      href: "/admin/products",
      title: isFr ? "Catalogue & Codes-barres" : "Catalog & Barcodes",
      desc: isFr ? "Fiches produits, EAN-13, étiquettes QR & tarifs" : "Products, EAN-13 barcodes, QR labels & pricing",
      icon: Barcode,
      badge: `${products.length} SKUs`,
      tone: "neutral" as const,
    },
    {
      href: "/admin/stock",
      title: isFr ? "Stock & Mouvements" : "Advanced Stock",
      desc: isFr ? "Entrées, sorties, inventaire & transferts boutiques" : "Entries, exits, inventory & store transfers",
      icon: PackageCheck,
      badge: lowStockProducts.length > 0 ? `${lowStockProducts.length} alertes` : "OK",
      tone: lowStockProducts.length > 0 ? ("danger" as const) : ("success" as const),
    },
    {
      href: "/admin/suppliers",
      title: isFr ? "Fournisseurs & Achats" : "Suppliers & Orders",
      desc: isFr ? "Commandes fournisseurs, réceptions & suivi des dettes" : "Purchase orders, deliveries & debt tracking",
      icon: Truck,
      badge: `${suppliers.length}`,
      tone: "neutral" as const,
    },
    {
      href: "/admin/returns",
      title: isFr ? "Retours & Remboursements" : "Returns & Refunds",
      desc: isFr ? "Avoirs clients, remboursements & remise en stock" : "Customer refunds & automatic stock restock",
      icon: RotateCcw,
      badge: "SAV",
      tone: "neutral" as const,
    },
    {
      href: "/admin/stores",
      title: isFr ? "Multi-Boutiques" : "Multi-Store Hub",
      desc: isFr ? "Pilotage centralisé des points de vente & entrepôts" : "Centralized stores & warehouses management",
      icon: Building2,
      badge: `${stores.length} sites`,
      tone: "primary" as const,
    },
    {
      href: "/admin/users",
      title: isFr ? "Utilisateurs & Permissions" : "Users & Permissions",
      desc: isFr ? "Comptes employés, rôles et matrice d'accès" : "Employee accounts, roles & access matrix",
      icon: ShieldCheck,
      badge: "RBAC",
      tone: "neutral" as const,
    },
    {
      href: "/admin/backups",
      title: isFr ? "Sauvegardes & Hors-Ligne" : "Backups & Offline Sync",
      desc: isFr ? "Snapshots SHA-256, restauration 1-clic & file offline" : "SHA-256 snapshots, 1-click restore & offline sync",
      icon: DatabaseBackup,
      badge: "Auto",
      tone: "success" as const,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Centre de Pilotage MiniGest ERP & POS" : "MiniGest ERP & POS Control Center"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Gestion unifiée multi-boutiques : caisse, stock, codes-barres, fournisseurs, prévisions et audit."
              : "Unified multi-store management: POS, stock, barcodes, suppliers, forecasts, and audit trail."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link href="/admin/stock">
              <PackageCheck aria-hidden="true" />
              {isFr ? "Mouvement de stock" : "Stock Movement"}
            </Link>
          </Button>
          <Button asChild variant="primary" size="sm">
            <Link href="/admin/pos">
              <ShoppingCart aria-hidden="true" />
              {isFr ? "Nouvelle vente (Caisse)" : "New POS Sale"}
            </Link>
          </Button>
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {executiveKpis.map(({ label, value, sub, icon: Icon, tone, href }) => (
          <Link key={label} href={href} className="group block">
            <Card className="h-full transition-all group-hover:border-primary/50 group-hover:shadow-md">
              <CardContent className="flex items-start justify-between py-5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">{label}</p>
                  <p className="mt-1.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {value}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{sub}</p>
                </div>
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${tone}`}>
                  <Icon aria-hidden="true" className="size-5" />
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Quick Access Grid for All 12 Capabilities */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.href}
              href={mod.href}
              className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-4 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <Badge tone={mod.tone}>{mod.badge}</Badge>
              </div>
              <div className="mt-3">
                <h2 className="text-sm font-semibold text-foreground group-hover:text-primary">{mod.title}</h2>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{mod.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 14-day Sales & Forecast Trend */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>
                {isFr ? "Activité Caisse & Tendance (14 derniers jours)" : "POS Sales & Forecast Trend (14 days)"}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? `Panier moyen : ${formatMoneyCents(forecasts.averageBasketCents, locale)} • Croissance : ${forecasts.growthRatePct >= 0 ? "+" : ""}${forecasts.growthRatePct}%`
                  : `Avg basket: ${formatMoneyCents(forecasts.averageBasketCents, locale)} • Growth: ${forecasts.growthRatePct >= 0 ? "+" : ""}${forecasts.growthRatePct}%`}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/forecasts">
                {isFr ? "Prévisions" : "Forecasts"}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="flex h-44 items-end gap-1.5 pt-4" role="img" aria-label="Sales trend chart">
              {forecasts.dailyTrend.map((day) => {
                const heightPct =
                  day.revenueCents === 0 ? 6 : Math.max(14, Math.round((day.revenueCents / maxRevDay) * 100));
                const shortDate = format.dateTime(new Date(`${day.date}T12:00:00Z`), {
                  month: "short",
                  day: "numeric",
                });
                return (
                  <div
                    key={day.date}
                    title={`${shortDate}: ${formatMoneyCents(day.revenueCents, locale)}`}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                  >
                    <span className="text-[10px] font-medium text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 tabular-nums">
                      {Math.round(day.revenueCents / 100)}€
                    </span>
                    <div
                      className={`w-full rounded-t-md transition-colors ${
                        day.revenueCents > 0 ? "bg-primary group-hover:bg-primary-hover" : "bg-surface-muted"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-xs text-muted-foreground">
              <span>
                {format.dateTime(new Date(`${forecasts.dailyTrend[0]!.date}T12:00:00Z`), {
                  month: "short",
                  day: "numeric",
                })}
              </span>
              <span>
                {format.dateTime(new Date(`${forecasts.dailyTrend.at(-1)!.date}T12:00:00Z`), {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Critical Stock Alerts */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>{isFr ? "Alertes de Stock Prioritaires" : "Priority Stock Alerts"}</CardTitle>
              <CardDescription>
                {isFr ? "Articles sous le seuil d'alerte minimum." : "Products below minimum alert threshold."}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/stock">
                {isFr ? "Gérer le stock" : "Manage Stock"}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {lowStockProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-5 py-10 text-center">
                <CheckCircle2 aria-hidden="true" className="size-8 text-success" />
                <p className="text-sm text-muted-foreground">
                  {isFr ? "Aucun article en rupture ou sous le seuil." : "No low-stock items detected."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {lowStockProducts.slice(0, 5).map((prod) => (
                  <li key={prod.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{prod.name}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {prod.sku} • EAN {prod.barcode}
                      </p>
                    </div>
                    <Badge tone={prod.stockQuantity === 0 ? "danger" : "warning"} className="shrink-0">
                      {prod.stockQuantity} / {prod.minStockThreshold} {prod.unit}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recent Audit Trail & Pending Leads Queue */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>{isFr ? "Journal d'Audit Récent" : "Recent Audit Trail"}</CardTitle>
              <CardDescription>
                {isFr
                  ? "Traçabilité en temps réel des opérations en boutique."
                  : "Real-time traceability of store operations."}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/audit">
                <Activity aria-hidden="true" className="size-4" />
                {isFr ? "Tout le journal" : "Full Audit Log"}
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {recentAudit.map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <Badge
                      tone={
                        log.action === "DELETE"
                          ? "danger"
                          : log.action === "CREATE"
                            ? "success"
                            : log.action === "VALIDATE"
                              ? "primary"
                              : "neutral"
                      }
                    >
                      {log.action}
                    </Badge>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{log.entityLabel}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {log.module.toUpperCase()} • {log.actorEmail}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {format.dateTime(log.createdAt, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Pending Leads Queue */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>{t("queueTitle")}</CardTitle>
              <CardDescription>
                {t("kpi.pending")}: {stats.pending} / {stats.total}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/leads">
                {t("seeAll")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {pendingQueue.items.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">{t("queueEmpty")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {pendingQueue.items.map((lead) => (
                  <li key={lead.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <ContactedToggle id={lead.id} fullName={lead.fullName} contacted={lead.contacted} />
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
                        {initials(lead.fullName)}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/admin/leads/${lead.id}`}
                          className="block truncate text-sm font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {lead.fullName}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">{lead.email}</p>
                      </div>
                    </div>
                    <Badge tone="neutral" className="shrink-0">
                      {format.dateTime(lead.createdAt, { month: "short", day: "numeric" })}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
