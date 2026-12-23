// The film of a whole day: node day-film.cjs <folder> <out>
// Cards with the hour between the scenes of film.cjs, then the name.
const path = require('path');
const { chromium } = require('playwright');
const sharp = require('sharp');
const { FORMATS, frames, encode } = require('./render-films.cjs');

const [, , folder, out] = process.argv;
const INTER = path.join(__dirname, '../../node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2');

const DAY = [
  { time: '08:30', line: 'See what is due.', scene: 'planner' },
  { time: '10:15', line: 'Write along in the lecture.', scene: 'note' },
  { time: '14:00', line: 'Try the algorithm.', scene: 'code' },
  { time: '16:10', line: 'Push it, tick it off.', scene: 'project' },
  { time: '20:00', line: 'Learn for the exam.', scene: 'study', night: true },
  { time: '21:30', line: 'Bring back what got lost.', scene: 'history', night: true },
];

/** A card as raw RGB. */
async function card(page, { width, height }, { time, line, night }) {
  const phone = height > width;
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>
    @font-face { font-family: Inter; src: url(data:font/woff2;base64,${require('fs').readFileSync(INTER).toString('base64')}); font-weight: 100 900; }
    body { margin: 0; height: 100vh; box-sizing: border-box; padding: ${phone ? '0 84px 110px' : '0 120px 104px'}; display: flex; flex-direction: column; justify-content: flex-end; font-family: Inter; font-optical-sizing: auto;
      background: ${night ? '#0d0d0f' : '#f8f8f6'}; color: ${night ? '#f1f1ed' : '#0d0d0f'}; -webkit-font-smoothing: antialiased; }
    b { font-size: ${phone ? 300 : 420}px; font-weight: 440; line-height: 0.86; letter-spacing: -0.065em; margin-left: -0.045em; font-variant-numeric: tabular-nums; color: ${night ? '#a3b9cb' : '#3f5b73'}; }
    b.name { color: inherit; font-weight: 600; font-size: ${phone ? 190 : 330}px; letter-spacing: -0.036em; }
    p { margin: ${phone ? 56 : 52}px 0 0; font-size: ${phone ? 64 : 76}px; font-weight: 520; line-height: 1.08; letter-spacing: -0.038em; }
  </style><b class="${time ? '' : 'name'}">${time ?? 'AETHER'}</b><p>${line}</p>`);
  await page.evaluate(() => document.fonts.ready);
  return sharp(await page.screenshot()).removeAlpha().raw().toBuffer();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const page = await browser.newPage();
  for (const format of FORMATS) {
    const cards = [];
    for (const part of DAY) cards.push(await card(page, format, part));
    const end = await card(page, format, { line: 'Free for macOS, Windows and Linux.', night: true });
    const chapters = [];
    await encode(`day${format.suffix}`, format, (async function* () {
      let count = 0;
      const still = async function* (picture, seconds) {
        for (let i = 0; i < Math.round(seconds * 30); i++) { count++; yield picture; }
      };
      for (const [i, part] of DAY.entries()) {
        chapters.push(Math.round((count / 30) * 100) / 100);
        yield* still(cards[i], 1.25);
        for await (const frame of frames(part.scene, format)) { count++; yield frame; }
      }
      yield* still(end, 2.6);
      chapters.push(Math.round((count / 30) * 100) / 100);
    })());
    console.log(`day${format.suffix} chapters ${JSON.stringify(chapters)}`);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
