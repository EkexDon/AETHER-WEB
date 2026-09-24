// The storyboard, as code. Each scene's setup runs off camera; the action is
// what ends up in the trailer. Scene names are the keys render.mjs uses.
// `d.camera(...)` marks a post-production camera move (render.mjs crops the
// 2x capture, never past 1:1, and moves the crop's edges off any text they
// would cut); captions, key caps and the pointer are marks as well.
// See ../STORYBOARD.md for the prose version.

export const CAPTIONS = {
  home: ["Home", "Your day at a glance: daily note, schedule and due tasks."],
  launcher: ["Launcher ⌘K", "One search for commands, notes, events and files."],
  editor: ["Notes", "Plain Markdown files, with properties and tasks."],
  graph: ["Graph", "Every wikilink, mapped as a live graph."],
  "ai-ask": ["AI agent", "Ask your vault. Answers link back to your notes."],
  "ai-approve": ["AI agent", "Anything risky waits for your approval."],
  // Bottom right, over the empty Cancelled column: bottom left would cover the Todo cards being ticked and dragged.
  tasks: ["Tasks", "Every checkbox from every note, on one board.", { left: "auto", right: "56px" }],
  // Bottom left would cover the terminal output, so this one sits on the right, over the empty end of the code.
  ide: ["Build", "Code editor, Git and a terminal, built in.", { left: "auto", right: "56px", top: "318px", bottom: "auto" }],
  plugins: ["Plugins", "Sandboxed plugins get only the permissions you grant."],
  history: ["History", "Every save becomes a version. Compare and restore."],
  sync: ["Sync & Backup", "End-to-end encrypted sync through any folder. No account."],
  themes: ["Themes", "Light, dark and a distraction-free focus mode."],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The main column with the agent panel closed: right of the sidebar (and its 1 px border), under the title bar, above the status bar. */
const MAIN = { x: 286, y: 38, w: 1154, h: 836 };
/** Framing of MAIN: the sidebar's edge on the left, the window's edge on the right (zoom 1.25). */
const MAIN_SHOT = { zoom: 1440 / 1154, anchor: "top", pad: 0, lockX: true };

export async function runScenes(d, page) {
  const main = page.locator("main.main-content");
  const rail = (label) => page.locator(`nav[aria-label="Workspaces"] [aria-label="${label}"]`).first();

  const agentOpen = () => page.locator(".agent-chat").isVisible();
  async function setAgent(open) {
    if ((await agentOpen()) !== open) {
      await page.keyboard.press("Meta+j");
      await sleep(450);
    }
  }
  async function clearToasts() {
    await page.evaluate(() => document.querySelectorAll(".ui-toast-close").forEach((b) => b.click()));
    await sleep(350);
  }
  async function closeDialogs() {
    for (let i = 0; i < 3; i++) {
      if (!(await page.locator("[role=dialog]").count())) break;
      await page.keyboard.press("Escape");
      await sleep(250);
    }
  }
  async function go(label) {
    await rail(label).click();
    await sleep(700);
  }
  async function reset({ agent } = {}) {
    await closeDialogs();
    await clearToasts();
    if (agent !== undefined) await setAgent(agent);
  }
  const camMain = (dur, extra = {}) => d.camera(MAIN, { ...MAIN_SHOT, dur, ...extra });
  const camShot = async (shot, dur) => d.camera(shot.target, { ...shot, dur });

  /** Screen positions of graph nodes, read from the force-graph props. */
  async function graphNodes() {
    return page.evaluate(() => {
      const el = document.querySelector(".graph-canvas");
      if (!el) return {};
      const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
      const stack = [el[key] && el[key].child];
      let fiber = null;
      while (stack.length) {
        const f = stack.pop();
        if (!f) continue;
        if (f.ref && f.ref.current && typeof f.ref.current.graph2ScreenCoords === "function") {
          fiber = f;
          break;
        }
        stack.push(f.child, f.sibling);
      }
      if (!fiber) return {};
      const fg = fiber.ref.current;
      const r = el.getBoundingClientRect();
      const out = {};
      for (const n of fiber.memoizedProps.graphData.nodes) {
        const p = fg.graph2ScreenCoords(n.x, n.y);
        out[n.label] = { x: r.left + p.x, y: r.top + p.y };
      }
      return out;
    });
  }
  /** Wait until the graph's layout and zoom-to-fit have come to rest. */
  async function settleGraph() {
    await sleep(1200);
    let nodes = await graphNodes();
    let still = 0;
    for (let i = 0; i < 60 && still < 5; i++) {
      await sleep(100);
      const next = await graphNodes();
      const a = nodes["AETHER-OS"];
      const b = next["AETHER-OS"];
      nodes = next;
      still = a && b && Math.hypot(a.x - b.x, a.y - b.y) < 0.3 ? still + 1 : 0;
    }
    return nodes;
  }
  /** Wait for the agent to start and then finish a reply (its status goes "Thinking…" → "Ready"). */
  async function agentReply({ timeout = 20_000 } = {}) {
    await page.waitForFunction(() => document.querySelector(".agent-status.agent-busy"), null, { timeout });
    await page.waitForFunction(() => !document.querySelector(".agent-status.agent-busy"), null, { timeout });
  }

  // ── 2 · Home ────────────────────────────────────────────────────
  // Opens on the whole window, then settles on the main column.
  await d.scene(
    "home",
    {
      caption: CAPTIONS.home,
      setup: async () => {
        // Agent closed: Home gets the full width and the crop has clean edges.
        await reset({ agent: false });
        // Leave and re-enter Home so it lists the renamed demo task (see prepareDemoData).
        await go("Notes");
        await go("Home");
        await page.getByLabel("Complete Browser preview for design reviews").waitFor({ state: "visible", timeout: 10_000 });
        await d.warp(1010, 760);
        d.showCursor(true);
        await sleep(600);
      },
    },
    async () => {
      await sleep(300);
      await camMain(1.1);
      // Clicked towards the right end of the field, so the typed line never runs under the pointer.
      await d.clickToType(page.getByPlaceholder("Add a line to today's note…"), { at: [0.74, 0.5], away: [10, 6] });
      await d.type("Send Mara the release notes");
      await sleep(250);
      await page.keyboard.press("Enter");
      await sleep(450);
      await d.click(page.getByLabel("Complete Browser preview for design reviews"));
      // Off the list, into the empty end of the schedule column, so no row lights up under the pointer.
      await d.mouseTo(d.pos.x - 170, d.pos.y + 170, { duration: 520 });
      await sleep(650);
    }
  );

  // ── 3 · Launcher ────────────────────────────────────────────────
  const palette = () => page.locator(".launcher").first();
  const noteBody = () => [
    page.getByPlaceholder("Add tag"),
    page.locator(".ProseMirror p", { hasText: "Goal: sync the vault" }).first(),
    page.locator(".ProseMirror input[type=checkbox]").first(),
  ];
  await d.scene(
    "launcher",
    {
      caption: CAPTIONS.launcher,
      // Keeps the Home framing of the previous scene, then moves to the palette.
      camera: "keep",
      tail: 250,
      setup: async () => {
        await reset({ agent: false });
        await d.mouseTo(1000, 520, { duration: 1 });
        await sleep(300);
      },
    },
    async () => {
      d.clip("launcher", "start");
      await sleep(250);
      await d.press("Meta+K");
      await palette().waitFor({ state: "visible" });
      await sleep(120);
      // The whole palette, clear of the caption.
      await d.camera(palette(), { pad: 28, maxZoom: 1.4, clear: true, dur: 0.75 });
      await d.type("local", { pauses: false });
      d.beat("launcher-results");
      await sleep(1300);
      await d.type("-first", { pauses: false });
      await sleep(700);
      await d.press("Enter", { hold: 700 });
      d.hideCaption();
      await page.locator(".ProseMirror p", { hasText: "Goal: sync the vault" }).first().waitFor({ state: "visible" });
      // Straight into the editor scene's framing (the clip ends once the camera has arrived).
      await d.camera(noteBody(), { dur: 0.8 });
      await sleep(950);
      d.clip("launcher", "end");
    }
  );

  // ── 4 · Editor ──────────────────────────────────────────────────
  // The decision typed here is what the agent finds in scene 6.
  await d.scene(
    "editor",
    {
      caption: CAPTIONS.editor,
      camera: "keep",
      tail: 350,
      setup: async () => {
        await reset({ agent: false });
        await sleep(200);
      },
    },
    async () => {
      d.clip("editor", "start");
      const goal = page.locator(".ProseMirror p", { hasText: "Goal: sync the vault" }).first();
      // A new line above "Goal": caret to the start of it, Enter, up.
      await d.clickToType(goal, { at: [0, 0.5], dx: 1, away: [-46, 6] });
      await page.keyboard.press("Meta+ArrowLeft");
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowUp");
      await sleep(160);
      await d.type("Decision: ship encrypted folder sync.");
      d.beat("decision-typed");
      // The new line pushed the task down: follow it, so it stays clear of the caption.
      await d.camera(noteBody(), { dur: 0.7 });
      await sleep(300);
      await d.clickToType(page.getByPlaceholder("Add tag"), { at: [0.3, 0.5] });
      await d.type("decision", { pauses: false });
      await page.keyboard.press("Enter");
      await sleep(450);
      await d.click(page.locator(".ProseMirror input[type=checkbox]").first());
      await sleep(1000);
      d.clip("editor", "end");
    }
  );

  // ── 5 · Graph ───────────────────────────────────────────────────
  // Opened and laid out off camera: the scene starts on the settled map
  // (framed on the canvas; the labels are canvas text, so no snapping).
  const GRAPH = { x: 286, y: 130, w: 1154, h: 744 };
  await d.scene(
    "graph",
    {
      caption: CAPTIONS.graph,
      camera: { target: GRAPH, zoom: 1440 / 1154, anchor: "bottom", pad: 0, snap: false },
      setup: async () => {
        await reset({ agent: false });
        await go("Graph");
        await page.locator(".graph-canvas canvas").first().waitFor({ state: "visible" });
        await settleGraph();
        // The view a user would pan and zoom to: the dense middle of the map (the central 76 % of
        // the notes) centred and filling the canvas, so labels read and the long tail of loose
        // notes leaves the frame. Set through the graph's own view API, off camera.
        await page.evaluate(() => {
          const el = document.querySelector(".graph-canvas");
          const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
          const stack = [el[key] && el[key].child];
          let fiber = null;
          while (stack.length && !fiber) {
            const f = stack.pop();
            if (!f) continue;
            if (f.ref && f.ref.current && typeof f.ref.current.centerAt === "function") fiber = f;
            else stack.push(f.child, f.sibling);
          }
          if (!fiber) return;
          const fg = fiber.ref.current;
          const nodes = fiber.memoizedProps.graphData.nodes;
          const q = (arr, p) => [...arr].sort((a, b) => a - b)[Math.floor((arr.length - 1) * p)];
          const xs = nodes.map((n) => n.x);
          const ys = nodes.map((n) => n.y);
          const [x0, x1, y0, y1] = [q(xs, 0.12), q(xs, 0.88), q(ys, 0.12), q(ys, 0.88)];
          const r = el.getBoundingClientRect();
          fg.centerAt((x0 + x1) / 2, (y0 + y1) / 2, 0);
          fg.zoom(Math.min((r.width * 0.78) / (x1 - x0), (r.height * 0.72) / (y1 - y0)), 0);
        });
        await sleep(900);
        await d.warp(1040, 640);
      },
    },
    async () => {
      d.clip("graph", "start");
      await sleep(500);
      let hub = (await graphNodes())["AETHER-OS"];
      if (hub) {
        // Zoom into the dense part of the map around the hub.
        await d.moveTo([hub.x, hub.y + 30], { duration: 520 });
        for (let i = 0; i < 6; i++) {
          await page.mouse.wheel(0, -42);
          await sleep(28);
        }
        await sleep(450);
        hub = (await graphNodes())["AETHER-OS"];
        await d.moveTo([hub.x, hub.y], { duration: 340 });
        await sleep(120);
        // The dragged node is drawn by the page: the page draws the pointer too, so they move together.
        await d.pagePointer(true);
        await d.down();
        const t0 = Date.now();
        const dur = 1500;
        for (;;) {
          const u = Math.min(1, (Date.now() - t0) / dur);
          const a = u * Math.PI * 1.6;
          const r = 110 * Math.sin(Math.PI * u);
          await d.rawMove(hub.x + r * Math.sin(a), hub.y - r * 0.6 * (1 - Math.cos(a)));
          if (u >= 1) break;
          await sleep(16);
        }
        d.rec.motion(t0 / 1000, Date.now() / 1000);
        await d.up();
        await sleep(200);
        await d.pagePointer(false);
        await sleep(350);
        const target = (await graphNodes())["Local-first Sync"];
        if (target) await d.moveTo([target.x, target.y]);
      }
      await sleep(500);
      d.clip("graph", "end");
    }
  );

  // ── 6 · AI agent: ask ───────────────────────────────────────────
  // The note on the left, the agent on the right; the question finds the
  // decision typed in scene 4, and the answer links back to the note.
  const agentBox = () => page.getByPlaceholder("Ask about your notes… (/model to switch)");
  const agentPanel = () => page.locator(".agent-chat").first();
  // The note column and the agent panel: the same edges as MAIN, anchored at the top (answer) or bottom (input).
  const aiShot = async (anchor) => ({ target: MAIN, ...MAIN_SHOT, anchor });
  await d.scene(
    "ai-ask",
    {
      caption: CAPTIONS["ai-ask"],
      // The main column: when the agent opens, the note moves left but stays whole in frame.
      camera: { target: MAIN, ...MAIN_SHOT },
      setup: async () => {
        await reset({ agent: false });
        await go("Notes");
        await page.locator(".ProseMirror p", { hasText: "Goal: sync the vault" }).first().waitFor({ state: "visible" });
        await sleep(300);
        await d.warp(1000, 700);
      },
    },
    async () => {
      d.clip("ai-agent", "start");
      await sleep(250);
      await d.press("Meta+J");
      await agentBox().waitFor({ state: "visible" });
      await sleep(350);
      await camShot(await aiShot("bottom"), 0.9);
      await d.clickToType(agentBox(), { at: [0.82, 0.4], away: [10, -4] });
      await d.type("What did I decide about sync?");
      await sleep(250);
      await page.keyboard.press("Enter");
      d.beat("ai-sent");
      // The framing stays: the question and the whole answer fit above the input.
      await d.mouseTo(1150, 640, { duration: 700 });
      await agentReply();
      d.beat("ai-answered");
      await sleep(450);
      // Read along: point at the notes the answer links to.
      const answer = agentPanel().locator(".chat-msg-assistant").last();
      for (const name of ["Local-first Sync", "Meeting Notes Team Sync"]) {
        const link = answer.getByText(name, { exact: true }).first();
        if (await link.count()) await d.moveTo(link, { at: [0.55, 0.6], duration: 560 });
        await sleep(850);
      }
      await sleep(250);
      d.clip("ai-agent", "end");
    }
  );

  // ── 6b · AI agent: approval ─────────────────────────────────────
  await d.scene("ai-approve", { caption: CAPTIONS["ai-approve"], camera: "keep" }, async () => {
    await camShot(await aiShot("bottom"), 0.8);
    await d.clickToType(agentBox(), { at: [0.82, 0.4], away: [10, -4] });
    await d.type("Run `npm test` in the demo app");
    await sleep(250);
    await page.keyboard.press("Enter");
    // render.mjs cuts from here to the dialog (the agent writing out its tool call).
    d.beat("approve-sent");
    const approve = page.getByRole("button", { name: "Approve", exact: true });
    await approve.waitFor({ state: "visible", timeout: 20_000 });
    d.beat("approve-shown");
    await d.camera(page.locator("[role=dialog]").last(), { pad: 64, maxZoom: 1.5, dur: 0.8 });
    await sleep(1800);
    await d.click(approve);
    await page.locator(".agent-chat").getByText("Ran npm test").first().waitFor({ state: "visible", timeout: 10_000 });
    d.beat("approved");
    await camShot(await aiShot("bottom"), 0.8);
    await sleep(1500);
  });

  // ── 7 · Note Tasks board ────────────────────────────────────────
  await d.scene(
    "tasks",
    {
      caption: CAPTIONS.tasks,
      camera: { target: MAIN, ...MAIN_SHOT, safe: false },
      setup: async () => {
        await reset({ agent: false });
        await go("Note Tasks");
        const boardRadio = page.getByRole("radio", { name: "Board" });
        await boardRadio.waitFor({ state: "visible", timeout: 15_000 });
        await boardRadio.click();
        await main.locator(".vt-card", { hasText: "Freeze scope for Wave 2" }).first().waitFor({ state: "visible", timeout: 15_000 });
        await sleep(500);
        await d.warp(760, 640);
      },
    },
    async () => {
      d.clip("tasks", "start");
      await sleep(300);
      const card = main.locator(".vt-card", { hasText: "Review Mara's design tokens" }).first();
      await d.click(card.locator("input[type=checkbox], [role=checkbox]").first());
      await sleep(800);
      const freeze = main.locator(".vt-card", { hasText: "Freeze scope for Wave 2" }).first();
      const drop = main.getByText("Drop tasks here").first();
      d.beat("drag-start");
      await d.drag(freeze.locator(".vt-card-top").first(), drop, { selector: ".vt-card", duration: 950 });
      await sleep(750);
      d.clip("tasks", "end");
    }
  );

  // ── 8 · IDE + terminal ──────────────────────────────────────────
  await d.scene(
    "ide",
    {
      caption: CAPTIONS.ide,
      // Shown once the camera is on the terminal (on the whole window it would sit over the editor's toolbar).
      captionDelay: null,
      setup: async () => {
        await reset({ agent: false });
        await go("IDE");
        // The project list (first visit) or the file tree (project already open) loads asynchronously.
        const project = main.getByText("aether-demo-app", { exact: true }).first();
        const srcDir = main.getByText("src", { exact: true }).first();
        await project.or(srcDir).first().waitFor({ state: "visible", timeout: 15_000 });
        if (await project.isVisible()) {
          await project.click();
          await srcDir.waitFor({ state: "visible", timeout: 15_000 });
          await sleep(400);
        }
        const appFile = main.getByText("App.tsx", { exact: true }).first();
        if (!(await appFile.isVisible())) await srcDir.click();
        await appFile.waitFor({ state: "visible", timeout: 15_000 });
        // Open another file off camera, so the scene never starts on the "no file open" empty state.
        await main.getByText("main.tsx", { exact: true }).first().click();
        await page.locator(".monaco-editor").first().waitFor({ state: "visible", timeout: 15_000 });
        await sleep(600);
        // Open the terminal panel off camera and clear its banner.
        const panel = page.locator(".ide-terminal-panel").first();
        if (!(await panel.isVisible())) await main.locator('button[title="Toggle terminal"]').click();
        await page.locator(".xterm").first().waitFor({ state: "visible" });
        await sleep(700);
        await page.locator(".xterm").first().click();
        await page.keyboard.press("Control+l");
        await sleep(400);
        await d.warp(420, 560);
      },
    },
    async ({ showCaption }) => {
      d.clip("ide-terminal", "start");
      await d.click(main.getByText("App.tsx", { exact: true }).first());
      await page.locator(".monaco-editor").first().waitFor({ state: "visible" });
      await sleep(700);
      // Code over terminal, the file tree's edge on the left.
      const term = page.locator(".ide-terminal-panel").first();
      const tb = await d.rectOf(term);
      // One pixel in, so the divider between file tree and editor stays out of frame.
      await d.camera({ x: tb.x + 1, y: tb.y + tb.h - 643, w: 1028, h: 643 }, { pad: 0, zoom: 1.4, safe: false, lockX: true, dur: 0.9 });
      await sleep(300);
      showCaption();
      await d.clickToType(page.locator(".xterm").first(), { at: [0.45, 0.5], away: [270, -40] });
      await d.type("git status", { speed: 0.95, pauses: false, minDelay: 60 });
      await sleep(150);
      await page.keyboard.press("Enter");
      await sleep(1100);
      await d.type("ls src", { speed: 0.95, pauses: false, minDelay: 60 });
      await sleep(150);
      await page.keyboard.press("Enter");
      await sleep(900);
      await d.type("cat src/utils/format.ts", { speed: 1.1, pauses: false, minDelay: 60 });
      await sleep(150);
      await page.keyboard.press("Enter");
      await sleep(1400);
      d.clip("ide-terminal", "end");
    }
  );

  // ── 9 · Plugins ─────────────────────────────────────────────────
  await d.scene(
    "plugins",
    {
      caption: CAPTIONS.plugins,
      camera: { target: MAIN, ...MAIN_SHOT },
      setup: async () => {
        await reset({ agent: false });
        await go("Plugins");
        await sleep(400);
        await d.warp(900, 700);
      },
    },
    async () => {
      d.clip("plugins", "start");
      await sleep(200);
      const card = main.locator("div", { has: page.getByText("Random Note", { exact: true }) }).filter({ has: page.locator("[role=switch]") }).last();
      await d.click(card.locator("[role=switch]").first());
      const enable = page.getByRole("button", { name: "Enable plugin" });
      await enable.waitFor({ state: "visible" });
      await d.camera(page.locator("[role=dialog]").last(), { pad: 64, maxZoom: 1.5, dur: 0.8 });
      await sleep(1600);
      await d.click(enable);
      await camMain(0.8);
      await sleep(1300);
      d.clip("plugins", "end");
    }
  );

  // ── 10 · History ────────────────────────────────────────────────
  // The version one step back, compared with the current file: a clean
  // one-line change. It is picked off camera, because the seeded note's
  // older versions carry a task line about the app's mock mode, which
  // "Changes in this version" would show on the way.
  await d.scene(
    "history",
    {
      caption: CAPTIONS.history,
      camera: { target: MAIN, ...MAIN_SHOT },
      setup: async () => {
        await reset({ agent: false });
        await go("History");
        const find = main.getByPlaceholder("Find a note…");
        await find.click();
        await page.keyboard.type("AETHER-OS");
        await sleep(400);
        await page.keyboard.press("Enter");
        await sleep(700);
        await main.getByText("Edited", { exact: true }).nth(1).click();
        await sleep(400);
        await main.getByText("Current file", { exact: true }).first().click();
        await sleep(300);
        await main.locator('button[title="Side by side"], button[aria-label="Side by side"]').first().click();
        await sleep(500);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        await sleep(300);
        await d.warp(1050, 700);
      },
    },
    async () => {
      await sleep(800);
      await d.click(main.getByRole("button", { name: "Restore this version" }));
      const confirm = page.getByRole("button", { name: "Restore", exact: true });
      await confirm.waitFor({ state: "visible" });
      await sleep(900);
      await d.click(confirm, { after: 60 });
      // Back to "Previous": the new "Restored" version shows what the restore changed.
      await d.click(main.getByText("Previous", { exact: true }).first(), { settle: 60, duration: 380 });
      // The whole window: the "Note restored" toast sits in its bottom corner.
      await d.camera(null, { dur: 0.8 });
      await sleep(1400);
    }
  );

  // ── 11 · Sync & Backup ──────────────────────────────────────────
  await d.scene(
    "sync",
    {
      caption: CAPTIONS.sync,
      setup: async () => {
        await reset({ agent: false });
        await go("Sync & Backup");
        await sleep(400);
        await d.warp(1150, 300);
      },
    },
    async () => {
      await sleep(200);
      await d.click(page.getByRole("button", { name: "Sync now" }));
      await sleep(1400);
      await d.click(page.getByRole("button", { name: "Compare" }));
      await page.locator("[role=dialog]").last().waitFor({ state: "visible" });
      // The "Sync finished" toast would otherwise sit half in the dialog's frame.
      await page.evaluate(() => document.querySelectorAll(".ui-toast-close").forEach((b) => b.click()));
      await d.camera(page.locator("[role=dialog]").last(), { pad: 48, dur: 0.8 });
      await sleep(1800);
    }
  );

  // ── 12 · Themes + focus mode ────────────────────────────────────
  await d.scene(
    "themes",
    {
      caption: CAPTIONS.themes,
      setup: async () => {
        await reset({ agent: false });
        await go("Notes");
        await sleep(500);
        await d.warp(1180, 700);
      },
    },
    async () => {
      d.clip("themes", "start");
      await sleep(400);
      await d.press("Meta+Shift+L");
      await sleep(1300);
      await d.press("Meta+Shift+F");
      await sleep(1300);
      // Back to dark, still in focus mode: the cut to the dark outro card stays clean.
      await d.press("Meta+Shift+L");
      await sleep(1200);
      d.clip("themes", "end");
    }
  );
}
