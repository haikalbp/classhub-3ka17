const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

function resolveSslConfig() {
  const explicitSsl = process.env.DB_SSL?.trim().toLowerCase();
  if (explicitSsl === 'false' || explicitSsl === '0') return false;
  if (explicitSsl === 'true' || explicitSsl === '1') {
    return { rejectUnauthorized: false };
  }

  const connectionString = process.env.DATABASE_URL?.trim();
  if (connectionString) {
    const isLocalUrl = /localhost|127\.0\.0\.1/i.test(connectionString);
    return isLocalUrl ? false : { rejectUnauthorized: false };
  }

  const host = process.env.DB_HOST?.trim() || 'localhost';
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  if (!isLocalHost && process.env.NODE_ENV === 'production') {
    return { rejectUnauthorized: false };
  }

  return false;
}

const ssl = resolveSslConfig();
const poolConfig = process.env.DATABASE_URL?.trim()
  ? {
      connectionString: process.env.DATABASE_URL.trim(),
      ssl,
    }
  : {
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      host: process.env.DB_HOST,
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
      database: process.env.DB_NAME,
      ssl,
    };

const pool = new Pool(poolConfig);

module.exports = pool;
