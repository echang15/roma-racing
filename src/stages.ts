export type SceneryTheme = 'coast' | 'metro' | 'alpine';

export interface StageConfig {
  id: number;
  name: string;
  subtitle: string;
  theme: SceneryTheme;
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  fogColor: string;
  groundColor: string;
  groundAltColor: string;
  roadColor: string;
  rumbleA: string;
  rumbleB: string;
  ambientColor: string;
  ambientIntensity: number;
  sunIntensity: number;
  lengthSegments: number;
  segmentLength: number;
  checkpoints: number[];
  initialTime: number;
  checkpointBonus: number;
  trafficCount: number;
  curveScale: number;
  hillScale: number;
}

export const STAGES: StageConfig[] = [
  {
    id: 0,
    name: 'SUNSET COAST',
    subtitle: 'Ocean Highway · Palms',
    theme: 'coast',
    skyTop: '#1a0b3b',
    skyHorizon: '#ff6b4a',
    sunColor: '#ffd60a',
    fogColor: '#ff7854',
    groundColor: '#c2854c',
    groundAltColor: '#b0723b',
    roadColor: '#252630',
    rumbleA: '#e11d48',
    rumbleB: '#f8fafc',
    ambientColor: '#ffbfa3',
    ambientIntensity: 0.9,
    sunIntensity: 1.6,
    lengthSegments: 900,
    segmentLength: 6,
    checkpoints: [300, 600, 900],
    initialTime: 55,
    checkpointBonus: 28,
    trafficCount: 24,
    curveScale: 1.0,
    hillScale: 1.0,
  },
  {
    id: 1,
    name: 'NEON METRO',
    subtitle: 'Night City · Synth Lights',
    theme: 'metro',
    skyTop: '#050314',
    skyHorizon: '#4c1d95',
    sunColor: '#f43f5e',
    fogColor: '#1e1042',
    groundColor: '#111827',
    groundAltColor: '#0f172a',
    roadColor: '#181824',
    rumbleA: '#06b6d4',
    rumbleB: '#f43f5e',
    ambientColor: '#818cf8',
    ambientIntensity: 0.75,
    sunIntensity: 1.2,
    lengthSegments: 1050,
    segmentLength: 6,
    checkpoints: [350, 700, 1050],
    initialTime: 52,
    checkpointBonus: 26,
    trafficCount: 30,
    curveScale: 1.22,
    hillScale: 0.85,
  },
  {
    id: 2,
    name: 'ALPINE DUSK',
    subtitle: 'Mountain Curves · Twilight',
    theme: 'alpine',
    skyTop: '#0f172a',
    skyHorizon: '#38bdf8',
    sunColor: '#fde047',
    fogColor: '#3b6a94',
    groundColor: '#2d4a3e',
    groundAltColor: '#243d33',
    roadColor: '#272a36',
    rumbleA: '#f59e0b',
    rumbleB: '#f8fafc',
    ambientColor: '#bae6fd',
    ambientIntensity: 0.85,
    sunIntensity: 1.4,
    lengthSegments: 1150,
    segmentLength: 6,
    checkpoints: [380, 760, 1150],
    initialTime: 50,
    checkpointBonus: 25,
    trafficCount: 34,
    curveScale: 1.38,
    hillScale: 1.45,
  },
];
