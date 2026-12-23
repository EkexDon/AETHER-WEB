// The script of both trailers, in beats. Picture (stage.html) and sound
// (music.py, which gets it from events.mjs) read the same list, so they agree.
export const BEAT = 0.5; // seconds: 120 beats a minute
export const FPS = 60;

const F = 1 / 30; // one frame of the scenes filmed by ../pictures/film.cjs

/** When a scene presses keys and buttons, in its own seconds: a replay of film.cjs. */
function replay(steps) {
  let at = 1;
  const out = [];
  for (const [what, value] of steps) {
    if (what === 'hold') at += Math.round((value / 1000) * 30);
    else if (what === 'click') { at += 27; out.push({ kind: 'click', s: at * F }); at += 5; }
    else if (what === 'press') { out.push({ kind: 'enter', s: at * F }); at += 1; }
    else {
      let n = 0;
      for (const letter of value) {
        out.push({ kind: letter === ' ' ? 'space' : 'key', s: at * F });
        at += letter === ' ' ? 2 : n++ % 3 === 0 ? 1 : 2;
      }
    }
  }
  return { events: out, length: at * F };
}

export const SCENES = {
  planner: replay([['hold', 800], ['click'], ['type', 'Hand in exercise 5 friday 6pm'], ['hold', 1200], ['press'], ['hold', 2600]]),
  note: replay([['hold', 900], ['press'], ['type', 'A heap is a tree that keeps the smallest item on top.'], ['press'],
    ['type', 'Every parent holds $a[i] \\le \\min(a[2i+1],\\ a[2i+2])$'], ['hold', 900], ['type', ' and so on, down to the leaves.'],
    ['press'], ['hold', 250], ['type', '/'], ['hold', 1000], ['type', 'to-do'], ['hold', 600], ['press'],
    ['type', 'Draw the tree for 5, 3, 8, 1'], ['hold', 700], ['hold', 2200]]),
  'code-dark': replay([['hold', 800], ['click'], ['hold', 500], ['type', 'Ulm'], ['hold', 600], ['click'], ['hold', 4400]]),
  'project-dark': replay([['hold', 1000], ['click'], ['hold', 2400], ['click'], ['hold', 900], ['hold', 1700]]),
  agent: replay([['hold', 700], ['click'], ['type', 'Do the tests still pass?'], ['hold', 300], ['press'], ['hold', 4700], ['click'], ['hold', 3600]]),
  'study-light': replay([['hold', 1900], ['press'], ['hold', 2000], ['click'], ['hold', 1700], ['press'], ['hold', 2000]]),
  history: replay([['hold', 1300], ['click'], ['hold', 1500], ['click'], ['hold', 1200], ['click'], ['hold', 2800]]),
};

/** The seven programs of the opening. Rectangles: x, y, width, height. */
const PILE_WIDE = [
  ['pdf', 700, 70, 440, 600], ['editor', 1130, 130, 640, 400], ['terminal', 820, 640, 600, 330], ['browser', 1010, 330, 800, 470],
  ['calendar', 640, 400, 520, 400], ['notes', 1400, 40, 430, 480], ['files', 1290, 660, 560, 360],
];
const PILE_TALL = [
  ['editor', 60, 720, 780, 470], ['browser', 230, 960, 900, 560], ['pdf', -40, 1010, 560, 760], ['terminal', 330, 1300, 720, 400],
  ['calendar', 420, 690, 660, 500], ['notes', 90, 1180, 560, 600], ['files', 300, 860, 740, 470],
];

/**
 * A chapter: a big word that becomes the caption of a film.
 * `play` maps beats to seconds of the scene, `look` moves the camera
 * (beat, beats it takes, middle x, middle y, width; in points of the scene).
 */
export const CUTS = {
  youtube: {
    name: 'aether-trailer-youtube', width: 1920, height: 1080, scale: 2, beats: 120,
    pile: {
      until: 15.5, windows: PILE_WIDE, pops: [1.5, 3, 4, 5, 5.5, 6, 6.5],
      raise: [[7.25, 0], [7.75, 3], [8.25, 1], [8.5, 5], [8.75, 2], [9, 6], [9.25, 4], [9.5, 3], [9.75, 0]],
      merge: [10, 11.9], hit: 12, into: [620, 175, 1228, 669], name: [13, 'AETHER, for macOS, Windows and Linux'],
    },
    chapters: [
      {
        word: 'Plan', at: 16, until: 28, dwell: 1, scene: 'planner', fill: '#ffffff',
        lines: [[17.9, 'Type it the way you say it.'], [24, 'It lands on Friday.']],
        play: [[16.5, 1.0], [18, 1.73], [22, 3.63], [24, 4.8], [28, 6.8]],
        look: [[0, 0, 640, 292, 1280], [17.6, 2, 330, 150, 640], [23.4, 1.5, 400, 430, 780]],
      },
      {
        word: 'Write', at: 28, until: 44, dwell: 1, scene: 'note', fill: '#ffffff',
        lines: [[29.9, 'Formulas appear as you type.'], [39, 'It stays a file in your folder.']],
        play: [[28.5, 2.5], [31, 4.07], [36, 6.97], [37.2, 7.8], [38.4, 9.77], [39.2, 11.97], [40.6, 13.9], [44, 16.4]],
        look: [[0, 0, 560, 250, 900], [30.4, 2, 530, 280, 620], [38.2, 1.2, 598, 250, 650]],
        file: 38.2,
      },
      {
        word: 'Run', at: 44, until: 52, dwell: 1, scene: 'code-dark', fill: '#1b1b1d', dark: true,
        lines: [[45.9, 'Change the city, press Run.'], [49, 'It is your own shell.']],
        play: [[44.5, 1.2], [45.75, 1.73], [46.5, 2.4], [46.9, 2.62], [48, 4.07], [49, 4.93], [52, 6.4]],
        look: [[0, 0, 560, 190, 860], [45.2, 1, 480, 150, 600], [46.8, 1.1, 900, 160, 760], [48.1, 0.9, 540, 560, 700]],
      },
      {
        word: 'Push', at: 52, until: 60, plain: true, scene: 'project-dark', fill: '#1b1b1d', dark: true,
        lines: [[52.3, 'Commit, pull and push from here.'], [57, 'Then tick it off.']],
        play: [[52, 1.1], [54, 1.93], [55, 2.45], [55.4, 4.5], [57, 5.4], [60, 7.2]],
        look: [[0, 0, 860, 230, 980], [52.6, 1.4, 960, 210, 640], [55.2, 1.4, 900, 300, 700], [57.4, 1.4, 760, 480, 1040]],
      },
      {
        word: 'Ask', at: 60, until: 72, dwell: 0.75, scene: 'agent', fill: '#ffffff',
        lines: [[61.7, 'It asks before it acts.'], [69, 'And it runs on your computer.']],
        play: [[60.5, 1.2], [61.6, 1.63], [63.2, 3.3], [63.6, 3.47], [64, 4.3], [64.4, 4.6], [66.6, 8.1], [68, 9.07], [68.2, 9.17], [70, 10.9], [72, 12.6]],
        look: [[0, 0, 930, 420, 700], [61, 1.4, 1000, 590, 580], [63.4, 0.8, 640, 335, 920], [68, 1.2, 1000, 180, 640]],
      },
      {
        word: 'Learn', at: 72, until: 80, dwell: 1, scene: 'study-light', fill: '#ffffff',
        lines: [[73.9, 'Your notes ask you back,'], [77, 'just before you forget.']],
        play: [[72.5, 1.0], [74, 1.93], [75, 2.4], [75.4, 3.9], [77, 4.87], [78, 5.6], [79, 6.73], [80, 7.2]],
        look: [[0, 0, 640, 215, 920], [73, 6, 640, 215, 800]],
      },
      {
        word: 'Restore', at: 80, until: 88, dwell: 1, scene: 'history', fill: '#1b1b1d', dark: true,
        lines: [[81.9, 'Half a chapter, gone.'], [86.3, 'And back again.']],
        play: [[80.5, 0.6], [83.5, 2.23], [85, 4.8], [85.3, 5.4], [86.3, 7.07], [88, 8.6]],
        look: [[0, 0, 880, 330, 860], [82.4, 1, 790, 310, 1000], [83.8, 1.1, 880, 490, 860], [84.9, 0.7, 640, 370, 760], [86.3, 1.3, 860, 400, 980]],
      },
    ],
    places: { at: 88, until: 96, title: ['One', 'window.'], into: [620, 175, 1228, 731], names: ['today', 'notes', 'calendar', 'code', 'files', 'web', 'system'] },
    without: { at: 96, until: 104, lines: [[96, 'No account.'], [98, 'No tracking.'], [100, 'No price.']] },
    end: { at: 104, lines: [[106, 'Free for macOS, Windows and Linux.'], [108, 'ekexdon.github.io/AETHER-WEB']] },
    // Mood of the music, by beat.
    music: [[0, 'pile'], [10, 'breath'], [12, 'open'], [16, 'warm'], [28, 'groove'], [44, 'dark'], [60, 'warm'], [64, 'wait'], [68, 'groove'], [80, 'dark'], [88, 'full'], [96, 'bare'], [104, 'end']],
    chords: [[0, 'F'], [12, 'F'], [16, 'Dm'], [20, 'Bb'], [24, 'C'], [28, 'F'], [32, 'Am'], [36, 'Dm'], [40, 'Bb'], [44, 'Dm'], [48, 'Bb'], [52, 'Gm'], [56, 'Am'],
      [60, 'F'], [64, 'Csus'], [68, 'F'], [72, 'Dm'], [76, 'Bb'], [80, 'Gm'], [84, 'Am'], [88, 'Bb'], [92, 'C'], [96, 'Dm'], [100, 'Bb'], [102, 'C'], [104, 'F']],
    // Small sounds for what the app does: a formula, a question, something done.
    marks: [[24, 'done'], [36, 'snap'], [49, 'done'], [55, 'done'], [57, 'snap'], [64, 'ask'], [70, 'done'], [74, 'snap'], [79, 'snap'], [86.6, 'done']],
  },

  tiktok: {
    name: 'aether-trailer-tiktok', width: 1080, height: 1920, scale: 1, beats: 56, tall: true,
    pile: {
      until: 7.5, windows: PILE_TALL, pops: [0, 0.5, 1, 1.5, 2, 2.5, 3],
      raise: [[3.25, 0], [3.5, 2], [3.75, 1], [4, 5], [4.25, 3]],
      merge: [4.5, 5.9], hit: 6, into: [72, 760, 1500, 817], name: [6.4, 'AETHER, for macOS, Windows and Linux'],
    },
    chapters: [
      {
        word: 'Plan', at: 8, until: 16, dwell: 0.5, scene: 'planner@phone', fill: '#ffffff',
        lines: [[9.4, 'Type it the way\nyou say it.'], [13, 'It lands\non Friday.']],
        play: [[8, 1.3], [9, 1.73], [12, 3.63], [13, 4.8], [16, 6.3]],
        look: [[0, 0, 288, 352, 576], [8.8, 1.2, 214, 258, 420], [12.8, 1.2, 288, 390, 540]],
      },
      {
        word: 'Write', at: 16, until: 24, dwell: 0.5, scene: 'note@phone', fill: '#ffffff',
        lines: [[17.4, 'Formulas appear\nas you type.'], [21.4, 'It stays a file\nin your folder.']],
        play: [[16, 4.2], [20, 6.97], [20.8, 7.8], [22, 9.77], [22.8, 11.97], [24, 13.9]],
        look: [[0, 0, 288, 352, 576], [16.8, 1.2, 214, 330, 430], [20.6, 1.4, 288, 352, 576]],
      },
      {
        word: 'Run', at: 24, until: 32, dwell: 0.5, scene: 'code-dark@phone', fill: '#141416', dark: true,
        lines: [[25.4, 'Change the city,\npress Run.'], [29, 'It is your\nown shell.']],
        play: [[24, 1.3], [25.2, 1.73], [26, 2.4], [26.5, 2.62], [28, 4.07], [29, 4.77], [32, 6.4]],
        look: [[0, 0, 250, 300, 500], [24.8, 1, 190, 210, 380], [26.6, 1.2, 366, 230, 420], [28.1, 0.9, 215, 690, 430]],
      },
      {
        word: 'Ask', at: 32, until: 40, dwell: 0.5, scene: 'agent', fill: '#ffffff',
        lines: [[33.4, 'It asks\nbefore it acts.'], [37.8, 'And it runs on\nyour computer.']],
        play: [[32, 2.4], [33.4, 3.47], [34, 4.3], [34.4, 4.6], [36, 8.1], [37, 9.07], [37.2, 9.17], [40, 12.4]],
        look: [[0, 0, 1112, 505, 336], [33.3, 0.7, 638, 344, 580], [37, 1, 1112, 212, 336]],
      },
      {
        word: 'Learn', at: 40, until: 48, dwell: 0.5, scene: 'study-light@phone', fill: '#ffffff',
        lines: [[41.4, 'Your notes\nask you back,'], [44.5, 'just before\nyou forget.']],
        play: [[40, 1.2], [42, 1.93], [43, 2.4], [43.2, 3.9], [44.5, 4.87], [45.4, 5.8], [46.5, 6.73], [48, 7.4]],
        look: [[0, 0, 288, 345, 576], [41, 6, 288, 330, 566]],
      },
    ],
    end: { at: 48, lines: [[49, 'Free for macOS,\nWindows and Linux.'], [50.5, 'ekexdon.github.io/AETHER-WEB']] },
    music: [[0, 'pile'], [4.5, 'breath'], [6, 'open'], [8, 'warm'], [16, 'groove'], [24, 'dark'], [32, 'groove'], [34, 'wait'], [37, 'groove'], [48, 'end']],
    chords: [[0, 'Dm'], [6, 'F'], [8, 'Dm'], [12, 'Bb'], [16, 'F'], [20, 'Am'], [24, 'Dm'], [28, 'Bb'], [32, 'F'], [34, 'Csus'], [37, 'F'], [40, 'Dm'], [44, 'Bb'], [46, 'C'], [48, 'F']],
    marks: [[13, 'done'], [20, 'snap'], [29, 'done'], [34, 'ask'], [38.5, 'done'], [42, 'snap'], [46.5, 'snap']],
  },
};

/** Seconds of the scene at `beat`. */
export function playhead(play, beat) {
  if (beat <= play[0][0]) return play[0][1];
  for (let i = 1; i < play.length; i++) {
    const [b0, s0] = play[i - 1];
    const [b1, s1] = play[i];
    if (beat <= b1) return s0 + ((s1 - s0) * (beat - b0)) / (b1 - b0);
  }
  return play.at(-1)[1];
}

/** The beat at which second `s` of the scene is on screen, or null. */
export function beatOf(play, s) {
  for (let i = 1; i < play.length; i++) {
    const [b0, s0] = play[i - 1];
    const [b1, s1] = play[i];
    if (s >= s0 && s <= s1 && s1 > s0) return b0 + ((b1 - b0) * (s - s0)) / (s1 - s0);
  }
  return null;
}

/** Everything that makes a sound. */
export function events(cut) {
  const out = [];
  const add = (kind, beat, more = {}) => out.push({ kind, t: Math.round(beat * BEAT * 1e4) / 1e4, ...more });
  const { pile } = cut;
  pile.pops.forEach((b, i) => add('pop', b, { step: i }));
  pile.raise.forEach(([b]) => add('click', b));
  add('merge', pile.merge[0], { length: (pile.hit - pile.merge[0]) * BEAT });
  add('hit', pile.hit, { big: true });
  for (const c of cut.chapters) {
    add(c.plain ? 'swap' : 'card', c.at);
    if (!c.plain) add('wipe', c.at + c.dwell);
    for (const e of SCENES[c.scene.split('@')[0]].events) {
      const b = beatOf(c.play, e.s);
      if (b !== null && b > c.at + (c.dwell ?? 0) && b < c.until - 0.3) add(e.kind, b);
    }
    c.lines.slice(1).forEach(([b]) => add('line', b));
  }
  if (cut.places) cut.places.names.forEach((_, i) => add('place', cut.places.at + i, { step: i }));
  if (cut.without) cut.without.lines.forEach(([b], i) => add('drop', b, { step: i }));
  add('final', cut.end.at);
  for (const [b, kind] of cut.marks) add(kind, b);
  return { name: cut.name, beat: BEAT, length: cut.beats * BEAT, music: cut.music, chords: cut.chords, events: out.sort((a, b) => a.t - b.t) };
}
