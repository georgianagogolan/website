#!/usr/bin/env node
// Creates -480w / -960w copies next to large WebP images; tools/build.mjs then adds srcset automatically.
// Needs cwebp (macOS: brew install webp). Usage: node tools/image-variants.mjs [folder ...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { webpSize } from './webp-size.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIDTHS = [480, 960];
const folders = process.argv.slice(2).length ? process.argv.slice(2) : ['assets/pictures', 'designingladolcevita'];

if (spawnSync('cwebp', ['-version']).error) {
  console.error('cwebp was not found. Install it first (macOS: brew install webp, Ubuntu: sudo apt install webp).');
  process.exit(1);
}

function* webpFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* webpFiles(full);
    else if (entry.name.endsWith('.webp') && !/-\d+w\.webp$/.test(entry.name)) yield full;
  }
}

let created = 0;
for (const folder of folders) {
  for (const file of webpFiles(path.join(ROOT, folder))) {
    const size = webpSize(file);
    if (!size) continue;
    for (const w of WIDTHS) {
      const out = file.replace(/\.webp$/, `-${w}w.webp`);
      // Skip variants that would be barely smaller than the original.
      if (size.w <= w * 1.2 || fs.existsSync(out)) continue;
      execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', String(w), '0', file, '-o', out]);
      console.log('  + ' + path.relative(ROOT, out));
      created++;
    }
  }
}
console.log(`Image variants: ${created} created.`);
