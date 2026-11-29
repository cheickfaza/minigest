/**
 * Cleans any fictional demo data from the database so the user starts with a clean slate.
 */
import "dotenv/config";

import { purgeDemoDataIfPresent } from "../src/server/commerce/seed-defaults";
import { createDatabase } from "../src/server/db/factory";

async function main() {
  const db = await createDatabase({ url: process.env.DATABASE_URL, migrateLocal: true });
  await purgeDemoDataIfPresent(db);
  console.log("✓ Database cleaned of fictional demo data (100% ready for real production records).");
}

main().catch((err) => {
  console.error("✗ Cleanup failed:", err);
  process.exit(1);
});
