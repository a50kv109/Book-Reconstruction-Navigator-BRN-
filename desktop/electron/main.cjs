'use strict';

const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SINGLE_INSTANCE_LOCK = app.requestSingleInstanceLock();
if (!SINGLE_INSTANCE_LOCK) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let backendChild = null;
let backendUrl = null;
let sessionToken = null;
let isShuttingDown = false;

function resolveXdgPaths() {
  const home = os.homedir();
  const dataHome = (process.env.XDG_DATA_HOME || '').trim() || path.join(home, '.local', 'share');
  const configHome = (process.env.XDG_CONFIG_HOME || '').trim() || path.join(home, '.config');
  const cacheHome = (process.env.XDG_CACHE_HOME || '').trim() || path.join(home, '.cache');
  return {
    dataDir: path.join(dataHome, 'brn'),
    configDir: path.join(configHome, 'brn'),
    cacheDir: path.join(cacheHome, 'brn'),
  };
}

function resolveBundledPaths() {
  const resourcesDir = app.isPackaged
    ? path.join(process.resourcesPath, 'app-payload')
    : path.resolve(__dirname, '..', '..');
  const bundledServer = path.join(resourcesDir, 'dist-server', 'server.mjs');
  const fallbackServer = path.join(resourcesDir, 'server.ts');
  const serverEntry = fs.existsSync(bundledServer) ? bundledServer : fallbackServer;
  const iconPng = path.join(resourcesDir, 'desktop', 'assets', 'icons', 'icon-256x256.png');
  return { resourcesDir, serverEntry, iconPng };
}

function startBackendServer() {
  return new Promise((resolve, reject) => {
    const xdg = resolveXdgPaths();
    const { resourcesDir, serverEntry } = resolveBundledPaths();
    fs.mkdirSync(xdg.dataDir, { recursive: true });
    fs.mkdirSync(xdg.configDir, { recursive: true });
    fs.mkdirSync(xdg.cacheDir, { recursive: true });

    sessionToken = crypto.randomBytes(24).toString('hex');

    const env = {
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
    };

    // Never fall back to a Node executable selected from PATH. Electron's
    // embedded Node runtime must satisfy the backend's Node 22 API baseline.
    const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
    if (nodeMajor < 22 || (nodeMajor === 22 && nodeMinor < 14)) {
      reject(new Error(`BRN requires an Electron runtime with Node.js >=22.14.0; found ${process.versions.node}.`));
      return;
    }
    const execPath = process.execPath;
    env.ELECTRON_RUN_AS_NODE = '1';

    const child = spawn(execPath, [serverEntry], {
      cwd: resourcesDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    backendChild = child;

    let stdoutBuffer = '';
    let settled = false;
    const startupTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('BRN backend startup timeout (15s).'));
      }
    }, 15000);

    child.stdout.on('data', (chunk) => {
      stdoutBuffer += chunk.toString('utf8');
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('BRN_DESKTOP_READY ')) {
          try {
            const payload = JSON.parse(line.slice('BRN_DESKTOP_READY '.length));
            if (!settled && payload && typeof payload.url === 'string') {
              settled = true;
              clearTimeout(startupTimer);
              backendUrl = payload.url;
              resolve(payload);
            }
          } catch (err) {
            // Keep reading
          }
        }
      }
    });

    child.stderr.on('data', (chunk) => {
      process.stderr.write(`[brn-backend] ${chunk}`);
    });

    child.once('exit', (code, signal) => {
      backendChild = null;
      if (!settled) {
        settled = true;
        clearTimeout(startupTimer);
        reject(new Error(`BRN backend exited early (code=${code}, signal=${signal}).`));
      } else if (!isShuttingDown && mainWindow && !mainWindow.isDestroyed()) {
        dialog.showErrorBox(
          'Book Reconstruction Navigator',
          `Локальный сервер неожиданно завершился (code=${code}, signal=${signal}).`,
        );
        app.quit();
      }
    });
  });
}

async function stopBackendServer() {
  if (!backendChild) return;
  const child = backendChild;
  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    child.once('exit', finish);
    try {
      child.kill('SIGTERM');
    } catch {
      finish();
    }
    setTimeout(() => {
      try {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      } catch {
        // ignore
      }
      finish();
    }, 3000).unref();
  });
  backendChild = null;
}

function createMainWindow(targetUrl) {
  const { iconPng } = resolveBundledPaths();
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Book Reconstruction Navigator',
    icon: fs.existsSync(iconPng) ? iconPng : undefined,
    autoHideMenuBar: true,
    backgroundColor: '#f8fafc',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
    },
  });

  // Security: disallow popups and external origin navigations inside app window
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, navUrl) => {
    try {
      if (!backendUrl || new URL(navUrl).origin !== new URL(backendUrl).origin) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  const authUrl = `${targetUrl}/?brn_token=${encodeURIComponent(sessionToken)}`;
  win.loadURL(authUrl);
  win.on('closed', () => {
    mainWindow = null;
  });
  mainWindow = win;
}

function registerIpcHandlers() {
  ipcMain.handle('brn:get-version', () => app.getVersion());

  ipcMain.handle('brn:get-paths', () => {
    const xdg = resolveXdgPaths();
    const { resourcesDir } = resolveBundledPaths();
    return { ...xdg, resourcesDir };
  });

  ipcMain.handle('brn:open-file-dialog', async (_event, rawOptions = {}) => {
    const kind = rawOptions && rawOptions.kind === 'bpkg' ? 'bpkg' : 'pdf';
    const filters =
      kind === 'bpkg'
        ? [{ name: 'BookPackage (.bpkg)', extensions: ['bpkg'] }]
        : [
            { name: 'PDF и BookPackage', extensions: ['pdf', 'bpkg'] },
            { name: 'PDF Documents', extensions: ['pdf'] },
          ];
    const result = await dialog.showOpenDialog(mainWindow || undefined, {
      title: 'Открыть книгу в Book Reconstruction Navigator',
      properties: ['openFile'],
      filters,
    });
    if (result.canceled || !result.filePaths.length) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('brn:show-in-folder', (_event, targetPath) => {
    if (typeof targetPath !== 'string' || !targetPath.trim()) return false;
    const xdg = resolveXdgPaths();
    const resolved = path.resolve(targetPath);
    if (!resolved.startsWith(xdg.dataDir + path.sep) && resolved !== xdg.dataDir) {
      return false;
    }
    shell.showItemInFolder(resolved);
    return true;
  });

  ipcMain.handle('brn:open-external-safe', async (_event, rawUrl) => {
    if (typeof rawUrl !== 'string') return false;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
      }
      await shell.openExternal(parsed.toString());
      return true;
    } catch {
      return false;
    }
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  registerIpcHandlers();
  try {
    const ready = await startBackendServer();
    createMainWindow(ready.url);
  } catch (err) {
    dialog.showErrorBox(
      'Book Reconstruction Navigator — Ошибка запуска',
      err instanceof Error ? err.message : String(err),
    );
    await stopBackendServer();
    app.quit();
  }
});

app.on('before-quit', async (event) => {
  if (!isShuttingDown && backendChild) {
    event.preventDefault();
    isShuttingDown = true;
    await stopBackendServer();
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
