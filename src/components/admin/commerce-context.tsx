"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import type { Store } from "@/server/db/schema";

export interface QueuedOfflineOp {
  id: string;
  type: "pos_sale" | "stock_movement";
  label: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

interface CommerceContextValue {
  stores: Store[];
  activeStoreId: string; // "all" or store UUID
  activeStore: Store | null;
  setActiveStoreId: (id: string) => void;
  isOffline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (val: boolean) => void;
  offlineQueue: QueuedOfflineOp[];
  isSyncing: boolean;
  enqueueOfflineOp: (type: QueuedOfflineOp["type"], label: string, payload: Record<string, unknown>) => QueuedOfflineOp;
  removeOfflineOp: (id: string) => void;
  syncNow: () => Promise<void>;
}

const CommerceContext = createContext<CommerceContextValue | null>(null);

const QUEUE_STORAGE_KEY = "minigest_offline_queue_v2";
const STORE_STORAGE_KEY = "minigest_active_store_v2";
const OFFLINE_SIM_KEY = "minigest_simulated_offline_v2";

export function CommerceProvider({
  stores,
  children,
}: {
  stores: Store[];
  children: React.ReactNode;
}) {
  const router = useRouter();

  const [activeStoreId, setActiveStoreIdState] = useState<string>(() => {
    if (typeof window === "undefined") return "all";
    try {
      const saved = window.localStorage.getItem(STORE_STORAGE_KEY);
      if (saved && (saved === "all" || stores.some((s) => s.id === saved))) return saved;
    } catch {
      // ignore
    }
    return "all";
  });

  const [browserOffline, setBrowserOffline] = useState<boolean>(() =>
    typeof window !== "undefined" ? !window.navigator.onLine : false,
  );

  const [simulatedOffline, setSimulatedOfflineState] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(OFFLINE_SIM_KEY) === "1";
    } catch {
      return false;
    }
  });

  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineOp[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = window.localStorage.getItem(QUEUE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed as QueuedOfflineOp[];
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const persistQueue = useCallback((next: QueuedOfflineOp[]) => {
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const setActiveStoreId = useCallback((id: string) => {
    setActiveStoreIdState(id);
    try {
      window.localStorage.setItem(STORE_STORAGE_KEY, id);
    } catch {
      // ignore
    }
  }, []);

  const setSimulatedOffline = useCallback((val: boolean) => {
    setSimulatedOfflineState(val);
    try {
      window.localStorage.setItem(OFFLINE_SIM_KEY, val ? "1" : "0");
    } catch {
      // ignore
    }
  }, []);

  const isOffline = browserOffline || simulatedOffline;

  const enqueueOfflineOp = useCallback(
    (type: QueuedOfflineOp["type"], label: string, payload: Record<string, unknown>): QueuedOfflineOp => {
      const op: QueuedOfflineOp = {
        id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        type,
        label,
        createdAt: new Date().toISOString(),
        payload,
      };
      setOfflineQueue((prev) => {
        const next = [op, ...prev];
        try {
          window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      return op;
    },
    [],
  );

  const removeOfflineOp = useCallback(
    (id: string) => {
      persistQueue(offlineQueue.filter((item) => item.id !== id));
    },
    [offlineQueue, persistQueue],
  );

  const syncNow = useCallback(async () => {
    if (offlineQueue.length === 0 || isSyncing) return;
    if (browserOffline) {
      toast.error("Impossible de synchroniser : navigateur sans connexion réseau.");
      return;
    }
    setIsSyncing(true);
    try {
      const res = await fetch("/api/admin/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operations: [...offlineQueue].reverse() }),
      });
      const json = (await res.json()) as { ok?: boolean; syncedCount?: number; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Sync failed");
      }
      persistQueue([]);
      if (simulatedOffline) {
        setSimulatedOffline(false);
      }
      toast.success(`${json.syncedCount ?? offlineQueue.length} opération(s) hors-ligne synchronisée(s) avec succès !`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la synchronisation.");
    } finally {
      setIsSyncing(false);
    }
  }, [offlineQueue, isSyncing, browserOffline, persistQueue, simulatedOffline, setSimulatedOffline, router]);

  useEffect(() => {
    const onOnline = () => {
      setBrowserOffline(false);
    };
    const onOffline = () => {
      setBrowserOffline(true);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const activeStore = useMemo(
    () => (activeStoreId === "all" ? null : (stores.find((s) => s.id === activeStoreId) ?? null)),
    [activeStoreId, stores],
  );

  const value = useMemo<CommerceContextValue>(
    () => ({
      stores,
      activeStoreId,
      activeStore,
      setActiveStoreId,
      isOffline,
      simulatedOffline,
      setSimulatedOffline,
      offlineQueue,
      isSyncing,
      enqueueOfflineOp,
      removeOfflineOp,
      syncNow,
    }),
    [
      stores,
      activeStoreId,
      activeStore,
      setActiveStoreId,
      isOffline,
      simulatedOffline,
      setSimulatedOffline,
      offlineQueue,
      isSyncing,
      enqueueOfflineOp,
      removeOfflineOp,
      syncNow,
    ],
  );

  return <CommerceContext.Provider value={value}>{children}</CommerceContext.Provider>;
}

export function useCommerce() {
  const ctx = useContext(CommerceContext);
  if (!ctx) {
    throw new Error("useCommerce must be used inside CommerceProvider");
  }
  return ctx;
}
