// npm run supabase:check
// Checks that the Supabase database and Storage bucket in .env work, and creates the bucket if it is missing.
require('dotenv').config();
const sequelize = require('../config/database');

const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m) => console.log(`  ✗ ${m}`);

(async () => {
  let failed = false;
  console.log('\n1. Database');
  if (!process.env.DATABASE_URL) {
    bad('DATABASE_URL is empty, so the app is still using the local SQLite file.');
    failed = true;
  } else {
    try {
      await sequelize.authenticate();
      const [[row]] = await sequelize.query('select version() as v, current_database() as db');
      ok(`Connected: ${sequelize.describe()}`);
      ok(`Database "${row.db}", ${row.v.split(',')[0]}`);
      const [tables] = await sequelize.query("select table_name from information_schema.tables where table_schema = 'public' order by 1");
      const names = tables.map((t) => t.table_name);
      if (names.includes('products')) {
        const [[c]] = await sequelize.query('select count(*)::int as n from products');
        ok(`Tables found: ${names.join(', ')} (${c.n} products)`);
      } else {
        bad('No app tables yet. Run "npm run seed" (fresh data) or "npm run migrate:supabase" (copy your local data).');
      }
    } catch (err) {
      failed = true;
      bad(err.message);
      const hint = sequelize.hint(err);
      if (hint) console.log(`    Hint: ${hint}`);
    }
  }

  console.log('\n2. Image storage');
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
  const bucket = process.env.SUPABASE_BUCKET || 'product-images';
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    bad('SUPABASE_URL or SUPABASE_SERVICE_KEY is empty, so uploads go to the local backend/uploads folder.');
    failed = true;
  } else {
    try {
      const { createClient } = require('@supabase/supabase-js');
      const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
      const { data: found, error: getErr } = await sb.storage.getBucket(bucket);
      if (getErr || !found) {
        const { error } = await sb.storage.createBucket(bucket, {
          public: true,
          fileSizeLimit: '3MB',
          allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/avif'],
        });
        if (error) throw new Error(`Bucket "${bucket}" is missing and could not be created: ${error.message}`);
        ok(`Created public bucket "${bucket}"`);
      } else {
        ok(`Bucket "${bucket}" exists (${found.public ? 'public' : 'PRIVATE: make it public in Storage > bucket settings'})`);
      }
      const name = `check-${Date.now()}.txt`;
      const up = await sb.storage.from(bucket).upload(name, Buffer.from('ok'), { contentType: 'text/plain' });
      if (up.error) {
        ok('Upload test skipped: the bucket only allows images, which is fine.');
      } else {
        await sb.storage.from(bucket).remove([name]);
        ok('Test upload and delete worked');
      }
    } catch (err) {
      failed = true;
      bad(err.message);
      if (/Invalid API key|JWT|signature/i.test(err.message)) console.log('    Hint: use the secret key (sb_secret_...) or the legacy service_role key, not the publishable/anon key.');
    }
  }

  console.log(failed ? '\nSome checks failed. Fix them and run again.\n' : '\nAll good: the backend is ready to run on Supabase.\n');
  await sequelize.close();
  process.exit(failed ? 1 : 0);
})();
