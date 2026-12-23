// Turns the pictures of shoot.cjs into public/pictures/*.webp: node encode.cjs <folder>
// Prints the sizes for PICTURES in src/content/data.ts.
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const IN = `${process.argv[2]}/`;
const OUT = path.join(__dirname, '../../public/pictures/');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const sizes = {};
const save = async (name, file, widths) => {
  const { width, height } = await sharp(file).metadata();
  sizes[name] = { width, height, widths: [...widths.filter((w) => w < width), width] };
  for (const w of sizes[name].widths) await sharp(file).resize(w).webp({ quality: 88, smartSubsample: true, effort: 6 }).toFile(`${OUT}${name}-${w}.webp`);
};
(async () => {
  await save('hero', `${IN}hero-pane.png`, [960, 1600]);
  for (const n of ['today', 'notes', 'calendar', 'code', 'files', 'web', 'system']) await save(`place-${n}`, `${IN}${n}-pane.png`, [960, 1600]);
  console.log(JSON.stringify(sizes));
})();
