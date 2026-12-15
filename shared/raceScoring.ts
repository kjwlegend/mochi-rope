/** One race's result. Historical bests and the online leaderboard are stored separately. */
export type MedalTier = 'gold' | 'silver' | 'bronze' | 'none';
export type MasteryRank = 'S' | 'A' | 'B' | 'C';

export interface CourseMedals {
  gold: number;
  silver: number;
  bronze: number;
}

export function evaluateMedal(timeSec: number, medals: CourseMedals): MedalTier {
  // The leaderboard stores whole milliseconds. Compare that same precision
  // on the client so a 120 Hz clock just above 13.000000 does not lose gold.
  const time = Math.round(timeSec * 1000) / 1000;
  if (time <= medals.gold) return 'gold';
  if (time <= medals.silver) return 'silver';
  if (time <= medals.bronze) return 'bronze';
  return 'none';
}

export function evaluateMasteryRank(
  medal: MedalTier,
  stars: number,
  totalStars: number,
  falls: number
): MasteryRank {
  // Keep the existing server rules for official stages. A custom stage
  // without collectible stars cannot require a collection challenge.
  const allStars = totalStars === 0 || stars >= totalStars;
  if (medal === 'gold') return allStars || falls === 0 ? 'S' : 'A';
  if (medal === 'silver') {
    const enoughStars = totalStars === 0 || stars >= Math.max(1, totalStars - 1);
    return enoughStars || falls === 0 ? 'A' : 'B';
  }
  return medal === 'bronze' ? 'B' : 'C';
}
