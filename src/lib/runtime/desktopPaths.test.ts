import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  isAllowedLoopbackOrigin,
  parseCookieValue,
  resolveListenPort,
  resolveResourcesDir,
  resolveRuntimePaths,
  timingSafeTokenMatch,
} from './desktopPaths';

test('dev mode preserves legacy ./storage layout and 0.0.0.0:3000 defaults', () => {
  const paths = resolveRuntimePaths({
    moduleDir: '/workspace/brn',
    env: {},
    homeDir: '/home/tester',
  });

  assert.equal(paths.isDesktopMode, false);
  assert.equal(paths.host, '0.0.0.0');
  assert.equal(paths.port, 3000);
  assert.equal(paths.resourcesDir, path.resolve('/workspace/brn'));
  assert.equal(paths.dataDir, path.resolve('/workspace/brn/storage'));
  assert.equal(paths.uploadDir, path.resolve('/workspace/brn/storage/uploads'));
  assert.equal(paths.projectsDir, path.resolve('/workspace/brn/storage/projects'));
  assert.equal(paths.jobsDir, path.resolve('/workspace/brn/storage/jobs'));
});

test('desktop mode isolates XDG user data from immutable Program Files and binds loopback', () => {
  const paths = resolveRuntimePaths({
    moduleDir: '/opt/brn/resources/dist-server',
    env: {
      BRN_DESKTOP_MODE: '1',
      BRN_RESOURCES_DIR: '/opt/brn/resources',
      XDG_DATA_HOME: '/home/mintuser/.local/share',
      XDG_CONFIG_HOME: '/home/mintuser/.config',
      XDG_CACHE_HOME: '/home/mintuser/.cache',
      BRN_SESSION_TOKEN: 'secret-token-123',
    },
    homeDir: '/home/mintuser',
  });

  assert.equal(paths.isDesktopMode, true);
  assert.equal(paths.host, '127.0.0.1');
  assert.equal(paths.port, 0);
  assert.equal(paths.sessionToken, 'secret-token-123');
  assert.equal(paths.resourcesDir, '/opt/brn/resources');
  assert.equal(paths.distDir, '/opt/brn/resources/dist');
  assert.equal(paths.schemasDir, '/opt/brn/resources/schemas/bookpackage');
  assert.equal(paths.dataDir, '/home/mintuser/.local/share/brn');
  assert.equal(paths.configDir, '/home/mintuser/.config/brn');
  assert.equal(paths.cacheDir, '/home/mintuser/.cache/brn');
  assert.equal(paths.readerCacheDir, '/home/mintuser/.cache/brn/reader-cache');
  assert.equal(paths.uploadDir, '/home/mintuser/.local/share/brn/uploads');
  assert.equal(paths.packagesDir, '/home/mintuser/.local/share/brn/packages');
  assert.equal(paths.projectsDir, '/home/mintuser/.local/share/brn/projects');
  assert.equal(paths.jobsDir, '/home/mintuser/.local/share/brn/jobs');
  assert.equal(paths.dataDir.startsWith(paths.resourcesDir), false);
});

test('desktop mode defaults XDG directories from homeDir when XDG vars are unset', () => {
  const paths = resolveRuntimePaths({
    moduleDir: '/usr/lib/brn',
    env: { BRN_DESKTOP_MODE: 'true' },
    homeDir: '/home/alice',
  });

  assert.equal(paths.dataDir, '/home/alice/.local/share/brn');
  assert.equal(paths.configDir, '/home/alice/.config/brn');
  assert.equal(paths.cacheDir, '/home/alice/.cache/brn');
});

test('resolveResourcesDir supports bundled dist-server parent lookup', () => {
  assert.equal(resolveResourcesDir('/app/applet', ''), path.resolve('/app/applet'));
  assert.equal(resolveResourcesDir('/opt/brn/dist-server', '/opt/brn'), path.resolve('/opt/brn'));
});

test('resolveListenPort handles ephemeral port 0 in desktop mode', () => {
  assert.equal(resolveListenPort('0', 3000, true), 0);
  assert.equal(resolveListenPort('0', 3000, false), 1);
  assert.equal(resolveListenPort('41234', 0, true), 41234);
});

test('desktop session token, cookie parsing, and loopback origin validation work strictly', () => {
  assert.equal(timingSafeTokenMatch('abc123', 'abc123'), true);
  assert.equal(timingSafeTokenMatch('abc123', 'abc124'), false);
  assert.equal(timingSafeTokenMatch('abc123', ''), false);

  assert.equal(parseCookieValue('foo=bar; brn_desktop_session=tok_42; x=1', 'brn_desktop_session'), 'tok_42');
  assert.equal(parseCookieValue('foo=bar', 'brn_desktop_session'), null);
  assert.equal(parseCookieValue('brn_desktop_session=%E0%A4%A', 'brn_desktop_session'), null);

  assert.equal(isAllowedLoopbackOrigin('http://127.0.0.1:45123', 45123), true);
  assert.equal(isAllowedLoopbackOrigin('http://localhost:45123', 45123), true);
  assert.equal(isAllowedLoopbackOrigin('http://127.0.0.1:3000', 45123), false);
  assert.equal(isAllowedLoopbackOrigin('https://evil.example', 45123), false);
});
