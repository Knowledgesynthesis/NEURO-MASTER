import type { ReactElement } from 'react';
import { TOOLS_LOCAL } from './Local';
import { TOOLS_STROKE } from './Stroke';
import { TOOLS_BLEED } from './Bleed';
import { TOOLS_SEIZURE } from './Seizure';
import { TOOLS_DEMYEL } from './Demyel';
import { TOOLS_NM } from './Nm';
import { TOOLS_INFECT } from './Infect';
import { TOOLS_COG } from './Cog';
import { TOOLS_CRITICAL } from './Critical';
import { TOOLS_PEDS } from './Peds';

/** Every interactive tool, by the key topics use. */
export const TOOLS: Record<string, () => ReactElement> = {
  ...TOOLS_LOCAL, ...TOOLS_STROKE, ...TOOLS_BLEED, ...TOOLS_SEIZURE, ...TOOLS_DEMYEL, ...TOOLS_NM, ...TOOLS_INFECT, ...TOOLS_COG, ...TOOLS_CRITICAL, ...TOOLS_PEDS,
};
