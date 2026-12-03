'use strict';
const mysql = require('mysql2/promise');
const env = require('./env');

const POOL_OPTS = {
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: '+07:00',
  dateStrings: true,
};

// แก้ไขเฉพาะฟังก์ชัน createPool ในไฟล์ backend/src/config/db.js
const createPool = (cfg, name) => {
  // กรองเอาเฉพาะ property ที่ mysql2 รู้จัก
  const mysqlConfig = {
    host: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.user,
    password: cfg.password,
    ...POOL_OPTS
  };
  
  const pool = mysql.createPool(mysqlConfig);
  pool.on?.('error', err => console.error(`[${name}] pool error`, err.message));
  return pool;
};

const hiPool = createPool(env.hi, 'HI');
const hosxpPool = createPool(env.hosxp, 'HOSXP');
const appPool = createPool(env.app, 'APP');

async function testConnections() {
  for (const [name, pool] of [['HI', hiPool], ['HOSXP', hosxpPool], ['APP', appPool]]) {
    try {
      const conn = await pool.getConnection();
      await conn.ping();
      conn.release();
      console.log(`[DB] ${name} connected`);
    } catch (e) {
      console.error(`[DB] ${name} FAILED: ${e.message}`);
    }
  }
}

module.exports = { hiPool, hosxpPool, appPool, testConnections };