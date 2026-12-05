import { RIFFS } from './riffs';
import type { Riff } from '../types/riff';

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'riff';
}

export function uniqueRiffId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const slug = slugify(base);
  if (!used.has(slug)) return slug;
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${slug}-${index}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${slug}-${Date.now().toString(36)}`;
}

export function builtinIds(): Set<string> {
  return new Set(RIFFS.map((riff) => riff.id));
}

/**
 * Built-ins win id collisions. Imported/user riffs are appended so a file can
 * never silently replace shipped content.
 */
export function mergeRiffs(userRiffs: readonly Riff[]): Riff[] {
  const builtin = builtinIds();
  const seen = new Set<string>();
  const merged: Riff[] = [...RIFFS];
  for (const riff of userRiffs) {
    if (builtin.has(riff.id) || seen.has(riff.id)) continue;
    seen.add(riff.id);
    merged.push(riff);
  }
  return merged;
}

export function findRiff(riffs: readonly Riff[], id: string): Riff | undefined {
  return riffs.find((riff) => riff.id === id);
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, sortValue(entry)]),
    );
  }
  return value;
}

/** Key-order-independent comparison for duplicate detection on import. */
export function sameRiff(left: Riff, right: Riff): boolean {
  return JSON.stringify(sortValue(left)) === JSON.stringify(sortValue(right));
}
