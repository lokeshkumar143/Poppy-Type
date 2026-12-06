export type AppSection =
  | 'intro'
  | 'type'
  | 'poster'
  | 'discover'
  | 'library';

const SECTION_HASHES: Record<AppSection, string> = {
  intro: '#intro',
  type: '#type',
  poster: '#poster',
  discover: '#discover',
  library: '#garden',
};

export function parseSectionFromHash(hash: string): AppSection | null {
  const clean = hash.trim().toLowerCase();
  if (clean === '#type') return 'type';
  if (clean === '#poster') return 'poster';
  if (clean === '#discover') return 'discover';
  if (clean === '#garden' || clean === '#library') return 'library';
  if (clean === '#intro') return 'intro';
  return null;
}

export function getHashForSection(section: AppSection): string {
  return SECTION_HASHES[section];
}

export function resolveInitialSection(hash: string, skipIntro: boolean): AppSection {
  const parsed = parseSectionFromHash(hash);
  if (parsed) return parsed;
  return skipIntro ? 'type' : 'intro';
}
