import test from 'node:test';
import assert from 'node:assert/strict';
import type { ReaderBlock, ReaderTocEntry } from '../../types/dualRepresentation';
import {
  buildBlockToTocMap,
  computePdfTargetScrollTop,
  computeScrollTopInsideContainer,
  findVisibleNodeAtViewportTop,
  flattenTocEntries,
  resolveTocNavigationTarget,
} from './tocNavigation';

function makeBlock(
  nodeId: string,
  pageIndex: number,
  kind: ReaderBlock['kind'],
  text: string,
  y0 = 0.1,
): ReaderBlock {
  const base = {
    node_id: nodeId,
    page_index: pageIndex,
    printed_page_label: String(pageIndex + 1),
    section_title: text,
    reading_order: 0,
    verification_status: 'verified' as const,
    classification_reason: 'test',
    anchor: {
      page_index: pageIndex,
      printed_page_label: String(pageIndex + 1),
      bbox: [50, y0 * 800, 450, (y0 + 0.05) * 800] as [number, number, number, number],
      normalized_bbox: [0.08, y0, 0.75, y0 + 0.05] as [number, number, number, number],
      anchor_check: 'passed' as const,
    },
    source_block_ids: [nodeId],
    has_encoding_warning: false,
    encoding_warning_note: null,
  };

  if (kind === 'heading') {
    return { ...base, kind: 'heading', level: 1, text };
  }
  return { ...base, kind: 'paragraph', text };
}

const SAMPLE_TOC: ReaderTocEntry[] = [
  {
    toc_id: 'toc_7',
    node_id: 'p13_b1',
    title: '7. Основы динамики',
    level: 1,
    printed_page_label: '14',
    pdf_page_index: 13,
    sources: ['printed_toc', 'heading'],
    verification_status: 'verified',
    ambiguity_note: null,
    children: [
      {
        toc_id: 'toc_7_1',
        node_id: 'p13_b2',
        title: '7.1. Масса, импульс и основные силы в механике',
        level: 2,
        printed_page_label: '14',
        pdf_page_index: 13,
        sources: ['printed_toc', 'heading'],
        verification_status: 'verified',
        ambiguity_note: null,
        children: [],
      },
    ],
  },
  {
    toc_id: 'toc_8',
    node_id: null,
    title: '8. Законы Ньютона',
    level: 1,
    printed_page_label: '16',
    pdf_page_index: 15,
    sources: ['printed_toc'],
    verification_status: 'ambiguous',
    ambiguity_note: 'No exact node_id stored',
    children: [],
  },
];

test('flattenTocEntries preserves hierarchy depth, parentTocId, and ancestor chain', () => {
  const flat = flattenTocEntries(SAMPLE_TOC);
  assert.equal(flat.length, 3);
  assert.equal(flat[0].tocId, 'toc_7');
  assert.equal(flat[0].parentTocId, null);
  assert.equal(flat[0].depth, 0);

  assert.equal(flat[1].tocId, 'toc_7_1');
  assert.equal(flat[1].parentTocId, 'toc_7');
  assert.deepEqual(flat[1].ancestorTocIds, ['toc_7']);
  assert.equal(flat[1].depth, 1);
});

test('resolveTocNavigationTarget finds exact node_id and never fabricates missing bboxes', () => {
  const blocks: ReaderBlock[] = [
    makeBlock('p13_b1', 13, 'heading', '7. Основы динамики', 0.08),
    makeBlock('p13_b2', 13, 'heading', '7.1. Масса, импульс и основные силы в механике', 0.42),
    makeBlock('p13_b3', 13, 'paragraph', 'Текст главы 7.1', 0.50),
  ];

  // Top-level exact node_id
  const ch7 = resolveTocNavigationTarget(SAMPLE_TOC[0], blocks);
  assert.equal(ch7.nodeId, 'p13_b1');
  assert.equal(ch7.pageIndex, 13);
  assert.equal(ch7.hasVerifiedRegion, true);
  assert.equal(ch7.resolutionMethod, 'exact_node_id');
  assert.deepEqual(ch7.bbox, [0.08, 0.08, 0.75, 0.13]);

  // Nested subsection exact node_id
  const sub71 = resolveTocNavigationTarget(SAMPLE_TOC[0].children[0], blocks);
  assert.equal(sub71.nodeId, 'p13_b2');
  assert.equal(sub71.hasVerifiedRegion, true);
  assert.equal(sub71.bbox?.[1], 0.42);

  // Page-only TOC entry (no node_id and no heading on page 15) must NOT invent a bbox
  const ch8 = resolveTocNavigationTarget(SAMPLE_TOC[1], blocks);
  assert.equal(ch8.pageIndex, 15);
  assert.equal(ch8.hasVerifiedRegion, false);
  assert.equal(ch8.bbox, null);
  assert.equal(ch8.resolutionMethod, 'page_only');
});

test('buildBlockToTocMap tracks reading sections across nested chapters and paragraphs', () => {
  const blocks: ReaderBlock[] = [
    makeBlock('p13_b1', 13, 'heading', '7. Основы динамики', 0.08),
    makeBlock('p13_b2', 13, 'heading', '7.1. Масса, импульс и основные силы в механике', 0.42),
    makeBlock('p13_b3', 13, 'paragraph', 'Содержимое подраздела 7.1', 0.5),
    makeBlock('p15_b1', 15, 'heading', '8. Законы Ньютона', 0.08),
    makeBlock('p15_b2', 15, 'paragraph', 'Содержимое главы 8', 0.2),
  ];

  const map = buildBlockToTocMap(blocks, SAMPLE_TOC);
  assert.equal(map.get('p13_b1')?.tocId, 'toc_7');
  assert.equal(map.get('p13_b2')?.tocId, 'toc_7_1');
  assert.deepEqual(map.get('p13_b3')?.ancestorTocIds, ['toc_7']);
  assert.equal(map.get('p13_b3')?.tocId, 'toc_7_1');
  // Matched by heading title on page 15 even when TOC entry had node_id: null
  assert.equal(map.get('p15_b2')?.tocId, 'toc_8');
});

test('container scroll helpers compute internal container scrollTop without window scroll', () => {
  const readerTop = computeScrollTopInsideContainer({
    containerTop: 140,
    containerScrollTop: 1200,
    elementTop: 2640,
    paddingTop: 16,
  });
  assert.equal(readerTop, 1200 + (2640 - 140) - 16);

  const clampedTop = computeScrollTopInsideContainer({
    containerTop: 140,
    containerScrollTop: 10,
    elementTop: 145,
    paddingTop: 16,
  });
  assert.equal(clampedTop, 0);

  const pdfTop = computePdfTargetScrollTop({
    containerHeight: 700,
    pageContentHeight: 1400,
    bbox: [0.08, 0.5, 0.8, 0.55],
    paddingTop: 60,
  });
  assert.equal(pdfTop, 640);
});

test('findVisibleNodeAtViewportTop picks the block spanning or closest to the reading line', () => {
  const visible = findVisibleNodeAtViewportTop(
    [
      { nodeId: 'p13_b1', pageIndex: 13, top: 40, bottom: 110 },
      { nodeId: 'p13_b2', pageIndex: 13, top: 120, bottom: 260 },
      { nodeId: 'p13_b3', pageIndex: 13, top: 270, bottom: 420 },
    ],
    100,
    44,
  );
  assert.equal(visible?.nodeId, 'p13_b2');
});
