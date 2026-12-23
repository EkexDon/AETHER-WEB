// Draws a trailer: node render.cjs <scenes> <out> youtube|tiktok [--at beat,beat…]
// <scenes> is the folder film.cjs fills. Several browsers draw a piece each;
// with --at only those moments are drawn, as pictures to look at.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const [, , scenes, out, which, flag, list] = process.argv;
const WORKERS = Number(process.env.WORKERS || 4);
const site = path.join(__dirname, '../..');
const fonts = path.join(site, 'node_modules/@fontsource-variable');
const TYPES = { html: 'text/html', mjs: 'text/javascript', json: 'application/json', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' };
const find = (url) => {
  const p = decodeURIComponent(url.split('?')[0]);
  if (p === '/inter.woff2') return path.join(fonts, 'inter/files/inter-latin-opsz-normal.woff2');
  if (p === '/mono.woff2') return path.join(fonts, 'geist-mono/files/geist-mono-latin-wght-normal.woff2');
  if (p.startsWith('/scenes/')) return path.join(scenes, p.slice(8));
  if (p.startsWith('/pictures/')) return path.join(site, 'public', p);
  return path.join(__dirname, p);
};
const server = http.createServer((req, res) => {
  fs.readFile(find(req.url), (e, data) => {
    res.writeHead(e ? 404 : 200, { 'content-type': TYPES[req.url.split('?')[0].split('.').pop()] ?? 'text/plain' });
    res.end(data);
  });
});

(async () => {
  const { CUTS, FPS } = await import('./cut.mjs');
  const cut = CUTS[which];
  fs.mkdirSync(out, { recursive: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/stage.html?cut=${which}`;
  const open = async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
    const page = await browser.newPage({ viewport: { width: cut.width, height: cut.height }, deviceScaleFactor: cut.scale });
    page.on('pageerror', (e) => { console.error('page:', e.message); process.exitCode = 1; });
    await page.goto(url);
    await page.waitForFunction(() => window.draw);
    const cdp = await page.context().newCDPSession(page);
    const shot = async (n) => {
      await page.evaluate((k) => window.draw(k), n);
      // Without `scale` the picture comes back at one pixel per point.
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: cut.width, height: cut.height, scale: cut.scale } });
      return Buffer.from(data, 'base64');
    };
    return { browser, shot, total: await page.evaluate(() => window.total) };
  };

  if (flag === '--at') {
    const { browser, shot } = await open();
    for (const b of list.split(',')) fs.writeFileSync(path.join(out, `${which}-${b.padStart(6, '0')}.png`), await shot(Math.round(Number(b) * 0.5 * FPS)));
    await browser.close();
    server.close();
    return;
  }

  const total = Math.round(cut.beats * 0.5 * FPS);
  const step = Math.ceil(total / WORKERS);
  const began = Date.now();
  let drawn = 0;
  const pieces = await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const file = path.join(out, `${cut.name}.${w}.mkv`);
    const { browser, shot } = await open();
    const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-r', String(FPS), '-i', '-',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv444p', '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '6', '-threads', '1', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((r, f) => ffmpeg.on('close', (c) => (c ? f(new Error(`ffmpeg ${c}`)) : r())));
    for (let n = w * step; n < Math.min(total, (w + 1) * step); n++) {
      if (!ffmpeg.stdin.write(await shot(n))) await new Promise((r) => ffmpeg.stdin.once('drain', r));
      if (++drawn % 300 === 0) console.log(`${drawn}/${total}, ${Math.round((Date.now() - began) / 1000)} s`);
    }
    ffmpeg.stdin.end();
    await done;
    await browser.close();
    return file;
  }));
  fs.writeFileSync(path.join(out, `${cut.name}.txt`), pieces.map((p) => `file '${path.resolve(p)}'`).join('\n'));
  console.log(`drawn ${total} pictures in ${Math.round((Date.now() - began) / 1000)} s`);
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
