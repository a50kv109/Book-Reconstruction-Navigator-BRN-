#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPdfStructure } from '../src/lib/extraction/pdfExtractionEngine.ts';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const pdfPath = path.join(rootDir, 'examples', 'fixtures', 'intro_mechanics_test_book.pdf');
const pdfBuffer = fs.readFileSync(pdfPath);
const pdfSha256 = createHash('sha256').update(pdfBuffer).digest('hex');
const bookId = `book_${pdfSha256.slice(0, 16)}`;
const outputDir = path.join(rootDir, 'storage', 'extractions', bookId);
const extractionPath = path.join(outputDir, 'extraction-result.json');
const assetsDir = path.join(outputDir, 'assets');

if (fs.existsSync(extractionPath) && fs.existsSync(assetsDir)) {
  console.log(`BRN test extraction fixture ready: ${bookId}`);
} else {
  const result = await extractPdfStructure(pdfBuffer, {
    sourceFileName: path.basename(pdfPath),
    sourcePdfPath: pdfPath,
    outputDir,
    renderPreviews: true,
    extractImages: true,
  });
  if (!fs.existsSync(extractionPath) || !fs.existsSync(assetsDir)) {
    throw new Error('BRN test fixture extraction did not create its expected JSON and assets directory.');
  }
  console.log(`Prepared BRN test extraction fixture: ${bookId} (${result.page_count} pages)`);
}
