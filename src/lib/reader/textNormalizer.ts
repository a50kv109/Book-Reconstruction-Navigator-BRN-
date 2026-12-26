export interface DehyphenationEdit {
  raw_start: number;
  raw_end: number;
  raw_fragment: string;
  normalized_fragment: string;
}

export interface NormalizedTextResult {
  raw_text: string;
  normalized_text: string;
  search_text: string;
  dehyphenation_edits: DehyphenationEdit[];
}

// Known Russian/Ukrainian/English prefixes/particles where a hyphen is lexical, not a line-wrap break
const LEXICAL_HYPHEN_PREFIXES = new Set([
  'по', 'во', 'в', 'из', 'кое', 'кой', 'так', 'как', 'кто', 'что', 'где', 'куда', 'откуда', 'когда',
  'северо', 'юго', 'западно', 'восточно', 'онлайн', 'офлайн', 'веб', 'мини', 'макро', 'микро',
  'супер', 'мега', 'гипер', 'анти', 'вице', 'экс', 'нью', 'сан', 'сент', 'фон', 'ван',
  'self', 'non', 'pre', 'post', 'sub', 'anti', 'auto', 'multi', 'semi', 'co', 're', 'ex',
]);

const LEXICAL_HYPHEN_SUFFIXES = new Set([
  'то', 'либо', 'нибудь', 'таки', 'ка', 'де', 'с', 'метр', 'секунда', 'час', 'грам', 'грамм',
  'ньютон', 'джоуль', 'ватт', 'паскаль', 'вольт', 'ампер', 'кельвин', 'based', 'free', 'level',
]);

const LOWER_LETTER_RE = /[a-zа-яёіїєґ]/;
const HYPHEN_BREAK_RE = /([\p{L}]+)-\r?\n([\p{L}]+)/gu;

function isLikelyLineBreakHyphen(prevWord: string, nextWord: string): boolean {
  if (!prevWord || !nextWord) return false;
  // Require both sides around the break to be lowercase letters (prevents joining capitalized acronyms / names)
  const lastChar = prevWord[prevWord.length - 1];
  const firstChar = nextWord[0];
  if (!LOWER_LETTER_RE.test(lastChar) || !LOWER_LETTER_RE.test(firstChar)) {
    return false;
  }
  const prevLower = prevWord.toLowerCase();
  const nextLower = nextWord.toLowerCase();

  // Do not collapse genuine lexical hyphenations (e.g., "по-русски", "кто-либо", "Ньютон-метр")
  if (LEXICAL_HYPHEN_PREFIXES.has(prevLower) || LEXICAL_HYPHEN_SUFFIXES.has(nextLower)) {
    return false;
  }
  // Very short broken prefix of length 1 (e.g., "в-\nысота" rare; "а-\nб" likely formula/list)
  if (prevLower.length === 1 && !/^[уои]$/.test(prevLower)) {
    return false;
  }
  return true;
}

/**
 * Normalizes `ё`/`Ё` -> `е`/`Е` strictly for search indexing (original display text is untouched).
 */
export function foldYoToE(input: string): string {
  return input.replace(/ё/g, 'е').replace(/Ё/g, 'Е');
}

/**
 * Produces a conservative dehyphenated view and a separate search-normalized view
 * while keeping `raw_text` completely untouched and recording exact raw span offsets.
 */
export function buildNormalizedTextViews(rawText: string): NormalizedTextResult {
  const edits: DehyphenationEdit[] = [];
  let normalized = '';
  let lastIdx = 0;

  HYPHEN_BREAK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = HYPHEN_BREAK_RE.exec(rawText)) !== null) {
    const fullMatch = match[0];
    const prevWord = match[1];
    const nextWord = match[2];
    const matchStart = match.index;
    const matchEnd = matchStart + fullMatch.length;

    if (isLikelyLineBreakHyphen(prevWord, nextWord)) {
      normalized += rawText.slice(lastIdx, matchStart);
      const joined = `${prevWord}${nextWord}`;
      normalized += joined;
      edits.push({
        raw_start: matchStart,
        raw_end: matchEnd,
        raw_fragment: fullMatch,
        normalized_fragment: joined,
      });
      lastIdx = matchEnd;
    }
  }
  normalized += rawText.slice(lastIdx);

  // Preserve real line breaks in `raw_text`; collapse only visual wraps in `normalized_text`
  const reflowed = normalized
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const searchText = foldYoToE(reflowed);

  return {
    raw_text: rawText,
    normalized_text: reflowed,
    search_text: searchText,
    dehyphenation_edits: edits,
  };
}
