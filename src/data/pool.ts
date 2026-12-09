import type { Riff } from '../types/riff';

/**
 * Curated catalogue metadata. This lives beside the canonical Riff schema so
 * mistyped notes can never change browsing, tiers, or public-domain records.
 */
export type PoolTier = 0 | 1 | 2 | 3 | 4 | 5;

export type PoolCategory =
  | 'classical'
  | 'folk-traditional'
  | 'hymns-spirituals'
  | 'christmas-holiday'
  | 'national-anthems'
  | 'early-jazz-ragtime'
  | 'opera'
  | 'ballet'
  | 'dance'
  | 'children'
  | 'lullabies'
  | 'etudes';

export interface PublicDomainRecord {
  status: 'verified' | 'traditional' | 'original';
  basis: string;
  jurisdiction: string;
  source?: string;
}

export interface Collection {
  id: string;
  title: string;
  description: string;
  riffIds: string[];
}

export interface PoolEntry {
  tier: PoolTier;
  categories: PoolCategory[];
  tags: string[];
  difficulty: number;
  oneOctaveFriendly: boolean;
  requiresCompoundMeter: boolean;
  requiresWiderRange: boolean;
  featured: boolean;
  popularity: number;
  publicDomain: PublicDomainRecord;
}

export const TIER_LABELS: Record<PoolTier, string> = {
  0: 'First contacts',
  1: 'Tutorial',
  2: 'Minor & dramatic',
  3: 'Accidentals & leaps',
  4: 'Syncopation & energy',
  5: 'Boss',
};

export const CATEGORY_LABELS: Record<PoolCategory, string> = {
  classical: 'Classical',
  'folk-traditional': 'Folk & traditional',
  'hymns-spirituals': 'Hymns & spirituals',
  'christmas-holiday': 'Christmas & holiday',
  'national-anthems': 'Anthems & patriotic',
  'early-jazz-ragtime': 'Early jazz & ragtime',
  opera: 'Opera & operetta',
  ballet: 'Ballet',
  dance: 'Dance forms',
  children: "Children's songs",
  lullabies: 'Lullabies',
  etudes: 'Etudes',
};

export const POOL_CATEGORIES: Array<{ id: PoolCategory; label: string }> = (
  Object.keys(CATEGORY_LABELS) as PoolCategory[]
).map((id) => ({ id, label: CATEGORY_LABELS[id] }));

/**
 * Every shipped riff has an entry. User-imported riffs deliberately do not;
 * the UI treats them as local, unranked content.
 */
export const POOL_ENTRIES: Record<string, PoolEntry> = {
  'twinkle-twinkle': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', 'nursery', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: true,
    popularity: 100,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional English nursery rhyme; melody published before 1830.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'mary-had-a-little-lamb': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', 'nursery', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 95,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional American nursery rhyme; first published in the 1830s.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'london-bridge': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', 'nursery', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 80,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional English nursery rhyme; documented since the 18th century.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'row-row-row': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['arpeggio', 'major', 'nursery', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 82,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional American song; melody in wide circulation by the 19th century.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'old-macdonald': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['steps-and-leaps', 'major', 'nursery', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 84,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional children’s song; the modern melody is a 19th-century folk tune.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'ode-to-joy-opening': {
    tier: 1,
    categories: ['classical', 'hymns-spirituals'],
    tags: ['stepwise', 'major', 'motif', 'beginner'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: true,
    popularity: 98,
    publicDomain: {
      status: 'verified',
      basis: 'Beethoven died in 1827; the Ninth Symphony was published in 1826.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Symphony No. 9, Op. 125',
    },
  },
  'frere-jacques': {
    tier: 1,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', 'round', 'beginner'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 88,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional French round; documented in the 18th century.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'beethoven-5-opening': {
    tier: 1,
    categories: ['classical'],
    tags: ['motif', 'minor', 'repeated-note', 'dramatic'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 92,
    publicDomain: {
      status: 'verified',
      basis: 'Beethoven died in 1827; the Fifth Symphony was published in 1808.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Symphony No. 5, Op. 67',
    },
  },
  'amazing-grace': {
    tier: 2,
    categories: ['hymns-spirituals', 'folk-traditional'],
    tags: ['leaps', 'major', '3/4', 'slow'],
    difficulty: 3,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 90,
    publicDomain: {
      status: 'traditional',
      basis: 'Text published in 1779; the familiar tune New Britain was published in 1835.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'fur-elise-opening': {
    tier: 3,
    categories: ['classical'],
    tags: ['chromatic', 'minor', '3/8', 'recognizable'],
    difficulty: 4,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: true,
    popularity: 96,
    publicDomain: {
      status: 'verified',
      basis: 'Beethoven died in 1827; the bagatelle was published in 1867 after his death.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Bagatelle No. 25 in A minor, WoO 59',
    },
  },
  'minuet-in-g': {
    tier: 3,
    categories: ['classical'],
    tags: ['arpeggio', 'major', '3/4', 'baroque'],
    difficulty: 3,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 85,
    publicDomain: {
      status: 'verified',
      basis: 'Published in the 1725 Notebook for Anna Magdalena Bach; attributed to Christian Petzold.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Minuet in G major, BWV Anh. 114',
    },
  },
  'canon-in-d': {
    tier: 3,
    categories: ['classical'],
    tags: ['sequence', 'major', 'descending', 'baroque'],
    difficulty: 3,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 89,
    publicDomain: {
      status: 'verified',
      basis: 'Pachelbel died in 1706; the canon is a late-17th-century work.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Canon and Gigue in D major, P. 37',
    },
  },
  korobeiniki: {
    tier: 4,
    categories: ['folk-traditional', 'dance'],
    tags: ['folk', 'minor', 'rhythmic', 'recognizable'],
    difficulty: 4,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: true,
    popularity: 93,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional Russian folk song; the melody is documented in 19th-century collections.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'hot-cross-buns': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', 'nursery', 'three-note', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 88,
    publicDomain: {
      status: 'traditional',
      basis: 'English street cry documented from 1733; no known composer.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'baa-baa-black-sheep': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', 'nursery', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 82,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional nursery rhyme; sung to the 18th-century tune also used for Twinkle, Twinkle.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'itsy-bitsy-spider': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['steps-and-leaps', 'major', 'nursery', 'beginner'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 86,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional American nursery rhyme; in circulation by the early 20th century, before 1928.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'silent-night': {
    tier: 1,
    categories: ['christmas-holiday', 'hymns-spirituals', 'lullabies'],
    tags: ['slow', 'major', '3/4', 'dotted-rhythm', 'carol'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 99,
    publicDomain: {
      status: 'verified',
      basis: 'Gruber composed the melody in 1818; Mohr wrote the words in 1818.',
      jurisdiction: 'Public domain worldwide',
      source: 'Open Hymnal — Silent Night (Stille Nacht)',
    },
  },
  'joy-to-the-world': {
    tier: 1,
    categories: ['christmas-holiday', 'hymns-spirituals'],
    tags: ['scale', 'major', '2/4', 'carol'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 97,
    publicDomain: {
      status: 'verified',
      basis: 'Watts wrote the words in 1719; Mason arranged the tune in 1836, with an English printing by 1833.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Antioch (Joy to the World)',
    },
  },
  'deck-the-halls': {
    tier: 1,
    categories: ['christmas-holiday', 'folk-traditional'],
    tags: ['stepwise', 'major', '4/4', 'carol'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 94,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional Welsh melody Nos Galan; English words by Thomas Oliphant, 1862.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'away-in-a-manger': {
    tier: 0,
    categories: ['children', 'christmas-holiday', 'lullabies'],
    tags: ['stepwise', 'major', '3/4', 'carol', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 96,
    publicDomain: {
      status: 'verified',
      basis: 'William J. Kirkpatrick published the Cradle Song setting in 1895; the words were in print by 1885.',
      jurisdiction: 'Public domain worldwide',
      source: 'Hymnary.org — Away in a Manger (Cradle Song)',
    },
  },
  'brahms-lullaby': {
    tier: 2,
    categories: ['classical', 'lullabies'],
    tags: ['lullaby', '3/4', 'stepwise', 'major', 'slow'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 95,
    publicDomain: {
      status: 'verified',
      basis: 'Brahms published Wiegenlied, Op. 49 No. 4 in 1868; he died in 1897.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Wiegenlied, Op. 49 No. 4',
    },
  },
  'all-through-the-night': {
    tier: 1,
    categories: ['folk-traditional', 'lullabies'],
    tags: ['lullaby', '4/4', 'stepwise', 'major', 'folk'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 85,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional Welsh air Ar Hyd y Nos; documented in the 18th century. English words by Harold Boulton, 1884.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'hush-little-baby': {
    tier: 0,
    categories: ['children', 'folk-traditional', 'lullabies'],
    tags: ['lullaby', '4/4', 'stepwise', 'major', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 80,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional American lullaby; in circulation by the 19th century.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'blue-danube': {
    tier: 2,
    categories: ['classical', 'dance'],
    tags: ['waltz', '3/4', 'arpeggio', 'major', 'dance'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 92,
    publicDomain: {
      status: 'verified',
      basis: 'Johann Strauss II composed The Blue Danube in 1867; he died in 1899.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — An der schönen blauen Donau, Op. 314',
    },
  },
  'gymnopedie-no-1': {
    tier: 3,
    categories: ['classical', 'lullabies'],
    tags: ['slow', '3/4', 'leaps', 'major', 'impressionist'],
    difficulty: 3,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 88,
    publicDomain: {
      status: 'verified',
      basis: 'Satie published the Gymnopédie in 1888; he died in 1925.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Trois Gymnopédies',
    },
  },
  traumerei: {
    tier: 4,
    categories: ['classical', 'lullabies'],
    tags: ['slow', '4/4', 'leaps', 'major', 'romantic'],
    difficulty: 4,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 90,
    publicDomain: {
      status: 'verified',
      basis: 'Schumann composed Kinderszenen in 1838; he died in 1856.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Kinderszenen, Op. 15',
    },
  },
  'happy-birthday': {
    tier: 1,
    categories: ['children', 'folk-traditional'],
    tags: ['major', '3/4', 'pickup', 'singalong'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 92,
    publicDomain: {
      status: 'verified',
      basis:
        'Published as "Good Morning to All" in 1893; the US copyright claim was ruled invalid in 2016. Hill sisters died 1916 and 1946.',
      jurisdiction: 'Public domain in the US; verify other jurisdictions.',
    },
  },
  'au-clair-de-la-lune': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', '4/4', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 70,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional French folk song, attested in the 18th century.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'jingle-bells': {
    tier: 1,
    categories: ['christmas-holiday', 'folk-traditional'],
    tags: ['major', '4/4', 'repeated-notes', 'singalong'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 88,
    publicDomain: {
      status: 'verified',
      basis: 'Pierpont published the song in 1857 and died in 1893.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Jingle Bells',
    },
  },
  'yankee-doodle': {
    tier: 0,
    categories: ['children', 'folk-traditional'],
    tags: ['stepwise', 'major', '2/4', 'beginner'],
    difficulty: 1,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 68,
    publicDomain: {
      status: 'traditional',
      basis: 'Traditional American tune, printed before 1780.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'bridal-chorus': {
    tier: 1,
    categories: ['classical', 'opera'],
    tags: ['major', '4/4', 'slow', 'recognizable'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 82,
    publicDomain: {
      status: 'verified',
      basis: 'Wagner completed Lohengrin in 1848 and died in 1883.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Lohengrin, WWV 75',
    },
  },
  greensleeves: {
    tier: 2,
    categories: ['classical', 'folk-traditional'],
    tags: ['minor', '6/8', 'compound', 'descending'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: true,
    requiresWiderRange: false,
    featured: false,
    popularity: 84,
    publicDomain: {
      status: 'traditional',
      basis: 'English broadside ballad registered in 1580.',
      jurisdiction: 'Public domain worldwide',
    },
  },
  'morning-mood': {
    tier: 2,
    categories: ['classical'],
    tags: ['major', '6/8', 'compound', 'stepwise'],
    difficulty: 2,
    oneOctaveFriendly: true,
    requiresCompoundMeter: true,
    requiresWiderRange: false,
    featured: false,
    popularity: 76,
    publicDomain: {
      status: 'verified',
      basis: 'Grieg composed Peer Gynt in 1875 and died in 1907.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Peer Gynt, Op. 23',
    },
  },
  habanera: {
    tier: 3,
    categories: ['classical', 'opera'],
    tags: ['minor', '2/4', 'chromatic', 'dotted-rhythm'],
    difficulty: 4,
    oneOctaveFriendly: true,
    requiresCompoundMeter: false,
    requiresWiderRange: false,
    featured: false,
    popularity: 80,
    publicDomain: {
      status: 'verified',
      basis: 'Bizet composed Carmen in 1875 and died in 1875.',
      jurisdiction: 'Public domain worldwide',
      source: 'IMSLP — Carmen',
    },
  },
};

export const COLLECTIONS: readonly Collection[] = [
  {
    id: 'first-contacts',
    title: 'First Contacts',
    description: 'Ten nursery-simple tunes for the very first session.',
    riffIds: [
      'twinkle-twinkle',
      'mary-had-a-little-lamb',
      'london-bridge',
      'row-row-row',
      'old-macdonald',
      'hot-cross-buns',
      'baa-baa-black-sheep',
      'itsy-bitsy-spider',
      'au-clair-de-la-lune',
      'yankee-doodle',
    ],
  },
  {
    id: 'first-christmas',
    title: 'First Christmas',
    description: 'Five carols for a first Christmas session.',
    riffIds: ['silent-night', 'joy-to-the-world', 'deck-the-halls', 'away-in-a-manger', 'jingle-bells'],
  },
  {
    id: 'classical-cornerstones',
    title: 'Classical Cornerstones',
    description: 'Twelve classical motifs most people recognise after two notes.',
    riffIds: [
      'ode-to-joy-opening',
      'beethoven-5-opening',
      'fur-elise-opening',
      'minuet-in-g',
      'canon-in-d',
      'blue-danube',
      'gymnopedie-no-1',
      'traumerei',
      'bridal-chorus',
      'greensleeves',
      'morning-mood',
      'habanera',
    ],
  },
  {
    id: 'lullabies-late-nights',
    title: 'Lullabies for Late Nights',
    description: 'Five slow melodies for the end of the day.',
    riffIds: ['brahms-lullaby', 'all-through-the-night', 'hush-little-baby', 'silent-night', 'away-in-a-manger'],
  },
  {
    id: 'hymns-and-folk',
    title: 'Hymns & Folk',
    description: 'A slow hymn, a Russian folk tune, and two traditional singalongs.',
    riffIds: ['amazing-grace', 'korobeiniki', 'old-macdonald', 'london-bridge'],
  },
  {
    id: 'ninety-second-wins',
    title: '90-Second Wins',
    description: 'Short, punchy riffs for a quick confidence boost.',
    riffIds: [
      'twinkle-twinkle',
      'mary-had-a-little-lamb',
      'frere-jacques',
      'beethoven-5-opening',
      'korobeiniki',
      'happy-birthday',
      'au-clair-de-la-lune',
      'jingle-bells',
    ],
  },
];

export function getCollection(id: string): Collection | undefined {
  return getEffectiveCollections().find((collection) => collection.id === id);
}

export function collectionsForRiff(id: string): Collection[] {
  return getEffectiveCollections().filter((collection) => collection.riffIds.includes(id));
}

/* ---------- Local catalogue overlay ---------- */

export interface CatalogueOverlay {
  entries: Record<string, PoolEntry>;
  collections: Collection[];
}

const CATALOGUE_STORAGE_KEY = 'earriff.catalogue.v1';

function readStoredOverlay(): CatalogueOverlay | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(CATALOGUE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogueOverlay>;
    if (!parsed || typeof parsed !== 'object' || !parsed.entries || !Array.isArray(parsed.collections)) {
      return null;
    }
    return { entries: parsed.entries, collections: parsed.collections };
  } catch {
    return null;
  }
}

let catalogueOverlay: CatalogueOverlay | null = readStoredOverlay();

export function getCatalogueOverlay(): CatalogueOverlay | null {
  return catalogueOverlay;
}

export function setCatalogueOverlay(overlay: CatalogueOverlay | null): void {
  catalogueOverlay = overlay;
  try {
    if (typeof window === 'undefined') return;
    if (overlay) window.localStorage.setItem(CATALOGUE_STORAGE_KEY, JSON.stringify(overlay));
    else window.localStorage.removeItem(CATALOGUE_STORAGE_KEY);
  } catch {
    // Private mode or a full quota should not break browsing.
  }
}

export function clearCatalogueOverlay(): void {
  setCatalogueOverlay(null);
}

export function getEffectivePoolEntries(): Record<string, PoolEntry> {
  return catalogueOverlay ? { ...POOL_ENTRIES, ...catalogueOverlay.entries } : POOL_ENTRIES;
}

export function getEffectiveCollections(): readonly Collection[] {
  if (!catalogueOverlay || catalogueOverlay.collections.length === 0) return COLLECTIONS;
  const merged = new Map(COLLECTIONS.map((collection) => [collection.id, collection]));
  for (const collection of catalogueOverlay.collections) merged.set(collection.id, collection);
  return [...merged.values()];
}

export function getPoolEntry(id: string): PoolEntry | undefined {
  return catalogueOverlay?.entries[id] ?? POOL_ENTRIES[id];
}


export function tierLabel(tier: PoolTier): string {
  return `Tier ${tier} · ${TIER_LABELS[tier]}`;
}

export function categoryLabels(entry: PoolEntry | undefined): string[] {
  return entry ? entry.categories.map((category) => CATEGORY_LABELS[category]) : [];
}

/** Return a browseable label without pretending a user riff has a tier. */
export function poolLabel(riff: Riff): string {
  const entry = getPoolEntry(riff.id);
  return entry ? tierLabel(entry.tier) : 'Local riff';
}
