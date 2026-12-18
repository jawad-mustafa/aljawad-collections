require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');
const { usingSupabase } = require('./config/storage');

const PORT = process.env.PORT || 5000;

// sync() creates missing tables but never changes existing columns. Small upgrades go here,
// so an existing Supabase database is fixed automatically on the next start.
async function upgradeSchema() {
  if (sequelize.getDialect() !== 'postgres') return; // SQLite does not enforce text lengths
  const [[col]] = await sequelize.query(
    "select character_maximum_length as len from information_schema.columns where table_name = 'orders' and column_name = 'paymentRef'"
  );
  if (col && col.len && col.len < 100) {
    await sequelize.query('ALTER TABLE "orders" ALTER COLUMN "paymentRef" TYPE VARCHAR(100)');
    console.log('Upgraded orders.paymentRef to 100 characters (needed for Safepay)');
  }
}

(async () => {
  try {
    console.log(`Database: ${sequelize.describe()}`);
    await sequelize.authenticate();
    await sequelize.sync();
    await upgradeSchema();
    console.log(`Images:   ${usingSupabase() ? 'Supabase Storage' : 'local backend/uploads folder'}`);
    app.listen(PORT, () => console.log(`Al Jawad Collections API running at http://localhost:${PORT}/api`));
  } catch (err) {
    console.error('Failed to start:', err.message);
    const hint = sequelize.hint(err);
    if (hint) console.error('Hint:', hint);
    process.exit(1);
  }
})();