// Token Radar v3 (radar-4): screenshots. Fresh, written for this entry.
//
// Renders the dashboard from out/ in headless Chromium (Playwright, system
// chromium-1255) and takes three screenshots, each 1440 wide and aimed at
// 300-350 KiB: the board, one detail view, and one filtered view.
//
//   node shots.mjs [out-dir]
// A web server is started on 127.0.0.1 for the run and stopped afterwards.

import { createServer } from 'node:http';
import { access, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { chromium } from 'playwright';

const out = resolve(process.argv[2] ?? 'out');
const shotsDir = join(out, 'screenshots');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

/** A static server for the output directory, for screenshots only. */
async function serve(dir) {
  const server = createServer(async (req, res) => {
    try {
      const path = join(dir, decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      const st = await stat(path);
      if (st.isDirectory()) {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(await readFile(join(path, 'index.html'), 'utf8'));
        return;
      }
      res.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream', 'content-length': st.size });
      createReadStream(path).pipe(res);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  return { server, port: server.address().port };
}

/** The page's own text height, capped, so a shot never needs a scroll. */
async function pageHeight(page) {
  return Math.min(2600, await page.evaluate(() => document.body.scrollHeight));
}

/** Take one shot at 1440 wide, then report its size. JPEG keeps a dense dark page far under the 512 KiB cap. */
async function shot(browser, url, file, height) {
  const page = await browser.newPage({ viewport: { width: 1440, height } });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
  const size = (await stat(file)).size;
  process.stdout.write(`shot ${file}: ${size} bytes (${(size / 1024).toFixed(0)} KiB), ${height}px tall\n`);
  await page.close();
  return size;
}

const { server, port } = await serve(out);
const base = `http://127.0.0.1:${port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? undefined, args: ['--no-sandbox'] });
  await mkdir(shotsDir, { recursive: true });
  // 1. The board: the KPI strip, the integrity strip, the top-10 spotlight and the board.
  await shot(browser, `${base}/dashboard/`, join(shotsDir, 'board.jpg'), 2300);
  // 2. A detail view: the first row's dialog, opened from the board.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1400 } });
    await page.goto(`${base}/dashboard/`, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    await page.click('tbody tr[data-slug]');
    await page.waitForTimeout(400);
    const file = join(shotsDir, 'detail.jpg');
    await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
    process.stdout.write(`shot ${file}: ${(await stat(file)).size} bytes\n`);
    await page.close();
  }
  // 3. A filtered view: the board with only Farm verdicts, via the hash the page reads.
  await shot(browser, `${base}/dashboard/#verdict=Farm`, join(shotsDir, 'filtered.jpg'), 1900);
  const files = (await readdir(shotsDir)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
  process.stdout.write(`shots: ${files.join(', ')}\n`);
  for (const f of files) {
    const size = (await stat(join(shotsDir, f))).size;
    if (size > 524_288) process.stdout.write(`warning: ${f} is ${size} bytes, over the 512 KiB cap\n`);
  }
} finally {
  if (browser) await browser.close();
  server.close();
  await access(out);
}
