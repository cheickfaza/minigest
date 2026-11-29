import "server-only";

import { getDb } from "@/server/db/client";
import { createCommerceRepository, type CommerceRepository } from "./repository";
import { ensureCommerceSeeded } from "./seed-defaults";

let seededPromise: Promise<void> | null = null;

export async function commerceRepository(): Promise<CommerceRepository> {
  const db = await getDb();
  seededPromise ??= ensureCommerceSeeded(db).catch((err) => {
    console.error("Failed to seed commerce defaults:", err);
  });
  await seededPromise;
  return createCommerceRepository(db);
}
