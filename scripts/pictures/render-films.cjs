// Moves the camera over the pictures of film.cjs and writes the films:
//   node render-films.cjs <folder> <out> scene…
// Each scene becomes <out>/<scene>.mp4 and .webm (wide), the same with -phone
// (4:5, closer), and a still picture of its last frame for both.
// CUT=phone or CUT=wide makes only one of them.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const sharp = require('sharp');

sharp.cache(false);
const [, , folder, out, ...names] = process.argv;
fs.mkdirSync(out, { recursive: true });
const DENSITY = 3;
const FORMATS = [
  { suffix: '', width: 1920, height: 1080, view: 4 },
  { suffix: '-phone', width: 1080, height: 1350, view: 5 },
].filter((f) => !process.env.CUT || (process.env.CUT === 'phone') === (f.suffix === '-phone'));

/** The pointer, drawn at `scale` pixels per point; smaller while it presses. */
const pointers = new Map();
function pointer(scale, down) {
  const size = Math.round((down === 1 ? 23 : 26) * Math.min(scale, 3.4) * 0.92);
  if (!pointers.has(size)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 19 27" width="${Math.round((size * 19) / 27)}" height="${size}"><path d="M1.5 1.5v19.2l4.6-4.4 2.9 7 3.4-1.4-2.9-6.9h6.4z" fill="#0d0d0f" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    pointers.set(size, sharp(Buffer.from(svg)).png().toBuffer());
  }
  return pointers.get(size);
}

/** A camera that glides: it speeds up and slows down like something with weight. */
class Glide {
  constructor(start) {
    this.at = [...start];
    this.speed = start.map(() => 0);
  }
  step(target, dt = 1 / 30, stiffness = 26) {
    const damping = 2 * Math.sqrt(stiffness);
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 4; k++) {
        const h = dt / 4;
        this.speed[i] += (stiffness * (target[i] - this.at[i]) - damping * this.speed[i]) * h;
        this.at[i] += this.speed[i] * h;
      }
    }
    return this.at.map((v) => Math.round(v * 20) / 20);
  }
}

/** Frames of one scene, one after the other, as raw RGB. */
async function* frames(scene, format) {
  // Phones get the scene from an upright window where there is one.
  const own = `${scene}@phone`;
  const upright = format.suffix === '-phone' && fs.existsSync(path.join(folder, `${own}.json`));
  if (upright) scene = own;
  const film = JSON.parse(fs.readFileSync(path.join(folder, `${scene}.json`), 'utf8'));
  const whole = [film.width / 2, film.height / 2, film.width];
  const glide = new Glide(upright ? whole : film.frames[0][format.view]);
  let loaded = -1;
  let raw;
  let last = '';
  let buffer;
  for (const [picture, x, y, down, ...views] of film.frames) {
    const [cx, cy, w] = glide.step(upright ? whole : views[format.view - 4]);
    const key = `${picture} ${cx} ${cy} ${w} ${down < 0 ? '' : `${x} ${y} ${down}`}`;
    if (key !== last) {
      if (picture !== loaded) {
        raw = await sharp(path.join(folder, scene, `${String(picture).padStart(4, '0')}.jpg`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        loaded = picture;
      }
      const { width: W, height: H } = raw.info;
      const ratio = format.width / format.height;
      const width = Math.min(W, Math.round(w * DENSITY));
      const height = Math.min(H, Math.round((w * DENSITY) / ratio));
      const left = Math.min(Math.max(0, Math.round(cx * DENSITY - width / 2)), W - width);
      const top = Math.min(Math.max(0, Math.round(cy * DENSITY - height / 2)), H - height);
      const image = sharp(raw.data, { raw: raw.info }).extract({ left, top, width, height }).resize(format.width, format.height, { fit: 'fill', kernel: 'lanczos3' });
      const scale = format.width / (width / DENSITY);
      const px = Math.round((x - left / DENSITY) * scale);
      const py = Math.round((y - top / DENSITY) * scale);
      if (down >= 0 && px >= 0 && py >= 0 && px < format.width - 4 && py < format.height - 4) {
        const arrow = await pointer(scale, down);
        const { width: aw, height: ah } = await sharp(arrow).metadata();
        const visible = { left: 0, top: 0, width: Math.min(aw, format.width - px), height: Math.min(ah, format.height - py) };
        image.composite([{ input: await sharp(arrow).extract(visible).toBuffer(), left: px, top: py }]);
      }
      buffer = await image.removeAlpha().raw().toBuffer();
      last = key;
    }
    yield buffer;
  }
}

/** Both films of `source`: H.264 for Safari and older browsers, AV1 for the rest. */
async function encode(name, format, source) {
  const input = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${format.width}x${format.height}`, '-r', '30', '-i', '-'];
  const colors = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
  const args = ['-hide_banner', '-loglevel', 'error', '-y', ...input,
    ...colors, '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '21', '-g', '150', '-movflags', '+faststart', path.join(out, `${name}.mp4`),
    ...colors, '-c:v', 'libsvtav1', '-preset', '5', '-crf', '30', '-g', '150', '-svtav1-params', 'tune=0', path.join(out, `${name}.webm`)];
  const ffmpeg = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'], env: { ...process.env, SVT_LOG: '1' } });
  const done = new Promise((resolve, reject) => ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ended with ${code}`)))));
  ffmpeg.stdin.on('error', () => undefined);
  // The still picture: how a scene ends, or for the whole day its first scene.
  let still;
  let count = 0;
  for await (const buffer of source) {
    if (!name.startsWith('day') || count++ < 60) still = buffer;
    if (!ffmpeg.stdin.write(buffer)) await new Promise((r) => ffmpeg.stdin.once('drain', r));
  }
  ffmpeg.stdin.end();
  await done;
  await sharp(still, { raw: { width: format.width, height: format.height, channels: 3 } }).webp({ quality: 90, smartSubsample: true, effort: 6 }).toFile(path.join(out, `${name}.webp`));
  const kb = (f) => Math.round(fs.statSync(path.join(out, f)).size / 1024);
  console.log(`ok ${name}: mp4 ${kb(`${name}.mp4`)} k, webm ${kb(`${name}.webm`)} k, still ${kb(`${name}.webp`)} k`);
}

module.exports = { FORMATS, frames, encode };
if (require.main === module) {
  (async () => {
    for (const name of names) for (const format of FORMATS) await encode(`${name}${format.suffix}`, format, frames(name, format));
  })().catch((e) => { console.error(e); process.exit(1); });
}
