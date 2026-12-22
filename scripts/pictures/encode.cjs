// Turns the pictures of shoot.cjs into public/pictures/*.webp: node encode.cjs <folder>
// Prints the sizes for PICTURES in src/content/data.ts.
const sharp = require('sharp'); const fs = require('fs');
const IN = process.argv[2] + '/', OUT = require('path').join(__dirname, '../../public/pictures/');
fs.mkdirSync(OUT, { recursive: true });
const out = {};
const save = async (name, img, widths) => { const { width, height } = await sharp(await img.png().toBuffer()).metadata(); const buf = await img.png().toBuffer(); out[name] = { width, height, widths: [] };
  for (const w of [...widths.filter((x) => x < width), width]) { const f = `${name}-${w}.webp`; await sharp(buf).resize(w).webp({ quality: 88, smartSubsample: true, effort: 6 }).toFile(OUT + f); out[name].widths.push(w); } };
(async () => {
  for (const n of ['hero', 'planner', 'note', 'code', 'project', 'study', 'history']) await save(n, sharp(IN + n + '-pane.png'), [960, 1600]);
  for (const n of ['note', 'planner', 'project', 'study']) await save(n + '-phone', sharp(IN + n + '-phone.png'), [640]);
  await save('code-phone', sharp(IN + 'code-pane.png').extract({ left: 476, top: 0, width: 1080, height: 1324 }), [640]);
  await save('history-phone', sharp(IN + 'history-pane.png').extract({ left: 1090, top: 170, width: 1090, height: 1220 }), [640]);
  console.log(JSON.stringify(out));
})();
