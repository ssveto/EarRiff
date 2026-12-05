import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyCatalogueFile,
  catalogueToJson,
  createCatalogueFile,
  parseCatalogueText,
  validateCatalogueFile,
} from '../src/data/catalogue';
import {
  COLLECTIONS,
  POOL_ENTRIES,
  clearCatalogueOverlay,
  getCollection,
  getEffectiveCollections,
  getPoolEntry,
} from '../src/data/pool';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe('catalogue metadata transfer', () => {
  beforeEach(() => clearCatalogueOverlay());

  it('round-trips the effective catalogue through JSON', () => {
    const file = createCatalogueFile();
    expect(file.schema).toBe('earriff.catalogue');
    expect(file.version).toBe(1);
    expect(Object.keys(file.entries).sort()).toEqual(Object.keys(POOL_ENTRIES).sort());

    const parsed = parseCatalogueText(catalogueToJson(file));
    expect(parsed.ok).toBe(true);
    expect(parsed.file?.entries['twinkle-twinkle']?.tier).toBe(0);
    expect(parsed.file?.collections).toHaveLength(COLLECTIONS.length);
  });

  it('accepts fenced JSON and prose containing one object', () => {
    const json = catalogueToJson(createCatalogueFile());
    expect(parseCatalogueText('```json\n' + json + '\n```').ok).toBe(true);
    expect(parseCatalogueText('Here is the catalogue:\n' + json + '\nEnjoy.').ok).toBe(true);
  });

  it('rejects the wrong schema, version, or a malformed entry', () => {
    const file = createCatalogueFile();
    expect(validateCatalogueFile({ ...file, schema: 'other' }).ok).toBe(false);
    expect(validateCatalogueFile({ ...file, version: 2 }).ok).toBe(false);

    const badTier = clone(file);
    (badTier.entries['twinkle-twinkle'] as { tier: number }).tier = 9;
    expect(validateCatalogueFile(badTier).errors.join(' ')).toContain('tier');

    const badCategory = clone(file);
    (badCategory.entries['twinkle-twinkle'] as { categories: string[] }).categories = ['not-a-category'];
    expect(validateCatalogueFile(badCategory).errors.join(' ')).toContain('unknown category');

    const badDomain = clone(file);
    delete (badDomain.entries['twinkle-twinkle'] as { publicDomain?: unknown }).publicDomain;
    expect(validateCatalogueFile(badDomain).ok).toBe(false);
  });

  it('rejects duplicate collection ids', () => {
    const file = createCatalogueFile();
    file.collections.push({ ...file.collections[0] });
    const result = validateCatalogueFile(file);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('duplicated');
  });

  it('overrides entries, adds collections, and resets to the shipped data', () => {
    const file = createCatalogueFile();
    file.entries['twinkle-twinkle'] = {
      ...file.entries['twinkle-twinkle'],
      tier: 5,
      tags: ['local-override'],
    };
    file.collections.push({
      id: 'local-set',
      title: 'Local set',
      description: 'A local test collection.',
      riffIds: ['twinkle-twinkle'],
    });

    applyCatalogueFile(file);
    expect(getPoolEntry('twinkle-twinkle')?.tier).toBe(5);
    expect(getPoolEntry('twinkle-twinkle')?.tags).toEqual(['local-override']);
    expect(getCollection('local-set')?.title).toBe('Local set');
    expect(getEffectiveCollections()).toHaveLength(COLLECTIONS.length + 1);

    const exported = createCatalogueFile();
    expect(exported.entries['twinkle-twinkle']?.tier).toBe(5);
    expect(exported.collections.some((collection) => collection.id === 'local-set')).toBe(true);

    clearCatalogueOverlay();
    expect(getPoolEntry('twinkle-twinkle')?.tier).toBe(0);
    expect(getCollection('local-set')).toBeUndefined();
  });

  it('keeps the current overlay when an invalid file is parsed', () => {
    const file = createCatalogueFile();
    file.entries['twinkle-twinkle'] = { ...file.entries['twinkle-twinkle'], popularity: 1 };
    applyCatalogueFile(file);

    const invalid = parseCatalogueText(JSON.stringify({ schema: 'earriff.catalogue', version: 1 }));
    expect(invalid.ok).toBe(false);
    expect(getPoolEntry('twinkle-twinkle')?.popularity).toBe(1);
  });

  it('accepts metadata for a riff that is not shipped yet', () => {
    const file = createCatalogueFile();
    file.entries['local-riff'] = { ...file.entries['twinkle-twinkle'], tier: 2 };
    const parsed = validateCatalogueFile(file);
    expect(parsed.ok).toBe(true);
    if (parsed.file) applyCatalogueFile(parsed.file);
    expect(getPoolEntry('local-riff')?.tier).toBe(2);
  });
});
