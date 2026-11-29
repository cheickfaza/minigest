"use client";

import { Activity, Download, Search, ShieldAlert } from "lucide-react";
import { useLocale } from "next-intl";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AuditLog, Store } from "@/server/db/schema";

const ACTIONS = ["ALL", "CREATE", "UPDATE", "DELETE", "VALIDATE", "SYNC", "BACKUP", "RESTORE"] as const;
const MODULES = ["all", "pos", "stock", "products", "suppliers", "returns", "users", "stores", "backups"] as const;

export function AuditViewer({
  logs,
  stores,
}: {
  logs: AuditLog[];
  stores: Store[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s.code])), [stores]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== "ALL" && log.action !== actionFilter) return false;
      if (moduleFilter !== "all" && log.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        log.entityLabel.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        log.detailsJson.toLowerCase().includes(q)
      );
    });
  }, [logs, actionFilter, moduleFilter, query]);

  const exportAuditJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `minigest-audit-log-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Journal d'Audit & Traçabilité Opérationnelle" : "Immutable Audit Trail & Compliance Log"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Traçabilité intégrale des créations, modifications, suppressions, validations, synchronisations et sauvegardes."
              : "Complete traceability of creations, modifications, deletions, approvals, offline syncs, and backups."}
          </p>
        </div>

        <Button type="button" variant="secondary" size="sm" onClick={exportAuditJson}>
          <Download aria-hidden="true" />
          {isFr ? "Exporter l'Audit (JSON)" : "Export Audit (JSON)"}
        </Button>
      </div>

      {/* Filters Toolbar */}
      <Card>
        <CardContent className="space-y-3 py-4">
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
                    ? "Rechercher par opérateur, entité, référence ou détail…"
                    : "Search by actor email, entity, reference, or detail…"
                }
                className="ps-9"
              />
            </div>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="h-10 rounded-lg border border-border bg-surface px-3 text-xs font-semibold uppercase text-foreground"
            >
              {MODULES.map((m) => (
                <option key={m} value={m}>
                  {m === "all" ? (isFr ? "Tous les modules" : "All Modules") : `Module: ${m}`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ACTIONS.map((act) => (
              <button
                key={act}
                type="button"
                onClick={() => setActionFilter(act)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                  actionFilter === act
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {act}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Audit Entries Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity aria-hidden="true" className="size-4 text-primary" />
            {isFr ? `Événements enregistrés (${filtered.length})` : `Recorded Audit Events (${filtered.length})`}
          </CardTitle>
          <CardDescription>
            {isFr
              ? "Chaque ligne horodatée enregistre l'auteur, le module, l'action et les métadonnées JSON de l'opération."
              : "Every timestamped record captures the actor, module, action type, and JSON payload metadata."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
              <ShieldAlert aria-hidden="true" className="size-8" />
              <p className="text-sm">{isFr ? "Aucune entrée d'audit correspondante." : "No matching audit entries."}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3">{isFr ? "Horodatage" : "Timestamp"}</th>
                    <th className="px-4 py-3">{isFr ? "Action" : "Action"}</th>
                    <th className="px-4 py-3">{isFr ? "Module" : "Module"}</th>
                    <th className="px-4 py-3">{isFr ? "Entité / Opération" : "Entity / Operation"}</th>
                    <th className="px-4 py-3">{isFr ? "Opérateur" : "Actor"}</th>
                    <th className="px-4 py-3">{isFr ? "Détails techniques" : "Technical Details"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((log) => (
                    <tr key={log.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                        {new Date(log.createdAt).toLocaleString(locale)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            log.action === "DELETE"
                              ? "danger"
                              : log.action === "CREATE"
                                ? "success"
                                : log.action === "VALIDATE" || log.action === "RESTORE"
                                  ? "primary"
                                  : "warning"
                          }
                        >
                          {log.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-semibold uppercase text-foreground">{log.module}</span>
                        {log.storeId && storeMap.has(log.storeId) ? (
                          <span className="ml-1.5 rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {storeMap.get(log.storeId)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{log.entityLabel}</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-foreground">{log.actorEmail}</p>
                        <p className="text-muted-foreground uppercase">{log.actorRole}</p>
                      </td>
                      <td className="px-4 py-3">
                        <code className="block max-w-xs truncate rounded bg-surface-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
                          {log.detailsJson}
                        </code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
