// Takes the pictures of the app, two pixels per point: node shoot.cjs <folder> [phone] name…
// Expects the preview with the demo world at http://127.0.0.1:1430 (see make.sh).
const { chromium } = require('playwright');
const area = async(p,n)=>{await p.locator('nav.dock button',{hasText:n}).click();await p.waitForTimeout(700)};
const tab = async(p,n)=>{const t=p.locator('.toolbar-tabs button',{hasText:n});if(await t.count())await t.first().click();else{await p.locator('.toolbar-tabs button').last().click();await p.waitForTimeout(200);await p.locator('.ui-menu-item',{hasText:n}).click()}await p.waitForTimeout(900)};
const [, , folder, ...rest] = process.argv;
const PHONE = rest[0] === 'phone';
const names = PHONE ? rest.slice(1) : rest;
const OUT = folder + '/'; require('fs').mkdirSync(OUT, { recursive: true });
async function open(given) {
  const o = { w: 1452, h: 866, ...given };
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const p = await b.newPage({ viewport: { width: o.w || 1440, height: o.h || 900 }, colorScheme: o.theme || 'light', deviceScaleFactor: 2 });
  p.setDefaultTimeout(5000);
  const d = new Date(2026, 11, 22, Math.floor(o.hour), Math.round(o.hour % 1 * 60)); await p.clock.install({ time: d });
  await p.addInitScript((t) => { localStorage.setItem('aether-theme', t); localStorage.setItem('aether-accent', 'graphite'); localStorage.setItem('aether-split', '0.5'); localStorage.setItem('aether-mock-onboarding', JSON.stringify({ completed_at: '2026-12-22T08:00:00Z', version_seen: '9.9.9', skipped_steps: [] })); }, o.theme || 'light');
  if (PHONE) await p.setViewportSize({ width: 640, height: Math.min(o.h || 900, 760) });
  await p.goto('http://127.0.0.1:1430', { timeout: 40000 }); await p.waitForSelector('nav.dock', { timeout: 20000 }); await p.addStyleTag({ content: '.app-stage,.view-host,.view-frame{border-radius:0!important;box-shadow:none!important}:root,[data-sky]{--sky-tint:0%!important}' }); await p.waitForTimeout(1500);
  return { b, p };
}
const note = async (p, title) => { await area(p, 'Notes'); await p.waitForTimeout(700); await p.locator('.note-recent button', { hasText: title }).first().click().catch(async () => { await p.getByText(title, { exact: true }).first().click(); }); await p.waitForTimeout(1300); };
const file = async (p, name) => { await area(p, 'Code'); await tab(p, 'Projects'); await p.getByText('pathviz').first().click(); await p.waitForTimeout(600); await p.getByRole('button', { name: /Open editor/ }).click(); await p.waitForTimeout(2200); await p.getByRole('treeitem', { name }).click(); await p.waitForTimeout(2000); };
const all = {
  // Two views side by side.
  hero: async () => { const s = await open({ hour: 14, w: 1640, h: 900 }); await file(s.p, 'dijkstra.py'); await note(s.p, 'Shortest paths'); await s.p.keyboard.press('Control+Shift+KeyB'); await s.p.waitForTimeout(400); await s.p.locator('.split-views section[aria-label="Code"] button', { hasText: /^Editor$/ }).click(); await s.p.waitForTimeout(2500); await s.p.locator('button[aria-label*="idebar" i]').first().click().catch(()=>console.log('no sidebar button')); await s.p.addStyleTag({ content: '.minimap{display:none!important}' }); await s.p.waitForTimeout(700); return s; },
  // The seven places.
  today: async () => { const s = await open({ hour: 8.5 }); await tab(s.p, 'Planner'); return s; },
  notes: async () => { const s = await open({ hour: 10.4 }); await note(s.p, 'Heaps'); return s; },
  calendar: async () => { const s = await open({ hour: 10.4 }); await area(s.p, 'Calendar'); await s.p.getByRole('radio', { name: 'Week' }).or(s.p.getByRole('button', { name: 'Week', exact: true })).first().click().catch(() => undefined); await s.p.waitForTimeout(1200); return s; },
  code: async () => { const s = await open({ hour: 14 }); await file(s.p, 'main.py'); await s.p.getByRole('button', { name: /^Run/ }).first().click(); await s.p.waitForTimeout(2600); return s; },
  files: async () => { const s = await open({ hour: 15 }); await area(s.p, 'Files'); await s.p.getByRole('button', { name: 'Open my folders' }).click(); await s.p.waitForTimeout(1200); await s.p.getByText('Documents', { exact: true }).first().dblclick(); await s.p.waitForTimeout(600); for (const f of ['Uni', 'Algorithms']) { await s.p.getByText(f, { exact: true }).last().dblclick(); await s.p.waitForTimeout(700); } return s; },
  web: async () => { const s = await open({ hour: 15 }); await area(s.p, 'Web'); await s.p.waitForTimeout(1200); return s; },
  system: async () => { const s = await open({ hour: 15 }); await area(s.p, 'System'); await tab(s.p, 'Activity'); await s.p.waitForTimeout(3500); return s; },
};
let failed = 0;
(async () => { for (const n of names) { try { const { b, p } = await all[n]();  { const host = await p.locator('.view-host').first().boundingBox(); const box = n === 'hero' ? host : { x: 84, y: 48, width: 1360, height: 810 }; await p.screenshot({ path: OUT + n + (PHONE ? '-phone' : '-pane') + '.png', clip: { x: box.x + 1, y: box.y + 1, width: Math.floor(box.width) - 2, height: Math.floor(box.height) - 2 } }); } await b.close(); console.log('ok', n); } catch (e) { failed = 1; console.log('FAIL', n, e.message.split('\n').slice(0, 2).join(' ')); } } process.exit(failed); })();
