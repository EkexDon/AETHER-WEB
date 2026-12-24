// Copies the films into public/films, with their still pictures in two sizes.
// Films that are not in the folder stay as they are:
//   node publish-films.cjs <out of render-films.cjs>
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const IN = process.argv[2];
const OUT = path.join(__dirname, '../../public/films');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  for (const file of fs.readdirSync(IN)) {
    const from = path.join(IN, file);
    if (!fs.statSync(from).size) throw new Error(`${file} is empty`);
    if (!file.endsWith('.webp')) { fs.copyFileSync(from, path.join(OUT, file)); continue; }
    const name = file.replace('.webp', '');
    for (const width of name.endsWith('-phone') ? [640, 1080] : [960, 1920]) await sharp(from).resize(width).webp({ quality: 86, smartSubsample: true, effort: 6 }).toFile(path.join(OUT, `${name}-${width}.webp`));
  }
  console.log(`${fs.readdirSync(OUT).length} files in public/films`);
})().catch((e) => { console.error(e.message); process.exit(1); });
