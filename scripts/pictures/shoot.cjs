// Takes the pictures of the app, two pixels per point: node shoot.cjs <folder> [phone] name…
// Expects the preview with the demo world at http://127.0.0.1:1430 (see make.sh).
const { chromium } = require('playwright');
const area = async(p,n)=>{await p.locator('nav.dock button',{hasText:n}).click();await p.waitForTimeout(700)};
const tab = async(p,n)=>{const t=p.locator('.toolbar-tabs button',{hasText:n});if(await t.count())await t.first().click();else{await p.locator('.toolbar-tabs button').last().click();await p.waitForTimeout(200);await p.locator('.ui-menu-item',{hasText:n}).click()}await p.waitForTimeout(900)};
const [, , folder, ...rest] = process.argv;
const PHONE = rest[0] === 'phone';
const names = PHONE ? rest.slice(1) : rest;
const OUT = folder + '/'; require('fs').mkdirSync(OUT, { recursive: true });
async function open(o) {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const p = await b.newPage({ viewport: { width: o.w || 1440, height: o.h || 900 }, colorScheme: o.theme || 'light', deviceScaleFactor: 2 });
  p.setDefaultTimeout(5000);
  const d = new Date(2026, 11, 22, Math.floor(o.hour), Math.round(o.hour % 1 * 60)); await p.clock.install({ time: d });
  await p.addInitScript((t) => { localStorage.setItem('aether-theme', t); localStorage.setItem('aether-accent', 'graphite'); localStorage.setItem('aether-split', '0.5'); localStorage.setItem('aether-mock-onboarding', JSON.stringify({ completed_at: '2026-12-22T08:00:00Z', version_seen: '9.9.9', skipped_steps: [] })); }, o.theme || 'light');
  if (PHONE) await p.setViewportSize({ width: 640, height: Math.min(o.h || 900, 760) });
  await p.goto('http://127.0.0.1:1430', { timeout: 40000 }); await p.waitForSelector('nav.dock', { timeout: 20000 }); await p.addStyleTag({ content: '.app-stage,.view-host,.view-frame{border-radius:0!important;box-shadow:none!important}' }); await p.waitForTimeout(1500);
  return { b, p };
}
const note = async (p, title) => { await area(p, 'Notes'); await p.waitForTimeout(700); await p.locator('.note-recent button', { hasText: title }).first().click().catch(async () => { await p.getByText(title, { exact: true }).first().click(); }); await p.waitForTimeout(1300); };
const file = async (p, name) => { await area(p, 'Code'); await tab(p, 'Projects'); await p.getByText('pathviz').first().click(); await p.waitForTimeout(600); await p.getByRole('button', { name: /Open editor/ }).click(); await p.waitForTimeout(2200); await p.getByRole('treeitem', { name }).click(); await p.waitForTimeout(2000); };
const all = {
  hero: async () => { const s = await open({ hour: 14, w: 1640, h: 900 }); await file(s.p, 'dijkstra.py'); await note(s.p, 'Shortest paths'); await s.p.keyboard.press('Control+Shift+KeyB'); await s.p.waitForTimeout(400); await s.p.locator('.split-views section[aria-label="Code"] button', { hasText: /^Editor$/ }).click(); await s.p.waitForTimeout(2500); await s.p.locator('button[aria-label*="idebar" i]').first().click().catch(()=>console.log('no sidebar button')); await s.p.addStyleTag({ content: '.minimap{display:none!important}' }); await s.p.waitForTimeout(700); return s; },
  today: async () => open({ hour: 8.5, h: 1180 }),
  note: async () => { const s = await open({ hour: 10.4, w: 1280, h: 860 }); await note(s.p, 'Heaps'); return s; },
  project: async () => { const s = await open({ hour: 16, w: 1320, h: 900 }); await area(s.p, 'Code'); await tab(s.p, 'Projects'); await s.p.getByText('pathviz').first().click(); await s.p.waitForTimeout(1500); return s; },
  code: async () => { const s = await open({ hour: 14, w: 1280, h: 720 }); await file(s.p, 'main.py'); await s.p.getByRole('button', { name: /^Run/ }).first().click(); await s.p.waitForTimeout(2600); return s; },
  study: async () => { const s = await open({ hour: 20, theme: 'dark', w: 1120, h: 560 }); await area(s.p, 'Notes'); await tab(s.p, 'Study'); await s.p.getByRole('button', { name: /Study now/ }).click(); await s.p.waitForTimeout(900); await s.p.keyboard.press('Space'); await s.p.waitForTimeout(600); return s; },
  history: async () => { const s = await open({ hour: 21.5, theme: 'dark', w: 1360, h: 760 }); await area(s.p, 'Notes'); await tab(s.p, 'History'); await s.p.getByText('Chapter 2').first().click(); await s.p.waitForTimeout(1500); return s; },
  planner: async () => { const s = await open({ hour: 8.5, w: 1320, h: 860 }); await tab(s.p, 'Planner'); await s.p.waitForTimeout(900); return s; },
};
let failed = 0;
(async () => { for (const n of names) { try { const { b, p } = await all[n]();  { const f = p.locator(n === 'hero' ? '.view-host' : '.view-frame:not(.is-hidden)').first(); const box = await f.boundingBox(); await p.screenshot({ path: OUT + n + (PHONE ? '-phone' : '-pane') + '.png', clip: { x: box.x + 1, y: box.y + 1, width: Math.floor(box.width) - 2, height: Math.floor(box.height) - 2 } }); } await b.close(); console.log('ok', n); } catch (e) { failed = 1; console.log('FAIL', n, e.message.split('\n').slice(0, 2).join(' ')); } } process.exit(failed); })();
