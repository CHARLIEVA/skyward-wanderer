export type WorldView = 'TITLE' | 'EXPLORING' | 'JOURNAL' | 'PHOTO';

export type TimeOfDay = 'dawn' | 'sunset' | 'starlight';

export type CameraMode = 'follow' | 'wide' | 'close';

export type MagicSpellId = 'patronus' | 'anemo_vortex' | 'strange_gate';

export type CharacterPose = 'normal' | 'wave' | 'cheer';

export type PlayableCharacterId = 'lumine' | 'furina';

export type BiomeId = 'meadow' | 'monoliths' | 'lake' | 'grove' | 'summit';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface EncounterDef {
  id: string;
  index: number;
  name: string;
  biome: BiomeId;
  biomeLabel: string;
  x: number;
  z: number;
  triggerRadius: number;
  requiresCall: boolean;
  poemTitle: string;
  poemLine: string;
  hint: string;
}

export interface WingedLightDef {
  id: string;
  label: string;
  x: number;
  z: number;
  yOffset?: number;
}

export interface MushroomPadDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  boostY: number;
  color: string;
}

export interface UpdraftDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  lift: number;
}

export type InteractionCategory = 'scene' | 'functional' | 'magic';

export interface ActiveInteractionHint {
  id: string;
  label: string;
  category: InteractionCategory;
  icon: string;
}

export interface RadarState {
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  camYaw: number;
}

export interface PoemToast {
  id: number;
  eyebrow: string;
  title: string;
  line: string;
}
