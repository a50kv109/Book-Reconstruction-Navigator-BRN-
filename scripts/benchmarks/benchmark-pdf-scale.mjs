#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectPdfBuffer } from '../../src/lib/pdfInspector.ts';
import { extractPdfStructure } from '../../src/lib/extraction/pdfExtractionEngine.ts';
import { buildReaderDocument } from '../../src/lib/reader/readerBuilder.ts';
import { buildSearchDatabaseBuffer, querySearchDatabase } from '../../src/lib/bpkg/searchIndexBuilder.ts';
import { buildBookPackageArchive } from '../../src/lib/bpkg/bpkgBuilder.ts';
import { verifyBookPackageBuffer } from '../../src/lib/bpkg/bpkgReader.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const FIXTURE_PDF_PATH = path.resolve(ROOT_DIR, 'examples', 'fixtures', 'intro_mechanics_test_book.pdf');

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getMemoryUsageMb() {
  const mem = process.memoryUsage();
  return {
    rss: Math.round(mem.rss / (1024 * 1024)),
    heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
  };
}

export function createPaddedPdfFromFixture(sourcePdfBuffer, targetSizeBytes) {
  if (targetSizeBytes <= sourcePdfBuffer.length) {
    return sourcePdfBuffer;
  }
  const latin = sourcePdfBuffer.toString('latin1');
  const xrefIdx = latin.lastIndexOf('\nxref\n') !== -1 ? latin.lastIndexOf('\nxref\n') + 1 : latin.lastIndexOf('xref');
  const sxMatch = latin.match(/startxref\s+(\d+)\s+%%EOF/);
  if (!sxMatch) {
    throw new Error('Cannot find startxref pattern in source PDF');
  }
  const origOffset = parseInt(sxMatch[1], 10);

  const head = sourcePdfBuffer.subarray(0, xrefIdx);
  const tail = sourcePdfBuffer.subarray(xrefIdx);

  // Initial estimate
  let streamLen = Math.max(0, targetSizeBytes - sourcePdfBuffer.length - 80);
  
  for (let iteration = 0; iteration < 3; iteration++) {
    const dummyHeader = `\n191 0 obj\n<< /Length ${streamLen} >>\nstream\n`;
    const dummyFooter = '\nendstream\nendobj\n';
    const dummyObjLen = Buffer.byteLength(dummyHeader, 'latin1') + streamLen + Buffer.byteLength(dummyFooter, 'latin1');
    const newOffset = origOffset + dummyObjLen;
    const newTailLatin = tail.toString('latin1').replace(/startxref\s+\d+\s+%%EOF/, `startxref\n${newOffset}\n%%EOF`);
    const newTailBytes = Buffer.byteLength(newTailLatin, 'latin1');
    const totalBytes = head.length + dummyObjLen + newTailBytes;
    const diff = targetSizeBytes - totalBytes;
    if (diff === 0) {
      const dummyObj = Buffer.concat([
        Buffer.from(dummyHeader, 'latin1'),
        Buffer.alloc(streamLen, 88), // ASCII 'X'
        Buffer.from(dummyFooter, 'latin1'),
      ]);
      return Buffer.concat([head, dummyObj, Buffer.from(newTailLatin, 'latin1')]);
    }
    streamLen = Math.max(0, streamLen + diff);
  }

  const dummyHeader = `\n191 0 obj\n<< /Length ${streamLen} >>\nstream\n`;
  const dummyFooter = '\nendstream\nendobj\n';
  const dummyObj = Buffer.concat([
    Buffer.from(dummyHeader, 'latin1'),
    Buffer.alloc(streamLen, 88),
    Buffer.from(dummyFooter, 'latin1'),
  ]);
  const newOffset = origOffset + dummyObj.length;
  const newTailLatin = tail.toString('latin1').replace(/startxref\s+\d+\s+%%EOF/, `startxref\n${newOffset}\n%%EOF`);
  return Buffer.concat([head, dummyObj, Buffer.from(newTailLatin, 'latin1')]);
}

async function benchmarkScaleTier({ label, targetBytes, sourcePdfBuffer }) {
  const t0 = performance.now();

  // 1. Generation & Buffer check
  const pdfBuffer = createPaddedPdfFromFixture(sourcePdfBuffer, targetBytes);
  const actualBytes = pdfBuffer.length;

  // 2. Inspection
  const tInspect0 = performance.now();
  const inspection = inspectPdfBuffer(pdfBuffer, `scale_${label.replace(/\s+/g, '_')}.pdf`);
  const tInspect = performance.now() - tInspect0;

  // 3. Extraction (pdfjs-dist extraction on 24 pages + full buffer)
  const tExtract0 = performance.now();
  const extraction = await extractPdfStructure(pdfBuffer, {
    sourceFileName: inspection.originalName,
    renderPreviews: false,
    extractImages: true,
  });
  const tExtract = performance.now() - tExtract0;

  // 4. Reader Document & Search Database Build
  const tReader0 = performance.now();
  const readerDoc = buildReaderDocument(extraction, {
    pdfBookmarks: [],
    sourceAvailable: true,
    bpkgAvailable: false,
  });
  const { buffer: searchDbBuffer, indexedCount } = buildSearchDatabaseBuffer(readerDoc);
  const tReader = performance.now() - tReader0;

  // 5. Query FTS5 verification
  const hits = querySearchDatabase(searchDbBuffer, 'движение');

  // 6. BookPackage build & verify
  const tBpkg0 = performance.now();
  const bpkgResult = await buildBookPackageArchive(
    {
      extraction,
      readerDoc,
      searchDbBuffer,
      sourcePdfBuffer: pdfBuffer,
    },
    { packageProfile: 'full' },
  );
  const bpkgArchive = bpkgResult.archiveBuffer;
  const bpkgVerification = verifyBookPackageBuffer(bpkgArchive);
  const tBpkg = performance.now() - tBpkg0;

  const totalTime = performance.now() - t0;
  const memEnd = getMemoryUsageMb();

  return {
    label,
    actualBytes,
    formattedSize: formatBytes(actualBytes),
    pages: extraction.page_count,
    textBlocks: extraction.summary.text_block_count,
    images: extraction.summary.image_count,
    indexedDocs: indexedCount,
    searchHits: hits.length,
    bpkgBytes: bpkgArchive.length,
    formattedBpkgSize: formatBytes(bpkgArchive.length),
    bpkgValid: bpkgVerification.valid && bpkgVerification.integrity_passed,
    tInspectMs: Math.round(tInspect),
    tExtractMs: Math.round(tExtract),
    tReaderSearchMs: Math.round(tReader),
    tBpkgMs: Math.round(tBpkg),
    totalTimeMs: Math.round(totalTime),
    rssMb: memEnd.rss,
    heapUsedMb: memEnd.heapUsed,
  };
}

async function runBenchmark() {
  console.log('================================================================');
  console.log('Book Reconstruction Navigator (BRN) — PDF Size Scaling Benchmark');
  console.log('Node.js:', process.version, '| Platform:', process.platform, process.arch);
  console.log('Baseline fixture:', FIXTURE_PDF_PATH);
  console.log('================================================================\n');

  const fixtureBuffer = fs.readFileSync(FIXTURE_PDF_PATH);
  console.log(`Original test book fixture size: ${formatBytes(fixtureBuffer.length)}`);

  const tiers = [
    { label: '10 MB', targetBytes: 10 * 1024 * 1024 },
    { label: '25 MB', targetBytes: 25 * 1024 * 1024 },
    { label: '40 MB', targetBytes: 40 * 1024 * 1024 },
    { label: '50 MB', targetBytes: 50 * 1024 * 1024 },
  ];

  const results = [];
  for (const tier of tiers) {
    process.stdout.write(`Benchmarking ${tier.label}... `);
    const result = await benchmarkScaleTier({
      label: tier.label,
      targetBytes: tier.targetBytes,
      sourcePdfBuffer: fixtureBuffer,
    });
    results.push(result);
    console.log(
      `Done (${result.totalTimeMs} ms, RSS: ${result.rssMb} MB, BPKG: ${result.formattedBpkgSize}, Valid: ${result.bpkgValid})`,
    );
  }

  // Oversized rejection test (>50 MB)
  console.log('\nTesting Oversized PDF (>50 MB) boundary rejection:');
  const oversizedBytes = 50 * 1024 * 1024 + 1024;
  const oversizedPdf = createPaddedPdfFromFixture(fixtureBuffer, oversizedBytes);
  try {
    inspectPdfBuffer(oversizedPdf, 'too_large.pdf');
    console.error('FAIL: Oversized PDF was unexpectedly accepted!');
    process.exit(1);
  } catch (err) {
    console.log(`PASS: Rejection code=${err.code}, message="${err.message}"`);
  }

  console.log('\n--- SCALE BENCHMARK SUMMARY TABLE ---');
  console.table(
    results.map((r) => ({
      Tier: r.label,
      'PDF Size': r.formattedSize,
      Pages: r.pages,
      'Inspect (ms)': r.tInspectMs,
      'Extract (ms)': r.tExtractMs,
      'FTS5 & BPKG (ms)': r.tReaderSearchMs + r.tBpkgMs,
      'Total (ms)': r.totalTimeMs,
      'BPKG Size': r.formattedBpkgSize,
      'RSS (MB)': r.rssMb,
      'Integrity OK': r.bpkgValid,
    })),
  );

  const jsonSummaryPath = path.resolve(ROOT_DIR, 'dist-packages', 'scale_benchmark_results.json');
  fs.mkdirSync(path.dirname(jsonSummaryPath), { recursive: true });
  fs.writeFileSync(jsonSummaryPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`\nSaved benchmark metrics to ${jsonSummaryPath}`);
}

runBenchmark().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
