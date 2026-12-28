import type { LanguageHint } from '../../types/extraction.ts';

/**
 * Lightweight script-based language hint compatible with future AAM-Language-Kernels integration.
 * Never translates, normalizes, or replaces the original extracted text.
 */
export function detectTextLanguageHint(text: string): LanguageHint {
  let cyrillic = 0;
  let latin = 0;
  let digits = 0;
  let mathSymbols = 0;

  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x0400 && code <= 0x04ff) || (code >= 0x0500 && code <= 0x052f)) {
      cyrillic++;
    } else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
      latin++;
    } else if (code >= 0x30 && code <= 0x39) {
      digits++;
    } else if (
      (code >= 0x2190 && code <= 0x22ff) ||
      (code >= 0x0391 && code <= 0x03c9) ||
      '=+−×·÷≈≤≥≠²³√ΔΣπ'.includes(ch)
    ) {
      mathSymbols++;
    }
  }

  const scripts: string[] = [];
  if (cyrillic > 0) scripts.push('Cyrl');
  if (latin > 0) scripts.push('Latn');
  if (digits > 0) scripts.push('Digits');
  if (mathSymbols > 0) scripts.push('Math');

  const letterTotal = cyrillic + latin;
  if (letterTotal === 0) {
    return {
      code: 'und',
      scripts,
      confidence: 0,
      provider: 'heuristic_script_v1',
      aam_layer_ready: true,
    };
  }

  const cyrRatio = cyrillic / letterTotal;
  const latRatio = latin / letterTotal;

  if (cyrRatio >= 0.7) {
    return {
      code: 'ru',
      scripts,
      confidence: Math.round(Math.min(0.95, 0.55 + cyrRatio * 0.4) * 100) / 100,
      provider: 'heuristic_script_v1',
      aam_layer_ready: true,
    };
  }

  if (latRatio >= 0.85) {
    return {
      code: 'en',
      scripts,
      confidence: Math.round(Math.min(0.85, 0.45 + latRatio * 0.35) * 100) / 100,
      provider: 'heuristic_script_v1',
      aam_layer_ready: true,
    };
  }

  // Mixed Cyrillic + Latin (common in physics/math with SI units and variable symbols)
  return {
    code: cyrRatio >= latRatio ? 'ru' : 'en',
    scripts,
    confidence: Math.round(Math.max(cyrRatio, latRatio) * 100) / 100,
    provider: 'heuristic_script_v1',
    aam_layer_ready: true,
  };
}
