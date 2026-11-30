import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const DIR = path.resolve(process.env.FRAMES || 'journey');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const frames = manifest.frames;
let list = '';
frames.forEach((f, i) => {
  const next = frames[i + 1];
  const dur = f.dur != null ? f.dur / 1000 : next ? (next.t - f.t) / 1000 : 1;
  list += `file '${f.file}'\nduration ${Math.max(0.03, Math.min(dur, 4)).toFixed(3)}\n`;
});
list += `file '${frames[frames.length - 1].file}'\n`;
fs.writeFileSync(path.join(DIR, 'list.txt'), list);

const ffmpeg = process.env.FFMPEG;
const out = path.resolve(process.env.OUT || 'journey.mp4');
const r = spawnSync(ffmpeg, [
  '-y', '-f', 'concat', '-safe', '0', '-i', path.join(DIR, 'list.txt'),
  '-vf', `scale=${manifest.width}:${manifest.height}:flags=lanczos,fps=30`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
], { stdio: ['ignore', 'inherit', 'inherit'] });
if (r.status !== 0) process.exit(r.status || 1);
console.log('wrote', out);
