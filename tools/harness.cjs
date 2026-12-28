'use strict';

// Test harness for the car racing game.
// - Serves the project over HTTP on an ephemeral port.
// - Serves an instrumented copy of the original v1 baseline (tag: v1-baseline)
//   so the refactored game can be measured with exactly the same hooks.
// - Launches the locally installed Playwright Chromium (GPU WebGL when available).

const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const THREE_LOCAL = path.join(ROOT, 'assets', 'vendor', 'three', 'build', 'three.module.js');
const EXE = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
  'C:\\Users\\ANKIT\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASELINE_TAG = 'v1-baseline';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

// Injects the same `window.__game` debug API into the original single-file game.
// The injected copy is only served under /__baseline/index.html for tests; the
// game's physics/gameplay code is untouched except for an early-return pause
// check used by the deterministic fixed-step tests.
function instrumentBaselineHtml() {
  let html = execFileSync('git', ['show', `${BASELINE_TAG}:index.html`], { cwd: ROOT, encoding: 'utf8' });
  html = html.replace(/\r\n/g, '\n');

  const bootAnchor = '    window.__booted = true;\n    animate();';
  if (!html.includes(bootAnchor)) throw new Error('baseline hook anchor not found');
  const hook = `    window.__game = {
      paused: false,
      car,
      keys,
      track: { centerSamples, tangentSamples, halfW, TRACK_SAMPLES, NUM_CHECKPOINTS, CP_WINDOW, checkpointIndices, cyclicDist, nearestTrackInfo },
      getRace: () => ({ state, currentLap, nextCheckpoint, raceTime, lapStart, lastLapTime, bestLap, countdownTimer, goTimer }),
      setState: (v) => { state = v; },
      step: (dt) => updatePhysics(dt),
      startCountdown, resetRace, resetCarToStart,
      getOffTrack: () => offTrack,
    };
    window.__booted = true;
    animate();`;
  html = html.replace(bootAnchor, hook);

  const rafAnchor = '    function animate() {\n      requestAnimationFrame(animate);\n';
  if (!html.includes(rafAnchor)) throw new Error('baseline animate anchor not found');
  html = html.replace(rafAnchor, rafAnchor + '      if (window.__game && window.__game.paused) return;\n');
  return html;
}

function startServer() {
  let baselineHtml = null;
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      if (pathname === '/__baseline/index.html') {
        if (baselineHtml === null) baselineHtml = instrumentBaselineHtml();
        res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
        res.end(baselineHtml);
        return;
      }
      if (pathname === '/') pathname = '/index.html';
      const file = path.normalize(path.join(ROOT, pathname));
      if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500); res.end(String(e));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        port,
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

async function launchBrowser() {
  return chromium.launch({
    executablePath: EXE,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
}

// Opens a game page and waits until it is running. Local three.module.js is
// served in place of the CDN URL so the baseline test does not depend on network.
async function newGamePage(browser, url, { width = 1280, height = 720 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const logs = { consoleErrors: [], consoleWarnings: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => {
    const type = m.type();
    if (type === 'error') logs.consoleErrors.push(m.text());
    else if (type === 'warning') logs.consoleWarnings.push(m.text());
  });
  page.on('pageerror', (e) => logs.pageErrors.push(String(e && e.stack ? e.stack : e)));
  page.on('requestfailed', (r) => {
    const f = r.failure();
    logs.failedRequests.push(`${r.url()} :: ${f ? f.errorText : 'unknown'}`);
  });

  if (fs.existsSync(THREE_LOCAL)) {
    const threeSrc = fs.readFileSync(THREE_LOCAL, 'utf8');
    await page.route('**/three@0.160.0/build/three.module.js', (route) =>
      route.fulfill({ status: 200, contentType: MIME['.js'], body: threeSrc }));
  }

  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__booted === true && !!window.__game, null, { timeout: 30000 });
  return { context, page, logs };
}

// DOM + race snapshot helpers shared by the scripts.
async function domSnapshot(page) {
  return page.evaluate(() => {
    const vis = (id) => {
      const e = document.getElementById(id);
      return e ? !e.classList.contains('hidden') : null;
    };
    const txt = (id) => {
      const e = document.getElementById(id);
      return e ? e.textContent : null;
    };
    return {
      menuVisible: vis('menu'),
      countdownVisible: vis('countdown'),
      finishedVisible: vis('finished'),
      hudVisible: vis('hud'),
      hudMsgVisible: vis('hud-msg'),
      countdownNumber: txt('countdown-number'),
      hudLap: txt('hud-lap'),
      hudTime: txt('hud-time'),
      hudBest: txt('hud-best'),
      hudSpeed: txt('hud-speed'),
      hudMsg: txt('hud-msg'),
      finalTotal: txt('final-total'),
      finalBest: txt('final-best'),
    };
  });
}

function raceSnapshot(page) {
  return page.evaluate(() => window.__game.getRace());
}

function carSnapshot(page) {
  return page.evaluate(() => {
    const g = window.__game;
    const c = g.car;
    return {
      speed: c.speed,
      steer: c.steer,
      yaw: c.yaw,
      x: c.pos.x,
      y: c.pos.y,
      z: c.pos.z,
      offTrack: g.getOffTrack ? g.getOffTrack() : null,
    };
  });
}

module.exports = {
  ROOT,
  EXE,
  MIME,
  startServer,
  launchBrowser,
  newGamePage,
  domSnapshot,
  raceSnapshot,
  carSnapshot,
  instrumentBaselineHtml,
};
