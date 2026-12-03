import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const API_DIR = path.resolve(process.cwd(), 'apps/api');
const PORT = 3199;
const HOST = '127.0.0.1';
const BASE_URL = `http://${HOST}:${PORT}/api/v1`;
const CONCURRENCY = 200;
const READ_REQUESTS = 2000;
const WRITE_REQUESTS = 400;

const agent = new http.Agent({ keepAlive: true, maxSockets: CONCURRENCY });

function httpRequest(method, reqPath, headers = {}, bodyStr = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: HOST,
        port: PORT,
        path: `/api/v1${reqPath}`,
        method,
        agent,
        headers: bodyStr
          ? { ...headers, 'Content-Length': Buffer.byteLength(bodyStr) }
          : headers,
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      },
    );
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function runPool(total, concurrency, taskFn) {
  const latencies = [];
  let ok = 0;
  let errors = 0;
  let cursor = 0;
  const startedAt = performance.now();

  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= total) return;
      const t0 = performance.now();
      try {
        const status = await taskFn(idx);
        latencies.push(performance.now() - t0);
        if (status >= 200 && status < 300) ok += 1;
        else errors += 1;
      } catch {
        latencies.push(performance.now() - t0);
        errors += 1;
      }
    }
  });

  await Promise.all(workers);
  const totalSec = (performance.now() - startedAt) / 1000;
  latencies.sort((a, b) => a - b);
  return {
    total,
    ok,
    errors,
    rps: Number((total / totalSec).toFixed(1)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
  };
}

async function waitForApi() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`${BASE_URL}/hackathons/directory`);
      if (res.ok) return;
    } catch {
      // Attente démarrage serveur
    }
    await delay(500);
  }
  throw new Error("L'API de charge n'a pas répondu à temps sur le port 3199");
}

async function main() {
  const child = spawn('node', ['dist/main.js'], {
    cwd: API_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(PORT),
      E2E_THROTTLE_LIMIT: '50000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrLog = '';
  child.stderr.on('data', (chunk) => {
    stderrLog += chunk.toString();
  });

  try {
    await waitForApi();

    const { PrismaClient } = await import(path.join(API_DIR, 'node_modules/@prisma/client/index.js'));
    const prisma = new PrismaClient();
    const runTag = randomUUID().slice(0, 8);
    const email = `load-${runTag}@test.fasohack.bf`;
    const password = 'LoadTest!2026#Password';

    const regRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        firstName: 'Load',
        lastName: 'Runner',
        profileType: 'STUDENT',
        globalRole: 'USER',
        termsAccepted: true,
        privacyAccepted: true,
      }),
    });
    if (regRes.status !== 201) {
      throw new Error(`Échec inscription benchmark: HTTP ${regRes.status}`);
    }

    await prisma.user.updateMany({ where: { email }, data: { status: 'ACTIVE' } });
    await prisma.$disconnect();

    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!loginRes.ok) {
      throw new Error(`Échec login benchmark: HTTP ${loginRes.status}`);
    }
    const cookieHeader = (loginRes.headers.getSetCookie?.() ?? [])
      .map((c) => c.split(';')[0])
      .filter((c) => c.startsWith('access_token='))
      .join('; ');

    const teamRes = await fetch(`${BASE_URL}/teams`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ name: `BenchTeam-${runTag}` }),
    });
    const team = await teamRes.json();

    // Préchauffage du pool PostgreSQL et des connexions keep-alive
    await runPool(CONCURRENCY, CONCURRENCY, () => httpRequest('GET', '/hackathons/directory?page=1&limit=9'));

    console.log(`\n=== Test de charge §11.2 (Concurrence = ${CONCURRENCY}) ===`);
    const readStats = await runPool(READ_REQUESTS, CONCURRENCY, () =>
      httpRequest('GET', '/hackathons/directory?page=1&limit=9'),
    );
    console.log('LECTURE (cible p95 < 500 ms) :', JSON.stringify(readStats));

    const writeStats = await runPool(WRITE_REQUESTS, CONCURRENCY, (idx) =>
      httpRequest(
        'PATCH',
        `/teams/${team.id}`,
        { 'Content-Type': 'application/json', Cookie: cookieHeader },
        JSON.stringify({ description: `Benchmark write #${idx}` }),
      ),
    );
    console.log('ÉCRITURE (cible p95 < 1000 ms) :', JSON.stringify(writeStats));

    if (readStats.errors > 0 || writeStats.errors > 0) {
      throw new Error(`Erreurs HTTP détectées : read=${readStats.errors}, write=${writeStats.errors}`);
    }
    if (readStats.p95Ms >= 500) {
      throw new Error(`Cible §11.2 lecture dépassée : p95=${readStats.p95Ms} ms >= 500 ms`);
    }
    if (writeStats.p95Ms >= 1000) {
      throw new Error(`Cible §11.2 écriture dépassée : p95=${writeStats.p95Ms} ms >= 1000 ms`);
    }

    console.log('\nSUCCÈS §11.2 : cibles lecture (<500ms) et écriture (<1000ms) respectées à 200 connexions simultanées.');
  } finally {
    agent.destroy();
    child.kill('SIGTERM');
    if (stderrLog.trim().length > 0) {
      console.error(stderrLog);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
