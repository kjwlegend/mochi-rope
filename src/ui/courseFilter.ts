import type { DifficultyTag } from '../maps/OfficialCourses';

export type CourseTier = DifficultyTag | 'all' | 'new';
export type CourseEntry = {
  id: string;
  code: string;
  name: string;
  biome: string;
  difficulty: DifficultyTag;
  tierLabel: string;
  recent: boolean;
};

function normalize(value: string): string {
  return value.normalize('NFKC').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** A numeric query searches stage numbers, never arbitrary numbers in names.
 * An exact match wins over stages whose numbers start the same way. */
export function findCourses<T extends CourseEntry>(entries: T[], tier: CourseTier, query: string): T[] {
  const terms = normalize(query).trim().replace(/^#/, '').split(/\s+/).filter(Boolean);
  const result = entries.filter(entry => {
    if (tier === 'new' ? !entry.recent : tier !== 'all' && entry.difficulty !== tier) return false;
    if (!terms.length) return true;
    const text = normalize(`${entry.name} ${entry.biome} ${entry.tierLabel}`);
    return terms.every(term => {
      if (!/^\d+$/.test(term)) return text.includes(term);
      return entry.code.startsWith(term) || String(Number(entry.code)).startsWith(String(Number(term)));
    });
  });
  const number = terms.find(term => /^\d+$/.test(term));
  if (number) {
    const exact = result.findIndex(entry => Number(entry.code) === Number(number));
    if (exact > 0) result.unshift(result.splice(exact, 1)[0]);
  }
  return result;
}
