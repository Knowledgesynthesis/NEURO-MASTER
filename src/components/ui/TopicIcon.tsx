import type { CSSProperties } from 'react';
import {
  Activity, Baby, BookOpenCheck, Brain, Bug, Droplets, FlaskConical, GitBranch, Hand, Heart, HeartPulse, Layers, Microscope,
  Pill, Shield, Skull, Sun, Thermometer, Wind, Wine, Zap, ScanSearch, Syringe, Flame, Dna, Timer, Gauge, Scissors, Stethoscope, Waves, type LucideIcon,
} from 'lucide-react';

/** Icon names topics may use. */
const ICONS: Record<string, LucideIcon> = {
  Activity, Baby, BookOpenCheck, Brain, Bug, Droplets, FlaskConical, GitBranch, Hand, Heart, HeartPulse, Layers, Microscope,
  Pill, Shield, Skull, Sun, Thermometer, Wind, Wine, Zap, ScanSearch, Syringe, Flame, Dna, Timer, Gauge, Scissors, Stethoscope, Waves,
};

export function TopicIcon({ name, className, style }: { name: string; className?: string; style?: CSSProperties }) {
  const I = ICONS[name] ?? BookOpenCheck;
  return <I className={className} style={style} aria-hidden />;
}
