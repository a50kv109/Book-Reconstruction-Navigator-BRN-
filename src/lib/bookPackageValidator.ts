import type { ValidationIssue, ValidationResult } from '../types/factory.ts';

const BOOK_ID_RE = /^book_[a-f0-9]{16,64}$/;
const BCP47_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const NODE_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;
const RFC3339_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const STRICT_RELATIVE_PATH_RE =
  /^(?!\.{1,2}(?:\/|$))[A-Za-z0-9._-]+(?:\/(?!\.{1,2}(?:\/|$))[A-Za-z0-9._-]+)*$/;

const PACKAGE_PROFILES = new Set(['compact', 'full', 'extended']);
const CATEGORY_TAGS = new Set([
  'fiction',
  'educational',
  'scientific',
  'technical',
  'reference',
  'historical',
  'publicistic',
  'encyclopedic',
  'custom',
]);
const CATEGORY_SOURCES = new Set(['rule_based', 'llm', 'human']);
const UI_PROFILES = new Set([
  'reader_reflow',
  'reader_pdf',
  'toc',
  'figures_registry',
  'tables_registry',
  'equations_registry',
  'definitions_cards',
  'timeline',
  'search',
  'bookmarks',
]);
const NODE_TYPES = new Set([
  'book',
  'part',
  'chapter',
  'section',
  'subsection',
  'text_block',
  'definition',
  'term',
  'figure',
  'table',
  'equation',
  'scheme',
  'appendix',
  'bibliography_entry',
  'event',
  'person',
  'custom',
]);
const VERIFICATION_STATUSES = new Set(['verified', 'unverified', 'ambiguous']);
const ANCHOR_CHECKS = new Set(['passed', 'failed', 'not_checked']);
const SEMANTIC_REVIEWS = new Set([
  'human_confirmed',
  'llm_proposed',
  'heuristic',
  'not_reviewed',
]);
const RELATION_TYPES = new Set(['references', 'defines', 'illustrates', 'contains']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidSafeRelativePath(pathValue: string): boolean {
  if (!pathValue || pathValue.includes('\\') || pathValue.startsWith('/')) {
    return false;
  }
  return STRICT_RELATIVE_PATH_RE.test(pathValue);
}

function validateManifest(data: unknown, issues: ValidationIssue[], checkedRules: string[]) {
  checkedRules.push('manifest.required', 'manifest.language_in_languages', 'manifest.date_time_rfc3339');
  if (!isRecord(data)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'MANIFEST_TYPE',
      path: 'manifest.json',
      message: 'Корневой элемент manifest.json должен быть объектом.',
    });
    return;
  }

  const required = [
    'book_id',
    'title',
    'language',
    'languages',
    'schema_version',
    'min_runtime_version',
    'package_profile',
    'source_pdf_sha256',
    'created_at',
  ];
  for (const field of required) {
    if (!(field in data)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'MISSING_REQUIRED',
        path: `manifest.${field}`,
        message: `Отсутствует обязательное поле "${field}".`,
      });
    }
  }

  if (typeof data.book_id === 'string' && !BOOK_ID_RE.test(data.book_id)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_BOOK_ID',
      path: 'manifest.book_id',
      message: 'book_id должен соответствовать шаблону ^book_[a-f0-9]{16,64}$.',
    });
  }
  if (typeof data.title !== 'string' || data.title.trim().length === 0) {
    if ('title' in data) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_TITLE',
        path: 'manifest.title',
        message: 'title должен быть непустой строкой.',
      });
    }
  }
  if (typeof data.language === 'string' && !BCP47_RE.test(data.language)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_LANGUAGE',
      path: 'manifest.language',
      message: 'language должен быть корректным тегом BCP-47.',
    });
  }
  if (Array.isArray(data.languages)) {
    if (data.languages.length === 0) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'EMPTY_LANGUAGES',
        path: 'manifest.languages',
        message: 'languages должен содержать минимум один код языка.',
      });
    }
    const seen = new Set<string>();
    for (const [idx, lang] of data.languages.entries()) {
      if (typeof lang !== 'string' || !BCP47_RE.test(lang)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_LANGUAGE_ITEM',
          path: `manifest.languages[${idx}]`,
          message: 'Элемент languages должен быть корректным тегом BCP-47.',
        });
      } else if (seen.has(lang)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'DUPLICATE_LANGUAGE',
          path: `manifest.languages[${idx}]`,
          message: `Дубликат кода языка "${lang}".`,
        });
      } else {
        seen.add(lang);
      }
    }
    if (typeof data.language === 'string' && !seen.has(data.language)) {
      issues.push({
        level: 2,
        severity: 'warning',
        code: 'ISS-03_LANGUAGE_NOT_IN_LIST',
        path: 'manifest.language',
        message: `Основной язык "${data.language}" отсутствует в массиве languages (замечание ISS-03 для M0.2.1).`,
      });
    }
  } else if ('languages' in data) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_LANGUAGES_TYPE',
      path: 'manifest.languages',
      message: 'languages должен быть массивом строк.',
    });
  }

  if (typeof data.schema_version === 'string' && !SEMVER_RE.test(data.schema_version)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_SEMVER',
      path: 'manifest.schema_version',
      message: 'schema_version должен соответствовать SemVer.',
    });
  }
  if (typeof data.min_runtime_version === 'string' && !SEMVER_RE.test(data.min_runtime_version)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_SEMVER',
      path: 'manifest.min_runtime_version',
      message: 'min_runtime_version должен соответствовать SemVer.',
    });
  }
  if (typeof data.package_profile === 'string' && !PACKAGE_PROFILES.has(data.package_profile)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_PROFILE',
      path: 'manifest.package_profile',
      message: 'Допустимые значения: compact, full, extended.',
    });
  }
  if (typeof data.source_pdf_sha256 === 'string' && !SHA256_RE.test(data.source_pdf_sha256)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_SHA256',
      path: 'manifest.source_pdf_sha256',
      message: 'source_pdf_sha256 должен быть 64-символьной hex-строкой в нижнем регистре.',
    });
  }
  if (typeof data.created_at === 'string') {
    const matchesRfc = RFC3339_RE.test(data.created_at);
    const parsedTime = Date.parse(data.created_at);
    if (!matchesRfc || Number.isNaN(parsedTime)) {
      issues.push({
        level: 2,
        severity: 'warning',
        code: 'ISS-08_INVALID_DATE_TIME',
        path: 'manifest.created_at',
        message: 'created_at не соответствует RFC 3339 date-time (требует FormatChecker в M0.2.1).',
      });
    }
  }
  if (typeof data.cover_path === 'string' && !isValidSafeRelativePath(data.cover_path)) {
    issues.push({
      level: 2,
      severity: 'warning',
      code: 'ISS-07_UNSAFE_PATH',
      path: 'manifest.cover_path',
      message: 'cover_path содержит небезопасные или недопустимые сегменты пути.',
    });
  }
}

function validateClassification(
  data: unknown,
  issues: ValidationIssue[],
  checkedRules: string[],
) {
  checkedRules.push('classification.required', 'classification.custom_tag');
  if (!isRecord(data)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'CLASSIFICATION_TYPE',
      path: 'classification.json',
      message: 'Корневой элемент classification.json должен быть объектом.',
    });
    return;
  }

  for (const field of ['book_id', 'categories', 'ui_profile']) {
    if (!(field in data)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'MISSING_REQUIRED',
        path: `classification.${field}`,
        message: `Отсутствует обязательное поле "${field}".`,
      });
    }
  }

  if (typeof data.book_id === 'string' && !BOOK_ID_RE.test(data.book_id)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_BOOK_ID',
      path: 'classification.book_id',
      message: 'book_id не соответствует шаблону ^book_[a-f0-9]{16,64}$.',
    });
  }

  if (Array.isArray(data.categories)) {
    if (data.categories.length === 0) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'EMPTY_CATEGORIES',
        path: 'classification.categories',
        message: 'categories должен содержать минимум один элемент.',
      });
    }
    const seenTags = new Set<string>();
    for (const [idx, item] of data.categories.entries()) {
      const p = `classification.categories[${idx}]`;
      if (!isRecord(item)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_CATEGORY_ITEM',
          path: p,
          message: 'Элемент categories должен быть объектом.',
        });
        continue;
      }
      const allowedKeys = new Set(['tag', 'custom_tag', 'confidence', 'source', 'rationale']);
      for (const k of Object.keys(item)) {
        if (!allowedKeys.has(k)) {
          issues.push({
            level: 1,
            severity: 'error',
            code: 'ADDITIONAL_PROPERTY',
            path: `${p}.${k}`,
            message: `Лишнее поле "${k}" запрещено схемой (additionalProperties: false).`,
          });
        }
      }
      if (typeof item.tag !== 'string' || !CATEGORY_TAGS.has(item.tag)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_TAG',
          path: `${p}.tag`,
          message: 'Недопустимое значение tag.',
        });
      } else {
        if (item.tag !== 'custom' && seenTags.has(item.tag)) {
          issues.push({
            level: 2,
            severity: 'warning',
            code: 'ISS-04_DUPLICATE_TAG',
            path: `${p}.tag`,
            message: `Дубликат категории "${item.tag}".`,
          });
        }
        seenTags.add(item.tag);
        if (item.tag === 'custom' && (typeof item.custom_tag !== 'string' || !item.custom_tag.trim())) {
          issues.push({
            level: 2,
            severity: 'warning',
            code: 'ISS-04_CUSTOM_TAG_REQUIRED',
            path: `${p}.custom_tag`,
            message: 'При tag="custom" должно быть задано поле custom_tag (M0.2.1).',
          });
        }
        if (item.tag !== 'custom' && 'custom_tag' in item) {
          issues.push({
            level: 2,
            severity: 'warning',
            code: 'ISS-04_UNEXPECTED_CUSTOM_TAG',
            path: `${p}.custom_tag`,
            message: 'Поле custom_tag допустимо только при tag="custom" (M0.2.1).',
          });
        }
      }
      if (typeof item.confidence !== 'number' || item.confidence < 0 || item.confidence > 1) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_CONFIDENCE',
          path: `${p}.confidence`,
          message: 'confidence должен быть числом в диапазоне 0.0..1.0.',
        });
      }
      if (typeof item.source !== 'string' || !CATEGORY_SOURCES.has(item.source)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_SOURCE',
          path: `${p}.source`,
          message: 'Допустимые значения source: rule_based, llm, human.',
        });
      }
    }
  }

  if (Array.isArray(data.ui_profile)) {
    if (data.ui_profile.length === 0) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'EMPTY_UI_PROFILE',
        path: 'classification.ui_profile',
        message: 'ui_profile должен содержать минимум один режим.',
      });
    }
    const seen = new Set<string>();
    for (const [idx, mode] of data.ui_profile.entries()) {
      if (typeof mode !== 'string' || !UI_PROFILES.has(mode)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_UI_MODE',
          path: `classification.ui_profile[${idx}]`,
          message: `Недопустимый режим интерфейса "${String(mode)}".`,
        });
      } else if (seen.has(mode)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'DUPLICATE_UI_MODE',
          path: `classification.ui_profile[${idx}]`,
          message: `Дубликат режима "${mode}".`,
        });
      } else {
        seen.add(mode);
      }
    }
  }
}

function validateTocArray(
  items: unknown,
  pathPrefix: string,
  issues: ValidationIssue[],
  seenNodeIds: Set<string>,
) {
  if (!Array.isArray(items)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'TOC_TYPE',
      path: pathPrefix,
      message: 'Ожидался массив элементов оглавления.',
    });
    return;
  }
  const allowed = new Set(['node_id', 'title', 'printed_page_label', 'children']);
  for (const [idx, item] of items.entries()) {
    const p = `${pathPrefix}[${idx}]`;
    if (!isRecord(item)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'TOC_ITEM_TYPE',
        path: p,
        message: 'Элемент TOC должен быть объектом.',
      });
      continue;
    }
    for (const k of Object.keys(item)) {
      if (!allowed.has(k)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'ADDITIONAL_PROPERTY',
          path: `${p}.${k}`,
          message: `Лишнее поле "${k}" запрещено (TOC не дублирует якоря).`,
        });
      }
    }
    if (typeof item.node_id !== 'string' || !NODE_ID_RE.test(item.node_id)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_NODE_ID',
        path: `${p}.node_id`,
        message: 'Некорректный или отсутствующий node_id.',
      });
    } else {
      if (seenNodeIds.has(item.node_id)) {
        issues.push({
          level: 2,
          severity: 'warning',
          code: 'ISS-11_DUPLICATE_TOC_NODE',
          path: `${p}.node_id`,
          message: `Повторная ссылка на node_id "${item.node_id}" в дереве оглавления.`,
        });
      }
      seenNodeIds.add(item.node_id);
    }
    if (typeof item.title !== 'string' || item.title.length === 0) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_TOC_TITLE',
        path: `${p}.title`,
        message: 'Поле title обязательно и должно быть непустой строкой.',
      });
    } else if (item.title.trim().length === 0) {
      issues.push({
        level: 2,
        severity: 'warning',
        code: 'ISS-11_WHITESPACE_TITLE',
        path: `${p}.title`,
        message: 'Заголовок состоит только из пробелов (замечание ISS-11).',
      });
    }
    if (!Array.isArray(item.children)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_TOC_CHILDREN',
        path: `${p}.children`,
        message: 'Поле children должно быть массивом.',
      });
    } else {
      validateTocArray(item.children, `${p}.children`, issues, seenNodeIds);
    }
  }
}

function validateAnchor(
  anchor: unknown,
  pathPrefix: string,
  issues: ValidationIssue[],
) {
  if (!isRecord(anchor) || typeof anchor.anchor_type !== 'string') {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_ANCHOR',
      path: pathPrefix,
      message: 'Якорь должен быть объектом с полем anchor_type.',
    });
    return;
  }

  switch (anchor.anchor_type) {
    case 'page_anchor': {
      const allowed = new Set(['anchor_type', 'page_index', 'printed_label']);
      for (const k of Object.keys(anchor)) {
        if (!allowed.has(k)) {
          issues.push({
            level: 1,
            severity: 'error',
            code: 'ADDITIONAL_PROPERTY',
            path: `${pathPrefix}.${k}`,
            message: `Поле "${k}" запрещено в page_anchor.`,
          });
        }
      }
      if (!Number.isInteger(anchor.page_index) || (anchor.page_index as number) < 0) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_PAGE_INDEX',
          path: `${pathPrefix}.page_index`,
          message: 'page_index должен быть целым числом >= 0.',
        });
      }
      break;
    }
    case 'region_anchor': {
      const allowed = new Set(['anchor_type', 'page_index', 'bbox']);
      for (const k of Object.keys(anchor)) {
        if (!allowed.has(k)) {
          issues.push({
            level: 1,
            severity: 'error',
            code: 'ADDITIONAL_PROPERTY',
            path: `${pathPrefix}.${k}`,
            message: `Поле "${k}" запрещено в region_anchor.`,
          });
        }
      }
      if (!Number.isInteger(anchor.page_index) || (anchor.page_index as number) < 0) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_PAGE_INDEX',
          path: `${pathPrefix}.page_index`,
          message: 'page_index должен быть целым числом >= 0.',
        });
      }
      if (!Array.isArray(anchor.bbox) || anchor.bbox.length !== 4) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_BBOX',
          path: `${pathPrefix}.bbox`,
          message: 'bbox должен содержать ровно 4 числа [x0, y0, x1, y1].',
        });
      } else {
        const nums = anchor.bbox;
        const allValid = nums.every((n) => typeof n === 'number' && n >= 0 && n <= 1);
        if (!allValid) {
          issues.push({
            level: 1,
            severity: 'error',
            code: 'BBOX_OUT_OF_RANGE',
            path: `${pathPrefix}.bbox`,
            message: 'Все координаты bbox должны находиться в диапазоне 0.0..1.0.',
          });
        } else if (nums[2] <= nums[0] || nums[3] <= nums[1]) {
          issues.push({
            level: 2,
            severity: 'warning',
            code: 'ISS-02_INVALID_BBOX_GEOMETRY',
            path: `${pathPrefix}.bbox`,
            message: 'Некорректная геометрия bbox: должно выполняться x1 > x0 и y1 > y0 (ISS-02).',
          });
        }
      }
      break;
    }
    case 'text_anchor': {
      const allowed = new Set([
        'anchor_type',
        'page_index',
        'block_id',
        'char_start',
        'char_end',
        'quote_hash',
      ]);
      for (const k of Object.keys(anchor)) {
        if (!allowed.has(k)) {
          issues.push({
            level: 1,
            severity: 'error',
            code: 'ADDITIONAL_PROPERTY',
            path: `${pathPrefix}.${k}`,
            message: `Поле "${k}" запрещено в text_anchor.`,
          });
        }
      }
      const hasBlock = typeof anchor.block_id === 'string' && anchor.block_id.length > 0;
      const hasQuote = typeof anchor.quote_hash === 'string' && /^[a-f0-9]{16,64}$/.test(anchor.quote_hash);
      const hasStart = Number.isInteger(anchor.char_start) && (anchor.char_start as number) >= 0;
      const hasEnd = Number.isInteger(anchor.char_end) && (anchor.char_end as number) >= 0;

      if (!hasBlock && !hasQuote && !hasStart && !hasEnd) {
        issues.push({
          level: 2,
          severity: 'warning',
          code: 'ISS-01_EMPTY_TEXT_ANCHOR',
          path: pathPrefix,
          message:
            'Пустой text_anchor: отсутствуют block_id, quote_hash и char_start/char_end (ISS-01).',
        });
      }
      if (hasStart !== hasEnd) {
        issues.push({
          level: 2,
          severity: 'warning',
          code: 'ISS-01_UNPAIRED_CHAR_RANGE',
          path: pathPrefix,
          message: 'char_start и char_end должны указываться парой (ISS-01).',
        });
      }
      if (hasStart && hasEnd && (anchor.char_end as number) < (anchor.char_start as number)) {
        issues.push({
          level: 2,
          severity: 'warning',
          code: 'ISS-01_INVALID_CHAR_RANGE',
          path: pathPrefix,
          message: 'char_end не может быть меньше char_start (ISS-01).',
        });
      }
      break;
    }
    case 'semantic_anchor': {
      const allowed = new Set(['anchor_type', 'target_node_id', 'locator_hint']);
      for (const k of Object.keys(anchor)) {
        if (!allowed.has(k)) {
          issues.push({
            level: 1,
            severity: 'error',
            code: 'ADDITIONAL_PROPERTY',
            path: `${pathPrefix}.${k}`,
            message: `Поле "${k}" запрещено в semantic_anchor.`,
          });
        }
      }
      if (typeof anchor.target_node_id !== 'string' || !NODE_ID_RE.test(anchor.target_node_id)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'INVALID_TARGET_NODE',
          path: `${pathPrefix}.target_node_id`,
          message: 'target_node_id обязателен и должен соответствовать формату node_id.',
        });
      }
      break;
    }
    default:
      issues.push({
        level: 1,
        severity: 'error',
        code: 'UNKNOWN_ANCHOR_TYPE',
        path: `${pathPrefix}.anchor_type`,
        message: `Неизвестный тип якоря "${anchor.anchor_type}".`,
      });
  }
}

function validateNodes(data: unknown, issues: ValidationIssue[], checkedRules: string[]) {
  checkedRules.push('nodes.required', 'nodes.anchors_strict', 'nodes.bbox_geometry', 'nodes.custom_type');
  if (!Array.isArray(data)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'NODES_TYPE',
      path: 'nodes.json',
      message: 'Корневой элемент nodes.json должен быть массивом.',
    });
    return;
  }
  const seenIds = new Set<string>();
  for (const [idx, node] of data.entries()) {
    const p = `nodes[${idx}]`;
    if (!isRecord(node)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'NODE_ITEM_TYPE',
        path: p,
        message: 'Элемент nodes.json должен быть объектом.',
      });
      continue;
    }
    if (typeof node.node_id !== 'string' || !NODE_ID_RE.test(node.node_id)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_NODE_ID',
        path: `${p}.node_id`,
        message: 'Некорректный или отсутствующий node_id.',
      });
    } else if (seenIds.has(node.node_id)) {
      issues.push({
        level: 2,
        severity: 'error',
        code: 'DUPLICATE_NODE_ID',
        path: `${p}.node_id`,
        message: `Дубликат node_id "${node.node_id}" в nodes.json.`,
      });
    } else {
      seenIds.add(node.node_id);
    }
    if (typeof node.type !== 'string' || !NODE_TYPES.has(node.type)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_NODE_TYPE',
        path: `${p}.type`,
        message: `Недопустимый тип узла "${String(node.type)}".`,
      });
    } else {
      if (node.type === 'custom' && (typeof node.custom_type !== 'string' || !node.custom_type.trim())) {
        issues.push({
          level: 2,
          severity: 'warning',
          code: 'ISS-05_CUSTOM_TYPE_REQUIRED',
          path: `${p}.custom_type`,
          message: 'При type="custom" должно быть задано поле custom_type (ISS-05).',
        });
      }
      if (node.type !== 'custom' && 'custom_type' in node) {
        issues.push({
          level: 2,
          severity: 'warning',
          code: 'ISS-05_UNEXPECTED_CUSTOM_TYPE',
          path: `${p}.custom_type`,
          message: 'Поле custom_type допустимо только при type="custom" (ISS-05).',
        });
      }
    }
    if (
      typeof node.verification_status !== 'string' ||
      !VERIFICATION_STATUSES.has(node.verification_status)
    ) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_VERIFICATION_STATUS',
        path: `${p}.verification_status`,
        message: 'Допустимые значения: verified, unverified, ambiguous.',
      });
    }
    if ('anchor_check' in node && (typeof node.anchor_check !== 'string' || !ANCHOR_CHECKS.has(node.anchor_check))) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_ANCHOR_CHECK',
        path: `${p}.anchor_check`,
        message: 'Допустимые значения anchor_check: passed, failed, not_checked.',
      });
    }
    if (
      'semantic_review' in node &&
      (typeof node.semantic_review !== 'string' || !SEMANTIC_REVIEWS.has(node.semantic_review))
    ) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_SEMANTIC_REVIEW',
        path: `${p}.semantic_review`,
        message: 'Допустимые значения semantic_review: human_confirmed, llm_proposed, heuristic, not_reviewed.',
      });
    }
    if (typeof node.asset_path === 'string' && !isValidSafeRelativePath(node.asset_path)) {
      issues.push({
        level: 2,
        severity: 'warning',
        code: 'ISS-07_UNSAFE_PATH',
        path: `${p}.asset_path`,
        message: 'asset_path содержит небезопасные или недопустимые сегменты пути.',
      });
    }
    if (Array.isArray(node.anchors)) {
      for (const [aIdx, anchor] of node.anchors.entries()) {
        validateAnchor(anchor, `${p}.anchors[${aIdx}]`, issues);
      }
    }
  }
}

function validateRelations(data: unknown, issues: ValidationIssue[], checkedRules: string[]) {
  checkedRules.push('relations.required', 'relations.no_self_loop');
  if (!Array.isArray(data)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'RELATIONS_TYPE',
      path: 'relations.json',
      message: 'Корневой элемент relations.json должен быть массивом.',
    });
    return;
  }
  const allowed = new Set([
    'relation_id',
    'source_node_id',
    'target_node_id',
    'type',
    'verification_status',
    'label',
  ]);
  const seenRelIds = new Set<string>();
  for (const [idx, rel] of data.entries()) {
    const p = `relations[${idx}]`;
    if (!isRecord(rel)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'RELATION_ITEM_TYPE',
        path: p,
        message: 'Элемент relations.json должен быть объектом.',
      });
      continue;
    }
    for (const k of Object.keys(rel)) {
      if (!allowed.has(k)) {
        issues.push({
          level: 1,
          severity: 'error',
          code: 'ADDITIONAL_PROPERTY',
          path: `${p}.${k}`,
          message: `Поле "${k}" запрещено схемой relations.schema.json (additionalProperties: false).`,
        });
      }
    }
    if (typeof rel.relation_id !== 'string' || !NODE_ID_RE.test(rel.relation_id)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_RELATION_ID',
        path: `${p}.relation_id`,
        message: 'Некорректный или отсутствующий relation_id.',
      });
    } else if (seenRelIds.has(rel.relation_id)) {
      issues.push({
        level: 2,
        severity: 'error',
        code: 'DUPLICATE_RELATION_ID',
        path: `${p}.relation_id`,
        message: `Дубликат relation_id "${rel.relation_id}".`,
      });
    } else {
      seenRelIds.add(rel.relation_id);
    }
    if (typeof rel.source_node_id !== 'string' || !NODE_ID_RE.test(rel.source_node_id)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_SOURCE_NODE',
        path: `${p}.source_node_id`,
        message: 'Некорректный или отсутствующий source_node_id.',
      });
    }
    if (typeof rel.target_node_id !== 'string' || !NODE_ID_RE.test(rel.target_node_id)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_TARGET_NODE',
        path: `${p}.target_node_id`,
        message: 'Некорректный или отсутствующий target_node_id.',
      });
    }
    if (
      typeof rel.source_node_id === 'string' &&
      rel.source_node_id === rel.target_node_id
    ) {
      issues.push({
        level: 2,
        severity: 'warning',
        code: 'ISS-09_SELF_LOOP',
        path: p,
        message: 'Обнаружена самосвязь (source_node_id совпадает с target_node_id).',
      });
    }
    if (typeof rel.type !== 'string' || !RELATION_TYPES.has(rel.type)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_RELATION_TYPE',
        path: `${p}.type`,
        message: 'Допустимые значения: references, defines, illustrates, contains.',
      });
    }
    if (
      typeof rel.verification_status !== 'string' ||
      !VERIFICATION_STATUSES.has(rel.verification_status)
    ) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_VERIFICATION_STATUS',
        path: `${p}.verification_status`,
        message: 'Допустимые значения: verified, unverified, ambiguous.',
      });
    }
  }
}

function validateIntegrity(data: unknown, issues: ValidationIssue[], checkedRules: string[]) {
  checkedRules.push('integrity.no_self_hash', 'integrity.safe_paths');
  if (!isRecord(data)) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INTEGRITY_TYPE',
      path: 'package-integrity.json',
      message: 'Корневой элемент package-integrity.json должен быть объектом.',
    });
    return;
  }
  for (const k of Object.keys(data)) {
    if (k !== 'algorithm' && k !== 'files') {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'ADDITIONAL_PROPERTY',
        path: `integrity.${k}`,
        message: `Лишнее поле "${k}" запрещено (additionalProperties: false).`,
      });
    }
  }
  if (data.algorithm !== 'sha256') {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_ALGORITHM',
      path: 'integrity.algorithm',
      message: 'algorithm обязан иметь значение "sha256".',
    });
  }
  if (!isRecord(data.files) || Object.keys(data.files).length === 0) {
    issues.push({
      level: 1,
      severity: 'error',
      code: 'INVALID_FILES_MAP',
      path: 'integrity.files',
      message: 'files должен быть непустым объектом {relative_path: {sha256, size_bytes}}.',
    });
    return;
  }
  for (const [filePath, entry] of Object.entries(data.files)) {
    if (filePath === 'package-integrity.json') {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'SELF_HASH_FORBIDDEN',
        path: `integrity.files["${filePath}"]`,
        message: 'package-integrity.json не может хэшировать сам себя.',
      });
    } else if (!isValidSafeRelativePath(filePath)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'UNSAFE_ARCHIVE_PATH',
        path: `integrity.files["${filePath}"]`,
        message: `Небезопасный или некорректный путь внутри архива: "${filePath}".`,
      });
    }
    if (!isRecord(entry)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_HASH_ENTRY',
        path: `integrity.files["${filePath}"]`,
        message: 'Запись файла должна быть объектом {sha256, size_bytes}.',
      });
      continue;
    }
    if (typeof entry.sha256 !== 'string' || !SHA256_RE.test(entry.sha256)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_SHA256',
        path: `integrity.files["${filePath}"].sha256`,
        message: 'Ожидалась 64-символьная hex-строка SHA-256.',
      });
    }
    if (!Number.isInteger(entry.size_bytes) || (entry.size_bytes as number) < 0) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'INVALID_SIZE_BYTES',
        path: `integrity.files["${filePath}"].size_bytes`,
        message: 'size_bytes должен быть целым числом >= 0.',
      });
    }
  }
}

export type ValidationTarget =
  | 'manifest'
  | 'classification'
  | 'toc'
  | 'nodes'
  | 'relations'
  | 'package-integrity'
  | 'bundle';

export function validateBookPackagePayload(
  target: ValidationTarget,
  payload: unknown,
): ValidationResult {
  const issues: ValidationIssue[] = [];
  const checkedRules: string[] = [];

  if (target === 'manifest') {
    validateManifest(payload, issues, checkedRules);
  } else if (target === 'classification') {
    validateClassification(payload, issues, checkedRules);
  } else if (target === 'toc') {
    checkedRules.push('toc.structure', 'toc.unique_node_ids');
    validateTocArray(payload, 'toc', issues, new Set<string>());
  } else if (target === 'nodes') {
    validateNodes(payload, issues, checkedRules);
  } else if (target === 'relations') {
    validateRelations(payload, issues, checkedRules);
  } else if (target === 'package-integrity') {
    validateIntegrity(payload, issues, checkedRules);
  } else if (target === 'bundle') {
    checkedRules.push('bundle.cross_file_refs');
    if (!isRecord(payload)) {
      issues.push({
        level: 1,
        severity: 'error',
        code: 'BUNDLE_TYPE',
        path: 'bundle',
        message: 'Bundle должен быть объектом с ключами файлов (manifest, classification, toc, nodes, relations, package-integrity).',
      });
    } else {
      const tocSeen = new Set<string>();
      if ('manifest' in payload) validateManifest(payload.manifest, issues, checkedRules);
      if ('classification' in payload) validateClassification(payload.classification, issues, checkedRules);
      if ('toc' in payload) validateTocArray(payload.toc, 'toc', issues, tocSeen);
      if ('nodes' in payload) validateNodes(payload.nodes, issues, checkedRules);
      if ('relations' in payload) validateRelations(payload.relations, issues, checkedRules);
      if ('package-integrity' in payload) validateIntegrity(payload['package-integrity'], issues, checkedRules);

      // Cross-file checks (Level 2)
      const nodeIds = new Set<string>();
      if (Array.isArray(payload.nodes)) {
        for (const n of payload.nodes) {
          if (isRecord(n) && typeof n.node_id === 'string') {
            nodeIds.add(n.node_id);
          }
        }
      }
      if (isRecord(payload.manifest) && isRecord(payload.classification)) {
        if (
          typeof payload.manifest.book_id === 'string' &&
          typeof payload.classification.book_id === 'string' &&
          payload.manifest.book_id !== payload.classification.book_id
        ) {
          issues.push({
            level: 2,
            severity: 'error',
            code: 'BOOK_ID_MISMATCH',
            path: 'classification.book_id',
            message: 'book_id в classification.json не совпадает с manifest.json.',
          });
        }
      }
      if (Array.isArray(payload.nodes)) {
        for (const id of tocSeen) {
          if (!nodeIds.has(id)) {
            issues.push({
              level: 2,
              severity: 'error',
              code: 'DANGLING_TOC_NODE',
              path: 'toc',
              message: `toc.json ссылается на отсутствующий node_id "${id}" в nodes.json.`,
            });
          }
        }
        for (const [idx, n] of payload.nodes.entries()) {
          if (isRecord(n) && Array.isArray(n.anchors)) {
            for (const [aIdx, a] of n.anchors.entries()) {
              if (
                isRecord(a) &&
                a.anchor_type === 'semantic_anchor' &&
                typeof a.target_node_id === 'string' &&
                !nodeIds.has(a.target_node_id)
              ) {
                issues.push({
                  level: 2,
                  severity: 'error',
                  code: 'DANGLING_SEMANTIC_ANCHOR',
                  path: `nodes[${idx}].anchors[${aIdx}].target_node_id`,
                  message: `semantic_anchor ссылается на отсутствующий node_id "${a.target_node_id}".`,
                });
              }
            }
          }
        }
      }
      if (Array.isArray(payload.relations) && Array.isArray(payload.nodes)) {
        for (const [idx, rel] of payload.relations.entries()) {
          if (isRecord(rel)) {
            if (typeof rel.source_node_id === 'string' && !nodeIds.has(rel.source_node_id)) {
              issues.push({
                level: 2,
                severity: 'error',
                code: 'DANGLING_RELATION_SOURCE',
                path: `relations[${idx}].source_node_id`,
                message: `Связь ссылается на отсутствующий source_node_id "${rel.source_node_id}".`,
              });
            }
            if (typeof rel.target_node_id === 'string' && !nodeIds.has(rel.target_node_id)) {
              issues.push({
                level: 2,
                severity: 'error',
                code: 'DANGLING_RELATION_TARGET',
                path: `relations[${idx}].target_node_id`,
                message: `Связь ссылается на отсутствующий target_node_id "${rel.target_node_id}".`,
              });
            }
          }
        }
      }
      if (isRecord(payload.manifest) && typeof payload.manifest.page_count === 'number' && Array.isArray(payload.nodes)) {
        const totalPages = payload.manifest.page_count;
        for (const [idx, n] of payload.nodes.entries()) {
          if (isRecord(n) && Array.isArray(n.anchors)) {
            for (const [aIdx, a] of n.anchors.entries()) {
              if (
                isRecord(a) &&
                typeof a.page_index === 'number' &&
                a.page_index >= totalPages
              ) {
                issues.push({
                  level: 2,
                  severity: 'error',
                  code: 'PAGE_OUT_OF_RANGE',
                  path: `nodes[${idx}].anchors[${aIdx}].page_index`,
                  message: `page_index=${a.page_index} превышает page_count=${totalPages}.`,
                });
              }
            }
          }
        }
      }
    }
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  const hasWarnings = issues.some((i) => i.severity === 'warning');

  return {
    valid: !hasErrors,
    strictPassed: !hasErrors && !hasWarnings,
    target,
    issues,
    checkedRules,
  };
}
