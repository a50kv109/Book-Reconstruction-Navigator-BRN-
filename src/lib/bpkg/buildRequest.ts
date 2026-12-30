/**
 * Shared pure request-body helper & strict parser for POST /api/bpkg/build/:bookId.
 * Safe for both browser (DualReaderView.tsx) and Node (server.ts).
 *
 * Security invariant (Stage 3 S3-B-06 / A2 / D-05):
 * Client build requests may control explicit build flags (includeSearchDb, allowWorking),
 * but MUST NOT inject unverified passportOverrides, human_review counts, reviewer names,
 * or 'confirmed' status directly into the build endpoint.
 */

export interface BpkgBuildRequestOptions {
  includeSearchDb: boolean;
  allowWorking: boolean;
}

export const DEFAULT_BPKG_BUILD_OPTIONS: Readonly<BpkgBuildRequestOptions> = {
  includeSearchDb: true,
  allowWorking: false,
};

const ALLOWED_BUILD_OPTION_KEYS = new Set<string>(['includeSearchDb', 'allowWorking']);

const FORBIDDEN_UNTRUSTED_BUILD_KEYS = [
  'passportOverrides',
  'passport_overrides',
  'human_review',
  'humanVerification',
  'reviewer',
  'reviewed_at',
  'confirmed',
] as const;

const FORBIDDEN_UNTRUSTED_KEY_SET = new Set<string>(FORBIDDEN_UNTRUSTED_BUILD_KEYS);

export function buildBpkgBuildRequestBody(
  overrides: Partial<BpkgBuildRequestOptions> = {},
): BpkgBuildRequestOptions {
  return {
    includeSearchDb:
      overrides.includeSearchDb === undefined
        ? DEFAULT_BPKG_BUILD_OPTIONS.includeSearchDb
        : overrides.includeSearchDb,
    allowWorking:
      overrides.allowWorking === undefined
        ? DEFAULT_BPKG_BUILD_OPTIONS.allowWorking
        : overrides.allowWorking,
  };
}

export type ParseBpkgBuildOptionsResult =
  | { ok: true; value: BpkgBuildRequestOptions }
  | {
      ok: false;
      code: 'INVALID_BUILD_OPTION' | 'UNKNOWN_BUILD_OPTION' | 'UNTRUSTED_PASSPORT_OVERRIDE';
      error: string;
    };

function parseQueryBoolean(raw: unknown): boolean | undefined | 'invalid' {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (raw === true || raw === 'true') return true;
  if (raw === false || raw === 'false') return false;
  return 'invalid';
}

export function parseBpkgBuildRequestOptions(
  body: unknown,
  query: Record<string, unknown> = {},
): ParseBpkgBuildOptionsResult {
  if (body !== undefined && (body === null || typeof body !== 'object' || Array.isArray(body))) {
    return {
      ok: false,
      code: 'INVALID_BUILD_OPTION',
      error: 'Тело запроса должно быть JSON-объектом.',
    };
  }

  const bodyObj: Record<string, unknown> =
    body === undefined ? {} : (body as Record<string, unknown>);

  for (const key of Object.keys(bodyObj)) {
    if (FORBIDDEN_UNTRUSTED_KEY_SET.has(key) && bodyObj[key] !== undefined) {
      return {
        ok: false,
        code: 'UNTRUSTED_PASSPORT_OVERRIDE',
        error: `Поле "${key}" нельзя передавать напрямую в /api/bpkg/build: данные паспорта и ручной проверки должны читаться из серверного хранилища.`,
      };
    }
    if (!ALLOWED_BUILD_OPTION_KEYS.has(key)) {
      return {
        ok: false,
        code: 'UNKNOWN_BUILD_OPTION',
        error: `Неизвестное поле тела запроса "${key}". Разрешены только: includeSearchDb, allowWorking.`,
      };
    }
  }

  let includeSearchDb = DEFAULT_BPKG_BUILD_OPTIONS.includeSearchDb;
  if ('includeSearchDb' in bodyObj && bodyObj.includeSearchDb !== undefined) {
    if (typeof bodyObj.includeSearchDb !== 'boolean') {
      return {
        ok: false,
        code: 'INVALID_BUILD_OPTION',
        error: 'Поле includeSearchDb должно быть boolean.',
      };
    }
    includeSearchDb = bodyObj.includeSearchDb;
  } else {
    const q = parseQueryBoolean(query.includeSearchDb);
    if (q === 'invalid') {
      return {
        ok: false,
        code: 'INVALID_BUILD_OPTION',
        error: 'Параметр запроса includeSearchDb должен быть "true" или "false".',
      };
    }
    if (q !== undefined) includeSearchDb = q;
  }

  let allowWorking = DEFAULT_BPKG_BUILD_OPTIONS.allowWorking;
  if ('allowWorking' in bodyObj && bodyObj.allowWorking !== undefined) {
    if (typeof bodyObj.allowWorking !== 'boolean') {
      return {
        ok: false,
        code: 'INVALID_BUILD_OPTION',
        error: 'Поле allowWorking должно быть boolean.',
      };
    }
    allowWorking = bodyObj.allowWorking;
  } else {
    const q = parseQueryBoolean(query.allowWorking);
    if (q === 'invalid') {
      return {
        ok: false,
        code: 'INVALID_BUILD_OPTION',
        error: 'Параметр запроса allowWorking должен быть "true" или "false".',
      };
    }
    if (q !== undefined) allowWorking = q;
  }

  return {
    ok: true,
    value: { includeSearchDb, allowWorking },
  };
}
