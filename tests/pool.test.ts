import { describe, expect, it } from 'vitest';
import {
  CATEGORY_LABELS,
  COLLECTIONS,
  POOL_CATEGORIES,
  POOL_ENTRIES,
  collectionsForRiff,
  getCollection,
  getPoolEntry,
  tierLabel,
} from '../src/data/pool';
import { RIFFS } from '../src/data/riffs';
import { isCompoundMeter } from '../src/music/theory';
import { validateRiff } from '../src/music/validate';

describe('curated pool metadata', () => {
  it('has exactly one entry for every shipped riff', () => {
    const ids = new Set(RIFFS.map((riff) => riff.id));
    expect(Object.keys(POOL_ENTRIES).sort()).toEqual([...ids].sort());
    for (const riff of RIFFS) {
      expect(getPoolEntry(riff.id), riff.id).toBeDefined();
    }
  });

  it('keeps tiers, categories, difficulty, and public-domain records coherent', () => {
    const categories = new Set(POOL_CATEGORIES.map((category) => category.id));
    for (const [id, entry] of Object.entries(POOL_ENTRIES)) {
      expect(entry.tier, id).toBeGreaterThanOrEqual(0);
      expect(entry.tier, id).toBeLessThanOrEqual(5);
      expect(entry.difficulty, id).toBeGreaterThanOrEqual(1);
      expect(entry.categories.length, id).toBeGreaterThan(0);
      for (const category of entry.categories) {
        expect(categories.has(category), `${id}:${category}`).toBe(true);
        expect(CATEGORY_LABELS[category], category).toBeTruthy();
      }
      expect(entry.tags.length, id).toBeGreaterThan(0);
      expect(entry.publicDomain.basis, id).toBeTruthy();
      expect(entry.publicDomain.jurisdiction, id).toBeTruthy();
      expect(tierLabel(entry.tier), id).toContain(`Tier ${entry.tier}`);
    }
  });

  it('features only a small, non-empty set', () => {
    const featured = Object.values(POOL_ENTRIES).filter((entry) => entry.featured);
    expect(featured.length).toBeGreaterThan(0);
    expect(featured.length).toBeLessThanOrEqual(4);
  });

  it('spreads the shipped pool across beginner and advanced tiers', () => {
    const tiers = new Set(Object.values(POOL_ENTRIES).map((entry) => entry.tier));
    expect(tiers.has(0)).toBe(true);
    expect(tiers.has(3)).toBe(true);
    expect(tiers.has(4)).toBe(true);
  });

  it('keeps every collection non-empty and backed by shipped riffs', () => {
    const ids = new Set(RIFFS.map((riff) => riff.id));
    const seen = new Set<string>();
    for (const collection of COLLECTIONS) {
      expect(collection.id, collection.title).toBeTruthy();
      expect(collection.title, collection.id).toBeTruthy();
      expect(collection.description, collection.id).toBeTruthy();
      expect(collection.riffIds.length, collection.id).toBeGreaterThanOrEqual(2);
      expect(seen.has(collection.id), collection.id).toBe(false);
      seen.add(collection.id);
      for (const id of collection.riffIds) {
        expect(ids.has(id), `${collection.id}:${id}`).toBe(true);
      }
    }
    expect(getCollection('first-contacts')?.title).toBe('First Contacts');
  });

  it('places every shipped riff in at least one collection', () => {
    for (const riff of RIFFS) {
      expect(collectionsForRiff(riff.id).length, riff.id).toBeGreaterThan(0);
    }
  });

  it('validates every shipped riff and flags compound meter honestly', () => {
    for (const riff of RIFFS) {
      const result = validateRiff(riff);
      expect(result.errors, riff.id).toEqual([]);
      expect(result.ok, riff.id).toBe(true);
      const entry = getPoolEntry(riff.id);
      expect(entry?.requiresCompoundMeter, riff.id).toBe(isCompoundMeter(riff.timeSignature));
    }
  });
});
