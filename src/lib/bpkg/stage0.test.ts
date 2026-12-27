import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { buildBookPackagePreview } from '../extraction/bookPackageMapper';
import { computeFullQuoteHash, computeQuoteHash } from '../extraction/anchorService';
import { buildProgressiveReconstructionReport } from '../reconstruction/reconstructionReport';
import { buildReaderDocument } from '../reader/readerBuilder';
import {
  createDefaultStatusEnvelope,
  isSupportedProductionCombination,
  SHA256_HEX_RE,
  validateStatusEnvelope,
} from './productionTypes';
import type { ExtractionDocument } from '../../types/extraction';

test('Stage 0 (D-18): bookPackageMapper falls back to "und", not "ru"', () => {
  const preview = buildBookPackagePreview({
    bookId: 'book_0123456789abcdef',
    sourceSha256: 'a'.repeat(64),
    sourceFileName: 'unknown.pdf',
    metadata: { is_encrypted: false },
    pages: [
      {
        page_index: 0,
        page_width: 595,
        page_height: 842,
        rotation: 0,
        has_text_layer: false,
        text_provider: 'native_pdf_text',
        raw_text: '',
        preview_image_path: null,
        text_blocks: [],
        images: [],
      },
    ],
    summary: {
      page_count: 1,
      pages_with_text: 0,
      empty_pages: 1,
      text_block_count: 0,
      image_count: 0,
      extracted_image_files: 0,
      preview_pages_rendered: 0,
      anchors_checked: 0,
      anchors_passed: 0,
      anchors_failed: 0,
      status_counts: { verified: 0, unverified: 0, ambiguous: 0 },
      kind_counts: {
        heading: 0,
        paragraph: 0,
        list_item: 0,
        numbered_item: 0,
        table_row: 0,
        caption: 0,
        formula: 0,
        header_footer: 0,
        image: 0,
      },
      detected_languages: ['und'],
      bbox_out_of_bounds_count: 0,
    },
    extractedAt: '2026-12-27T00:00:00.000Z',
  });

  assert.equal(preview.manifest.language, 'und');
  assert.deepEqual(preview.manifest.languages, ['und']);
});

test('Stage 0 (D-04, Q1 Option A): computeFullQuoteHash uses exact raw_text UTF-8 SHA-256 (64 hex)', () => {
  const noTrailingSpace = 'S = a × h';
  const withTrailingSpace = 'S = a × h ';
  const lf = 'line1\nline2';
  const crlf = 'line1\r\nline2';

  const h1 = computeFullQuoteHash(noTrailingSpace);
  const h2 = computeFullQuoteHash(withTrailingSpace);
  const hLf = computeFullQuoteHash(lf);
  const hCrlf = computeFullQuoteHash(crlf);

  assert.match(h1, SHA256_HEX_RE);
  assert.match(h2, SHA256_HEX_RE);
  assert.equal(h1, createHash('sha256').update(noTrailingSpace, 'utf8').digest('hex'));
  assert.notEqual(h1, h2, 'Trailing space MUST change quote_hash');
  assert.notEqual(hLf, hCrlf, 'Line endings MUST change quote_hash');

  // Legacy M0.2 32-hex hash stays intact and equals prefix of full 64-hex hash
  const legacy = computeQuoteHash(noTrailingSpace);
  assert.equal(legacy.length, 32);
  assert.equal(legacy, h1.slice(0, 32));
});

test('Stage 0 (D-03, A2): reconstructionReport emits anchors_passed instead of human checked', () => {
  const rawText = 'Первый абзац для геометрической проверки якорей.';
  const extraction: ExtractionDocument = {
    extraction_version: '1.1.1',
    document_id: 'doc_0123456789abcdef',
    book_id: 'book_0123456789abcdef',
    source_file_name: 'clean.pdf',
    source_sha256: 'b'.repeat(64),
    source_size_bytes: 1024,
    page_count: 1,
    metadata: { is_encrypted: false },
    engine: 'pdfjs_dist_node',
    engine_version: '6.5.438',
    pymupdf_available: false,
    engine_note: 'test',
    extracted_at: '2026-12-27T00:00:00.000Z',
    summary: {
      page_count: 1,
      pages_with_text: 1,
      empty_pages: 0,
      text_block_count: 1,
      image_count: 0,
      extracted_image_files: 0,
      preview_pages_rendered: 0,
      anchors_checked: 2,
      anchors_passed: 2,
      anchors_failed: 0,
      status_counts: { verified: 1, unverified: 0, ambiguous: 0 },
      kind_counts: {
        heading: 0,
        paragraph: 1,
        list_item: 0,
        numbered_item: 0,
        table_row: 0,
        caption: 0,
        formula: 0,
        header_footer: 0,
        image: 0,
      },
      detected_languages: ['ru'],
      bbox_out_of_bounds_count: 0,
    },
    pages: [
      {
        page_index: 0,
        page_width: 595,
        page_height: 842,
        rotation: 0,
        has_text_layer: true,
        text_provider: 'native_pdf_text',
        raw_text: rawText,
        preview_image_path: null,
        text_blocks: [
          {
            block_id: 'p0_b0',
            page_index: 0,
            text: rawText,
            bbox: [50, 50, 400, 90],
            normalized_bbox: [0.084, 0.0594, 0.6723, 0.1069],
            reading_order: 0,
            extraction_method: 'native_pdf_text',
            font_information: { name: 'F1', size: 12, is_bold: false, is_italic: false, is_monospace: false },
            line_count: 1,
            detected_kind: 'paragraph',
            classification_reason: 'test',
            verification_status: 'verified', // legacy M0.2 heuristic verified
            language: { code: 'ru', scripts: ['Cyrl'], confidence: 0.9, provider: 'heuristic_script_v1', aam_layer_ready: true },
            anchors: [
              { anchor_type: 'page_anchor', page_index: 0 },
              { anchor_type: 'region_anchor', page_index: 0, bbox: [0.084, 0.0594, 0.6723, 0.1069] },
            ],
            anchor_check: 'passed',
            anchor_issues: [],
          },
        ],
        images: [],
      },
    ],
    bookpackage_preview: {
      manifest: {},
      toc: [],
      nodes: [],
      relations: [],
      mapping_note: '',
      schema_validation: {
        manifest_valid: true,
        toc_valid: true,
        nodes_valid: true,
        relations_valid: true,
        error_count: 0,
        warning_count: 0,
      },
    },
  };

  const reader = buildReaderDocument(extraction);
  const report = buildProgressiveReconstructionReport(extraction, reader);

  assert.equal(report.pages[0].states.includes('anchors_passed'), true);
  assert.equal((report.pages[0].states as string[]).includes('checked'), false);
  assert.equal(report.confidence_states.anchors_passed, 1);
  assert.equal('checked' in report.confidence_states, false);
});

test('Stage 0 (D-05, Q3 Option A): StatusEnvelope strictly separates auto_check from human confirmation', () => {
  const auto = createDefaultStatusEnvelope({
    geometryCheck: 'passed',
    classificationSource: 'heuristic',
  });
  assert.equal(auto.auto_check.geometry, 'passed');
  assert.equal(auto.human_verification.status, 'not_reviewed');
  assert.deepEqual(validateStatusEnvelope(auto), []);

  // Reject deprecated 'checked'
  const withChecked = validateStatusEnvelope({
    ...auto,
    human_verification: { ...auto.human_verification, status: 'checked' },
  });
  assert.ok(withChecked.some((i) => i.code === 'FORBIDDEN_CHECKED_STATUS'));

  // Reject 'confirmed' without reviewer / timestamp
  const confirmedNoAttr = validateStatusEnvelope({
    ...auto,
    human_verification: { ...auto.human_verification, status: 'confirmed' },
  });
  assert.ok(confirmedNoAttr.some((i) => i.code === 'CONFIRMED_REQUIRES_ATTRIBUTION'));

  // Reject 'confirmed' when processing_state !== 'processed'
  const confirmedUnprocessed = validateStatusEnvelope({
    ...auto,
    processing_state: 'ocr_required',
    human_verification: {
      status: 'confirmed',
      reviewer: 'owner',
      reviewed_at: '2026-12-27T10:00:00.000Z',
      basis_source_id: 'src_primary',
      note: 'Checked against original PDF',
    },
  });
  assert.ok(confirmedUnprocessed.some((i) => i.code === 'CONFIRMED_REQUIRES_PROCESSED'));

  // Accept genuine human confirmation
  const validConfirmed = validateStatusEnvelope({
    ...auto,
    processing_state: 'processed',
    human_verification: {
      status: 'confirmed',
      reviewer: 'owner',
      reviewed_at: '2026-12-27T10:00:00.000Z',
      basis_source_id: 'src_primary',
      note: 'Verified directly against source.pdf',
    },
  });
  assert.deepEqual(validConfirmed, []);
});

test('Stage 0 (SD-01, Q2): only production_lite+minimal and production_full+full are supported in v1', () => {
  assert.equal(isSupportedProductionCombination('production_lite', 'minimal'), true);
  assert.equal(isSupportedProductionCombination('production_full', 'full'), true);
  assert.equal(isSupportedProductionCombination('production_lite', 'full'), false);
  assert.equal(isSupportedProductionCombination('production_full', 'minimal'), false);
  assert.equal(isSupportedProductionCombination('production_lite', 'extended'), false);
  assert.equal(isSupportedProductionCombination('production_full', 'extended'), false);
});

test('Stage 0 (D-06): frozen M0.2 relations.schema.json remains root array', () => {
  const schemaPath = path.resolve(process.cwd(), 'schemas/bookpackage/relations.schema.json');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8')) as { type?: string };
  assert.equal(schema.type, 'array');
});
