import { INTERMEDIATE } from './intermediate';
import { ADVANCED } from './advanced';
import { INFERNO } from './inferno';
import { SIMPLE } from './expedition/simple';
import { EASY } from './expedition/easy';
import { MEDIUM } from './expedition/medium';
import { HARD } from './expedition/hard';
import { HELL } from './expedition/hell';

export const SKY_ROUTES = [...INTERMEDIATE, ...ADVANCED, ...INFERNO];

export const EXPEDITION_TIERS = [
  ['简单', SIMPLE], ['容易', EASY], ['中级', MEDIUM], ['高级', HARD], ['地狱', HELL],
] as const;
export const EXPEDITION_ROUTES = EXPEDITION_TIERS.flatMap(([, routes]) => routes);
