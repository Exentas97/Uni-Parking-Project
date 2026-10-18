#!/usr/bin/env node
/**
 * Local MySQL helper for development and demonstrations.
 *
 *   node scripts/mysql.mjs init   – create a private data directory, databases and app user
 *   node scripts/mysql.mjs start  – start mysqld in the background (127.0.0.1:3306)
 *   node scripts/mysql.mjs stop   – shut the server down cleanly
 *
 * It uses an existing MySQL 8 installation (set MYSQL_BASEDIR if it is not in the
 * default location). Data lives in ./.mysql/data, which is git-ignored.
 * If you already run MySQL as a service, skip this script and point DATABASE_URL at it.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync, openSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

const root = resolve(import.meta.dirname, '..');
const dir = join(root, '.mysql');
const dataDir = join(dir, 'data');
const ini = join(dir, 'my.ini');
const isWin = process.platform === 'win32';

const baseDir =
  process.env.MYSQL_BASEDIR ??
  (isWin ? 'C:/Program Files/MySQL/MySQL Server 8.4' : '/usr/local/mysql');
const bin = (name) => {
  const p = join(baseDir, 'bin', isWin ? `${name}.exe` : name);
  return existsSync(p) ? p : name; // fall back to PATH
};
const posix = (p) => p.replaceAll('\\', '/');

function writeIni() {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    ini,
    [
      '[mysqld]',
      `basedir="${posix(baseDir)}"`,
      `datadir="${posix(dataDir)}"`,
      'port=3306',
      'bind-address=127.0.0.1',
      'character-set-server=utf8mb4',
      'collation-server=utf8mb4_0900_ai_ci',
      "default-time-zone='+00:00'",
      'mysqlx=OFF',
      'log_bin_trust_function_creators=1',
      '',
    ].join('\n'),
  );
}

function ping() {
  return spawnSync(bin('mysqladmin'), ['-uroot', '-h127.0.0.1', 'ping'], { stdio: 'ignore' }).status === 0;
}

async function waitForServer(timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (ping()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function sql(statement) {
  const res = spawnSync(bin('mysql'), ['-uroot', '-h127.0.0.1', '-e', statement], { encoding: 'utf8' });
  if (res.status !== 0) throw new Error(res.stderr);
  return res.stdout;
}

async function start() {
  if (ping()) return console.log('MySQL is already running on 127.0.0.1:3306');
  if (!existsSync(dataDir)) throw new Error('No data directory yet. Run `npm run db:init` first.');
  writeIni();
  const log = openSync(join(dir, 'mysqld.log'), 'a');
  const child = spawn(bin('mysqld'), [`--defaults-file=${ini}`], { detached: true, stdio: ['ignore', log, log] });
  child.unref();
  if (!(await waitForServer())) throw new Error('MySQL did not start. See .mysql/mysqld.log');
  console.log('MySQL started on 127.0.0.1:3306');
}

async function init() {
  writeIni();
  if (!existsSync(dataDir)) {
    console.log('Initializing MySQL data directory…');
    const res = spawnSync(bin('mysqld'), [`--defaults-file=${ini}`, '--initialize-insecure'], { stdio: 'inherit' });
    if (res.status !== 0) throw new Error('mysqld --initialize-insecure failed');
  }
  await start();

  const pwFile = join(dir, '.app-password');
  const password = existsSync(pwFile) ? readFileSync(pwFile, 'utf8').trim() : randomBytes(12).toString('base64url');
  writeFileSync(pwFile, password);

  const dbs = ['smartpark', 'smartpark_test', 'smartpark_shadow'];
  const hosts = ['localhost', '127.0.0.1'];
  sql(
    [
      ...dbs.map((d) => `CREATE DATABASE IF NOT EXISTS ${d} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;`),
      ...hosts.map((h) => `CREATE USER IF NOT EXISTS 'smartpark'@'${h}' IDENTIFIED BY '${password}';`),
      ...hosts.flatMap((h) => dbs.map((d) => `GRANT ALL PRIVILEGES ON ${d}.* TO 'smartpark'@'${h}';`)),
      'FLUSH PRIVILEGES;',
    ].join(' '),
  );

  for (const [file, db] of [['server/.env', 'smartpark'], ['server/.env.test', 'smartpark_test']]) {
    const target = join(root, file);
    if (existsSync(target)) {
      console.log(`${file} already exists — left unchanged.`);
      continue;
    }
    const example = readFileSync(join(root, 'server/.env.example'), 'utf8');
    writeFileSync(
      target,
      example
        .replaceAll('CHANGE_ME_DB_PASSWORD', password)
        .replace(/\/smartpark\?/, `/${db}?`)
        .replace('CHANGE_ME_SESSION_SECRET', randomBytes(32).toString('hex'))
        .replace('NODE_ENV=development', db === 'smartpark_test' ? 'NODE_ENV=test' : 'NODE_ENV=development'),
    );
    console.log(`Wrote ${file}`);
  }
  console.log('Done. Next: npm run db:migrate && npm run db:seed');
}

function stop() {
  const res = spawnSync(bin('mysqladmin'), ['-uroot', '-h127.0.0.1', 'shutdown'], { stdio: 'inherit' });
  if (res.status === 0) console.log('MySQL stopped.');
}

const cmd = process.argv[2];
const actions = { init, start, stop };
if (!actions[cmd]) {
  console.error('Usage: node scripts/mysql.mjs <init|start|stop>');
  process.exit(1);
}
Promise.resolve(actions[cmd]()).catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
