import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import type { BpkgVerificationIssue } from '../../types/dualRepresentation.ts';

export const M02_SCHEMA_NAMES = [
  'manifest',
  'classification',
  'toc',
  'nodes',
  'relations',
  'package-integrity',
] as const;

export type M02SchemaName = (typeof M02_SCHEMA_NAMES)[number];

export interface AjvValidationResult {
  valid: boolean;
  schemasChecked: M02SchemaName[];
  issues: BpkgVerificationIssue[];
  engine: 'ajv-2020';
}

interface CompiledValidatorCache {
  schemasDir: string;
  validators: Record<M02SchemaName, ValidateFunction>;
}

const validatorCache = new Map<string, CompiledValidatorCache>();

/**
 * Resolves `schemas/bookpackage` cleanly across:
 * - `tsx server.ts` / `node server.ts` (`src/lib/bpkg/`)
 * - `esbuild` bundle (`dist-server/server.mjs`)
 * - packaged Linux desktop resources (`BRN_RESOURCES_DIR`)
 */
export function resolveM02SchemasDir(explicitDir?: string): string {
  const explicit = String(explicitDir ?? '').trim();
  if (explicit) {
    return path.resolve(explicit);
  }

  const envResources = String(process.env.BRN_RESOURCES_DIR ?? '').trim();
  if (envResources) {
    const candidate = path.resolve(envResources, 'schemas', 'bookpackage');
    if (fs.existsSync(path.join(candidate, 'manifest.schema.json'))) {
      return candidate;
    }
  }

  let cursor = path.dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 6; depth++) {
    const candidate = path.resolve(cursor, 'schemas', 'bookpackage');
    if (fs.existsSync(path.join(candidate, 'manifest.schema.json'))) {
      return candidate;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }

  return path.resolve(process.cwd(), 'schemas', 'bookpackage');
}

function getOrCreateValidators(schemasDir?: string): CompiledValidatorCache {
  const resolvedDir = resolveM02SchemasDir(schemasDir);
  const cached = validatorCache.get(resolvedDir);
  if (cached) return cached;

  // Handle CJS-to-ESM interop cleanly across Node 22 strip-only, tsx, and esbuild.
  const AjvCtor = (
    typeof Ajv2020 === 'function'
      ? Ajv2020
      : (Ajv2020 as unknown as { default?: typeof Ajv2020 }).default
  ) as typeof Ajv2020;
  const applyFormats = (
    typeof addFormats === 'function'
      ? addFormats
      : (addFormats as unknown as { default?: typeof addFormats }).default
  ) as typeof addFormats;

  const ajv = new AjvCtor({
    strict: false,
    allErrors: true,
    allowUnionTypes: true,
  });
  applyFormats(ajv);

  const validators = {} as Record<M02SchemaName, ValidateFunction>;
  for (const name of M02_SCHEMA_NAMES) {
    const filePath = path.join(resolvedDir, `${name}.schema.json`);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Не найдена JSON Schema M0.2: ${filePath}`);
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
    validators[name] = ajv.compile(raw);
  }

  const entry: CompiledValidatorCache = { schemasDir: resolvedDir, validators };
  validatorCache.set(resolvedDir, entry);
  return entry;
}

function formatAjvErrors(
  schemaName: M02SchemaName,
  errors: ErrorObject[] | null | undefined,
): BpkgVerificationIssue[] {
  if (!errors || errors.length === 0) return [];
  const fileName = `${schemaName}.json`;
  return errors.map((err) => {
    const ptr = err.instancePath ? `#${err.instancePath}` : '#';
    const detail = err.message ?? 'не соответствует JSON Schema Draft 2020-12';
    const extra =
      err.keyword === 'additionalProperties' &&
      err.params &&
      typeof (err.params as { additionalProperty?: unknown }).additionalProperty === 'string'
        ? ` ("${(err.params as { additionalProperty: string }).additionalProperty}")`
        : '';
    return {
      severity: 'error',
      code: 'AJV_SCHEMA_INVALID',
      path: `${fileName}${ptr}`,
      message: `Ajv2020 [${schemaName}.schema.json]: ${detail}${extra}.`,
    };
  });
}

/**
 * Independently validates a single M0.2 BookPackage JSON payload against its
 * frozen JSON Schema Draft 2020-12 definition using Ajv2020 + ajv-formats.
 * Does NOT replace `bookPackageValidator.ts`.
 */
export function validateM02WithAjv2020(
  schemaName: M02SchemaName,
  payload: unknown,
  schemasDir?: string,
): AjvValidationResult {
  try {
    const { validators } = getOrCreateValidators(schemasDir);
    const validate = validators[schemaName];
    const ok = Boolean(validate(payload));
    return {
      valid: ok,
      schemasChecked: [schemaName],
      issues: ok ? [] : formatAjvErrors(schemaName, validate.errors),
      engine: 'ajv-2020',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      valid: false,
      schemasChecked: [],
      issues: [
        {
          severity: 'error',
          code: 'AJV_VALIDATOR_INIT_FAILED',
          path: `${schemaName}.json`,
          message: `Ошибка запуска Ajv2020 для "${schemaName}.schema.json": ${msg}`,
        },
      ],
      engine: 'ajv-2020',
    };
  }
}

/**
 * Independently validates all present M0.2 BookPackage JSON files in a bundle
 * against the 6 frozen JSON Schema Draft 2020-12 schemas using Ajv2020.
 */
export function validateM02BundleWithAjv2020(
  bundle: Partial<Record<M02SchemaName, unknown>>,
  schemasDir?: string,
): AjvValidationResult {
  const schemasChecked: M02SchemaName[] = [];
  const issues: BpkgVerificationIssue[] = [];

  let validators: Record<M02SchemaName, ValidateFunction>;
  try {
    validators = getOrCreateValidators(schemasDir).validators;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      valid: false,
      schemasChecked: [],
      issues: [
        {
          severity: 'error',
          code: 'AJV_VALIDATOR_INIT_FAILED',
          message: `Не удалось инициализировать Ajv2020 для схем M0.2: ${msg}`,
        },
      ],
      engine: 'ajv-2020',
    };
  }

  for (const name of M02_SCHEMA_NAMES) {
    if (!(name in bundle) || bundle[name] === undefined) continue;
    schemasChecked.push(name);
    const validate = validators[name];
    const ok = Boolean(validate(bundle[name]));
    if (!ok) {
      issues.push(...formatAjvErrors(name, validate.errors));
    }
  }

  return {
    valid: issues.length === 0,
    schemasChecked,
    issues,
    engine: 'ajv-2020',
  };
}
