// Films the app, frame by frame: node film.cjs <folder> scene…  ("code:dark" films the dark look,
// "planner@phone" an upright window for phones)
//
// Time stands still between two frames, so every film is smooth and sharp no
// matter how fast this computer is. This step takes the pictures, three
// pixels per point, and notes for every frame where the pointer is and what
// matters right now. render-films.cjs moves a camera over them.
// Expects the preview with the demo world at http://127.0.0.1:1430 (see make.sh).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const FPS = 30;
/** The filmed part of the window in points: 16:9, or 4:5 for phones. */
const WIDE = { width: 1280, height: 720 };
const UPRIGHT = { width: 576, height: 720 };
let PANE = WIDE;
const upright = () => PANE === UPRIGHT;
const [, , folder, ...names] = process.argv;

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** The page, the clock and the pointer of one scene. */
class Camera {
  constructor(page, name) {
    this.page = page;
    this.name = name;
    this.dir = path.join(folder, name);
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    this.pictures = 0;
    this.frames = [];
    this.pointer = { x: 0, y: 0, down: 0 };
    /** What the camera looks at: middle and width, for wide films and for phones. */
    this.wide = [640, 360, 1280];
    this.phone = [640, 360, 576];
  }

  /** Start filming `selector`, the pointer resting at (x, y) of it, in points. */
  async start(selector, x, y) {
    const box = await this.page.locator(selector).first().boundingBox();
    this.origin = { x: box.x, y: box.y };
    this.pointer = { x, y, down: 0 };
    await this.page.mouse.move(box.x + x, box.y + y);
    await this.page.clock.pauseAt(await this.page.evaluate(() => Date.now() + 50));
    // The stopped clock measures nothing; React asks it all the same.
    await this.page.evaluate(() => {
      performance.measure = () => ({ duration: 0 });
      performance.mark = () => ({ startTime: 0 });
      performance.getEntriesByName = () => [{ duration: 0, startTime: 0 }];
    });
    await this.shoot();
  }

  /** Look at a spot: middle and width in points. `phone` is the narrower view (4:5). */
  look(wide, phone = [wide[0], wide[1], Math.min(576, wide[2])]) {
    if (upright()) return; // shown as a whole
    const fit = ([x, y, w], ratio) => {
      const h = w / ratio;
      return [Math.min(Math.max(x, w / 2), PANE.width - w / 2), Math.min(Math.max(y, h / 2), PANE.height - h / 2), w];
    };
    this.wide = fit(wide, 16 / 9);
    this.phone = fit(phone, 4 / 5);
  }

  /** One frame later; whether something on the page still moves by itself. */
  async tick() {
    await this.page.clock.runFor(1000 / FPS);
    return this.page.evaluate((step) => {
      let moving = false;
      for (const a of document.getAnimations()) {
        const { endTime, iterations } = a.effect?.getComputedTiming() ?? {};
        if (iterations === Infinity) { a.pause(); continue; }
        if (a.playState === 'finished') continue;
        a.pause();
        a.currentTime = Number(a.currentTime ?? 0) + step;
        if (a.currentTime >= endTime) a.finish(); else moving = true;
      }
      return moving;
    }, 1000 / FPS);
  }

  async shoot() {
    const file = path.join(this.dir, `${String(this.pictures).padStart(4, '0')}.jpg`);
    await this.page.screenshot({ path: file, type: 'jpeg', quality: 97, clip: { ...this.origin, ...PANE }, animations: 'allow' });
    this.pictures++;
    this.note();
  }

  /** A frame that shows the newest picture. */
  note() {
    const { x, y, down } = this.pointer;
    this.frames.push([this.pictures - 1, Math.round(x * 10) / 10, Math.round(y * 10) / 10, down, this.wide, this.phone]);
  }

  /** Let `ms` pass. While nothing moves, one picture stands for several frames. */
  async hold(ms) {
    let still = 0;
    for (let i = 0; i < Math.round((ms / 1000) * FPS); i++) {
      still = (await this.tick()) ? 0 : still + 1;
      if (still > 4 && still % 5 !== 0) this.note();
      else await this.shoot();
    }
  }

  async point(target, ms = 800, part = { x: 0.5, y: 0.5 }) {
    const box = await target.boundingBox();
    const from = { ...this.pointer };
    const to = { x: box.x - this.origin.x + box.width * part.x, y: box.y - this.origin.y + box.height * part.y };
    const steps = Math.round((ms / 1000) * FPS);
    for (let i = 1; i <= steps; i++) {
      const t = ease(i / steps);
      this.pointer.x = from.x + (to.x - from.x) * t;
      this.pointer.y = from.y + (to.y - from.y) * t;
      await this.page.mouse.move(this.origin.x + this.pointer.x, this.origin.y + this.pointer.y);
      await this.tick();
      // What is under the pointer may light up; every third frame is enough for that.
      if (i % 3 === 0 || i === steps) await this.shoot(); else this.note();
    }
  }

  async click(target, { ms, part, times = 1 } = {}) {
    await this.point(target, ms, part);
    await this.hold(100);
    this.pointer.down = 1;
    this.note(); this.note();
    await this.page.mouse.click(this.origin.x + this.pointer.x, this.origin.y + this.pointer.y, { clickCount: times });
    await this.hold(100);
    this.pointer.down = 0;
  }

  /** Scroll what `target` lies in by `far` points, or to its end. */
  async scroll(target, far = Infinity, ms = 1300) {
    const way = await target.evaluateHandle((el) => {
      let box = el;
      while (box.parentElement && box.scrollHeight <= box.clientHeight + 4) box = box.parentElement;
      return { box, from: box.scrollTop, room: box.scrollHeight - box.clientHeight - box.scrollTop };
    });
    const steps = Math.round((ms / 1000) * FPS);
    for (let i = 1; i <= steps; i++) {
      await way.evaluate(({ box, from, room }, [part, by]) => { box.scrollTop = from + Math.min(room, by ?? room) * part; }, [ease(i / steps), Number.isFinite(far) ? far : null]);
      await this.tick();
      await this.shoot();
    }
  }

  /** Type like a person: fifteen to twenty letters a second. The pointer goes, as it does on a Mac. */
  async type(text) {
    this.pointer.down = -1;
    let n = 0;
    for (const letter of text) {
      await this.page.keyboard.type(letter);
      const frames = letter === ' ' ? 2 : n++ % 3 === 0 ? 1 : 2;
      for (let i = 0; i < frames; i++) {
        await this.tick();
        if (i === 0) await this.shoot(); else this.note();
      }
    }
  }

  async press(key) {
    await this.page.keyboard.press(key);
    await this.tick();
    await this.shoot();
  }

  finish() {
    fs.writeFileSync(path.join(folder, `${this.name}.json`), JSON.stringify({ fps: FPS, ...PANE, frames: this.frames }));
    console.log(`ok ${this.name} ${(this.frames.length / FPS).toFixed(1)} s, ${this.pictures} pictures`);
  }
}

async function open({ hour, theme = 'light' }) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  // The pane is the window without dock, bar and edges.
  const viewport = { width: PANE.width + 92, height: PANE.height + 56 };
  const page = await browser.newPage({ viewport, colorScheme: theme, deviceScaleFactor: 3 });
  page.setDefaultTimeout(8000);
  await page.clock.install({ time: new Date(2026, 11, 22, Math.floor(hour), Math.round((hour % 1) * 60)) });
  await page.addInitScript((t) => {
    localStorage.setItem('aether-theme', t);
    localStorage.setItem('aether-accent', 'graphite');
    localStorage.setItem('aether-mock-onboarding', JSON.stringify({ completed_at: '2026-12-22T08:00:00Z', version_seen: '9.9.9', skipped_steps: [] }));
  }, theme);
  await page.goto('http://127.0.0.1:1430', { timeout: 40000 });
  await page.waitForSelector('nav.dock', { timeout: 20000 });
  await page.addStyleTag({ content: '.app-stage,.view-host,.view-frame{border-radius:0!important;box-shadow:none!important}:root,[data-sky]{--sky-tint:0%!important}' });
  await page.waitForTimeout(1500);
  return { browser, page };
}

const area = async (p, name) => { await p.locator('nav.dock button', { hasText: name }).click(); await p.waitForTimeout(700); };
const tab = async (p, name) => {
  const t = p.locator('.toolbar-tabs button', { hasText: name });
  if (await t.count()) await t.first().click();
  else { await p.locator('.toolbar-tabs button').last().click(); await p.waitForTimeout(200); await p.locator('.ui-menu-item', { hasText: name }).click(); }
  await p.waitForTimeout(900);
};
const VIEW = '.view-host';
const hideSidebar = async (p) => { await p.locator('button[aria-label*="idebar" i]').first().click(); await p.waitForTimeout(600); };
const project = async (p) => { await area(p, 'Code'); await tab(p, 'Projects'); await p.getByText('pathviz').first().click(); await p.waitForTimeout(1200); };

const scenes = {
  async planner(film, theme) {
    const { browser, page } = await open({ hour: 8.5, theme });
    await tab(page, 'Planner');
    const c = film(page);
    c.look([640, 360, 1280], [280, 360, 560]);
    await c.start(VIEW, upright() ? 480 : 620, 34);
    await c.hold(800);
    const line = page.locator('.view-frame:not(.is-hidden) [aria-label="Add a task"]').first();
    c.look([400, 190, 800], [270, 300, 540]);
    await c.click(line, { part: { x: 0.35, y: 0.5 } });
    await c.type('Hand in exercise 5 friday 6pm');
    await c.hold(1200);
    await c.press('Enter');
    c.look([640, 360, 1280], [280, 370, 560]);
    await c.hold(2600);
    return { browser, c };
  },
  async note(film, theme) {
    const { browser, page } = await open({ hour: 10.4, theme });
    await area(page, 'Notes');
    await page.locator('.note-recent button', { hasText: 'Heaps' }).first().click();
    await page.waitForTimeout(1400);
    await hideSidebar(page);
    // The note starts with its first two lines; the rest is written now.
    for (let i = 0; i < 5 && (await page.locator('.ProseMirror table').count()); i++) {
      await page.locator('.ProseMirror p').first().click({ position: { x: 4, y: 10 } });
      await page.keyboard.press('End');
      await page.keyboard.press('Control+Shift+End');
      await page.waitForTimeout(200);
      await page.keyboard.press('Delete');
      await page.waitForTimeout(700);
    }
    const c = film(page);
    c.look([640, 360, 1280], [560, 330, 576]);
    await c.start(VIEW, upright() ? 470 : 1130, 600);
    await c.hold(900);
    c.look([610, 270, 860], [530, 300, 520]);
    await c.press('Enter');
    await c.type('A heap is a tree that keeps the smallest item on top.');
    await c.press('Enter');
    await c.type('Every parent holds $a[i] \\le \\min(a[2i+1],\\ a[2i+2])$');
    await c.hold(900);
    await c.type(' and so on, down to the leaves.');
    await c.press('Enter');
    await c.hold(250);
    await c.type('/');
    await c.hold(1000);
    await c.type('to-do');
    await c.hold(600);
    await c.press('Enter');
    await c.type('Draw the tree for 5, 3, 8, 1');
    await c.hold(700);
    c.look([640, 330, 1180], [530, 300, 540]);
    await c.hold(2200);
    return { browser, c };
  },
  async code(film, theme) {
    const { browser, page } = await open({ hour: theme === 'dark' ? 22 : 14, theme });
    await project(page);
    await page.getByRole('button', { name: /Open editor/ }).click();
    await page.waitForTimeout(2200);
    await page.getByRole('treeitem', { name: 'main.py' }).click();
    await page.waitForTimeout(2000);
    await page.addStyleTag({ content: `.minimap{display:none!important}${upright() ? '.ide-sidebar,.ide-resizer{display:none!important}' : ''}` });
    const c = film(page);
    c.look([640, 360, 1280], [510, 300, 560]);
    await c.start(VIEW, upright() ? 420 : 820, 380);
    await c.hold(800);
    c.look([560, 160, 760], [470, 260, 520]);
    const word = page.locator('.view-line span span', { hasText: 'Stuttgart' }).last();
    await c.click(word, { times: 2 });
    await c.hold(500);
    await c.type('Ulm');
    await c.hold(600);
    c.look([860, 200, 840], [900, 300, 560]);
    await c.click(page.getByRole('button', { name: /^Run/ }).first());
    c.look([640, 360, 1280], [540, 450, 576]);
    await c.hold(4400);
    return { browser, c };
  },
  async project(film, theme) {
    const { browser, page } = await open({ hour: theme === 'dark' ? 22 : 16.17, theme });
    await project(page);
    const c = film(page);
    c.look([640, 360, 1280], [900, 330, 560]);
    await c.start(VIEW, upright() ? 480 : 1020, 600);
    await c.hold(1000);
    c.look([860, 220, 820], [860, 300, 560]);
    await c.click(page.getByRole('button', { name: /^Push/ }).first());
    await c.hold(2400);
    c.look([900, 330, 760], [900, 350, 540]);
    await c.click(page.getByRole('checkbox', { name: /Review Mara/ }).or(page.locator('button[aria-label*="Review Mara"]')).first());
    await c.hold(900);
    c.look([640, 360, 1280], [860, 380, 576]);
    await c.hold(1700);
    return { browser, c };
  },
  async agent(film, theme) {
    const { browser, page } = await open({ hour: theme === 'dark' ? 22 : 16.6, theme });
    await area(page, 'Notes');
    await page.locator('.note-recent button', { hasText: 'Heaps' }).first().click();
    await page.waitForTimeout(1400);
    await hideSidebar(page);
    await page.keyboard.press('Control+KeyJ');
    await page.waitForTimeout(1200);
    await page.addStyleTag({ content: `.ProseMirror{padding-bottom:200px!important}${upright() ? '.editor-toolbar{display:none!important}' : ''}` });
    const answered = async (c) => { for (let i = 0; i < 90 && (await page.locator('.agent-answer[aria-busy]').count()); i++) await c.hold(100); };
    const c = film(page);
    await c.start(VIEW, upright() ? 120 : 560, 560);
    await c.hold(700);
    const box = page.getByLabel('Message the agent');
    // Down to the edge while typing, up to it for the answers.
    c.look([880, 720, 800]);
    await c.click(box);
    await c.type('Make flashcards from this note');
    await c.hold(300);
    await c.press('Enter');
    c.look([860, 0, 880]);
    await c.hold(600);
    await answered(c);
    await c.hold(1300);
    // The cards are at the end of the note.
    c.look([640, 360, 1280]);
    await c.point(page.locator('.ProseMirror'), 700, upright() ? { x: 0.55, y: 0.3 } : { x: 0.62, y: 0.35 });
    await c.scroll(page.locator('.ProseMirror'));
    await c.hold(1700);
    c.look([880, 720, 800]);
    await c.click(box, { ms: 700 });
    await c.type('And do the tests still pass?');
    await c.hold(250);
    await c.press('Enter');
    c.look([880, 0, 880]);
    await c.hold(500);
    for (let i = 0; i < 60 && !(await page.locator('.agent-approval').count()); i++) await c.hold(100);
    await c.hold(1500);
    await c.click(page.locator('.agent-approval').getByRole('button', { name: 'Run', exact: true }));
    await c.hold(400);
    await answered(c);
    await c.hold(800);
    c.look([640, 360, 1280]);
    await c.hold(2000);
    return { browser, c };
  },
  async study(film, theme = 'dark') {
    const { browser, page } = await open({ hour: 20, theme });
    await area(page, 'Notes');
    await tab(page, 'Study');
    await page.getByRole('button', { name: /Study now/ }).click();
    await page.waitForTimeout(900);
    const c = film(page);
    c.look([640, 230, 860], [640, 300, 560]);
    await c.start(VIEW, upright() ? 480 : 980, 560);
    await c.hold(1900);
    await c.press('Space');
    await c.hold(2000);
    await c.click(page.getByRole('button', { name: /Good/ }).first());
    await c.hold(1700);
    await c.press('Space');
    await c.hold(2000);
    return { browser, c };
  },
  async history(film, theme = 'dark') {
    const { browser, page } = await open({ hour: 21.5, theme });
    // Somebody lost most of a chapter just now.
    await page.evaluate(async () => {
      const ipc = await import('/src/lib/ipc.ts');
      const root = await ipc.getVaultPath();
      const text = await ipc.getNoteContent(`${root}/Thesis/Chapter 2.md`);
      await ipc.writeNote(`${root}/Thesis/Chapter 2.md`, `${text.split('\n').slice(0, 6).join('\n')}\n`);
    });
    await page.waitForTimeout(3000);
    await area(page, 'Notes');
    await tab(page, 'History');
    await page.getByText('Chapter 2').first().click();
    await page.waitForTimeout(1500);
    const c = film(page);
    c.look([640, 360, 1280], [500, 350, 560]);
    await c.start(VIEW, 640, 560);
    await c.hold(1300);
    c.look([820, 260, 920], [560, 330, 560]);
    await c.click(page.locator('.history-version', { hasText: 'Restored' }).first());
    c.look([820, 260, 920], [960, 330, 560]);
    await c.hold(1500);
    c.look([860, 440, 840], [960, 400, 560]);
    await c.click(page.getByRole('button', { name: /Restore this version/ }));
    c.look([640, 360, 900], [640, 360, 576]);
    await c.hold(1200);
    await c.click(page.getByRole('dialog').getByRole('button', { name: /Restore/ }).last());
    c.look([640, 360, 1280], [960, 400, 560]);
    await c.hold(2800);
    return { browser, c };
  },
};

let failed = 0;
(async () => {
  for (const name of names) {
    const [look, phone] = name.split('@');
    const [scene, theme] = look.split(':');
    PANE = phone ? UPRIGHT : WIDE;
    const title = name.replace(':', '-');
    try {
      const { browser, c } = await scenes[scene]((page) => new Camera(page, title), theme);
      c.finish();
      await browser.close();
    } catch (e) {
      failed = 1;
      console.log('FAIL', title, e.message.split('\n').slice(0, 3).join(' '));
    }
  }
  process.exit(failed);
})();
