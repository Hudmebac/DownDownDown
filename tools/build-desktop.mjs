// Builds the desktop downloads: a Windows installer (Setup.exe) and a portable
// zip. Needs NSIS (makensis) on the PATH, or the MAKENSIS variable set.
// Output goes to downloads/ and is copied into dist/downloads/ for the site.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const stage = path.join(root, 'build', 'desktop');
const outDir = path.join(root, 'downloads');
const LAUNCHER = 'Play Down Down Down.cmd';
const USED_SOUND = ['down.mp3', 'downinst.mp3', 'downbeetinst.mp3', 'downstars.mp3'];

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`${cmd} ${args.join(' ')} exited with ${res.status}`);
}

// 1. Fresh single-file game.
run(process.execPath, [path.join(here, 'build-single.mjs')]);

// 2. Stage exactly the files the installer and zip ship.
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.join(stage, 'public', 'sound'), { recursive: true });
fs.copyFileSync(path.join(root, 'DownDownDown.html'), path.join(stage, 'DownDownDown.html'));
fs.copyFileSync(path.join(root, 'desktop', LAUNCHER), path.join(stage, LAUNCHER));
fs.copyFileSync(path.join(root, 'desktop', 'README.txt'), path.join(stage, 'README.txt'));
fs.copyFileSync(path.join(root, 'favicon.ico'), path.join(stage, 'DownDownDown.ico'));
for (const file of USED_SOUND) {
  fs.copyFileSync(path.join(root, 'public', 'sound', file), path.join(stage, 'public', 'sound', file));
}
fs.copyFileSync(path.join(here, 'installer.nsi'), path.join(stage, 'installer.nsi'));

fs.mkdirSync(outDir, { recursive: true });

// 3. Windows installer, when makensis is available.
function findMakensis() {
  const local = [
    process.env.MAKENSIS,
    '/tmp/nsis-root/usr/bin/makensis',
  ].filter(Boolean);
  for (const bin of local) if (fs.existsSync(bin)) return bin;
  const probe = spawnSync('makensis', ['-VERSION'], { encoding: 'utf8' });
  if (!probe.error && probe.status === 0) return 'makensis';
  return null;
}

const exeOut = path.join(outDir, 'DownDownDown-Setup.exe');
const makensis = findMakensis();
if (makensis) {
  const env = { ...process.env };
  if (path.isAbsolute(makensis)) {
    const share = path.resolve(path.dirname(makensis), '..', 'share', 'nsis');
    if (fs.existsSync(share)) env.NSISDIR = share;
  }
  run(makensis, ['-V2', `-DOUTFILE=${exeOut}`, 'installer.nsi'], { cwd: stage, env });
  console.log(`built downloads/DownDownDown-Setup.exe (${(fs.statSync(exeOut).size / 1048576).toFixed(1)} MB)`);
} else {
  console.warn('makensis not found: skipped DownDownDown-Setup.exe (install NSIS, or set MAKENSIS)');
}

// 4. Portable zip with the same files, for anyone who prefers no installer.
const zipOut = path.join(outDir, 'DownDownDown-Portable.zip');
if (spawnSync('zip', ['-v'], { stdio: 'ignore' }).status === 0) {
  fs.rmSync(zipOut, { force: true });
  run('zip', ['-q', '-r', '-9', zipOut, '.', '-x', 'installer.nsi'], { cwd: stage });
  console.log(`built downloads/DownDownDown-Portable.zip (${(fs.statSync(zipOut).size / 1048576).toFixed(1)} MB)`);
} else {
  console.warn('zip not found: skipped DownDownDown-Portable.zip');
}

// 5. Netlify serves dist/, so mirror the downloads beside the game page.
const distDownloads = path.join(root, 'dist', 'downloads');
if (fs.existsSync(path.join(root, 'dist')) && fs.existsSync(outDir)) {
  fs.mkdirSync(distDownloads, { recursive: true });
  for (const file of fs.readdirSync(outDir)) {
    const src = path.join(outDir, file);
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(distDownloads, file));
  }
}
