// Build the desktop frontend from the repository's static game files.
// Nothing is rewritten: the same index.html / game folders are copied as-is,
// plus launcher.html as the desktop entry page.
const fs = require('fs');
const path = require('path');

const DESKTOP = __dirname;
const ROOT = path.resolve(DESKTOP, '..');
const DEST = path.join(DESKTOP, 'dist');

const FILES = [
  'index.html',
  'prototype.html',
  'school-preview.html',
  'school-preview-corridor-scale.html',
  'school_scene_links.json',
  'LICENSE',
  'README.md',
  'README.en.md',
];

const DIRS = [
  'script',
  'shared',
  'audio',
  'assets',
  'town',
  'act2',
  'act3',
  'act4',
  'act5',
  'act6',
];

function copyFile(rel) {
  const from = path.join(ROOT, rel);
  const to = path.join(DEST, rel);
  if (!fs.existsSync(from)) throw new Error('missing file: ' + rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function copyDir(rel, filter) {
  const from = path.join(ROOT, rel);
  if (!fs.existsSync(from)) throw new Error('missing dir: ' + rel);
  fs.cpSync(from, path.join(DEST, rel), { recursive: true, filter });
}

fs.rmSync(DEST, { recursive: true, force: true });
fs.mkdirSync(DEST, { recursive: true });

for (const file of FILES) copyFile(file);
for (const dir of DIRS) copyDir(dir);
copyDir('game/qinghe-3d');
// The first act embeds only the built shooting game.
copyDir('game/dust-corridor', (src) => {
  const rel = path.relative(path.join(ROOT, 'game/dust-corridor'), src).split(path.sep).join('/');
  if (rel === '') return true;
  return rel === 'dist' || rel.startsWith('dist/') || rel === 'LICENSE';
});

fs.copyFileSync(path.join(DESKTOP, 'launcher.html'), path.join(DEST, 'desktop.html'));

let files = 0;
let bytes = 0;
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else { files += 1; bytes += fs.statSync(p).size; }
  }
})(DEST);

console.log('desktop dist ready: %d files, %s MiB', files, (bytes / 1048576).toFixed(1));
