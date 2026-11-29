"use client";

import {
  Activity,
  ArrowLeftRight,
  Barcode,
  Building2,
  CloudOff,
  DatabaseBackup,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Store as StoreIcon,
  TrendingUp,
  Truck,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Suspense, useState } from "react";

import { useCommerce } from "@/components/admin/commerce-context";
import { Brand } from "@/components/brand";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { logout } from "@/server/auth/actions";

interface AdminShellProps {
  adminEmail: string;
  pendingCount: number;
  lowStockCount?: number;
  children: React.ReactNode;
}

export function AdminShell({ adminEmail, pendingCount, lowStockCount = 0, children }: AdminShellProps) {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("admin");
  const tAuth = useTranslations("auth");
  const [menuOpen, setMenuOpen] = useState(false);

  const {
    stores,
    activeStoreId,
    setActiveStoreId,
    isOffline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    isSyncing,
    syncNow,
  } = useCommerce();

  const isFr = locale === "fr";

  const navSections = [
    {
      title: isFr ? "Pilotage & Caisse" : "Sales & POS",
      items: [
        {
          href: "/admin",
          label: t("nav.dashboard"),
          icon: LayoutDashboard,
          active: pathname === "/admin",
        },
        {
          href: "/admin/pos",
          label: isFr ? "Caisse (POS)" : "Point of Sale",
          icon: ShoppingCart,
          active: pathname.startsWith("/admin/pos"),
          badgeTone: "primary" as const,
          badge: "POS",
        },
        {
          href: "/admin/returns",
          label: isFr ? "Retours & Avoirs" : "Returns & Refunds",
          icon: RotateCcw,
          active: pathname.startsWith("/admin/returns"),
        },
        {
          href: "/admin/leads",
          label: t("nav.leads"),
          icon: Users,
          active: pathname.startsWith("/admin/leads"),
          badgeTone: "warning" as const,
          badge: pendingCount > 0 ? pendingCount : undefined,
        },
      ],
    },
    {
      title: isFr ? "Stock & Approvisionnement" : "Inventory & Supply",
      items: [
        {
          href: "/admin/products",
          label: isFr ? "Catalogue & Codes-barres" : "Catalog & Barcodes",
          icon: Barcode,
          active: pathname.startsWith("/admin/products"),
        },
        {
          href: "/admin/stock",
          label: isFr ? "Gestion de Stock" : "Stock Management",
          icon: PackageCheck,
          active: pathname.startsWith("/admin/stock"),
          badgeTone: "danger" as const,
          badge: lowStockCount > 0 ? lowStockCount : undefined,
        },
        {
          href: "/admin/suppliers",
          label: isFr ? "Fournisseurs & Dettes" : "Suppliers & Debts",
          icon: Truck,
          active: pathname.startsWith("/admin/suppliers"),
        },
        {
          href: "/admin/forecasts",
          label: isFr ? "Prévisions & Tendances" : "Sales Forecasts",
          icon: TrendingUp,
          active: pathname.startsWith("/admin/forecasts"),
        },
      ],
    },
    {
      title: isFr ? "Gouvernance & Système" : "Governance & System",
      items: [
        {
          href: "/admin/stores",
          label: isFr ? "Multi-Boutiques" : "Multi-Store",
          icon: Building2,
          active: pathname.startsWith("/admin/stores"),
          badgeTone: "neutral" as const,
          badge: stores.length,
        },
        {
          href: "/admin/users",
          label: isFr ? "Utilisateurs & Rôles" : "Users & Permissions",
          icon: ShieldCheck,
          active: pathname.startsWith("/admin/users"),
        },
        {
          href: "/admin/audit",
          label: isFr ? "Journal d'Audit" : "Audit Trail",
          icon: Activity,
          active: pathname.startsWith("/admin/audit"),
        },
        {
          href: "/admin/backups",
          label: isFr ? "Sauvegardes & Sync" : "Backups & Offline",
          icon: DatabaseBackup,
          active: pathname.startsWith("/admin/backups"),
          badgeTone: "warning" as const,
          badge: offlineQueue.length > 0 ? offlineQueue.length : undefined,
        },
      ],
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <Link href="/admin" onClick={() => setMenuOpen(false)}>
          <Brand />
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label={t("nav.closeMenu")}
          onClick={() => setMenuOpen(false)}
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      <nav aria-label={t("nav.label")} className="flex-1 space-y-4 overflow-y-auto p-3">
        {navSections.map((section) => (
          <div key={section.title} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {section.title}
            </p>
            {section.items.map(({ href, label, icon: Icon, active, badge, badgeTone }) => (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-all",
                  active
                    ? "bg-primary-soft text-primary shadow-2xs"
                    : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {badge !== undefined ? <Badge tone={badgeTone ?? "neutral"}>{badge}</Badge> : null}
              </Link>
            ))}
          </div>
        ))}

        <div className="my-2 border-t border-border pt-2">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <ExternalLink aria-hidden="true" className="size-4" />
            {t("nav.viewSite")}
          </Link>
        </div>
      </nav>

      <div className="border-t border-border bg-surface-muted/40 p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">{t("signedInAs")}</p>
          <Badge tone="primary" className="text-[10px]">
            Admin
          </Badge>
        </div>
        <p className="mt-0.5 truncate text-sm font-medium text-foreground">{adminEmail}</p>
        <form action={logout.bind(null, locale)} className="mt-3">
          <Button type="submit" variant="secondary" size="sm" className="w-full justify-center">
            <LogOut aria-hidden="true" />
            {tAuth("logout")}
          </Button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[16.75rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="hidden border-e border-border bg-surface lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {menuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-surface shadow-2xl">{sidebarContent}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/90 px-4 py-2 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label={t("nav.openMenu")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <Menu aria-hidden="true" />
            </Button>
            <span className="font-semibold text-foreground lg:hidden">MiniGest</span>

            {/* Multi-Store Selector */}
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/60 px-2.5 py-1.5">
              <StoreIcon aria-hidden="true" className="size-4 text-primary" />
              <label htmlFor="global-store-select" className="sr-only">
                {isFr ? "Point de vente actif" : "Active Store"}
              </label>
              <select
                id="global-store-select"
                value={activeStoreId}
                onChange={(e) => setActiveStoreId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-foreground focus:outline-none sm:text-sm"
              >
                <option value="all">
                  {isFr ? `Toutes les boutiques (${stores.length})` : `All Stores (${stores.length})`}
                </option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Offline Mode Toggle & Sync Status Pill */}
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              title={
                isFr
                  ? "Basculer le mode hors-connexion (les ventes et mouvements seront mis en file d'attente locale)"
                  : "Toggle offline mode (operations will be queued locally)"
              }
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all",
                isOffline
                  ? "border-warning bg-warning-soft text-warning"
                  : "border-border bg-surface-muted/60 text-muted-foreground hover:text-foreground",
              )}
            >
              {isOffline ? (
                <>
                  <CloudOff aria-hidden="true" className="size-3.5" />
                  <span>{isFr ? "Mode Hors-Ligne" : "Offline Mode"}</span>
                </>
              ) : (
                <>
                  <Wifi aria-hidden="true" className="size-3.5 text-success" />
                  <span className="hidden sm:inline">{isFr ? "En ligne" : "Online"}</span>
                </>
              )}
            </button>

            {offlineQueue.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => void syncNow()}
                disabled={isSyncing}
                className="h-8 text-xs"
              >
                <RefreshCw aria-hidden="true" className={cn("size-3.5", isSyncing && "animate-spin")} />
                {isFr
                  ? `Synchroniser (${offlineQueue.length})`
                  : `Sync Queue (${offlineQueue.length})`}
              </Button>
            ) : null}

            <Button asChild variant="secondary" size="sm" className="hidden h-8 text-xs md:inline-flex">
              <Link href="/admin/pos">
                <ShoppingCart aria-hidden="true" className="size-3.5" />
                {isFr ? "Ouvrir Caisse" : "Open POS"}
              </Link>
            </Button>

            <Suspense fallback={<div className="h-9 w-20" />}>
              <LocaleSwitcher />
            </Suspense>
            <ThemeToggle />
          </div>
        </header>

        {/* Offline Banner notification when active */}
        {isOffline ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/30 bg-warning-soft px-4 py-2 text-xs text-warning sm:px-6">
            <span className="flex items-center gap-2 font-medium">
              <CloudOff aria-hidden="true" className="size-4 shrink-0" />
              {isFr
                ? `Mode hors-connexion actif : vos ventes POS et mouvements de stock sont enregistrés localement (${offlineQueue.length} en attente).`
                : `Offline mode active: POS sales and stock movements are saved locally (${offlineQueue.length} queued).`}
            </span>
            <div className="flex items-center gap-2">
              {offlineQueue.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  className="inline-flex items-center gap-1 font-semibold underline hover:no-underline"
                >
                  <ArrowLeftRight aria-hidden="true" className="size-3.5" />
                  {isFr ? "Repasser en ligne & synchroniser" : "Go online & sync now"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSimulatedOffline(false)}
                  className="font-semibold underline hover:no-underline"
                >
                  {isFr ? "Repasser en ligne" : "Reconnect"}
                </button>
              )}
            </div>
          </div>
        ) : null}

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
