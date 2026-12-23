// The picture YouTube shows before the film plays: node cover.cjs <file.png>
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const site = path.join(__dirname, '../..');
const files = {
  '/': path.join(__dirname, 'cover.html'),
  '/inter.woff2': path.join(site, 'node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2'),
  '/pictures/hero-3092.webp': path.join(site, 'public/pictures/hero-3092.webp'),
};
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('http://cover/**', (route) => route.fulfill({ body: fs.readFileSync(files[new URL(route.request().url()).pathname]), contentType: route.request().url().endsWith('/') ? 'text/html' : undefined }));
  await page.goto('http://cover/', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: process.argv[2] });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
