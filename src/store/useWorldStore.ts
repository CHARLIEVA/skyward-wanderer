import { create } from 'zustand';
import { ENCOUNTERS, WINGED_LIGHTS } from '../engine/terrain';
import { sound } from '../engine/sound';
import {
  ActiveInteractionHint,
  CameraMode,
  CharacterPose,
  PlayableCharacterId,
  PoemToast,
  RadarState,
  TimeOfDay,
  WorldView,
} from '../types/world';

const STORAGE_KEY = 'skyward_wanderer_v2_save';

interface SaveData {
  discoveredEncounters: string[];
  collectedLights: string[];
  unlockedBroom?: boolean;
}

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as SaveData;
      if (Array.isArray(p.discoveredEncounters) && Array.isArray(p.collectedLights)) {
        return p;
      }
    }
  } catch {
    // ignore
  }
  return { discoveredEncounters: [], collectedLights: [], unlockedBroom: false };
}

function writeSave(d: SaveData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
  } catch {
    // ignore
  }
}

let toastSeq = 1;

export interface HudSyncPayload {
  wingEnergy: number;
  maxWingEnergy: number;
  isGliding: boolean;
  ridingBroom: boolean;
  sitting: boolean;
  anemoFlightLeft: number;
  sodaBuffLeft: number;
  biome: string;
  nearPrompt: string | null;
  activeInteraction: ActiveInteractionHint | null;
  radar: RadarState;
}

export interface WorldStore {
  view: WorldView;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  photoPose: CharacterPose;
  playableCharacter: PlayableCharacterId;
  muted: boolean;

  discoveredEncounters: string[];
  collectedLights: string[];
  unlockedBroom: boolean;

  wingEnergy: number;
  maxWingEnergy: number;
  isGliding: boolean;
  ridingBroom: boolean;
  sitting: boolean;
  anemoFlightLeft: number;
  sodaBuffLeft: number;

  currentBiomeName: string;
  nearPrompt: string | null;
  activeInteraction: ActiveInteractionHint | null;
  radar: RadarState;
  poemToast: PoemToast | null;
  meteorShowerActive: boolean;

  startExploring: () => void;
  toggleJournal: () => void;
  togglePhotoMode: () => void;
  setPhotoPose: (pose: CharacterPose) => void;
  togglePlayableCharacter: () => PlayableCharacterId;
  cycleCameraMode: () => CameraMode;
  setCameraMode: (mode: CameraMode) => void;
  cycleTimeOfDay: () => void;
  setTimeOfDay: (t: TimeOfDay) => void;
  toggleMute: () => void;
  unlockBroom: () => void;
  syncHudState: (payload: HudSyncPayload) => void;
  discoverEncounter: (id: string) => boolean;
  collectWingedLight: (id: string) => boolean;
  pushPoemToast: (eyebrow: string, title: string, line: string) => void;
  clearPoemToast: () => void;
  resetProgress: () => void;
}

const initialSave = loadSave();

export const useWorldStore = create<WorldStore>((set, get) => ({
  view: 'TITLE',
  timeOfDay: 'dawn',
  cameraMode: 'follow',
  photoPose: 'normal',
  playableCharacter: 'lumine',
  muted: false,

  discoveredEncounters: initialSave.discoveredEncounters,
  collectedLights: initialSave.collectedLights,
  unlockedBroom: Boolean(initialSave.unlockedBroom),

  wingEnergy: 3 + initialSave.collectedLights.length,
  maxWingEnergy: 3 + initialSave.collectedLights.length,
  isGliding: false,
  ridingBroom: false,
  sitting: false,
  anemoFlightLeft: 0,
  sodaBuffLeft: 0,

  currentBiomeName: '风起草甸 · 东京街角',
  nearPrompt: null,
  activeInteraction: null,
  radar: { x: 0, y: 2.3, z: 8, facingYaw: Math.PI, camYaw: 0 },
  poemToast: null,
  meteorShowerActive: initialSave.discoveredEncounters.includes('mona_lisa_lake'),

  startExploring: () => {
    sound.playHonk();
    set({ view: 'EXPLORING' });
  },

  toggleJournal: () =>
    set((s) => ({
      view: s.view === 'JOURNAL' ? 'EXPLORING' : 'JOURNAL',
    })),

  togglePhotoMode: () =>
    set((s) => ({
      view: s.view === 'PHOTO' ? 'EXPLORING' : 'PHOTO',
      photoPose: s.view === 'PHOTO' ? 'normal' : 'wave',
    })),

  setPhotoPose: (pose) => set({ photoPose: pose }),

  togglePlayableCharacter: () => {
    const next: PlayableCharacterId = get().playableCharacter === 'lumine' ? 'furina' : 'lumine';
    sound.playWingCollect();
    set({
      playableCharacter: next,
      poemToast: {
        id: toastSeq++,
        eyebrow: '原神小队切换 · PARTY SWITCH',
        title: next === 'lumine' ? '出战角色 · 旅行者「荧 Lumine」' : '出战角色 · 水神「芙宁娜 Furina」',
        line:
          next === 'lumine'
            ? '异世跨越星海而来的金发旅行者，双尾星辉披帛与因提瓦特风车菊随风轻舞。'
            : '枫丹众水、众方、众民与众律法的宠儿！礼帽与燕尾礼服已就位。',
      },
    });
    return next;
  },

  cycleCameraMode: () => {
    const order: CameraMode[] = ['follow', 'wide', 'close'];
    const next = order[(order.indexOf(get().cameraMode) + 1) % order.length];
    sound.playSpiritEcho(0.01);
    set({ cameraMode: next });
    return next;
  },

  setCameraMode: (mode) => set({ cameraMode: mode }),

  cycleTimeOfDay: () => {
    const order: TimeOfDay[] = ['dawn', 'sunset', 'starlight'];
    const cur = get().timeOfDay;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    sound.playSpiritEcho(0.02);
    set({ timeOfDay: next });
  },

  setTimeOfDay: (t) => {
    sound.playSpiritEcho(0.02);
    set({ timeOfDay: t });
  },

  toggleMute: () => {
    const next = !get().muted;
    sound.setMuted(next);
    set({ muted: next });
  },

  unlockBroom: () => {
    const s = get();
    if (!s.unlockedBroom) {
      writeSave({
        discoveredEncounters: s.discoveredEncounters,
        collectedLights: s.collectedLights,
        unlockedBroom: true,
      });
      set({ unlockedBroom: true });
    }
  },

  syncHudState: (p) => {
    const eRounded = Math.round(p.wingEnergy * 10) / 10;
    const anemoR = Math.ceil(p.anemoFlightLeft);
    const sodaR = Math.ceil(p.sodaBuffLeft);
    const rx = Math.round(p.radar.x * 2) / 2;
    const ry = Math.round(p.radar.y * 2) / 2;
    const rz = Math.round(p.radar.z * 2) / 2;
    const rfy = Math.round(p.radar.facingYaw * 20) / 20;
    const rcy = Math.round(p.radar.camYaw * 20) / 20;

    set((s) => {
      const sameAct =
        s.activeInteraction?.id === p.activeInteraction?.id &&
        s.activeInteraction?.label === p.activeInteraction?.label;
      const sameRadar =
        s.radar.x === rx &&
        s.radar.y === ry &&
        s.radar.z === rz &&
        s.radar.facingYaw === rfy &&
        s.radar.camYaw === rcy;

      if (
        s.wingEnergy === eRounded &&
        s.maxWingEnergy === p.maxWingEnergy &&
        s.isGliding === p.isGliding &&
        s.ridingBroom === p.ridingBroom &&
        s.sitting === p.sitting &&
        s.anemoFlightLeft === anemoR &&
        s.sodaBuffLeft === sodaR &&
        s.currentBiomeName === p.biome &&
        s.nearPrompt === p.nearPrompt &&
        sameAct &&
        sameRadar
      ) {
        return s;
      }

      return {
        wingEnergy: eRounded,
        maxWingEnergy: p.maxWingEnergy,
        isGliding: p.isGliding,
        ridingBroom: p.ridingBroom,
        sitting: p.sitting,
        anemoFlightLeft: anemoR,
        sodaBuffLeft: sodaR,
        currentBiomeName: p.biome,
        nearPrompt: p.nearPrompt,
        activeInteraction: p.activeInteraction,
        radar: { x: rx, y: ry, z: rz, facingYaw: rfy, camYaw: rcy },
      };
    });
  },

  discoverEncounter: (id) => {
    const s = get();
    const enc = ENCOUNTERS.find((e) => e.id === id);
    if (!enc) return false;
    const isNew = !s.discoveredEncounters.includes(id);
    const nextList = isNew ? [...s.discoveredEncounters, id] : s.discoveredEncounters;
    if (isNew) {
      writeSave({
        discoveredEncounters: nextList,
        collectedLights: s.collectedLights,
        unlockedBroom: s.unlockedBroom,
      });
    }
    sound.playEncounterChord();
    set({
      discoveredEncounters: nextList,
      meteorShowerActive: s.meteorShowerActive || id === 'mona_lisa_lake',
      poemToast: {
        id: toastSeq++,
        eyebrow: `奇遇 ${nextList.length} / ${ENCOUNTERS.length} · ${enc.biomeLabel}`,
        title: enc.poemTitle,
        line: enc.poemLine,
      },
    });
    return isNew;
  },

  collectWingedLight: (id) => {
    const s = get();
    if (s.collectedLights.includes(id)) return false;
    const wl = WINGED_LIGHTS.find((w) => w.id === id);
    const nextLights = [...s.collectedLights, id];
    const nextMax = 3 + nextLights.length;
    writeSave({
      discoveredEncounters: s.discoveredEncounters,
      collectedLights: nextLights,
      unlockedBroom: s.unlockedBroom,
    });
    sound.playWingCollect();
    set({
      collectedLights: nextLights,
      maxWingEnergy: nextMax,
      wingEnergy: nextMax,
      poemToast: {
        id: toastSeq++,
        eyebrow: `失落光翼 ${nextLights.length} / ${WINGED_LIGHTS.length}`,
        title: wl ? `拾取 · ${wl.label}` : '风之翼星徽觉醒',
        line: `你的苍天风之翼亮起第 ${nextLights.length} 枚星徽，飞行能量上限提升至 ${nextMax}！`,
      },
    });
    return true;
  },

  pushPoemToast: (eyebrow, title, line) =>
    set({ poemToast: { id: toastSeq++, eyebrow, title, line } }),

  clearPoemToast: () => set({ poemToast: null }),

  resetProgress: () => {
    writeSave({ discoveredEncounters: [], collectedLights: [], unlockedBroom: false });
    set({
      discoveredEncounters: [],
      collectedLights: [],
      unlockedBroom: false,
      wingEnergy: 3,
      maxWingEnergy: 3,
      ridingBroom: false,
      sitting: false,
      meteorShowerActive: false,
      poemToast: null,
    });
  },
}));
