#!/usr/bin/env node
/**
 * Deterministic Headless Chrome + FFmpeg frame renderer for UnwrittenChapters demo video.
 * Renders across parallel browser pages and pipes ordered frames into FFmpeg stdin.
 *
 * Usage:
 *   node render_video.js           -> 1920x1080 @ 24fps (output/unwrittenchapters_demo.mp4)
 *   node render_video.js --preview -> 1280x720 @ 12fps (output/unwrittenchapters_preview.mp4)
 *   node render_video.js --png     -> lossless PNG frame pipe instead of JPEG q95
 */

import { execSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const argv = process.argv.slice(2);
const args = new Set(argv);
const isPreview = args.has('--preview');
const usePng = args.has('--png');
const workersArg = argv.find((a) => a.startsWith('--workers='));
const WORKER_COUNT = Math.max(1, Math.min(8, workersArg ? parseInt(workersArg.split('=')[1], 10) || 4 : 4));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.css': 'text/css; charset=utf-8',
};

function findChromePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  throw new Error('Could not locate Google Chrome or Edge executable. Set CHROME_PATH.');
}

function findFfmpegPath() {
  try {
    const out = execSync(
      'python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"',
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
    if (out && fs.existsSync(out)) return out;
  } catch {
    // Fallback to system ffmpeg
  }
  return 'ffmpeg';
}

function startStaticServer() {
  const logoSvgPath = path.resolve(__dirname, '..', 'public', 'logo.svg');
  const logoPngPath = path.resolve(__dirname, '..', 'public', 'logo.png');
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    let filePath;
    if (reqPath === '/logo.svg' && fs.existsSync(logoSvgPath)) {
      filePath = logoSvgPath;
    } else if (reqPath === '/logo.png' && fs.existsSync(logoPngPath)) {
      filePath = logoPngPath;
    } else {
      const safeRel = path.normalize(reqPath === '/' ? 'player.html' : reqPath.replace(/^\/+/, ''));
      filePath = path.resolve(__dirname, safeRel);
      if (!filePath.startsWith(__dirname)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function createWorkerBrowser(chromePath, pageUrl, width, height) {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: 'new',
    protocolTimeout: 120000,
    defaultViewport: { width, height, deviceScaleFactor: 1 },
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      `--window-size=${width},${height}`,
    ],
  });
  const page = await browser.newPage();
  page.on('pageerror', (err) => console.error('[Page Error]', err.message));
  await page.goto(pageUrl, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__PLAYER_READY__ === true || window.__PLAYER_ERROR__, {
    timeout: 60000,
  });
  const bootError = await page.evaluate(() => window.__PLAYER_ERROR__ || null);
  if (bootError) throw new Error(`Player failed to initialize: ${bootError}`);
  if (isPreview) {
    await page.addStyleTag({
      content: `#stage-scaler { transform: scale(${(width / 1920).toFixed(6)}) !important; transform-origin: 0 0 !important; }`,
    });
  }
  const cdp = await page.createCDPSession();
  return { browser, page, cdp };
}

async function main() {
  const timelinePath = path.join(__dirname, 'timeline.json');
  const audioPath = path.join(__dirname, 'audio', 'master_audio.mp3');
  const outputDir = path.join(__dirname, 'output');
  fs.mkdirSync(outputDir, { recursive: true });

  if (!fs.existsSync(timelinePath)) {
    throw new Error('timeline.json not found. Run generate_audio.py first.');
  }
  if (!fs.existsSync(audioPath)) {
    throw new Error('audio/master_audio.mp3 not found. Run generate_audio.py first.');
  }

  const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));
  const fps = isPreview ? 12 : timeline.fps || 24;
  const width = isPreview ? 1280 : 1920;
  const height = isPreview ? 720 : 1080;
  const duration = Number(timeline.duration);
  const totalFrames = Math.ceil(duration * fps);
  const outFile = path.join(
    outputDir,
    isPreview ? 'unwrittenchapters_preview.mp4' : 'unwrittenchapters_demo.mp4'
  );

  const chromePath = findChromePath();
  const ffmpegExe = findFfmpegPath();
  const { server, port } = await startStaticServer();
  const pageUrl = `http://127.0.0.1:${port}/player.html?render=1`;

  console.log(`Chrome:   ${chromePath}`);
  console.log(`FFmpeg:   ${ffmpegExe}`);
  console.log(`Stage:    ${pageUrl}`);
  console.log(`Target:   ${width}x${height} @ ${fps}fps, ${totalFrames} frames (${duration.toFixed(2)}s), workers=${WORKER_COUNT}`);
  console.log(`Output:   ${outFile}`);

  const workers = [];
  try {
    for (let w = 0; w < WORKER_COUNT; w++) {
      workers.push(await createWorkerBrowser(chromePath, pageUrl, width, height));
    }

    const inputCodec = usePng ? 'png' : 'mjpeg';
    const ffmpegArgs = [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', inputCodec,
      '-framerate', String(fps),
      '-i', 'pipe:0',
      '-i', audioPath,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', isPreview ? '23' : '19',
      '-preset', isPreview ? 'veryfast' : 'fast',
      '-movflags', '+faststart',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      outFile,
    ];

    const ffmpegProc = spawn(ffmpegExe, ffmpegArgs, { stdio: ['pipe', 'inherit', 'pipe'] });
    let ffmpegErr = '';
    ffmpegProc.stderr.on('data', (chunk) => {
      ffmpegErr += chunk.toString();
    });

    const pendingFrames = new Map();
    let nextDispatch = 0;
    let nextFlush = 0;
    let flushing = false;
    let flushWaiters = [];
    const startTime = Date.now();
    const MAX_AHEAD = WORKER_COUNT * 3;

    async function flushOrderedFrames() {
      if (flushing) return;
      flushing = true;
      try {
        while (pendingFrames.has(nextFlush)) {
          const buf = pendingFrames.get(nextFlush);
          pendingFrames.delete(nextFlush);
          if (!ffmpegProc.stdin.write(buf)) {
            await once(ffmpegProc.stdin, 'drain');
          }
          nextFlush += 1;

          if (nextFlush % fps === 0 || nextFlush === totalFrames) {
            const pct = ((nextFlush / totalFrames) * 100).toFixed(1);
            const elapsed = (Date.now() - startTime) / 1000;
            const eta = nextFlush > 0 ? ((elapsed / nextFlush) * (totalFrames - nextFlush)).toFixed(1) : '...';
            process.stdout.write(
              `\rRendering frame ${nextFlush}/${totalFrames} (${pct}%) · elapsed ${elapsed.toFixed(1)}s · ETA ${eta}s   `
            );
          }

          const waiters = flushWaiters;
          flushWaiters = [];
          waiters.forEach((r) => r());
        }
      } finally {
        flushing = false;
      }
    }

    async function runWorker({ page, cdp }) {
      while (true) {
        while (nextDispatch - nextFlush >= MAX_AHEAD && nextDispatch < totalFrames) {
          await new Promise((resolve) => flushWaiters.push(resolve));
        }
        if (nextDispatch >= totalFrames) return;
        const idx = nextDispatch++;
        const ts = idx / fps;

        await page.evaluate(
          (t) =>
            new Promise((resolve) => {
              window.seekTo(t);
              let done = false;
              const finish = () => {
                if (!done) {
                  done = true;
                  resolve();
                }
              };
              setTimeout(finish, 80);
              requestAnimationFrame(() => requestAnimationFrame(finish));
            }),
          ts
        );

        const shotParams = usePng
          ? { format: 'png' }
          : { format: 'jpeg', quality: 95, optimizeForSpeed: true };
        const { data } = await cdp.send('Page.captureScreenshot', shotParams);
        pendingFrames.set(idx, Buffer.from(data, 'base64'));
        await flushOrderedFrames();
      }
    }

    await Promise.all(workers.map((w) => runWorker(w)));
    await flushOrderedFrames();
    process.stdout.write('\n');

    ffmpegProc.stdin.end();
    const [exitCode] = await once(ffmpegProc, 'close');
    if (exitCode !== 0) {
      throw new Error(`FFmpeg exited with code ${exitCode}:\n${ffmpegErr}`);
    }

    const stat = fs.statSync(outFile);
    console.log(`Render complete: ${outFile} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  } finally {
    await Promise.all(workers.map((w) => w.browser.close().catch(() => {})));
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
