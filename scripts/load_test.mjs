import net from 'node:net';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import WebSocket from 'ws';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const addr = s.address();
      s.close(() => resolve(addr.port));
    });
    s.on('error', reject);
  });
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

function httpGet(port, urlPath) {
  const t0 = performance.now();
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: urlPath, headers: { 'Accept-Encoding': 'gzip' } }, (res) => {
      res.resume();
      res.on('end', () => resolve({ ok: res.statusCode === 200, ms: performance.now() - t0 }));
    });
    req.on('error', () => resolve({ ok: false, ms: performance.now() - t0 }));
  });
}

async function main() {
  const port = await getFreePort();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'steppe-load-'));
  const child = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(port), DATA_DIR: tempDir, DATABASE_URL: '' },
    stdio: 'ignore',
  });

  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      const h = await httpGet(port, '/api/health');
      if (h.ok) { ready = true; break; }
      await sleep(80);
    }
    if (!ready) throw new Error('Local server failed to start for load test');

    const totalRequests = 120;
    const concurrency = 20;
    const latencies = [];
    let errors = 0;
    const tStart = performance.now();

    let sent = 0;
    const worker = async () => {
      while (sent < totalRequests) {
        sent += 1;
        const r = await httpGet(port, sent % 2 === 0 ? '/api/rooms' : '/api/v1/catalog');
        latencies.push(r.ms);
        if (!r.ok) errors += 1;
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
    const totalSec = (performance.now() - tStart) / 1000;
    latencies.sort((a, b) => a - b);
    const avg = latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length);

    // Quick WS room creation burst (10 concurrent sockets)
    const wsStart = performance.now();
    const wsResults = await Promise.all(
      Array.from({ length: 10 }, (_, idx) => new Promise((resolve) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
        const t0 = performance.now();
        ws.on('open', () => ws.send(JSON.stringify({ type: 'create_room', name: `Bot${idx}`, timeLimitSec: 600 })));
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'room_joined') {
            ws.close();
            resolve({ ok: true, ms: performance.now() - t0 });
          }
        });
        ws.on('error', () => resolve({ ok: false, ms: performance.now() - t0 }));
      }))
    );
    const wsOk = wsResults.filter((r) => r.ok).length;
    const wsTimes = wsResults.map((r) => r.ms).sort((a, b) => a - b);

    console.info(JSON.stringify({
      scope: 'local-only (never production)',
      http: {
        totalRequests,
        concurrency,
        throughputReqPerSec: Number((totalRequests / totalSec).toFixed(1)),
        avgMs: Number(avg.toFixed(2)),
        p95Ms: percentile(latencies, 95),
        p99Ms: percentile(latencies, 99),
        errorRatePct: Number(((errors / totalRequests) * 100).toFixed(2)),
      },
      wsCreateRoom: {
        total: 10,
        succeeded: wsOk,
        elapsedMs: Number((performance.now() - wsStart).toFixed(2)),
        p95Ms: percentile(wsTimes, 95),
      },
    }, null, 2));
  } finally {
    child.kill('SIGTERM');
    await sleep(200);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
