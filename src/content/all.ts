import type { Domain } from './types';
import { DOMAIN as local } from './domains/local';
import { DOMAIN as stroke } from './domains/stroke';
import { DOMAIN as bleed } from './domains/bleed';
import { DOMAIN as seizure } from './domains/seizure';
import { DOMAIN as demyel } from './domains/demyel';
import { DOMAIN as nm } from './domains/nm';
import { DOMAIN as infect } from './domains/infect';
import { DOMAIN as cog } from './domains/cog';
import { DOMAIN as critical } from './domains/critical';
import { DOMAIN as peds } from './domains/peds';

export const DOMAINS: Domain[] = [local, stroke, bleed, seizure, demyel, nm, infect, cog, critical, peds];
export const ALL_SOURCES = DOMAINS.flatMap((d) => d.sources);
export const ALL_NOT_CONFIRMED = DOMAINS.flatMap((d) => d.notConfirmed);
