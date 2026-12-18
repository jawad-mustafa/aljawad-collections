const path = require('path');
const fs = require('fs');
const { Sequelize, Op } = require('sequelize');
const pg = require('pg'); // loaded directly so Vercel includes it in the bundle

const logging = process.env.DB_LOGGING === 'true' ? console.log : false;

let sequelize;

if (process.env.DATABASE_URL) {
  // Cloud: PostgreSQL on Supabase (Session pooler, port 5432). Supabase requires SSL.
  const useSsl = process.env.DB_SSL !== 'false';
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    dialectModule: pg,
    logging,
    dialectOptions: {
      ...(useSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {}),
      keepAlive: true,
      connectionTimeoutMillis: 15000,
    },
    // The free Supabase pooler allows a limited number of connections: keep the pool small
    pool: { max: Number(process.env.DB_POOL_MAX) || 5, min: 0, idle: 10000, acquire: 30000 },
    retry: { max: 3 },
  });
} else {
  // Local development: a SQLite file, no database server needed
  const storage = path.resolve(__dirname, '../..', process.env.DB_STORAGE || './data/aljawad.sqlite');
  fs.mkdirSync(path.dirname(storage), { recursive: true });
  sequelize = new Sequelize({ dialect: 'sqlite', storage, logging });
}

// Case-insensitive "contains" search that works on both databases
sequelize.likeOp = () => (sequelize.getDialect() === 'postgres' ? Op.iLike : Op.like);

// Which database is in use, for log messages (never prints the password)
sequelize.describe = () => {
  if (!process.env.DATABASE_URL) return 'SQLite (local file)';
  try {
    const u = new URL(process.env.DATABASE_URL);
    return `PostgreSQL at ${u.hostname}:${u.port || 5432} as ${decodeURIComponent(u.username)}`;
  } catch {
    return 'PostgreSQL (DATABASE_URL could not be read: check its format)';
  }
};

// Turns common Supabase connection errors into a hint the developer can act on
sequelize.hint = (err) => {
  const m = `${err?.message || ''} ${err?.original?.code || err?.parent?.code || ''}`;
  if (/password authentication failed/i.test(m)) return 'Wrong database password. Reset it in Supabase > Connect > "Reset your database password", then update DATABASE_URL.';
  if (/Tenant or user not found/i.test(m)) return 'The user name in DATABASE_URL is wrong. For the Session pooler it must be postgres.<project-ref>, exactly as shown in Supabase > Connect.';
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return 'The database host name could not be found. Check DATABASE_URL and your internet connection.';
  if (/ENETUNREACH|EHOSTUNREACH/i.test(m) || /db\..*\.supabase\.co/.test(process.env.DATABASE_URL || ''))
    return 'You may be using the "Direct connection" string, which needs IPv6. Use the "Session pooler" string from Supabase > Connect instead.';
  if (/ETIMEDOUT|timeout/i.test(m)) return 'The connection timed out. The Supabase project may be paused: open it in the dashboard and click "Restore project".';
  if (/self.signed|certificate/i.test(m)) return 'SSL problem. Keep DB_SSL empty (SSL on) for Supabase.';
  return null;
};

module.exports = sequelize;
