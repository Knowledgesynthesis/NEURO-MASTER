import type { SelfTest } from './types';
import { TESTS as local } from './local';
import { TESTS as stroke } from './stroke';
import { TESTS as bleed } from './bleed';
import { TESTS as seizure } from './seizure';
import { TESTS as demyel } from './demyel';
import { TESTS as nm } from './nm';
import { TESTS as infect } from './infect';
import { TESTS as cog } from './cog';
import { TESTS as critical } from './critical';
import { TESTS as peds } from './peds';

export type { SelfTest };
/** Hand-worked numbers every formula must reproduce; run by scripts/check-content.ts before each build. */
export const SELF_TESTS: SelfTest[] = [...local, ...stroke, ...bleed, ...seizure, ...demyel, ...nm, ...infect, ...cog, ...critical, ...peds];
