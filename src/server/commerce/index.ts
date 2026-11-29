import "server-only";

import { getDb } from "@/server/db/client";
import { createCommerceRepository, type CommerceRepository } from "./repository";
import { purgeDemoDataIfPresent } from "./seed-defaults";

let purgedPromise: Promise<void> | null = null;

export async function commerceRepository(): Promise<CommerceRepository> {
  const db = await getDb();
  purgedPromise ??= purgeDemoDataIfPresent(db).catch((err) => {
    console.error("Failed to purge demo defaults:", err);
  });
  await purgedPromise;
  return createCommerceRepository(db);
}
