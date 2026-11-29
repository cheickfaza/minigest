"use client";

import { KeyRound, Plus, ShieldCheck, Trash2, UserCheck } from "lucide-react";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  ALL_PERMISSIONS,
  parseJsonArray,
  ROLE_DEFAULT_PERMISSIONS,
  type PermissionKey,
  type StaffRole,
} from "@/lib/commerce";
import {
  createStaffUserAction,
  deleteStaffUserAction,
  updateStaffUserPermissionsAction,
} from "@/server/commerce/actions";
import type { StaffUser, Store } from "@/server/db/schema";

const ROLE_LABELS_FR: Record<StaffRole, string> = {
  owner: "Propriétaire / Admin",
  manager: "Gérant de Boutique",
  cashier: "Caissier / Vendeur POS",
  stock_manager: "Gestionnaire de Stock",
  auditor: "Auditeur & Comptabilité",
};

const ROLE_LABELS_EN: Record<StaffRole, string> = {
  owner: "Owner / Admin",
  manager: "Store Manager",
  cashier: "POS Cashier",
  stock_manager: "Inventory Manager",
  auditor: "Auditor & Finance",
};

export function UsersManager({
  users,
  stores,
}: {
  users: StaffUser[];
  stores: Store[];
}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const [isPending, startTransition] = useTransition();

  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("MiniGest2026!");
  const [role, setRole] = useState<StaffRole>("cashier");
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [customPerms, setCustomPerms] = useState<PermissionKey[]>(ROLE_DEFAULT_PERMISSIONS.cashier);

  const storeMap = new Map(stores.map((s) => [s.id, `${s.code} — ${s.city}`]));

  const handleRoleSelect = (nextRole: StaffRole) => {
    setRole(nextRole);
    setCustomPerms(ROLE_DEFAULT_PERMISSIONS[nextRole]);
  };

  const toggleFormPerm = (perm: PermissionKey) => {
    setCustomPerms((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    startTransition(async () => {
      const res = await createStaffUserAction({
        fullName,
        email,
        role,
        password,
        storeId: storeId || null,
        permissions: customPerms,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(isFr ? `Compte employé ${res.data.fullName} créé !` : `Staff user ${res.data.fullName} created!`);
      setShowForm(false);
      setFullName("");
      setEmail("");
    });
  };

  const handleToggleUserPerm = (user: StaffUser, perm: PermissionKey) => {
    const current = parseJsonArray<PermissionKey>(user.permissionsJson);
    const next = current.includes(perm) ? current.filter((p) => p !== perm) : [...current, perm];
    startTransition(async () => {
      const res = await updateStaffUserPermissionsAction(user.id, { permissions: next });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Permissions mises à jour pour ${user.fullName}.`
          : `Permissions updated for ${user.fullName}.`,
      );
    });
  };

  const handleToggleActive = (user: StaffUser) => {
    startTransition(async () => {
      const res = await updateStaffUserPermissionsAction(user.id, { active: !user.active });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `Statut du compte ${user.fullName} mis à jour.`
          : `Account status for ${user.fullName} updated.`,
      );
    });
  };

  const handleDeleteUser = (user: StaffUser) => {
    startTransition(async () => {
      const res = await deleteStaffUserAction(user.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(isFr ? `Compte ${user.email} supprimé.` : `Account ${user.email} deleted.`);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Gestion des Utilisateurs, Rôles & Permissions (RBAC)" : "Staff Users, Roles & Granular Permissions"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? "Comptes employés, rattachement aux boutiques et personnalisation fine des droits d'accès par module."
              : "Manage employee accounts, store assignments, and fine-grained module access permissions."}
          </p>
        </div>

        <Button type="button" variant="primary" size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus aria-hidden="true" />
          {isFr ? "Nouvel Employé / Utilisateur" : "New Staff Account"}
        </Button>
      </div>

      {showForm ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{isFr ? "Créer un Compte Employé" : "Create Employee Account"}</CardTitle>
            <CardDescription>
              {isFr
                ? "L'employé pourra se connecter avec son e-mail et son mot de passe sur le portail MiniGest."
                : "The employee can sign in with their email and password on the MiniGest login page."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "Nom complet *" : "Full Name *"}
                  </label>
                  <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">E-mail *</label>
                  <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "Mot de passe initial *" : "Initial Password *"}
                  </label>
                  <Input required value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {isFr ? "Boutique d'affectation" : "Assigned Store"}
                  </label>
                  <select
                    value={storeId}
                    onChange={(e) => setStoreId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                  >
                    <option value="">{isFr ? "Toutes les boutiques" : "All stores"}</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">
                  {isFr ? "Rôle métier prédéfini" : "Role Preset"}
                </label>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(ROLE_DEFAULT_PERMISSIONS) as StaffRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRoleSelect(r)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                        role === r
                          ? "border-primary bg-primary-soft text-primary"
                          : "border-border bg-surface text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {isFr ? ROLE_LABELS_FR[r] : ROLE_LABELS_EN[r]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">
                  {isFr ? "Permissions d'accès personnalisées" : "Custom Module Permissions"}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_PERMISSIONS.map((perm) => {
                    const active = customPerms.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => toggleFormPerm(perm)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium uppercase transition-all ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-surface-muted text-muted-foreground"
                        }`}
                      >
                        {perm}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button type="submit" variant="primary" disabled={isPending}>
                  {isFr ? "Créer le compte employé" : "Create Staff Account"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  {isFr ? "Annuler" : "Cancel"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Staff Accounts & Interactive Permission Matrix */}
      <div className="grid gap-4">
        {users.map((u) => {
          const perms = parseJsonArray<PermissionKey>(u.permissionsJson);
          const roleKey = (u.role as StaffRole) in ROLE_LABELS_FR ? (u.role as StaffRole) : "cashier";

          return (
            <Card key={u.id}>
              <CardContent className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                      <UserCheck aria-hidden="true" className="size-4" />
                    </span>
                    <h3 className="text-base font-bold text-foreground">{u.fullName}</h3>
                    <Badge tone="primary">{isFr ? ROLE_LABELS_FR[roleKey] : ROLE_LABELS_EN[roleKey]}</Badge>
                    <Badge tone={u.active ? "success" : "danger"}>
                      {u.active ? (isFr ? "Actif" : "Active") : isFr ? "Suspendu" : "Suspended"}
                    </Badge>
                    {u.storeId && storeMap.has(u.storeId) ? (
                      <Badge tone="neutral">{storeMap.get(u.storeId)}</Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {u.email}
                    {u.lastLoginAt
                      ? ` • ${isFr ? "Dernière connexion :" : "Last login:"} ${new Date(u.lastLoginAt).toLocaleString(locale)}`
                      : ""}
                  </p>
                </div>

                {/* Granular Permission Chips (Clickable to toggle in real time) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <KeyRound aria-hidden="true" className="size-3.5 text-primary" />
                    {isFr ? "Accès :" : "Access:"}
                  </span>
                  {ALL_PERMISSIONS.map((perm) => {
                    const granted = perms.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleUserPerm(u, perm)}
                        title={
                          isFr
                            ? `Cliquer pour ${granted ? "révoquer" : "accorder"} la permission ${perm.toUpperCase()}`
                            : `Click to ${granted ? "revoke" : "grant"} ${perm.toUpperCase()} permission`
                        }
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase transition-all ${
                          granted
                            ? "border-primary/40 bg-primary-soft text-primary hover:bg-primary hover:text-primary-foreground"
                            : "border-border bg-surface-muted/50 text-muted-foreground opacity-50 hover:opacity-100"
                        }`}
                      >
                        {perm}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => handleToggleActive(u)}
                  >
                    <ShieldCheck aria-hidden="true" className="size-3.5" />
                    {u.active ? (isFr ? "Suspendre" : "Suspend") : isFr ? "Réactiver" : "Activate"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => handleDeleteUser(u)}
                    aria-label="Delete user"
                  >
                    <Trash2 aria-hidden="true" className="size-4 text-muted-foreground hover:text-danger" />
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
