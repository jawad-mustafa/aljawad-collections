// npm run migrate:supabase
// Copies everything from the local SQLite file (users, products, orders, reviews...) into the
// Supabase database named in DATABASE_URL. Run it once, after the tables are empty.
// Add --force to wipe the Supabase tables first.
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const { Sequelize, QueryTypes, DataTypes } = require('sequelize');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is empty. Put your Supabase Session pooler string in .env first.');
  process.exit(1);
}

const sourceFile = path.resolve(__dirname, '../..', process.env.DB_STORAGE || './data/aljawad.sqlite');
if (!fs.existsSync(sourceFile)) {
  console.error(`No local database found at ${sourceFile}. Nothing to copy: run "npm run seed" instead.`);
  process.exit(1);
}

const models = require('../models'); // connects to Supabase (DATABASE_URL is set)
const target = models.sequelize;
const source = new Sequelize({ dialect: 'sqlite', storage: sourceFile, logging: false });

// Parents before children, so foreign keys are satisfied
const ORDER = ['User', 'Product', 'Variant', 'CartItem', 'WishlistItem', 'Review', 'Order', 'OrderItem'];

function convert(Model, row) {
  const out = {};
  for (const [key, attr] of Object.entries(Model.rawAttributes)) {
    if (!(key in row)) continue;
    let v = row[key];
    if (v !== null && attr.type instanceof DataTypes.BOOLEAN) v = v === true || v === 1 || v === '1';
    if (v !== null && attr.type instanceof DataTypes.JSON && typeof v === 'string') {
      try { v = JSON.parse(v); } catch { /* keep text */ }
    }
    if (v !== null && attr.type instanceof DataTypes.DATE) v = new Date(v);
    out[key] = v;
  }
  return out;
}

(async () => {
  const force = process.argv.includes('--force');
  try {
    await target.authenticate();
    console.log(`Copying ${sourceFile}\n     to ${target.describe()}\n`);
    await target.sync({ force });

    const existing = await models.User.count();
    if (existing > 0 && !force) {
      console.error(`Supabase already has ${existing} users. Run "npm run migrate:supabase -- --force" to replace everything.`);
      process.exit(1);
    }

    await target.transaction(async (t) => {
      for (const name of ORDER) {
        const Model = models[name];
        const table = Model.getTableName();
        const rows = await source.query(`SELECT * FROM "${table}"`, { type: QueryTypes.SELECT }).catch(() => []);
        if (rows.length) {
          // hooks off: passwords are already hashed; validate off: data was valid locally
          await Model.bulkCreate(rows.map((r) => convert(Model, r)), { transaction: t, hooks: false, validate: false });
          // Postgres id counters must continue after the copied ids
          await target.query(
            `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 0) + 1, false)`,
            { transaction: t }
          );
        }
        console.log(`  ${table.padEnd(15)} ${rows.length} rows`);
      }
    });
    console.log('\nDone. Your local data is now in Supabase.');
  } catch (err) {
    console.error('\nMigration failed, nothing was saved:', err.message);
    const hint = target.hint(err);
    if (hint) console.error('Hint:', hint);
    process.exitCode = 1;
  } finally {
    await source.close();
    await target.close();
  }
})();
