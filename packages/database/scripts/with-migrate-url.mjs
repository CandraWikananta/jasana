/**
 * Menjalankan prisma CLI dengan DATABASE_URL diganti URL migrasi (usulan D432).
 *
 * Runtime API memakai transaction pooler Supabase (port 6543, pgbouncer=true).
 * Prisma migrate, status, reset, dan studio butuh koneksi sesi (port 5432),
 * jadi URL-nya dipisah ke MIGRATE_DATABASE_URL. `directUrl` tidak didukung
 * Prisma 6.19, maka penggantiannya di sini, hanya untuk proses prisma ini.
 *
 * Pemakaian:  node scripts/with-migrate-url.mjs [KEY=VALUE ...] -- <argumen prisma>
 *
 * Urutan prioritas (nilai kosong dianggap tidak ada):
 *   1. MIGRATE_DATABASE_URL dari shell
 *   2. DATABASE_URL dari shell
 *   3. MIGRATE_DATABASE_URL dari .env root
 *   4. DATABASE_URL dari .env root
 * Shell menang, sama seperti dotenv: `$env:DATABASE_URL=<jasana_test>; npm run db:deploy`
 * tetap mengarah ke jasana_test, tidak diam-diam ke Supabase.
 *
 * Tanpa dependency: .env root dibaca dengan util.parseEnv bawaan Node (>= 20.12).
 */

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parseEnv } from 'node:util';

const KEYS = ['MIGRATE_DATABASE_URL', 'DATABASE_URL'];

function present(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** @returns {{ url: string, key: string, origin: 'shell' | '.env' } | null} */
export function resolveMigrateUrl(shellEnv, fileEnv) {
  for (const [env, origin] of [[shellEnv, 'shell'], [fileEnv, '.env']]) {
    for (const key of KEYS) {
      const url = present(env?.[key]);
      if (url) return { url, key, origin };
    }
  }
  return null;
}

/** host:port/db tanpa user, password, dan query string. */
export function describeTarget(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`;
  } catch {
    return '(URL tidak terbaca)';
  }
}

function readRootEnv() {
  // scripts/ -> packages/database -> packages -> root
  const path = resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env');
  if (!existsSync(path)) return {};
  // Buang BOM, kalau tidak kunci di baris pertama tidak dikenali.
  const parsed = parseEnv(readFileSync(path, 'utf8').replace(/^﻿/, ''));
  return Object.fromEntries(KEYS.map((key) => [key, parsed[key]]));
}

function main(argv) {
  const separator = argv.indexOf('--');
  if (separator === -1) {
    console.error('Pemakaian: node scripts/with-migrate-url.mjs [KEY=VALUE ...] -- <argumen prisma>');
    process.exit(1);
  }
  const extraEnv = {};
  for (const pair of argv.slice(0, separator)) {
    const eq = pair.indexOf('=');
    if (eq <= 0) {
      console.error(`Argumen sebelum "--" harus KEY=VALUE, dapat "${pair}".`);
      process.exit(1);
    }
    extraEnv[pair.slice(0, eq)] = pair.slice(eq + 1);
  }

  const target = resolveMigrateUrl(process.env, readRootEnv());
  if (!target) {
    console.error('MIGRATE_DATABASE_URL dan DATABASE_URL kosong, di shell maupun di .env root.');
    process.exit(1);
  }
  console.error(`[migrate-url] sumber: ${target.key} (${target.origin}), target: ${describeTarget(target.url)}`);

  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const child = spawn(process.execPath, [cli, ...argv.slice(separator + 1)], {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv, DATABASE_URL: target.url },
  });
  child.on('error', (error) => {
    console.error(`Gagal menjalankan prisma: ${error.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
