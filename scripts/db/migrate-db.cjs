require('dotenv').config();
const pg = require('pg');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

console.log('Running ALTER TABLE public.sessions migration...');
pool.query(`
  ALTER TABLE public.sessions
    ADD COLUMN IF NOT EXISTS device_metadata JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS app_mode TEXT NOT NULL DEFAULT 'normal',
    ADD COLUMN IF NOT EXISTS cohort_code TEXT
`)
  .then(() => {
    console.log('✅ Migration succeeded: device_metadata, app_mode, and cohort_code columns ready on public.sessions table!');
    pool.end();
  })
  .catch(e => {
    console.error('❌ Migration failed:', e.message);
    pool.end();
  });
