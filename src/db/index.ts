import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env['DATABASE_URL'] || process.env['POSTGRES_URL'];
    const useDiscrete = Boolean(process.env['SQL_HOST']);
    const pgHost = process.env['PGHOST'] || process.env['POSTGRES_HOST'];

    global._postgresPool = new Pool(
      useDiscrete
        ? {
            host: process.env['SQL_HOST'],
            port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined,
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
            ssl: process.env['SQL_SSL'] === 'true' ? { rejectUnauthorized: false } : undefined,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
        : connectionString
          ? {
              connectionString,
              ssl: { rejectUnauthorized: false },
              max: 10,
              connectionTimeoutMillis: 15000,
            }
          : {
              host: pgHost,
              port: process.env['PGPORT'] ? Number(process.env['PGPORT']) : 5432,
              user: process.env['PGUSER'] || process.env['POSTGRES_USER'],
              password: process.env['PGPASSWORD'] || process.env['POSTGRES_PASSWORD'],
              database: process.env['PGDATABASE'] || process.env['POSTGRES_DATABASE'],
              ssl: pgHost ? { rejectUnauthorized: false } : undefined,
              max: 10,
              connectionTimeoutMillis: 15000,
            },
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
