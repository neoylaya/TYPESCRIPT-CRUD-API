// src/_helpers/db.ts
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { Sequelize } from 'sequelize';

export interface Database {
  User: any; // We'll type this properly after creating the model
}

export const db: Database = {} as Database;

interface DbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

// Local development reads config.json (gitignored). Hosted deployments set
// DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME as environment variables.
function loadConfig(): DbConfig {
  const file = path.resolve(__dirname, '../../config.json');
  const local = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).database ?? {} : {};
  return {
    host: process.env.DB_HOST || local.host || 'localhost',
    port: Number(process.env.DB_PORT || local.port || 3306),
    user: process.env.DB_USER || local.user || 'root',
    password: process.env.DB_PASSWORD ?? local.password ?? '',
    database: process.env.DB_NAME || local.database || 'typescript_crud_api',
  };
}

// Cloud MySQL hosts (Aiven, TiDB, etc.) require TLS. Set DB_SSL=true to enable
// it, and DB_CA to the provider's CA certificate (PEM) to verify the server.
function sslOptions() {
  if (process.env.DB_SSL !== 'true') return undefined;
  return process.env.DB_CA ? { ca: process.env.DB_CA } : { rejectUnauthorized: false };
}

export async function initialize(): Promise<void> {
  const { host, port, user, password, database } = loadConfig();
  const ssl = sslOptions();

  // Create database if it doesn't exist
  const connection = await mysql.createConnection({ host, port, user, password, ssl });
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\`;`);
  await connection.end();

  // Connect to database with Sequelize
  const sequelize = new Sequelize(database, user, password, {
    host,
    port,
    dialect: 'mysql',
    dialectOptions: ssl ? { ssl } : {},
    logging: false,
  });

  // Initialize models
  const { default: userModel } = await import('../users/user.model');
  db.User = userModel(sequelize);

  // Create missing tables. Altering existing ones on every start is off by
  // default: it fails on TiDB ("can't change column constraint (UNIQUE KEY)")
  // and is risky in production. Set DB_SYNC_ALTER=true locally if you change a model.
  await sequelize.sync({ alter: process.env.DB_SYNC_ALTER === 'true' });

  console.log('✅ Database initialized and models synced');
}
