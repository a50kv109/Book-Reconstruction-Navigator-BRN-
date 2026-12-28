import { createHash } from 'node:crypto';
import type { ExtractionDocument } from '../../types/extraction.ts';
import type { UnpackedBookPackage } from './bpkgReader.ts';
import { extractPdfStructure } from '../extraction/pdfExtractionEngine.ts';

export interface ReaderRecoveryResult {
  status: 'restored' | 'incomplete';
  extraction: ExtractionDocument | null;
  reason?: string;
}

/**
 * Rebuilds BRN's private extraction cache from the original PDF embedded in a
 * verified BookPackage. The package remains the authority for M0.2 nodes,
 * anchors, relations and provenance; this cache is the input required by the
 * existing Reader builder and is never written back into the package.
 */
export async function rebuildExtractionFromPackageSource(
  unpacked: UnpackedBookPackage,
  outputDir: string,
  options?: { renderPreviews?: boolean; sourcePdfPath?: string },
): Promise<ReaderRecoveryResult> {
  if (!unpacked.sourcePdfBuffer) {
    return {
      status: 'incomplete',
      extraction: null,
      reason: 'BookPackage has no source.pdf; M0.2 stores node excerpts, not enough full text to rebuild the complete Reader.',
    };
  }

  const expectedSha = String(unpacked.manifest.source_pdf_sha256 ?? '').toLowerCase();
  const actualSha = createHash('sha256').update(unpacked.sourcePdfBuffer).digest('hex');
  if (!/^[a-f0-9]{64}$/.test(expectedSha) || actualSha !== expectedSha) {
    throw new Error('Embedded source.pdf SHA-256 does not match the verified BookPackage manifest.');
  }

  const extraction = await extractPdfStructure(unpacked.sourcePdfBuffer, {
    // M0.2 does not store the original filesystem name. Use a safe ASCII
    // fallback because this value is also emitted in Content-Disposition.
    sourceFileName: `${unpacked.verification.book_id}.pdf`,
    sourcePdfPath: options?.sourcePdfPath,
    outputDir,
    extractImages: true,
    renderPreviews: Boolean(options?.renderPreviews && options?.sourcePdfPath),
  });
  if (
    extraction.book_id !== unpacked.verification.book_id ||
    extraction.source_sha256 !== expectedSha
  ) {
    throw new Error('Rebuilt extraction identity does not match the verified BookPackage.');
  }

  return { status: 'restored', extraction };
}
