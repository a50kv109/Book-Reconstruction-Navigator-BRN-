#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDesktopBackend, stopChildGracefully } from '../../desktop/launcher/brn-desktop.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.BRN_RESOURCES_DIR || path.resolve(scriptDir, '../..'));
const pdfPath = path.join(root, 'examples/fixtures/intro_mechanics_test_book.pdf');
const pdfBytes = fs.readFileSync(pdfPath);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-api-smoke-'));
const xdg = {
  dataDir,
  configDir: path.join(dataDir, 'config'),
  cacheDir: path.join(dataDir, 'cache'),
};
const cleanupDirs = [dataDir];
let child;

try {
  const started = await startDesktopBackend({ resourcesDir: root, xdg });
  child = started.child;
  const { url } = started.ready;
  const headers = { 'x-brn-session-token': started.sessionToken };
  const json = async (route, init = {}) => {
    const response = await fetch(`${url}${route}`, {
      ...init,
      headers: { ...headers, ...(init.headers ?? {}) },
    });
    const body = await response.json();
    assert.ok(response.ok, `${route}: HTTP ${response.status} ${JSON.stringify(body)}`);
    return body;
  };

  const home = await fetch(`${url}/`);
  assert.equal(home.status, 200, 'production frontend should open');
  const homeHtml = await home.text();
  assert.match(homeHtml, /<div id="root"><\/div>/, 'production frontend shell should be present');
  assert.match(homeHtml, /<script[^>]+src="\/assets\//, 'production frontend bundle should be linked');

  const health = await json('/api/health');
  assert.equal(health.status, 'ok');
  assert.notEqual(health.version, '0.1.0-bootstrap', 'health version should come from package.json');

  const missingApi = await fetch(`${url}/api/does-not-exist-brn-smoke`, { headers });
  assert.equal(missingApi.status, 404, 'unknown /api routes must return 404 JSON instead of SPA HTML');
  assert.match(missingApi.headers.get('content-type') || '', /application\/json/);

  const upload = new FormData();
  upload.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), path.basename(pdfPath));
  const uploaded = await json('/api/intake/upload', { method: 'POST', body: upload });
  assert.equal(uploaded.accepted, true);
  const fileId = uploaded.document.id;
  const bookId = uploaded.document.bookId;

  const analyzed = await json(`/api/extraction/analyze/${fileId}`, { method: 'POST' });
  assert.equal(analyzed.result.page_count, 24);
  assert.equal(analyzed.result.source_sha256, uploaded.document.sha256);

  const job = await json(`/api/jobs/${bookId}/run`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chunkSize: 12 }),
  });
  assert.equal(job.state.status, 'completed');

  const readerBody = await json(`/api/reader/${bookId}`);
  assert.ok(readerBody.reader.toc.length > 0);
  assert.ok(readerBody.reader.blocks.length > 0);
  assert.equal(readerBody.reader.source_sha256, uploaded.document.sha256);
  assert.ok(
    readerBody.reader.blocks.some(
      (block) => block.source_block_ids?.length > 0 && Number.isInteger(block.anchor?.page_index),
    ),
    'Reader nodes should retain source-block and page provenance',
  );

  const search = await json(`/api/reader/${bookId}/search?q=${encodeURIComponent('Ньютона')}`);
  assert.ok(search.hits.length > 0, 'SQLite FTS5 search should return Cyrillic hits');

  const source = await fetch(`${url}/api/reader/${bookId}/source.pdf`, {
    headers: { ...headers, range: 'bytes=0-1023' },
  });
  assert.equal(source.status, 206, 'original PDF should support byte ranges');
  const sourceRangeBeforeImport = Buffer.from(await source.arrayBuffer());
  assert.equal(sourceRangeBeforeImport.byteLength, 1024);

  const built = await json(`/api/bpkg/build/${bookId}`, { method: 'POST' });
  assert.equal(built.package.schema_valid, true);
  assert.equal(built.package.integrity_verified, true);
  assert.ok(built.package.has_source_pdf);
  assert.ok(built.package.has_search_db);
  assert.ok(built.package.nodes_count > 0);

  const verified = await json(`/api/bpkg/verify/${bookId}`, { method: 'POST' });
  assert.equal(verified.verification.valid, true);
  assert.equal(verified.verification.integrity_passed, true);
  assert.equal(verified.verification.schemas_valid, true);

  const download = await fetch(`${url}/api/bpkg/download/${bookId}`, { headers });
  assert.equal(download.status, 200);
  const archive = await download.arrayBuffer();

  // Import in a genuinely clean profile so no extraction cache can mask the
  // BookPackage Reader restoration regression.
  await stopChildGracefully(child);
  child = null;
  const freshDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-api-import-smoke-'));
  cleanupDirs.push(freshDataDir);
  const fresh = await startDesktopBackend({
    resourcesDir: root,
    xdg: {
      dataDir: freshDataDir,
      configDir: path.join(freshDataDir, 'config'),
      cacheDir: path.join(freshDataDir, 'cache'),
    },
  });
  child = fresh.child;
  const freshJson = async (route, init = {}) => {
    const response = await fetch(`${fresh.ready.url}${route}`, {
      ...init,
      headers: { 'x-brn-session-token': fresh.sessionToken, ...(init.headers ?? {}) },
    });
    const body = await response.json();
    assert.ok(response.ok, `${route}: HTTP ${response.status} ${JSON.stringify(body)}`);
    return body;
  };
  const importForm = new FormData();
  importForm.append('file', new Blob([archive], { type: 'application/zip' }), `${bookId}.bpkg`);
  const imported = await freshJson('/api/bpkg/import', { method: 'POST', body: importForm });
  assert.equal(imported.verification.valid, true);
  assert.equal(imported.hasExtractionCache, true);
  assert.equal(imported.readerRestoration.status, 'restored');

  const readerAfterImport = await freshJson(`/api/reader/${bookId}`);
  assert.ok(readerAfterImport.reader.blocks.length > 0);
  assert.equal(readerAfterImport.reader.source_available, true);
  assert.equal(readerAfterImport.reader.source_sha256, uploaded.document.sha256);
  assert.ok(readerAfterImport.reader.blocks.some((block) => block.anchor?.page_index === 0));
  const previewAfterImport = await fetch(`${fresh.ready.url}/api/extraction/results/${bookId}/pages/0/preview`, {
    headers: { 'x-brn-session-token': fresh.sessionToken },
  });
  assert.equal(previewAfterImport.status, 200, 'restored book should render page 0 preview PNG');
  assert.match(previewAfterImport.headers.get('content-type') || '', /image\/png/);
  const searchAfterImport = await freshJson(`/api/reader/${bookId}/search?q=${encodeURIComponent('Ньютона')}`);
  assert.ok(searchAfterImport.hits.length > 0);
  const sourceAfterImport = await fetch(`${fresh.ready.url}/api/reader/${bookId}/source.pdf`, {
    headers: { 'x-brn-session-token': fresh.sessionToken, range: 'bytes=0-1023' },
  });
  assert.equal(sourceAfterImport.status, 206);
  const sourceRangeAfterImport = Buffer.from(await sourceAfterImport.arrayBuffer());
  assert.equal(sourceRangeAfterImport.byteLength, 1024);
  assert.deepEqual(sourceRangeAfterImport, sourceRangeBeforeImport, 'Reader Original PDF range must stay byte-identical after import');

  const repeatForm = new FormData();
  repeatForm.append('file', new Blob([archive], { type: 'application/zip' }), `${bookId}.bpkg`);
  const repeated = await freshJson('/api/bpkg/import', { method: 'POST', body: repeatForm });
  assert.equal(repeated.readerRestoration.status, 'restored', 'repeated identical import must be idempotent');

  await stopChildGracefully(child);
  child = null;
  const restarted = await startDesktopBackend({
    resourcesDir: root,
    xdg: {
      dataDir: freshDataDir,
      configDir: path.join(freshDataDir, 'config'),
      cacheDir: path.join(freshDataDir, 'cache'),
    },
  });
  child = restarted.child;
  const restartedReaderResponse = await fetch(`${restarted.ready.url}/api/reader/${bookId}`, {
    headers: { 'x-brn-session-token': restarted.sessionToken },
  });
  assert.equal(restartedReaderResponse.status, 200, 'imported Reader must survive backend restart');
  const restartedReader = await restartedReaderResponse.json();
  assert.equal(restartedReader.reader.source_sha256, uploaded.document.sha256);
  assert.equal(restartedReader.reader.blocks.length, readerAfterImport.reader.blocks.length);
  console.log(JSON.stringify({
    ok: true,
    bookId,
    pages: analyzed.result.page_count,
    tocNodes: readerBody.reader.toc.length,
    readerNodes: readerBody.reader.blocks.length,
    searchHits: search.hits.length,
    bpkgBytes: archive.byteLength,
    bpkgSchemaValid: built.package.schema_valid,
    bpkgIntegrityVerified: verified.verification.integrity_passed,
    sourceRangeStatus: source.status,
    freshImportReaderNodes: readerAfterImport.reader.blocks.length,
    freshImportSearchHits: searchAfterImport.hits.length,
    repeatedImport: repeated.readerRestoration.status,
    readerAfterRestartNodes: restartedReader.reader.blocks.length,
  }, null, 2));
} finally {
  if (child) await stopChildGracefully(child);
  for (const dir of cleanupDirs) fs.rmSync(dir, { recursive: true, force: true });
}
