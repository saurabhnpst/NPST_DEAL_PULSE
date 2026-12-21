#!/usr/bin/env node
/**
 * Use Docker/existing MinIO on :9000 when healthy; otherwise start the local binary (start-minio.mjs).
 */
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { resolve } from 'path';

const backendRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const healthUrl = 'http://127.0.0.1:9000/minio/health/live';

async function isMinioReachable() {
  try {
    const res = await fetch(healthUrl, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

if (await isMinioReachable()) {
  console.log('MinIO is already listening on http://127.0.0.1:9000 — using existing instance (Docker).');
  process.exit(0);
}

console.log('No MinIO on :9000 — starting local MinIO binary…');
const child = spawn('node', ['scripts/start-minio.mjs'], {
  cwd: backendRoot,
  stdio: 'inherit',
  env: process.env,
});
child.on('exit', (code) => process.exit(code ?? 0));