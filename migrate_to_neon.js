/**
 * One-step migration script: copies data from Supabase PostgreSQL (and/or local SQLite)
 * into your Neon PostgreSQL database.
 *
 * Usage:
 *   Set DATABASE_URL (Neon) and optionally SUPABASE_DATABASE_URL (Supabase Session Pooler URI)
 *   in your environment or .env file, then run:
 *     node migrate_to_neon.js
 */
require('dotenv').config();
const {
  isPg,
  initDb,
  migrateFromSupabasePg,
  migrateFromSupabaseRest,
  resetPgSequences
} = require('./server/db');

async function run() {
  if (!isPg) {
    console.error('[MIGRATE] DATABASE_URL is not set. Please set DATABASE_URL to your Neon PostgreSQL connection string.');
    process.exit(1);
  }

  console.log('[MIGRATE] Initializing Neon schema...');
  await initDb();

  const sbDbUrl = (process.env.SUPABASE_DATABASE_URL || '').trim();
  const sbUrl = (process.env.SUPABASE_URL || '').trim();
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

  let copied = 0;
  if (sbDbUrl) {
    copied = await migrateFromSupabasePg(sbDbUrl);
  } else if (sbUrl && sbKey) {
    copied = await migrateFromSupabaseRest(sbUrl, sbKey);
  } else {
    console.log('[MIGRATE] No SUPABASE_DATABASE_URL set; Neon was seeded from local data/stic.db if empty.');
  }

  await resetPgSequences();
  console.log(`[MIGRATE] Migration complete! Total new rows copied from Supabase: ${copied}`);
  process.exit(0);
}

run().catch((err) => {
  console.error('[MIGRATE ERROR]', err);
  process.exit(1);
});
