"use client";

import {
  CheckCircle2,
  CloudOff,
  DatabaseBackup,
  Download,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
} from "lucide-react";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { useCommerce } from "@/components/admin/commerce-context";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  createBackupAction,
  restoreBackupAction,
  restoreFromJsonAction,
} from "@/server/commerce/actions";
import type { BackupRecord } from "@/server/db/schema";

export function BackupsManager({ backups }: { backups: BackupRecord[] }) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const {
    isOffline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    isSyncing,
    removeOfflineOp,
    syncNow,
  } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const [label, setLabel] = useState("");
  const [autoScheduleEnabled, setAutoScheduleEnabled] = useState(true);

  const handleCreateBackup = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createBackupAction(
        label.trim() ||
          (isFr
            ? `Snapshot manuel — ${new Date().toLocaleDateString("fr-FR")}`
            : `Manual snapshot — ${new Date().toLocaleDateString("en-US")}`),
        "manual",
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Sauvegarde créée (${res.data.recordsCount} enregistrements, empreinte SHA-256 : ${res.data.checksum}) !`
          : `Backup snapshot created (${res.data.recordsCount} records, SHA-256: ${res.data.checksum})!`,
      );
      setLabel("");
    });
  };

  const handleTriggerAutoBackup = () => {
    startTransition(async () => {
      const res = await createBackupAction(
        isFr ? "Sauvegarde automatique planifiée" : "Scheduled automated backup",
        "auto",
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Sauvegarde automatique exécutée (${res.data.checksum}) !`
          : `Automated backup completed (${res.data.checksum})!`,
      );
    });
  };

  const handleRestore = (record: BackupRecord) => {
    startTransition(async () => {
      const res = await restoreBackupAction(record.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Restauration réussie (${res.data.restoredRecords} entrées synchronisées depuis ${record.label}) !`
          : `Database restored (${res.data.restoredRecords} entries synced from ${record.label})!`,
      );
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      startTransition(async () => {
        const res = await restoreFromJsonAction(text, file.name);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(
          isFr
            ? `Import & restauration terminés (${res.data.restoredRecords} entrées restaurées depuis ${file.name}) !`
            : `Imported & restored ${res.data.restoredRecords} records from ${file.name}!`,
        );
      });
    } catch {
      toast.error(isFr ? "Fichier JSON invalide." : "Invalid JSON backup file.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr
              ? "Sauvegarde Automatique, Restauration & Mode Hors-Connexion"
              : "Automated Backups, Point-in-Time Restore & Offline Sync"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Snapshots intégraux vérifiés par empreinte SHA-256, restauration en 1 clic et synchronisation des opérations hors-ligne."
              : "Full database snapshots verified with SHA-256 checksums, 1-click restoration, and offline queue synchronization."}
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left 6 columns: Create Snapshot + Auto-Backup Settings + Import JSON */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <Badge tone="success">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                SHA-256 Integrity
              </Badge>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={autoScheduleEnabled}
                  onChange={(e) => setAutoScheduleEnabled(e.target.checked)}
                  className="size-4 accent-primary"
                />
                {isFr ? "Sauvegarde auto quotidienne active" : "Daily auto-backup enabled"}
              </label>
            </div>
            <CardTitle className="mt-1 flex items-center gap-2">
              <DatabaseBackup aria-hidden="true" className="size-4 text-primary" />
              {isFr ? "Créer ou Importer une Sauvegarde" : "Create or Import Backup Snapshot"}
            </CardTitle>
            <CardDescription>
              {isFr
                ? "Chaque restauration génère automatiquement un point de sécurité préalable (pre_restore)."
                : "Every restore operation automatically creates a pre-restore safety snapshot first."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleCreateBackup} className="flex flex-wrap gap-2">
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={
                  isFr
                    ? "Libellé du snapshot (ex: Avant clôture mensuelle)…"
                    : "Snapshot label (e.g. Before monthly closing)…"
                }
                className="min-w-[220px] flex-1"
              />
              <Button type="submit" variant="primary" disabled={isPending}>
                <DatabaseBackup aria-hidden="true" />
                {isFr ? "Sauvegarder maintenant" : "Create Snapshot"}
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/60 p-3.5">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  {isFr ? "Exécution planifiée & Restauration externe" : "Scheduled Run & External File Restore"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isFr
                    ? "Déclenchez un cycle automatique ou restaurez depuis un fichier .json téléchargé."
                    : "Trigger an automated backup cycle or restore from a downloaded .json file."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="secondary" disabled={isPending} onClick={handleTriggerAutoBackup}>
                  <RefreshCw aria-hidden="true" className="size-3.5" />
                  {isFr ? "Exécuter cycle Auto" : "Run Auto Cycle"}
                </Button>
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted">
                  <Upload aria-hidden="true" className="size-3.5 text-primary" />
                  <span>{isFr ? "Importer JSON" : "Restore JSON"}</span>
                  <input type="file" accept="application/json,.json" onChange={handleFileUpload} className="sr-only" />
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right 6 columns: Offline Mode & Deferred Synchronization Hub */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <Badge tone={isOffline ? "warning" : "success"}>
                {isOffline ? (
                  <>
                    <CloudOff aria-hidden="true" className="size-3.5" />
                    {isFr ? "Mode Hors-Connexion Actif" : "Offline Mode Active"}
                  </>
                ) : (
                  <>
                    <Wifi aria-hidden="true" className="size-3.5" />
                    {isFr ? "Connecté & Synchronisé" : "Online & Synchronized"}
                  </>
                )}
              </Badge>
              <Button
                type="button"
                size="sm"
                variant={simulatedOffline ? "primary" : "secondary"}
                onClick={() => setSimulatedOffline(!simulatedOffline)}
              >
                <CloudOff aria-hidden="true" className="size-3.5" />
                {simulatedOffline
                  ? isFr
                    ? "Désactiver Mode Hors-Ligne"
                    : "Exit Offline Mode"
                  : isFr
                    ? "Activer Mode Hors-Ligne"
                    : "Simulate Offline Mode"}
              </Button>
            </div>
            <CardTitle className="mt-1">
              {isFr
                ? `File de Synchronisation Hors-Ligne (${offlineQueue.length})`
                : `Offline Synchronization Queue (${offlineQueue.length})`}
            </CardTitle>
            <CardDescription>
              {isFr
                ? "Les ventes POS et mouvements de stock réalisés sans Internet sont conservés localement et synchronisés sans perte."
                : "POS sales and stock movements recorded without Internet are stored locally and synced without data loss."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {offlineQueue.length === 0 ? (
              <div className="flex items-center justify-between rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="size-4 text-success" />
                  {isFr
                    ? "Toutes les opérations locales sont synchronisées avec la base de données."
                    : "All local operations are synchronized with the central database."}
                </span>
              </div>
            ) : (
              <>
                <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {offlineQueue.map((op) => (
                    <li key={op.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-foreground">{op.label}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {op.id} • {new Date(op.createdAt).toLocaleTimeString(locale)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeOfflineOp(op.id)}
                        className="text-muted-foreground hover:text-danger"
                        aria-label="Remove queued operation"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full justify-center"
                  disabled={isSyncing}
                  onClick={() => void syncNow()}
                >
                  <RefreshCw aria-hidden="true" className={isSyncing ? "animate-spin" : ""} />
                  {isFr
                    ? `Synchroniser maintenant (${offlineQueue.length} opération(s))`
                    : `Synchronize Now (${offlineQueue.length} operation(s))`}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Backups History Table */}
      <Card>
        <CardHeader>
          <CardTitle>{isFr ? "Historique des Points de Sauvegarde" : "Backup Snapshots Registry"}</CardTitle>
          <CardDescription>
            {isFr
              ? "Téléchargez une archive JSON ou restaurez la base à un état antérieur en 1 clic."
              : "Download any JSON archive or restore the database to a previous point in time with 1 click."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">{isFr ? "Date & Heure" : "Created At"}</th>
                  <th className="px-4 py-3">{isFr ? "Libellé" : "Label"}</th>
                  <th className="px-4 py-3">{isFr ? "Déclencheur" : "Trigger"}</th>
                  <th className="px-4 py-3 text-center">{isFr ? "Enregistrements" : "Records"}</th>
                  <th className="px-4 py-3">{isFr ? "Empreinte SHA-256" : "SHA-256 Checksum"}</th>
                  <th className="px-4 py-3 text-right">{isFr ? "Actions" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {backups.map((b) => (
                  <tr key={b.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                      {new Date(b.createdAt).toLocaleString(locale)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{b.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {(b.sizeBytes / 1024).toFixed(1)} KB • {b.createdBy}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          b.trigger === "auto"
                            ? "success"
                            : b.trigger === "pre_restore"
                              ? "warning"
                              : "primary"
                        }
                      >
                        {b.trigger.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-semibold tabular-nums">{b.recordsCount}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{b.checksum}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button asChild variant="secondary" size="sm">
                          <a href={`/api/admin/backups/${b.id}`} download>
                            <Download aria-hidden="true" className="size-3.5" />
                            JSON
                          </a>
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleRestore(b)}
                        >
                          <RotateCcw aria-hidden="true" className="size-3.5" />
                          {isFr ? "Restaurer" : "Restore"}
                        </Button>
                      </div>
                    </td>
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
