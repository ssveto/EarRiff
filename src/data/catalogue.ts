import {
  POOL_CATEGORIES,
  getEffectiveCollections,
  getEffectivePoolEntries,
  setCatalogueOverlay,
  type Collection,
  type PoolCategory,
  type PoolEntry,
  type PoolTier,
  type PublicDomainRecord,
} from './pool';

export const CATALOGUE_SCHEMA = 'earriff.catalogue';
export const CATALOGUE_VERSION = 1;
export const CATALOGUE_FILE_NAME = 'earriff-catalogue.json';

export interface CatalogueFile {
  schema: typeof CATALOGUE_SCHEMA;
  version: typeof CATALOGUE_VERSION;
  exportedAt: string;
  entries: Record<string, PoolEntry>;
  collections: Collection[];
}

export interface CatalogueValidationResult {
  ok: boolean;
  errors: string[];
  file?: CatalogueFile;
}

const VALID_CATEGORIES = new Set<PoolCategory>(POOL_CATEGORIES.map((category) => category.id));
const VALID_TIERS = new Set<PoolTier>([0, 1, 2, 3, 4, 5]);
const VALID_PD_STATUS = new Set<PublicDomainRecord['status']>(['verified', 'traditional', 'original']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStringArray(value: unknown, allowEmpty = false): value is string[] {
  return (
    Array.isArray(value) &&
    (allowEmpty || value.length > 0) &&
    value.every((item) => isNonEmptyString(item))
  );
}

function validatePublicDomain(value: unknown, errors: string[], prefix: string): PublicDomainRecord | null {
  if (!isRecord(value)) {
    errors.push(`${prefix}.publicDomain must be an object.`);
    return null;
  }
  let ok = true;
  if (!isNonEmptyString(value.status) || !VALID_PD_STATUS.has(value.status as PublicDomainRecord['status'])) {
    errors.push(`${prefix}.publicDomain.status must be "verified", "traditional", or "original".`);
    ok = false;
  }
  if (!isNonEmptyString(value.basis)) {
    errors.push(`${prefix}.publicDomain.basis must be a non-empty string.`);
    ok = false;
  }
  if (!isNonEmptyString(value.jurisdiction)) {
    errors.push(`${prefix}.publicDomain.jurisdiction must be a non-empty string.`);
    ok = false;
  }
  if (value.source !== undefined && !isNonEmptyString(value.source)) {
    errors.push(`${prefix}.publicDomain.source must be a non-empty string when present.`);
    ok = false;
  }
  if (!ok) return null;
  return {
    status: value.status as PublicDomainRecord['status'],
    basis: value.basis as string,
    jurisdiction: value.jurisdiction as string,
    ...(isNonEmptyString(value.source) ? { source: value.source } : {}),
  };
}

function validateEntry(
  id: string,
  value: unknown,
  errors: string[],
): PoolEntry | null {
  const prefix = `entries["${id}"]`;
  if (!isRecord(value)) {
    errors.push(`${prefix} must be an object.`);
    return null;
  }

  let ok = true;
  if (!Number.isInteger(value.tier) || !VALID_TIERS.has(value.tier as PoolTier)) {
    errors.push(`${prefix}.tier must be an integer from 0 to 5.`);
    ok = false;
  }
  if (!isStringArray(value.categories)) {
    errors.push(`${prefix}.categories must be a non-empty array of category ids.`);
    ok = false;
  } else {
    for (const category of value.categories) {
      if (!VALID_CATEGORIES.has(category as PoolCategory)) {
        errors.push(`${prefix}.categories contains unknown category "${category}".`);
        ok = false;
      }
    }
  }
  if (!isStringArray(value.tags)) {
    errors.push(`${prefix}.tags must be a non-empty array of strings.`);
    ok = false;
  }
  if (typeof value.difficulty !== 'number' || !Number.isFinite(value.difficulty) || value.difficulty < 1 || value.difficulty > 10) {
    errors.push(`${prefix}.difficulty must be a number from 1 to 10.`);
    ok = false;
  }
  for (const key of ['oneOctaveFriendly', 'requiresCompoundMeter', 'requiresWiderRange', 'featured'] as const) {
    if (typeof value[key] !== 'boolean') {
      errors.push(`${prefix}.${key} must be a boolean.`);
      ok = false;
    }
  }
  if (typeof value.popularity !== 'number' || !Number.isFinite(value.popularity) || value.popularity < 0) {
    errors.push(`${prefix}.popularity must be a non-negative number.`);
    ok = false;
  }
  const publicDomain = validatePublicDomain(value.publicDomain, errors, prefix);
  if (!publicDomain) return null;

  if (!ok) return null;
  return {
    tier: value.tier as PoolTier,
    categories: [...new Set(value.categories as PoolCategory[])],
    tags: [...new Set(value.tags as string[])],
    difficulty: value.difficulty as number,
    oneOctaveFriendly: value.oneOctaveFriendly as boolean,
    requiresCompoundMeter: value.requiresCompoundMeter as boolean,
    requiresWiderRange: value.requiresWiderRange as boolean,
    featured: value.featured as boolean,
    popularity: value.popularity as number,
    publicDomain,
  };
}

function validateCollection(value: unknown, index: number, errors: string[]): Collection | null {
  const prefix = `collections[${index}]`;
  if (!isRecord(value)) {
    errors.push(`${prefix} must be an object.`);
    return null;
  }
  let ok = true;
  if (!isNonEmptyString(value.id)) {
    errors.push(`${prefix}.id must be a non-empty string.`);
    ok = false;
  }
  if (!isNonEmptyString(value.title)) {
    errors.push(`${prefix}.title must be a non-empty string.`);
    ok = false;
  }
  if (!isNonEmptyString(value.description)) {
    errors.push(`${prefix}.description must be a non-empty string.`);
    ok = false;
  }
  if (!isStringArray(value.riffIds)) {
    errors.push(`${prefix}.riffIds must be a non-empty array of riff ids.`);
    ok = false;
  }
  if (!ok) return null;
  return {
    id: value.id as string,
    title: value.title as string,
    description: value.description as string,
    riffIds: [...new Set(value.riffIds as string[])],
  };
}

/** Validate a standalone catalogue metadata file without touching the live overlay. */
export function validateCatalogueFile(data: unknown): CatalogueValidationResult {
  if (!isRecord(data)) {
    return { ok: false, errors: ['The catalogue file must be a JSON object.'] };
  }

  const errors: string[] = [];
  if (data.schema !== CATALOGUE_SCHEMA) {
    errors.push(`schema must be "${CATALOGUE_SCHEMA}".`);
  }
  if (data.version !== CATALOGUE_VERSION) {
    errors.push(`version must be ${CATALOGUE_VERSION}.`);
  }
  if (!isNonEmptyString(data.exportedAt)) {
    errors.push('exportedAt must be an ISO date string.');
  }
  if (!isRecord(data.entries)) {
    errors.push('entries must be an object keyed by riff id.');
  }
  if (!Array.isArray(data.collections)) {
    errors.push('collections must be an array.');
  }
  if (errors.length > 0) return { ok: false, errors };

  const entries: Record<string, PoolEntry> = {};
  for (const [id, value] of Object.entries(data.entries as Record<string, unknown>)) {
    if (!isNonEmptyString(id)) {
      errors.push('entries contains an empty riff id.');
      continue;
    }
    const entry = validateEntry(id, value, errors);
    if (entry) entries[id] = entry;
  }

  const collections: Collection[] = [];
  const collectionIds = new Set<string>();
  for (const [index, value] of (data.collections as unknown[]).entries()) {
    const collection = validateCollection(value, index, errors);
    if (!collection) continue;
    if (collectionIds.has(collection.id)) {
      errors.push(`collections[${index}].id "${collection.id}" is duplicated.`);
      continue;
    }
    collectionIds.add(collection.id);
    collections.push(collection);
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    errors: [],
    file: {
      schema: CATALOGUE_SCHEMA,
      version: CATALOGUE_VERSION,
      exportedAt: data.exportedAt as string,
      entries,
      collections,
    },
  };
}

/** Accepts raw JSON, fenced JSON, or prose containing one JSON object. */
export function parseCatalogueText(text: string): CatalogueValidationResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, errors: ['The file is empty.'] };

  const candidates: string[] = [trimmed];
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) candidates.push(fenced[1].trim());
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) candidates.push(trimmed.slice(first, last + 1));

  let lastError = 'Could not find a JSON object in the text.';
  for (const candidate of candidates) {
    try {
      return validateCatalogueFile(JSON.parse(candidate));
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  return { ok: false, errors: [`Invalid JSON: ${lastError}`] };
}

export function createCatalogueFile(): CatalogueFile {
  return {
    schema: CATALOGUE_SCHEMA,
    version: CATALOGUE_VERSION,
    exportedAt: new Date().toISOString(),
    entries: { ...getEffectivePoolEntries() },
    collections: getEffectiveCollections().map((collection) => ({
      ...collection,
      riffIds: [...collection.riffIds],
    })),
  };
}

export function catalogueToJson(file: CatalogueFile): string {
  return JSON.stringify(file, null, 2);
}

export function downloadCatalogue(): void {
  const blob = new Blob([catalogueToJson(createCatalogueFile())], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = CATALOGUE_FILE_NAME;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function applyCatalogueFile(file: CatalogueFile): void {
  setCatalogueOverlay({ entries: file.entries, collections: file.collections });
}

export function catalogueCounts(file: CatalogueFile): { entries: number; collections: number } {
  return { entries: Object.keys(file.entries).length, collections: file.collections.length };
}
