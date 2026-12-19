// Builds the desktop downloads: a Windows installer (Setup.exe) and a portable
// zip. Needs NSIS (makensis) on the PATH, or the MAKENSIS variable set.
// Set SIGN_PFX (a .pfx/.p12 certificate file) and SIGN_PFX_PASS (its password)
// to sign Setup.exe. Output goes to downloads/ and is copied into dist/downloads/.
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

// Signing tools: signtool on Windows (from the Windows SDK) or osslsigncode.
function hasCommand(cmd) {
  return !spawnSync(cmd, [], { stdio: 'ignore' }).error;
}

function findSignTool() {
  if (process.env.SIGNTOOL) return { kind: 'signtool', bin: process.env.SIGNTOOL };
  if (process.env.OSSLSIGNCODE) return { kind: 'osslsigncode', bin: process.env.OSSLSIGNCODE };
  if (process.platform === 'win32' && hasCommand('signtool')) return { kind: 'signtool', bin: 'signtool' };
  if (hasCommand('osslsigncode')) return { kind: 'osslsigncode', bin: 'osslsigncode' };
  return null;
}

function signInstaller(exe) {
  if (!process.env.SIGN_PFX) {
    console.log('SIGN_PFX not set: skipped signing DownDownDown-Setup.exe (file stays unsigned)');
    return;
  }
  const pfx = path.resolve(process.env.SIGN_PFX);
  if (!fs.existsSync(pfx)) throw new Error(`SIGN_PFX file not found: ${pfx}`);
  const pass = process.env.SIGN_PFX_PASS || '';
  const stamp = process.env.SIGN_TIMESTAMP || 'http://timestamp.digicert.com';
  const tool = findSignTool();
  if (!tool) {
    throw new Error('SIGN_PFX is set, but no signing tool was found. Install signtool (Windows SDK) or osslsigncode, or set SIGNTOOL / OSSLSIGNCODE.');
  }
  if (tool.kind === 'signtool') {
    const args = ['sign', '/fd', 'SHA256', '/f', pfx];
    if (pass) args.push('/p', pass);
    args.push('/tr', stamp, '/td', 'SHA256', exe);
    run(tool.bin, args);
  } else {
    const tmp = `${exe}.signed`;
    const args = ['sign', '-pkcs12', pfx, '-h', 'sha256', '-n', 'Down, Down, Down',
      '-i', 'https://downdowndown.netlify.app', '-ts', stamp, '-in', exe, '-out', tmp];
    if (pass) args.push('-pass', pass);
    try {
      run(tool.bin, args);
    } catch (err) {
      fs.rmSync(tmp, { force: true });
      throw err;
    }
    fs.rmSync(exe, { force: true });
    fs.renameSync(tmp, exe);
  }
  console.log(`signed downloads/DownDownDown-Setup.exe with ${tool.kind}`);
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
  signInstaller(exeOut);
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
