#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateDesktopIcons } from './generate-icons.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const RUNTIME_SEEDS = [
  'dotenv',
  'express',
  'multer',
  'pdfkit',
  'pdfjs-dist',
  '@napi-rs/canvas',
  '@napi-rs/canvas-linux-x64-gnu',
];

function collectProductionDependencies(nodeModulesDir, seeds) {
  const visited = new Set();
  const queue = [...seeds];

  while (queue.length > 0) {
    const pkgName = queue.shift();
    if (!pkgName || visited.has(pkgName)) continue;
    const pkgDir = path.join(nodeModulesDir, pkgName);
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) continue;
    visited.add(pkgName);
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
      const deps = pkg.dependencies && typeof pkg.dependencies === 'object' ? Object.keys(pkg.dependencies) : [];
      for (const dep of deps) {
        if (!visited.has(dep)) queue.push(dep);
      }
    } catch {
      // ignore malformed package.json
    }
  }
  return Array.from(visited).sort();
}

function copyFilteredNodeModules(srcNodeModules, dstNodeModules, packages) {
  fs.mkdirSync(dstNodeModules, { recursive: true });
  for (const pkgName of packages) {
    const src = path.join(srcNodeModules, pkgName);
    const dst = path.join(dstNodeModules, pkgName);
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(src, dst, { recursive: true, dereference: true });
  }
}

function stageCommonPayload(targetPayloadDir, runtimePackages) {
  fs.mkdirSync(targetPayloadDir, { recursive: true });
  const copies = [
    ['dist', 'dist'],
    ['dist-server', 'dist-server'],
    ['schemas', 'schemas'],
    ['docs', 'docs'],
    ['examples/fixtures', 'examples/fixtures'],
    ['desktop/assets', 'desktop/assets'],
    ['desktop/launcher', 'desktop/launcher'],
    ['package.json', 'package.json'],
    ['LICENSE', 'LICENSE'],
    ['THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_NOTICES.md'],
  ];
  for (const [relSrc, relDst] of copies) {
    const src = path.join(ROOT_DIR, relSrc);
    const dst = path.join(targetPayloadDir, relDst);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required build artifact: ${src}`);
    }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(src, dst, { recursive: true });
  }
  copyFilteredNodeModules(
    path.join(ROOT_DIR, 'node_modules'),
    path.join(targetPayloadDir, 'node_modules'),
    runtimePackages,
  );
  const runtimeDir = path.join(targetPayloadDir, 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.copyFileSync(process.execPath, path.join(runtimeDir, 'node'), fs.constants.COPYFILE_FICLONE);
  fs.chmodSync(path.join(runtimeDir, 'node'), 0o755);
  const nodeLicense = path.join(path.dirname(process.execPath), '..', 'LICENSE');
  if (fs.existsSync(nodeLicense)) {
    fs.copyFileSync(nodeLicense, path.join(runtimeDir, 'NODE_LICENSE'));
  }
  // Strip AI Studio local media attachments if vite copied them into dist/assets/aistudio
  fs.rmSync(path.join(targetPayloadDir, 'dist', 'assets', 'aistudio'), { recursive: true, force: true });
}

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function main() {
  const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
  if (nodeMajor < 22 || (nodeMajor === 22 && nodeMinor < 14)) {
    throw new Error(`Packaging requires Node.js >=22.14.0; current runtime is ${process.versions.node}`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  const debVersion = String(pkg.version || '0.1.0').replace(/[^0-9A-Za-z.+~-]/g, '-');
  const cleanVersion = '0.1.0';
  const outPackagesDir = path.join(ROOT_DIR, 'dist-packages');
  fs.rmSync(outPackagesDir, { recursive: true, force: true });
  fs.mkdirSync(outPackagesDir, { recursive: true });

  console.log('1) Generating Linux desktop PNG icons...');
  generateDesktopIcons(path.join(ROOT_DIR, 'desktop', 'assets', 'icons'));

  console.log('2) Building production frontend (vite build)...');
  execFileSync(path.join(ROOT_DIR, 'node_modules', '.bin', 'vite'), ['build'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });

  console.log('3) Bundling Express backend (dist-server/server.mjs)...');
  const distServerDir = path.join(ROOT_DIR, 'dist-server');
  fs.mkdirSync(distServerDir, { recursive: true });
  execFileSync(
    path.join(ROOT_DIR, 'node_modules', '.bin', 'esbuild'),
    [
      'server.ts',
      '--bundle',
      '--platform=node',
      '--format=esm',
      '--packages=external',
      `--outfile=${path.join(distServerDir, 'server.mjs')}`,
    ],
    { cwd: ROOT_DIR, stdio: 'inherit' },
  );

  const runtimePackages = collectProductionDependencies(path.join(ROOT_DIR, 'node_modules'), RUNTIME_SEEDS);
  console.log(`4) Collected ${runtimePackages.length} runtime npm packages (excluding Vite/React/dev tools).`);

  // --- A. Build Debian (.deb) package ---
  const debStage = path.join(outPackagesDir, 'deb-stage');
  const debPayloadDir = path.join(debStage, 'usr', 'lib', 'book-reconstruction-navigator');
  stageCommonPayload(debPayloadDir, runtimePackages);

  // Executable launcher in /usr/bin/book-reconstruction-navigator
  const usrBinDir = path.join(debStage, 'usr', 'bin');
  fs.mkdirSync(usrBinDir, { recursive: true });
  const launcherSh = `#!/bin/sh
set -e
export BRN_RESOURCES_DIR="/usr/lib/book-reconstruction-navigator"
exec "$BRN_RESOURCES_DIR/runtime/node" "$BRN_RESOURCES_DIR/desktop/launcher/brn-desktop.mjs" "$@"
`;
  const binPath = path.join(usrBinDir, 'book-reconstruction-navigator');
  fs.writeFileSync(binPath, launcherSh, { mode: 0o755 });

  // Desktop entry + MIME + hicolor icons + copyright
  const appsDir = path.join(debStage, 'usr', 'share', 'applications');
  fs.mkdirSync(appsDir, { recursive: true });
  fs.copyFileSync(
    path.join(ROOT_DIR, 'desktop', 'xdg', 'book-reconstruction-navigator.desktop'),
    path.join(appsDir, 'book-reconstruction-navigator.desktop'),
  );

  const mimeDir = path.join(debStage, 'usr', 'share', 'mime', 'packages');
  fs.mkdirSync(mimeDir, { recursive: true });
  fs.copyFileSync(
    path.join(ROOT_DIR, 'desktop', 'xdg', 'book-reconstruction-navigator-mime.xml'),
    path.join(mimeDir, 'book-reconstruction-navigator.xml'),
  );

  for (const size of ['64', '128', '256', '512']) {
    const iconDir = path.join(debStage, 'usr', 'share', 'icons', 'hicolor', `${size}x${size}`, 'apps');
    fs.mkdirSync(iconDir, { recursive: true });
    fs.copyFileSync(
      path.join(ROOT_DIR, 'desktop', 'assets', 'icons', `icon-${size}x${size}.png`),
      path.join(iconDir, 'book-reconstruction-navigator.png'),
    );
  }
  const scalableDir = path.join(debStage, 'usr', 'share', 'icons', 'hicolor', 'scalable', 'apps');
  fs.mkdirSync(scalableDir, { recursive: true });
  fs.copyFileSync(
    path.join(ROOT_DIR, 'desktop', 'assets', 'icons', 'book-reconstruction-navigator.svg'),
    path.join(scalableDir, 'book-reconstruction-navigator.svg'),
  );

  const docDir = path.join(debStage, 'usr', 'share', 'doc', 'book-reconstruction-navigator');
  fs.mkdirSync(docDir, { recursive: true });
  fs.copyFileSync(path.join(ROOT_DIR, 'LICENSE'), path.join(docDir, 'copyright'));
  fs.copyFileSync(path.join(ROOT_DIR, 'THIRD_PARTY_NOTICES.md'), path.join(docDir, 'THIRD_PARTY_NOTICES.md'));

  // DEBIAN control files
  const debianDir = path.join(debStage, 'DEBIAN');
  fs.mkdirSync(debianDir, { recursive: true });
  fs.chmodSync(debianDir, 0o755);
  const controlText = [
    'Package: book-reconstruction-navigator',
    `Version: ${debVersion}`,
    'Section: editors',
    'Priority: optional',
    'Architecture: amd64',
    'Maintainer: Book Reconstruction Navigator Contributors <maintainers@example.org>',
    'Depends: ghostscript',
    'Recommends: chromium | google-chrome-stable | brave-browser',
    'Homepage: https://github.com/a50kv109/Book-Reconstruction-Navigator-BRN-',
    'Description: Book Reconstruction Navigator (BRN) Desktop Workspace',
    ' Reconstruct structured digital books from PDFs with bidirectional',
    ' Original-to-Reader synchronization, SQLite FTS5 search, and portable',
    ' BookPackage (.bpkg) archives.',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(debianDir, 'control'), controlText, { encoding: 'utf8', mode: 0o644 });
  fs.chmodSync(path.join(debianDir, 'control'), 0o644);

  const postinst = `#!/bin/sh
set -e
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database -q /usr/share/applications || true
fi
if command -v update-mime-database >/dev/null 2>&1; then
  update-mime-database /usr/share/mime || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
fi
`;
  fs.writeFileSync(path.join(debianDir, 'postinst'), postinst, { mode: 0o755 });
  fs.chmodSync(path.join(debianDir, 'postinst'), 0o755);

  // Explicitly NEVER delete ~/.local/share/brn or ~/.config/brn on remove/purge
  const postrm = `#!/bin/sh
set -e
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database -q /usr/share/applications || true
fi
if command -v update-mime-database >/dev/null 2>&1; then
  update-mime-database /usr/share/mime || true
fi
# User data under ~/.local/share/brn and ~/.config/brn is intentionally preserved.
`;
  fs.writeFileSync(path.join(debianDir, 'postrm'), postrm, { mode: 0o755 });
  fs.chmodSync(path.join(debianDir, 'postrm'), 0o755);

  const debOutput = path.join(outPackagesDir, `brn_${debVersion}_amd64.deb`);
  console.log('5) Building .deb package via dpkg-deb...');
  execFileSync('dpkg-deb', ['--build', '--root-owner-group', debStage, debOutput], { stdio: 'inherit' });

  // --- B. Assemble portable AppDir (ready for appimagetool) ---
  const appDir = path.join(outPackagesDir, `BRN-${cleanVersion}-x86_64.AppDir`);
  const appUsrLib = path.join(appDir, 'usr', 'lib', 'book-reconstruction-navigator');
  stageCommonPayload(appUsrLib, runtimePackages);

  fs.copyFileSync(
    path.join(ROOT_DIR, 'desktop', 'xdg', 'book-reconstruction-navigator.desktop'),
    path.join(appDir, 'book-reconstruction-navigator.desktop'),
  );
  fs.copyFileSync(
    path.join(ROOT_DIR, 'desktop', 'assets', 'icons', 'icon-256x256.png'),
    path.join(appDir, 'book-reconstruction-navigator.png'),
  );
  fs.copyFileSync(
    path.join(ROOT_DIR, 'desktop', 'assets', 'icons', 'book-reconstruction-navigator.svg'),
    path.join(appDir, 'book-reconstruction-navigator.svg'),
  );

  const appRun = `#!/bin/sh
set -e
HERE="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
export BRN_RESOURCES_DIR="$HERE/usr/lib/book-reconstruction-navigator"
export PATH="$HERE/usr/bin:$PATH"
exec "$BRN_RESOURCES_DIR/runtime/node" "$BRN_RESOURCES_DIR/desktop/launcher/brn-desktop.mjs" "$@"
`;
  fs.writeFileSync(path.join(appDir, 'AppRun'), appRun, { mode: 0o755 });

  const debSha = sha256File(debOutput);
  fs.writeFileSync(
    path.join(outPackagesDir, 'SHA256SUMS.txt'),
    `${debSha}  ${path.basename(debOutput)}\n`,
    'utf8',
  );

  console.log(
    JSON.stringify(
      {
        debFile: debOutput,
        debSizeBytes: fs.statSync(debOutput).size,
        debSha256: debSha,
        appDir,
        note: 'AppDir assembled cleanly; run appimagetool or electron-builder on full Linux host to finalize single-file .AppImage.',
      },
      null,
      2,
    ),
  );
}

main();
