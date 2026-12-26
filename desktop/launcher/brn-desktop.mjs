#!/usr/bin/env node
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArgs(argv) {
  const args = {
    smoke: false,
    headlessBrowser: false,
    dataDir: '',
    resourcesDir: '',
    keepTemp: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--smoke') args.smoke = true;
    else if (a === '--headless-browser') args.headlessBrowser = true;
    else if (a === '--keep-temp') args.keepTemp = true;
    else if (a === '--data-dir' && argv[i + 1]) args.dataDir = argv[++i];
    else if (a === '--resources-dir' && argv[i + 1]) args.resourcesDir = argv[++i];
  }
  return args;
}

function resolveDefaultResourcesDir(explicit) {
  if (explicit) return path.resolve(explicit);
  if (process.env.BRN_RESOURCES_DIR) return path.resolve(process.env.BRN_RESOURCES_DIR);
  return path.resolve(__dirname, '..', '..');
}

function resolveDefaultXdg(explicitDataDir) {
  const home = os.homedir();
  const dataHome = (process.env.XDG_DATA_HOME || '').trim() || path.join(home, '.local', 'share');
  const configHome = (process.env.XDG_CONFIG_HOME || '').trim() || path.join(home, '.config');
  const cacheHome = (process.env.XDG_CACHE_HOME || '').trim() || path.join(home, '.cache');
  const dataDir = explicitDataDir ? path.resolve(explicitDataDir) : path.join(dataHome, 'brn');
  return {
    dataDir,
    configDir: path.join(configHome, 'brn'),
    cacheDir: path.join(cacheHome, 'brn'),
  };
}

function findDesktopBrowserBinary() {
  const candidates = [
    process.env.BRN_BROWSER_BIN,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/brave-browser',
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  return null;
}

export async function startDesktopBackend({ resourcesDir, xdg }) {
  fs.mkdirSync(xdg.dataDir, { recursive: true });
  fs.mkdirSync(xdg.configDir, { recursive: true });
  fs.mkdirSync(xdg.cacheDir, { recursive: true });

  const bundledServer = path.join(resourcesDir, 'dist-server', 'server.mjs');
  const tsServer = path.join(resourcesDir, 'server.ts');
  const serverEntry = fs.existsSync(bundledServer) ? bundledServer : tsServer;
  const sessionToken = crypto.randomBytes(24).toString('hex');

  const child = spawn(process.execPath, [serverEntry], {
    cwd: resourcesDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      BRN_DESKTOP_MODE: '1',
      BRN_HOST: '127.0.0.1',
      BRN_PORT: '0',
      BRN_SESSION_TOKEN: sessionToken,
      BRN_RESOURCES_DIR: resourcesDir,
      BRN_DATA_DIR: xdg.dataDir,
      BRN_CONFIG_DIR: xdg.configDir,
      BRN_CACHE_DIR: xdg.cacheDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const ready = await new Promise((resolve, reject) => {
    let buffer = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Desktop backend startup timeout (15s).'));
      }
    }, 15000);

    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('BRN_DESKTOP_READY ')) {
          try {
            const payload = JSON.parse(line.slice('BRN_DESKTOP_READY '.length));
            if (!settled && payload && typeof payload.url === 'string') {
              settled = true;
              clearTimeout(timer);
              resolve(payload);
            }
          } catch {
            // ignore partial JSON
          }
        }
      }
    });

    child.stderr.on('data', (chunk) => {
      process.stderr.write(`[brn-backend] ${chunk}`);
    });

    child.once('exit', (code, signal) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Backend exited prematurely (code=${code}, signal=${signal}).`));
      }
    });
  });

  return { child, ready, sessionToken, serverEntry };
}

export async function stopChildGracefully(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    child.once('exit', done);
    try {
      child.kill('SIGTERM');
    } catch {
      done();
    }
    setTimeout(() => {
      try {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      } catch {
        // ignore
      }
      done();
    }, 3000).unref();
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const resourcesDir = resolveDefaultResourcesDir(args.resourcesDir);
  const xdg = resolveDefaultXdg(args.dataDir);

  if (!fs.existsSync(path.join(resourcesDir, 'dist', 'index.html'))) {
    console.error(`Missing production UI build at ${path.join(resourcesDir, 'dist', 'index.html')}. Run "npm run build" first.`);
    process.exit(1);
  }

  const { child, ready, sessionToken, serverEntry } = await startDesktopBackend({ resourcesDir, xdg });
  const authUrl = `${ready.url}/?brn_token=${encodeURIComponent(sessionToken)}`;

  if (args.smoke) {
    try {
      // 1. Reject unauthenticated /api access in desktop mode
      const unauthRes = await fetch(`${ready.url}/api/health`);
      if (unauthRes.status !== 401) {
        throw new Error(`Expected 401 without session token, got ${unauthRes.status}`);
      }
      // 2. Authenticate via token header
      const healthRes = await fetch(`${ready.url}/api/health`, {
        headers: { 'x-brn-session-token': sessionToken },
      });
      if (!healthRes.ok) {
        throw new Error(`Health check failed: HTTP ${healthRes.status}`);
      }
      const health = await healthRes.json();
      console.log(
        JSON.stringify({
          ok: true,
          url: ready.url,
          serverEntry,
          resourcesDir,
          dataDir: xdg.dataDir,
          healthStatus: health.status,
          runtime: health.runtime,
        }),
      );
    } finally {
      await stopChildGracefully(child);
    }
    return;
  }

  const browserBin = findDesktopBrowserBinary();
  if (!browserBin || !process.env.DISPLAY) {
    console.log(`BRN Desktop backend running at ${ready.url}`);
    console.log(`Open in browser/shell: ${authUrl}`);
    console.log(`User Data (XDG): ${xdg.dataDir}`);
    const handleSignal = async () => {
      await stopChildfully(child);
      process.exit(0);
    };
    async function stopChildfully(c) {
      await stopChildGracefully(c);
    }
    process.once('SIGINT', handleSignal);
    process.once('SIGTERM', handleSignal);
    await new Promise(() => {});
    return;
  }

  const profileDir = path.join(xdg.cacheDir, 'chromium-app-profile');
  fs.mkdirSync(profileDir, { recursive: true });
  const browserProc = spawn(
    browserBin,
    [
      `--app=${authUrl}`,
      `--user-data-dir=${profileDir}`,
      '--class=book-reconstruction-navigator',
      '--no-first-run',
      '--no-default-browser-check',
    ],
    { stdio: 'ignore' },
  );

  const shutdownAll = async () => {
    await stopChildGracefully(browserProc);
    await stopChildGracefully(child);
    process.exit(0);
  };
  process.once('SIGINT', shutdownAll);
  process.once('SIGTERM', shutdownAll);

  browserProc.once('exit', async () => {
    await stopChildGracefully(child);
    process.exit(0);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('BRN desktop launcher error:', err);
    process.exit(1);
  });
}
