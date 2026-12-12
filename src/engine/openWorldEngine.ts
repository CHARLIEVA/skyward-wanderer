import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { CameraMode, MagicSpellId, TimeOfDay } from '../types/world';
import {
  ENCOUNTERS,
  MUSHROOM_PADS,
  STRANGE_PORTAL_ENTRY,
  STRANGE_PORTAL_EXIT,
  UPDRAFTS,
  WATER_Y,
  WINGED_LIGHTS,
  WORLD_RADIUS,
  getBiomeAt,
  getTerrainHeight,
} from './terrain';
import { createSoftShadowTexture, createStrangeRuneTexture } from './artTextures';
import { SharedCelUniforms, createSharedCelUniforms } from './celMaterials';
import { WorldInteractableSpot } from './detailedDistricts';
import { SkyWandererCharacter } from './skyCharacter';
import { WorldLandmarkRefs, buildOpenWorld } from './landmarks';
import { sound } from './sound';
import { useWorldStore } from '../store/useWorldStore';

interface SparkParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface CallWave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface MeteorItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface FireworkRocket {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  fuse: number;
  colorHex: string;
}

interface FloatingWaterLantern {
  group: THREE.Group;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  phase: number;
}

export interface TouchIndicatorState {
  active: boolean;
  originX: number;
  originY: number;
  currX: number;
  currY: number;
}

const CAMERA_PRESETS: Record<
  CameraMode,
  { dist: number; glideDist: number; fov: number; lookY: number; pitchBias: number; label: string }
> = {
  follow: { dist: 8.6, glideDist: 10.8, fov: 48, lookY: 1.48, pitchBias: 0, label: '标准追随' },
  wide: { dist: 13.6, glideDist: 16.0, fov: 56, lookY: 1.75, pitchBias: 0.08, label: '远景广角' },
  close: { dist: 4.4, glideDist: 6.2, fov: 43, lookY: 1.45, pitchBias: -0.04, label: '近景越肩' },
};

const THEME_PALETTES: Record<
  TimeOfDay,
  {
    zenith: THREE.Color;
    mid: THREE.Color;
    horizon: THREE.Color;
    fog: THREE.Color;
    key: THREE.Color;
    shadow: THREE.Color;
    celRim: THREE.Color;
    celShadowTint: THREE.Color;
    keyInt: number;
    hemiSky: THREE.Color;
    hemiGnd: THREE.Color;
    hemiInt: number;
    waterShallow: THREE.Color;
    waterDeep: THREE.Color;
    grassTint: THREE.Color;
    sunDir: THREE.Vector3;
    sunColor: THREE.Color;
    bloom: number;
    nightFactor: number;
  }
> = {
  dawn: {
    zenith: new THREE.Color('#1a66cc'),
    mid: new THREE.Color('#5cb4f2'),
    horizon: new THREE.Color('#fff3d4'),
    fog: new THREE.Color('#c8e8f8'),
    key: new THREE.Color('#fff7e0'),
    shadow: new THREE.Color('#5484bd'),
    celRim: new THREE.Color('#fff4c8'),
    celShadowTint: new THREE.Color('#809ad6'),
    keyInt: 1.9,
    hemiSky: new THREE.Color('#c4e7ff'),
    hemiGnd: new THREE.Color('#d8c2b4'),
    hemiInt: 0.78,
    waterShallow: new THREE.Color('#4de6dc'),
    waterDeep: new THREE.Color('#186ba6'),
    grassTint: new THREE.Color('#ffffff'),
    sunDir: new THREE.Vector3(0.45, 0.42, -0.78).normalize(),
    sunColor: new THREE.Color('#fff7d6'),
    bloom: 0.22,
    nightFactor: 0,
  },
  sunset: {
    zenith: new THREE.Color('#342a6b'),
    mid: new THREE.Color('#d96e6c'),
    horizon: new THREE.Color('#ffd386'),
    fog: new THREE.Color('#efb18c'),
    key: new THREE.Color('#ffc27c'),
    shadow: new THREE.Color('#4f4378'),
    celRim: new THREE.Color('#ffc58a'),
    celShadowTint: new THREE.Color('#8c66ab'),
    keyInt: 1.85,
    hemiSky: new THREE.Color('#ffd0a6'),
    hemiGnd: new THREE.Color('#704a68'),
    hemiInt: 0.68,
    waterShallow: new THREE.Color('#f0a27a'),
    waterDeep: new THREE.Color('#4a4a82'),
    grassTint: new THREE.Color('#ffdcb8'),
    sunDir: new THREE.Vector3(-0.55, 0.22, -0.8).normalize(),
    sunColor: new THREE.Color('#ffd282'),
    bloom: 0.32,
    nightFactor: 0.45,
  },
  starlight: {
    zenith: new THREE.Color('#071024'),
    mid: new THREE.Color('#152b54'),
    horizon: new THREE.Color('#294b78'),
    fog: new THREE.Color('#152645'),
    key: new THREE.Color('#9ec5fe'),
    shadow: new THREE.Color('#1a2a4d'),
    celRim: new THREE.Color('#93c5fd'),
    celShadowTint: new THREE.Color('#48629e'),
    keyInt: 0.96,
    hemiSky: new THREE.Color('#28457a'),
    hemiGnd: new THREE.Color('#142038'),
    hemiInt: 0.54,
    waterShallow: new THREE.Color('#267691'),
    waterDeep: new THREE.Color('#0e2747'),
    grassTint: new THREE.Color('#80a4cc'),
    sunDir: new THREE.Vector3(-0.42, 0.52, -0.74).normalize(),
    sunColor: new THREE.Color('#e0f2fe'),
    bloom: 0.4,
    nightFactor: 1,
  },
};

const PLAYER_RADIUS = 0.42;
const PLAYER_HEIGHT = 1.72;

export class OpenWorldEngine {
  private container: HTMLElement;
  private onTouchIndicator: (t: TouchIndicatorState) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;

  private sharedCel: SharedCelUniforms;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  private character: SkyWandererCharacter;
  private charShadow: THREE.Mesh;
  private landmarks: WorldLandmarkRefs;

  // Player physics & special state
  private pos = new THREE.Vector3(0, getTerrainHeight(0, 8), 8);
  private vel = new THREE.Vector3(0, 0, 0);
  private facingYaw = Math.PI;
  private currentTurnRate = 0;
  private grounded = true;
  private gliding = false;
  private ridingBroom = false;
  private sitting = false;
  private wingEnergy = 3;
  private maxWingEnergy = 3;
  private stepTimer = 0;
  private portalCooldown = 0;

  // Explicit vertical flight hold controls (HUD buttons + keyboard)
  private ascendHeld = false;
  private descendHeld = false;

  // Magic & interactive effect timers
  private anemoFlightTimer = 0;
  private anemoVortexCenter = new THREE.Vector3();
  private anemoVortexMesh: THREE.Group;

  private patronusOrbitTimer = 0;
  private playerPatronusOrb: THREE.Group;

  private summonedPortalTimer = 0;
  private summonedPortalPos = new THREE.Vector3();
  private summonedPortalGroup: THREE.Group;
  private summonedGateTargetIdx = 0;

  private sodaBuffTimer = 0;
  private konbiniDoorOpen = 0;
  private konbiniChimeCooldown = 0;
  private npcWaveTimer = 0;
  private taxiBounceTimer = 0;
  private hydrantFountainTimer = 0;
  private armillaryBoostTimer = 0;
  private thorAnimTimer = 0;
  private guideBeaconTimer = 0;
  private guideBeaconMesh: THREE.Mesh;

  private nearestInteractable: WorldInteractableSpot | null = null;

  // Camera state
  private camYaw = 0;
  private camPitch = 0.22;
  private camZoomScale = 1.0;
  private recenterTargetYaw: number | null = null;
  private smoothCamPos = new THREE.Vector3(0, 7, 19);
  private smoothLookAt = new THREE.Vector3(0, 4.2, 4);

  // Input state
  private keys = new Set<string>();
  private pointerId: number | null = null;
  private pointerMode: 'none' | 'move' | 'orbit' = 'none';
  private pointerDownAt = 0;
  private pointerStart = { x: 0, y: 0 };
  private pointerCurr = { x: 0, y: 0 };
  private pointerMoved = false;
  private lastTapAt = 0;
  private holdGlideActive = false;

  // Dynamic FX pools
  private callWaves: CallWave[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particles: SparkParticle[] = [];
  private meteors: MeteorItem[] = [];
  private fireworks: FireworkRocket[] = [];
  private waterLanterns: FloatingWaterLantern[] = [];
  private meteorSpawnTimer = 0;
  private dummy = new THREE.Object3D();

  // Theme interpolation
  private curFog = THEME_PALETTES.dawn.fog.clone();
  private curKey = THEME_PALETTES.dawn.key.clone();
  private curHemiSky = THEME_PALETTES.dawn.hemiSky.clone();
  private curHemiGnd = THEME_PALETTES.dawn.hemiGnd.clone();
  private curNight = 0;

  private elapsed = 0;
  private disposed = false;
  private rafId = 0;
  private lastTs = performance.now();
  private cleanupEvents: () => void = () => {};

  constructor(container: HTMLElement, onTouchIndicator: (t: TouchIndicatorState) => void) {
    this.container = container;
    this.onTouchIndicator = onTouchIndicator;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.sharedCel = createSharedCelUniforms();

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.curFog.getHex(), 0.0046);
    // 关键三渲二准则：不使用 PBR RoomEnvironment 金属反射贴图，保持纯正动漫赛璐璐平涂+描边色感！
    this.scene.environment = null;

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.28, 300);
    this.camera.position.copy(this.smoothCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // 支持留影相机一键导出高清 PNG 明信片！
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.keyLight = new THREE.DirectionalLight(this.curKey, 1.9);
    this.keyLight.position.set(42, 54, 34);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 150;
    const sc = 48;
    this.keyLight.shadow.camera.left = -sc;
    this.keyLight.shadow.camera.right = sc;
    this.keyLight.shadow.camera.top = sc;
    this.keyLight.shadow.camera.bottom = -sc;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.04;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.hemiLight = new THREE.HemisphereLight(this.curHemiSky, this.curHemiGnd, 0.78);
    this.scene.add(this.hemiLight);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.45, 1.1);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // 构建三渲二开放世界 + 全场景碰撞盒 + 13 处场景/功能/魔法互动点
    this.landmarks = buildOpenWorld(this.scene, this.sharedCel);

    // 构建原神风格三渲二旅行者角色
    this.character = new SkyWandererCharacter(this.sharedCel);
    this.character.root.position.copy(this.pos);
    this.character.root.rotation.y = this.facingYaw;
    this.scene.add(this.character.root);

    const shadowTex = createSoftShadowTexture();
    this.landmarks.disposables.push(shadowTex);
    this.charShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 1.35),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    this.charShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.charShadow);

    this.guideBeaconMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 2.4 }),
    );
    this.guideBeaconMesh.visible = false;
    this.scene.add(this.guideBeaconMesh);

    // 玩家主动施放的魔法特效模型：1. 环身银蓝守护神  2. 翠绿风神浮空法阵  3. 随地开启的奇异博士空间门
    this.playerPatronusOrb = new THREE.Group();
    this.playerPatronusOrb.visible = false;
    const patMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 2.6,
      transparent: true,
      opacity: 0.88,
    });
    const patCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), patMat);
    const patHalo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 24), patMat);
    patHalo.rotation.x = Math.PI / 2;
    this.playerPatronusOrb.add(patCore, patHalo);
    this.scene.add(this.playerPatronusOrb);

    this.anemoVortexMesh = new THREE.Group();
    this.anemoVortexMesh.visible = false;
    const anemoMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (let r = 0; r < 3; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6 + r * 0.9, 0.06, 8, 36, Math.PI * 1.55), anemoMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.15 + r * 1.1;
      ring.rotation.z = r * 1.8;
      this.anemoVortexMesh.add(ring);
    }
    this.scene.add(this.anemoVortexMesh);

    this.summonedPortalGroup = new THREE.Group();
    this.summonedPortalGroup.visible = false;
    const sRuneTex = createStrangeRuneTexture();
    const sRuneMat = new THREE.MeshBasicMaterial({
      map: sRuneTex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.summonedPortalGroup.add(new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), sRuneMat));
    const innerGate = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), sRuneMat);
    innerGate.position.z = 0.06;
    this.summonedPortalGroup.add(innerGate);
    this.scene.add(this.summonedPortalGroup);
    this.landmarks.disposables.push(patMat, anemoMat, sRuneTex, sRuneMat);

    // InstancedMesh 魔法星屑粒子池 (扩充至 220 颗支持烟花、喷泉、魔法爆发！)
    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    const pMat = new THREE.MeshStandardMaterial({
      roughness: 0.2,
      metalness: 0.1,
      emissive: '#ffffff',
      emissiveIntensity: 0.78,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, 220);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 220; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color('#fef08a'),
        size: 1,
        life: 0,
        maxLife: 0.8,
        gravity: 3.5,
      });
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, new THREE.Color('#fef08a'));
    }
    this.scene.add(this.particleMesh);
    this.landmarks.disposables.push(pGeo, pMat);

    this.syncSavedVisuals();
    this.bindEvents();

    // 自动化实测与调试挂钩
    (window as unknown as { __SKYWARD_DEBUG__?: unknown }).__SKYWARD_DEBUG__ = {
      getState: () => {
        const s = useWorldStore.getState();
        return {
          view: s.view,
          timeOfDay: s.timeOfDay,
          cameraMode: s.cameraMode,
          playableCharacter: s.playableCharacter,
          charLoaded: this.character.isLoaded(),
          npcLoaded: Boolean(this.landmarks.npcIsLoaded?.()),
          pos: { x: Number(this.pos.x.toFixed(2)), y: Number(this.pos.y.toFixed(2)), z: Number(this.pos.z.toFixed(2)) },
          camPos: {
            x: Number(this.camera.position.x.toFixed(2)),
            y: Number(this.camera.position.y.toFixed(2)),
            z: Number(this.camera.position.z.toFixed(2)),
          },
          grounded: this.grounded,
          gliding: this.gliding,
          ridingBroom: this.ridingBroom,
          sitting: this.sitting,
          anemoFlightTimer: Number(this.anemoFlightTimer.toFixed(1)),
          sodaBuffTimer: Number(this.sodaBuffTimer.toFixed(1)),
          wingEnergy: this.wingEnergy,
          biome: s.currentBiomeName,
          activeInteraction: s.activeInteraction,
          discoveredEncounters: s.discoveredEncounters,
          collectedLights: s.collectedLights,
          colliderCount: this.landmarks.collision.colliders.length,
        };
      },
      teleportTo: (x: number, z: number, yaw = Math.PI) => this.teleportNear(x, z, yaw),
      setCamYawPitch: (yaw: number, pitch = 0.22, zoom = 1.0) => {
        this.camYaw = yaw;
        this.camPitch = pitch;
        this.camZoomScale = zoom;
        this.recenterTargetYaw = null;
      },
      snapCamera: () => {
        for (let i = 0; i < 12; i++) this.updateCamera(0.16);
      },
      triggerHonk: () => this.emitCallWave(),
      triggerFlap: () => this.jumpOrFlap(),
      castSpell: (id: MagicSpellId) => this.castMagicSpell(id),
      interact: () => this.triggerContextInteraction(),
      setAscendHeld: (v: boolean) => this.setAscendHeld(v),
      setDescendHeld: (v: boolean) => this.setDescendHeld(v),
      getStore: () => useWorldStore.getState(),
    };

    this.lastTs = performance.now();
    this.animate();
  }

  private syncSavedVisuals() {
    const s = useWorldStore.getState();
    this.maxWingEnergy = 3 + s.collectedLights.length;
    this.wingEnergy = this.maxWingEnergy;
    this.character.setWingedLightCount(s.collectedLights.length);

    for (const id of s.collectedLights) {
      const m = this.landmarks.wingedLightMeshes.get(id);
      if (m) m.visible = false;
    }
    if (s.discoveredEncounters.includes('hogwarts_grove')) {
      this.landmarks.patronusGroup.visible = true;
    }
    if (s.discoveredEncounters.includes('mona_lisa_lake')) {
      this.landmarks.monaCanvasMat.map = this.landmarks.monaWinkTex;
      this.landmarks.monaCanvasMat.emissiveMap = this.landmarks.monaWinkTex;
      this.landmarks.monaCanvasMat.needsUpdate = true;
    }
    if (s.discoveredEncounters.includes('marvel_mjolnir')) {
      this.landmarks.starkSkyBeam.visible = true;
    }
    if (s.discoveredEncounters.includes('summit_infinity')) {
      this.landmarks.summitBeams.forEach((b) => (b.visible = true));
    }
  }

  /** 空间奇异门瞬移（自动对齐防穿模地面或桥面！） */
  public teleportNear(x: number, z: number, camYawTarget?: number) {
    this.sitting = false;
    this.anemoFlightTimer = 0;
    this.anemoVortexMesh.visible = false;
    const baseH = Math.max(WATER_Y + 0.12, getTerrainHeight(x, z));
    const safeY = this.landmarks.collision.getSupportFloorY(x, z, baseH + 1.5, PLAYER_RADIUS, baseH);
    this.pos.set(x, safeY + 0.18, z);
    this.vel.set(0, 0, 0);
    // 确保不会传送进任何实体内部
    this.landmarks.collision.resolvePlayer(this.pos, this.vel, PLAYER_RADIUS, PLAYER_HEIGHT, baseH);
    this.grounded = true;
    this.gliding = false;
    if (camYawTarget !== undefined) {
      this.camYaw = camYawTarget;
      this.facingYaw = camYawTarget + Math.PI;
    }
    this.spawnParticles(this.pos.x, this.pos.y + 1.1, this.pos.z, 22, '#fb923c', 4.5, 0.75, 1.2);
    sound.playSpiritEcho(0.02);
  }

  /** 镜头一键回正到角色正后方 */
  public recenterCamera() {
    this.recenterTargetYaw = this.facingYaw + Math.PI;
    this.camPitch = 0.22;
    this.camZoomScale = 1.0;
    sound.playStep(false);
  }

  /** 镜头远近缩放（支持按钮与鼠标滚轮） */
  public adjustZoom(delta: number) {
    this.camZoomScale = Math.max(0.58, Math.min(1.55, this.camZoomScale + delta));
  }

  /** 显式上升按钮按住/松开 */
  public setAscendHeld(held: boolean) {
    if (held && !this.ascendHeld) {
      if (this.sitting) {
        this.sitting = false;
        this.pos.y += 0.25;
      }
      this.jumpOrFlap();
    }
    this.ascendHeld = held;
  }

  /** 显式下降/俯冲降落按钮按住/松开 */
  public setDescendHeld(held: boolean) {
    this.descendHeld = held;
    if (held && !this.grounded && !this.ridingBroom && this.anemoFlightTimer <= 0 && this.pos.y < getTerrainHeight(this.pos.x, this.pos.z) + 2.2) {
      // 低空按下下降键直接优雅收拢风之翼落地
      this.gliding = false;
    }
  }

  /** 主动施放三大跨次元魔法技能 (Keys 1 / 2 / 3 或 HUD 魔法栏) */
  public castMagicSpell(spell: MagicSpellId) {
    const store = useWorldStore.getState();
    if (this.sitting) this.sitting = false;

    if (spell === 'patronus') {
      // 技能 1：星辉护卫 · 呼神共鸣（唤醒附近奇遇 + 召唤环身银蓝守护神 + 指引未发现地标）
      this.emitCallWave();
      this.patronusOrbitTimer = 12.0;
      this.playerPatronusOrb.visible = true;
      this.spawnParticles(this.pos.x, this.pos.y + 1.2, this.pos.z, 20, '#38bdf8', 4.8, 0.85, 0.4);
    } else if (spell === 'anemo_vortex') {
      // 技能 2：风神涡流 · 苍天浮空术（脚下展开翠绿原神风场法阵 + 直冲云霄自由升降 14 秒！）
      sound.playMagicCast(1.15);
      this.anemoFlightTimer = 14.0;
      this.wingEnergy = this.maxWingEnergy;
      this.anemoVortexCenter.set(this.pos.x, this.pos.y + 0.05, this.pos.z);
      this.anemoVortexMesh.position.copy(this.anemoVortexCenter);
      this.anemoVortexMesh.visible = true;
      this.grounded = false;
      this.gliding = true;
      this.vel.y = Math.max(this.vel.y, 11.2);
      this.spawnParticles(this.pos.x, this.pos.y + 0.6, this.pos.z, 32, '#34d399', 5.8, 0.95, -0.4);
      store.pushPoemToast(
        '元素战技 · 风神浮空阵',
        '苍天风之翼已乘风起舞！',
        '14 秒风域托举生效：可按住右侧「▲ 上升 / ▼ 下降」自由升降飞越摩天楼与东方明珠！',
      );
    } else if (spell === 'strange_gate') {
      // 技能 3：奇异博士至尊火花传送门（面前开启双层旋转空间门，再次按下或穿门直达下一座城市奇观！）
      if (this.summonedPortalTimer > 0.5) {
        this.warpThroughSummonedPortal();
        return;
      }
      sound.playMagicCast(0.88);
      const fwdX = Math.sin(this.facingYaw);
      const fwdZ = Math.cos(this.facingYaw);
      const gx = this.pos.x + fwdX * 3.8;
      const gz = this.pos.z + fwdZ * 3.8;
      const gy = Math.max(this.pos.y, getTerrainHeight(gx, gz)) + 1.85;
      this.summonedPortalPos.set(gx, gy, gz);
      this.summonedPortalGroup.position.copy(this.summonedPortalPos);
      this.summonedPortalGroup.rotation.y = this.facingYaw;
      this.summonedPortalGroup.visible = true;
      this.summonedPortalTimer = 14.0;
      this.spawnParticles(gx, gy, gz, 28, '#fb923c', 5.2, 0.85, 0.5);

      const targetEnc = ENCOUNTERS[this.summonedGateTargetIdx % ENCOUNTERS.length];
      store.pushPoemToast(
        '空间魔法 · 至尊火花传送门',
        `前方空间门已锚定「${targetEnc.biomeLabel}」`,
        '直接走入面前旋转的金色火花门，或再次点击「火花门」技能即可瞬移穿门！',
      );
    }
  }

  private warpThroughSummonedPortal() {
    const targetEnc = ENCOUNTERS[this.summonedGateTargetIdx % ENCOUNTERS.length];
    this.summonedGateTargetIdx = (this.summonedGateTargetIdx + 1) % ENCOUNTERS.length;
    this.summonedPortalTimer = 0;
    this.summonedPortalGroup.visible = false;
    const offsetZ = targetEnc.z > 20 ? -6.8 : 6.8;
    this.teleportNear(targetEnc.x, targetEnc.z + offsetZ, targetEnc.z > 20 ? Math.PI : 0);
    useWorldStore
      .getState()
      .pushPoemToast('次元跃迁完成', `已穿越火花门抵达 · ${targetEnc.biomeLabel}`, targetEnc.hint);
  }

  /** 执行当前靠近的场景交互 / 功能交互 / 魔法机关 (Key E 或 HUD 互动按钮) */
  public triggerContextInteraction(): boolean {
    const store = useWorldStore.getState();

    // 若正在长椅/躺椅小憩，按互动键优雅起身
    if (this.sitting) {
      this.sitting = false;
      this.pos.y += 0.2;
      sound.playStep(false);
      return true;
    }

    const spot = this.nearestInteractable;
    if (!spot) {
      // 周围无专属互动机关时，触发星辉呼唤共鸣
      this.emitCallWave();
      return false;
    }

    switch (spot.id) {
      case 'konbini_shop': {
        this.konbiniDoorOpen = 1;
        sound.playKonbiniChime();
        this.wingEnergy = this.maxWingEnergy;
        this.spawnParticles(spot.x, spot.y + 1.3, spot.z, 26, '#fde047', 4.4, 0.85, 0.8);
        store.pushPoemToast(
          '功能交互 · 东京 24H 微光便利店',
          '「いらっしゃいませ！」购入热腾腾红豆饭团 🍙',
          '便利店暖光为你驱散疲惫，苍天风之翼能量已瞬间全部充满！',
        );
        break;
      }
      case 'vending_soda': {
        sound.playVendingDrop();
        this.sodaBuffTimer = 45.0;
        this.wingEnergy = this.maxWingEnergy;
        this.spawnParticles(spot.x, spot.y + 1.1, spot.z, 28, '#38bdf8', 4.8, 0.85, 1.2);
        store.pushPoemToast(
          '功能交互 · 东京街头自动贩卖机',
          '叮咚！冰镇「星光波子汽水」出罐 🥤',
          '获得 45 秒【疾风元气】增益：奔跑与滑翔速度提升 38%，风之翼能量急速回充！',
        );
        break;
      }
      case 'tokyo_bench':
      case 'bund_bench':
      case 'island_lounger': {
        if (spot.seatPos) {
          this.sitting = true;
          this.ridingBroom = false;
          this.gliding = false;
          this.vel.set(0, 0, 0);
          this.pos.copy(spot.seatPos);
          if (spot.seatYaw !== undefined) {
            this.facingYaw = spot.seatYaw;
          }
          sound.playSpiritEcho(0.05);
          store.pushPoemToast(
            '功能交互 · 街景小憩',
            spot.label,
            '可拖动屏幕环视四周或点击右上角「📷 留影」拍下明信片；滑动行走或按上升即可起身。',
          );
        }
        break;
      }
      case 'tokyo_npc_talk': {
        this.npcWaveTimer = 4.5;
        sound.playSpiritEcho(0.08);
        this.guideBeaconTimer = 6.0;
        this.spawnParticles(spot.x, spot.y + 1.6, spot.z, 18, '#38bdf8', 3.6, 0.8, 0.6);
        if (store.playableCharacter === 'lumine') {
          store.pushPoemToast(
            '场景交互 · 东京街角偶遇芙宁娜',
            '芙宁娜优雅挥手致意 👑',
            '「你也来这家 24H 便利店买甜点吗？点击右上角【角色】按钮也可以切换由我出战漫游哦！」',
          );
        } else {
          store.pushPoemToast(
            '场景交互 · 东京街角偶遇旅行者荧',
            '旅行者·荧微笑挥手致意 ✨',
            '「芙宁娜大人！便利店的暖心饭团和波子汽水超棒，一起去海岛与天空岛探险吧！」',
          );
        }
        break;
      }
      case 'nimbus_broom_toggle': {
        this.ridingBroom = !this.ridingBroom;
        store.unlockBroom();
        this.landmarks.hogwartsBroomProp.visible = !this.ridingBroom;
        sound.playWingCollect();
        this.spawnParticles(this.pos.x, this.pos.y + 0.9, this.pos.z, 28, '#facc15', 5.0, 0.85, 0.4);
        if (this.ridingBroom) {
          this.grounded = false;
          this.pos.y += 1.1;
          this.vel.y = 4.2;
          store.pushPoemToast(
            '魔法载具 · 光轮 2000 飞天扫帚',
            '已跨上光轮 2000 魔法扫帚 🧹',
            '全三维自由飞行开启！按住「▲ 上升 / ▼ 下降」(Space / Q) 可任意飞上高空，按 B 键可随时召唤/收起扫帚！',
          );
        } else {
          store.pushPoemToast('魔法载具', '已从光轮 2000 轻盈落地', '随时按 B 键或回到霍格沃茨可再次骑乘飞天扫帚。');
        }
        break;
      }
      case 'hogwarts_potion_brew': {
        sound.playMagicCast(1.25);
        this.activateEncounter('hogwarts_grove');
        this.spawnParticles(spot.x, spot.y + 0.4, spot.z, 34, '#34d399', 5.6, 1.0, -0.5);
        this.spawnParticles(spot.x, spot.y + 0.5, spot.z, 20, '#a855f7', 4.8, 0.95, -0.3);
        break;
      }
      case 'bund_fireworks': {
        sound.playMagicCast(1.05);
        this.activateEncounter('vangogh_starry');
        this.launchBundFireworksShow();
        break;
      }
      case 'sea_water_lanterns': {
        sound.playEncounterChord();
        this.activateEncounter('mona_lisa_lake');
        this.releaseWaterLanterns();
        break;
      }
      case 'nyc_taxi_horn': {
        sound.playTaxiHorn();
        this.taxiBounceTimer = 1.6;
        this.spawnParticles(spot.x, spot.y + 1.5, spot.z, 18, '#facc15', 4.2, 0.65, 1.8);
        store.pushPoemToast(
          '场景交互 · 纽约街头出租车',
          'BEEP-BEEP! 时代广场黄出租车闪灯回应 🚕',
          '经典纽约双闪大灯亮起！试试旁边的红色消防栓和雷神之锤陨石坑吧！',
        );
        break;
      }
      case 'nyc_fire_hydrant': {
        sound.playMushroomBoing();
        this.hydrantFountainTimer = 12.0;
        this.spawnParticles(spot.x, spot.y + 0.6, spot.z, 30, '#38bdf8', 6.5, 0.85, 2.2);
        store.pushPoemToast(
          '场景交互 · 纽约街头消防栓喷泉',
          '拧开阀门！清凉彩虹水柱冲天而起 💦',
          '12 秒内走入消防栓水柱即可被水流高高托举飞上纽约摩天楼屋顶木水塔！',
        );
        break;
      }
      case 'marvel_thunder_beam': {
        this.activateEncounter('marvel_mjolnir');
        this.landmarks.starkSkyBeam.visible = true;
        break;
      }
      case 'celestia_armillary_resonance': {
        this.armillaryBoostTimer = 10.0;
        this.activateEncounter('summit_infinity');
        break;
      }
    }
    return true;
  }

  /** 绽放上海外滩 × 梵高星夜 3D 烟花盛典 */
  private launchBundFireworksShow() {
    const colors = ['#f472b6', '#facc15', '#38bdf8', '#a78bfa', '#fb923c'];
    const baseY = getTerrainHeight(-38, -2);
    colors.forEach((hex, idx) => {
      const geo = new THREE.SphereGeometry(0.18, 8, 8);
      const mat = new THREE.MeshBasicMaterial({ color: hex });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(-39 + (idx - 2) * 2.1, baseY + 1.2, -3 + (idx % 2) * 1.8);
      this.scene.add(mesh);
      this.fireworks.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 3.2, 16 + idx * 1.6, (Math.random() - 0.5) * 3.2),
        life: 0,
        fuse: 0.72 + idx * 0.14,
        colorHex: hex,
      });
    });
  }

  /** 在东南亚翡翠浅海放飞 6 盏发光莲花许愿河灯 */
  private releaseWaterLanterns() {
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const angle = -Math.PI * 0.75 + (i / 5) * Math.PI * 0.85;
      g.position.set(-2 + Math.cos(angle) * 2.2, WATER_Y + 0.08, 35.2 + Math.sin(angle) * 1.4);

      const leafBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 0.06, 10),
        new THREE.MeshBasicMaterial({ color: '#10b981' }),
      );
      const lotus = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.2, 0),
        new THREE.MeshStandardMaterial({ color: '#fff1f2', emissive: '#fb7185', emissiveIntensity: 2.4 }),
      );
      lotus.position.y = 0.14;
      g.add(leafBase, lotus);
      this.scene.add(g);

      this.waterLanterns.push({
        group: g,
        vx: Math.cos(angle) * 0.65,
        vz: -0.45 - Math.random() * 0.35,
        life: 0,
        maxLife: 18.0,
        phase: i * 1.2,
      });
    }
  }

  /** 导出当前无 UI 高清渲染画面为 PNG 明信片 */
  public capturePhotoPng(): string {
    this.composer.render();
    const url = this.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `skyward-wanderer-${Date.now()}.png`;
    a.click();
    sound.playSpiritEcho(0.01);
    return url;
  }

  /** 自由切换光轮 2000 扫帚（解锁后在世界任意角落可一键召唤！） */
  public toggleBroomAnywhere() {
    const store = useWorldStore.getState();
    if (!store.unlockedBroom && !this.ridingBroom) {
      store.unlockBroom();
    }
    this.sitting = false;
    this.ridingBroom = !this.ridingBroom;
    this.landmarks.hogwartsBroomProp.visible = !this.ridingBroom;
    sound.playWingFlap(2);
    this.spawnParticles(this.pos.x, this.pos.y + 0.8, this.pos.z, 20, '#fde047', 4.4, 0.7, 0.5);
    if (this.ridingBroom && this.grounded) {
      this.grounded = false;
      this.pos.y += 0.85;
      this.vel.y = 3.5;
    }
  }

  /** 星辉光环呼唤 */
  public emitCallWave() {
    sound.playHonk();
    this.character.triggerHonkFlash();

    const waveGeo = new THREE.TorusGeometry(0.85, 0.045, 10, 48);
    waveGeo.rotateX(Math.PI / 2);
    const waveMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(waveGeo, waveMat);
    mesh.position.set(this.pos.x, this.pos.y + 1.05, this.pos.z);
    this.scene.add(mesh);
    this.callWaves.push({ mesh, life: 0, maxLife: 1.15 });

    this.spawnParticles(this.pos.x, this.pos.y + 1.0, this.pos.z, 14, '#fef08a', 4.2, 0.7, 0.5);

    for (const enc of ENCOUNTERS) {
      const d = Math.hypot(this.pos.x - enc.x, this.pos.z - enc.z);
      if (d < enc.triggerRadius + 4.5) {
        this.activateEncounter(enc.id);
      }
    }

    const npcD = Math.hypot(this.pos.x - this.landmarks.npcGroup.position.x, this.pos.z - this.landmarks.npcGroup.position.z);
    if (npcD < 11) {
      this.npcWaveTimer = 3.8;
      sound.playSpiritEcho(0.24);
      this.spawnParticles(
        this.landmarks.npcGroup.position.x,
        this.landmarks.npcGroup.position.y + 1.6,
        this.landmarks.npcGroup.position.z,
        14,
        '#38bdf8',
        3.2,
        0.7,
        0.8,
      );
    }

    this.guideBeaconTimer = 4.6;
  }

  /** 起跳 / 展开苍天风之翼振翅爬升 */
  public jumpOrFlap() {
    if (this.sitting) {
      this.sitting = false;
      this.pos.y += 0.22;
    }
    if (this.ridingBroom) {
      this.grounded = false;
      this.vel.y = Math.max(this.vel.y, 8.8);
      sound.playWingFlap(1);
      return;
    }
    if (this.grounded) {
      this.vel.y = 8.6;
      this.grounded = false;
      this.gliding = false;
      sound.playWingFlap(0);
      this.spawnParticles(this.pos.x, this.pos.y + 0.15, this.pos.z, 8, '#fef9c3', 2.6, 0.45, 2.5);
    } else if (this.wingEnergy >= 0.85 || this.anemoFlightTimer > 0) {
      if (this.anemoFlightTimer <= 0) {
        this.wingEnergy = Math.max(0, this.wingEnergy - 1);
      }
      this.vel.y = Math.max(this.vel.y * 0.35, 0) + 9.4;
      this.gliding = true;
      this.vel.x += Math.sin(this.facingYaw) * 2.2;
      this.vel.z += Math.cos(this.facingYaw) * 2.2;
      sound.playWingFlap(Math.round(this.maxWingEnergy - this.wingEnergy));
      this.spawnParticles(this.pos.x, this.pos.y + 0.8, this.pos.z, 12, '#38bdf8', 3.4, 0.6, 0.8);
    }
  }

  private activateEncounter(id: string) {
    const store = useWorldStore.getState();
    const isNew = store.discoverEncounter(id);

    if (id === 'hogwarts_grove') {
      this.landmarks.patronusGroup.visible = true;
      this.wingEnergy = this.maxWingEnergy;
      this.spawnParticles(34, getTerrainHeight(34, 5) + 2.8, 5, 28, '#38bdf8', 5.5, 1.0, 0.4);
    } else if (id === 'vangogh_starry') {
      const y = getTerrainHeight(-38, -2);
      this.spawnParticles(-38, y + 3.6, -2, 34, '#facc15', 6.0, 1.2, -0.4);
      this.spawnParticles(-38, y + 3.6, -2, 18, '#60a5fa', 5.2, 1.1, -0.2);
    } else if (id === 'mona_lisa_lake') {
      this.landmarks.monaCanvasMat.map = this.landmarks.monaWinkTex;
      this.landmarks.monaCanvasMat.emissiveMap = this.landmarks.monaWinkTex;
      this.landmarks.monaCanvasMat.needsUpdate = true;
      this.spawnParticles(-2, getTerrainHeight(-2, 40) + 3.2, 40, 26, '#fda4af', 4.5, 1.1, 0.5);
      for (let i = 0; i < 4; i++) this.spawnMeteor();
    } else if (id === 'marvel_mjolnir') {
      this.thorAnimTimer = 4.5;
      this.landmarks.starkSkyBeam.visible = true;
      this.wingEnergy = this.maxWingEnergy;
      const y = getTerrainHeight(-23, -29);
      this.spawnParticles(-23, y + 1.8, -29, 32, '#38bdf8', 6.8, 0.9, 1.2);
      sound.playSpiritEcho(0.12);
    } else if (id === 'summit_infinity') {
      this.landmarks.summitBeams.forEach((b) => (b.visible = true));
      this.wingEnergy = this.maxWingEnergy;
      if (isNew) {
        for (let i = 0; i < 5; i++) this.spawnMeteor();
      }
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    hex: string,
    speed: number,
    maxLife: number,
    gravity = 3.5,
  ) {
    let n = 0;
    const col = new THREE.Color(hex);
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.pos.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.85) * speed;
      p.vel.set(Math.cos(a) * sp, 1.0 + Math.random() * speed * 0.8, Math.sin(a) * sp);
      p.color.copy(col);
      p.size = 0.65 + Math.random() * 0.8;
      p.life = 0;
      p.maxLife = maxLife * (0.75 + Math.random() * 0.45);
      p.gravity = gravity;
      if (++n >= count) break;
    }
  }

  private spawnMeteor() {
    const geo = new THREE.CylinderGeometry(0.04, 0.16, 4.8, 6);
    geo.rotateZ(Math.PI * 0.35);
    const mat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(-45 + Math.random() * 90, 42 + Math.random() * 16, -55 + Math.random() * 80);
    this.scene.add(mesh);
    this.meteors.push({
      mesh,
      vel: new THREE.Vector3(24 + Math.random() * 10, -14 - Math.random() * 6, 8),
      life: 0,
      maxLife: 1.65,
    });
  }

  private bindEvents() {
    const el = this.renderer.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      const store = useWorldStore.getState();
      const k = e.key.toLowerCase();
      this.keys.add(k);

      if (e.repeat) return;
      if (k === 't') store.cycleTimeOfDay();
      else if (k === 'm') store.toggleMute();
      else if (k === 'x') store.togglePlayableCharacter();
      else if (k === 'v' && store.view !== 'TITLE') store.cycleCameraMode();
      else if (k === 'c' && store.view !== 'TITLE') this.recenterCamera();
      else if (k === 'p' && store.view !== 'TITLE') store.togglePhotoMode();
      else if (k === 'j' && store.view !== 'TITLE') store.toggleJournal();
      else if (store.view === 'EXPLORING') {
        if (k === 'e') this.triggerContextInteraction();
        else if (k === 'f' || k === '1') this.castMagicSpell('patronus');
        else if (k === '2') this.castMagicSpell('anemo_vortex');
        else if (k === '3') this.castMagicSpell('strange_gate');
        else if (k === 'b') this.toggleBroomAnywhere();
        else if (k === ' ') {
          e.preventDefault();
          this.setAscendHeld(true);
        } else if (k === 'q' || k === 'shift') {
          this.setDescendHeld(true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (k === ' ') this.setAscendHeld(false);
      else if (k === 'q' || k === 'shift') this.setDescendHeld(false);
    };

    const onWheel = (e: WheelEvent) => {
      if (useWorldStore.getState().view === 'TITLE') return;
      this.adjustZoom(e.deltaY > 0 ? 0.09 : -0.09);
    };

    const onPointerDown = (e: PointerEvent) => {
      const view = useWorldStore.getState().view;
      if (view !== 'EXPLORING' && view !== 'PHOTO') return;
      if (this.pointerId !== null) return;

      this.pointerId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      const now = performance.now();
      this.pointerDownAt = now;
      this.pointerStart = { x: e.clientX, y: e.clientY };
      this.pointerCurr = { x: e.clientX, y: e.clientY };
      this.pointerMoved = false;

      const rect = el.getBoundingClientRect();
      const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
      // 留影相机模式、鼠标右键、或上半屏 30% 天空区拖动均为 360° 环视镜头
      if (view === 'PHOTO' || e.button === 2 || relY < 0.3) {
        this.pointerMode = 'orbit';
        return;
      }

      this.pointerMode = 'move';

      if (now - this.lastTapAt < 320) {
        this.jumpOrFlap();
        this.holdGlideActive = true;
        this.lastTapAt = 0;
      }

      this.onTouchIndicator({
        active: true,
        originX: e.clientX,
        originY: e.clientY,
        currX: e.clientX,
        currY: e.clientY,
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.pointerCurr.x;
      const dy = e.clientY - this.pointerCurr.y;
      this.pointerCurr = { x: e.clientX, y: e.clientY };

      const totalMove = Math.hypot(e.clientX - this.pointerStart.x, e.clientY - this.pointerStart.y);
      if (totalMove > 11) this.pointerMoved = true;

      if (this.pointerMode === 'orbit') {
        this.recenterTargetYaw = null;
        this.camYaw -= dx * 0.0065;
        this.camPitch = Math.max(-0.08, Math.min(0.84, this.camPitch + dy * 0.0045));
      } else if (this.pointerMode === 'move') {
        this.onTouchIndicator({
          active: true,
          originX: this.pointerStart.x,
          originY: this.pointerStart.y,
          currX: e.clientX,
          currY: e.clientY,
        });
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== this.pointerId) return;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);

      const dur = performance.now() - this.pointerDownAt;
      const wasMoveMode = this.pointerMode === 'move';
      const wasTap = wasMoveMode && !this.pointerMoved && dur < 240;

      this.pointerId = null;
      this.pointerMode = 'none';
      this.holdGlideActive = false;
      this.onTouchIndicator({ active: false, originX: 0, originY: 0, currX: 0, currY: 0 });

      if (wasTap) {
        const now = performance.now();
        this.emitCallWave();
        this.lastTapAt = now;
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onResize = () => {
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('resize', onResize);

    this.cleanupEvents = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);
    };
  }

  private stepPlayer(dt: number) {
    const store = useWorldStore.getState();
    if (store.view !== 'EXPLORING') return;

    if (this.anemoFlightTimer > 0) {
      this.anemoFlightTimer = Math.max(0, this.anemoFlightTimer - dt);
      if (this.anemoFlightTimer <= 0) this.anemoVortexMesh.visible = false;
    }
    if (this.sodaBuffTimer > 0) {
      this.sodaBuffTimer = Math.max(0, this.sodaBuffTimer - dt);
      this.wingEnergy = Math.min(this.maxWingEnergy, this.wingEnergy + dt * 1.4);
    }

    // 1. 合成移动方向输入
    let inputX = 0;
    let inputZ = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) inputZ -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) inputZ += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) inputX -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) inputX += 1;

    if (this.pointerMode === 'move' && this.pointerMoved) {
      const dx = this.pointerCurr.x - this.pointerStart.x;
      const dy = this.pointerCurr.y - this.pointerStart.y;
      const maxR = 68;
      const len = Math.hypot(dx, dy);
      if (len > 10) {
        const mag = Math.min(1, (len - 8) / maxR);
        inputX += (dx / len) * mag;
        inputZ += (dy / len) * mag;
      }
    }

    const inLen = Math.hypot(inputX, inputZ);
    const mag = Math.min(1, inLen);

    // 坐姿状态下只要推动方向即自动优雅起身
    if (this.sitting) {
      if (inLen > 0.22) {
        this.sitting = false;
        this.pos.y += 0.2;
      } else {
        this.syncNearestInteractableAndHud();
        return;
      }
    }

    let moveWorldX = 0;
    let moveWorldZ = 0;
    this.currentTurnRate = 0;
    if (inLen > 0.05) {
      const nx = inputX / inLen;
      const nz = inputZ / inLen;
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      moveWorldX = nx * cosY + nz * sinY;
      moveWorldZ = -nx * sinY + nz * cosY;

      const targetFacing = Math.atan2(moveWorldX, moveWorldZ);
      let diff = targetFacing - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.currentTurnRate = diff * 6.5;
      this.facingYaw += diff * Math.min(1, dt * 11);

      if (this.pointerMode === 'move' && this.recenterTargetYaw === null) {
        this.camYaw -= nx * mag * dt * 0.72;
      }
    }

    // 2. 地面 / 苍天风之翼 / 光轮 2000 扫帚 / 汽水加速 Buff 速度解算
    const speedMult = this.sodaBuffTimer > 0 ? 1.38 : 1.0;
    const baseMax = this.ridingBroom ? 14.5 : this.gliding ? 11.8 : 8.6;
    const maxSpeed = baseMax * speedMult;
    const accel = this.grounded ? 14.5 : this.ridingBroom ? 9.5 : 6.8;
    this.vel.x += (moveWorldX * mag * maxSpeed - this.vel.x) * Math.min(1, dt * accel);
    this.vel.z += (moveWorldZ * mag * maxSpeed - this.vel.z) * Math.min(1, dt * accel);

    // 3. 垂直升降控制：支持「▲ 上升 / ▼ 下降」按钮长按、扫帚三维悬停、风神浮空领域与风柱！
    if (this.ridingBroom) {
      this.grounded = false;
      this.gliding = false;
      const targetVy = this.ascendHeld ? 9.6 : this.descendHeld ? -9.2 : 0;
      this.vel.y += (targetVy - this.vel.y) * Math.min(1, dt * 8.5);
      if (Math.random() < 0.45) {
        this.spawnParticles(this.pos.x, this.pos.y + 0.55, this.pos.z, 1, '#fde047', 1.4, 0.4, 0.3);
      }
    } else {
      if (!this.grounded && this.vel.y < 1.2 && (this.ascendHeld || this.holdGlideActive || this.gliding)) {
        this.gliding = true;
      }

      // 4 处常驻上升风场 + 纽约消防栓冲天水柱 + 主动风神浮空术！
      let inUpdraft = false;
      for (const u of UPDRAFTS) {
        const d = Math.hypot(this.pos.x - u.x, this.pos.z - u.z);
        const groundU = Math.max(WATER_Y, getTerrainHeight(u.x, u.z));
        if (d < u.radius && this.pos.y < groundU + u.height) {
          inUpdraft = true;
          this.grounded = false;
          this.gliding = true;
          this.vel.y = Math.min(11.8, this.vel.y + u.lift * dt);
          this.wingEnergy = Math.min(this.maxWingEnergy, this.wingEnergy + dt * 2.5);
        }
      }

      if (this.hydrantFountainTimer > 0) {
        const hd = Math.hypot(this.pos.x - this.landmarks.hydrantPos.x, this.pos.z - this.landmarks.hydrantPos.z);
        if (hd < 2.2 && this.pos.y < this.landmarks.hydrantPos.y + 15) {
          inUpdraft = true;
          this.grounded = false;
          this.gliding = true;
          this.vel.y = 13.8;
          this.wingEnergy = this.maxWingEnergy;
        }
      }

      if (this.anemoFlightTimer > 0) {
        this.gliding = true;
        if (this.ascendHeld) {
          this.grounded = false;
          this.vel.y += (9.8 - this.vel.y) * Math.min(1, dt * 8);
        } else if (this.descendHeld) {
          this.vel.y += (-8.6 - this.vel.y) * Math.min(1, dt * 8);
        } else if (!this.grounded) {
          // 风神浮空激活时松手自动温柔悬停缓飞！
          this.vel.y += (-0.45 - this.vel.y) * Math.min(1, dt * 6);
        }
      } else if (!this.grounded) {
        if (this.ascendHeld && this.wingEnergy > 0.12) {
          // 长按「▲ 上升」持续消耗少量风之翼能量丝滑爬升！
          this.wingEnergy = Math.max(0, this.wingEnergy - dt * 1.15);
          this.gliding = true;
          this.vel.y = Math.min(8.8, this.vel.y + 24 * dt);
        } else if (this.descendHeld) {
          // 长按「▼ 下降」快速俯冲精准降落到屋顶或栈桥！
          this.vel.y = Math.max(-11.5, this.vel.y - 26 * dt);
        } else {
          const gravity = this.gliding ? 5.4 : 19.5;
          this.vel.y -= gravity * dt;
          if (this.gliding && !inUpdraft && this.vel.y < -2.3) {
            this.vel.y = -2.3;
          }
        }
      }
    }

    // 4. 应用位移 + 全场景 3D 建筑/拱桥/屋顶/车辆防穿模碰撞解算！
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    // 高空封顶保护
    if (this.pos.y > 48) {
      this.pos.y = 48;
      this.vel.y = Math.min(0, this.vel.y);
    }

    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > WORLD_RADIUS) {
      const s = WORLD_RADIUS / r;
      this.pos.x *= s;
      this.pos.z *= s;
    }

    const terrainY = getTerrainHeight(this.pos.x, this.pos.z);
    const baseFloorY = Math.max(WATER_Y - 0.08, terrainY);
    const colRes = this.landmarks.collision.resolvePlayer(
      this.pos,
      this.vel,
      PLAYER_RADIUS,
      PLAYER_HEIGHT,
      baseFloorY,
    );
    const floorY = colRes.floorY;

    if (this.pos.y <= floorY) {
      this.pos.y = floorY;
      if (this.vel.y < 0) this.vel.y = 0;
      if (!this.ridingBroom || this.descendHeld) {
        this.grounded = true;
        this.gliding = false;
        this.wingEnergy = Math.min(this.maxWingEnergy, this.wingEnergy + dt * 3.0);
      }
    } else if (this.pos.y > floorY + 0.22) {
      this.grounded = false;
    }

    // 脚步声与浅水涟漪（站在木栈桥/水上甲板上时 floorY > WATER_Y + 0.35，不会误播踩水声！）
    const hSpd = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && !this.ridingBroom && hSpd > 1.2) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = Math.max(0.22, 0.43 - hSpd * 0.02);
        const inWater = floorY < WATER_Y + 0.08;
        sound.playStep(inWater);
        if (inWater) {
          this.spawnParticles(this.pos.x, WATER_Y + 0.08, this.pos.z, 3, '#bae6fd', 1.6, 0.35, 3.5);
        }
      }
    }

    // 5. 魔法弹力巨菇弹射
    for (const m of MUSHROOM_PADS) {
      const md = Math.hypot(this.pos.x - m.x, this.pos.z - m.z);
      const my = getTerrainHeight(m.x, m.z) + m.height * 0.85;
      if (md < m.radius + 0.35 && Math.abs(this.pos.y - my) < 1.35 && this.vel.y <= 2) {
        this.vel.y = m.boostY;
        this.grounded = false;
        if (!this.ridingBroom) this.gliding = true;
        this.wingEnergy = this.maxWingEnergy;
        sound.playMushroomBoing();
        this.spawnParticles(m.x, my + 0.4, m.z, 16, m.color, 4.5, 0.7, 1.5);
        const vis = this.landmarks.mushroomMeshes.get(m.id);
        if (vis) vis.bounce = 1;
      }
    }

    // 6. 奇异博士常驻传送门 & 玩家随地召唤传送门穿门跃迁
    if (this.portalCooldown > 0) this.portalCooldown -= dt;
    const pDist = Math.hypot(this.pos.x - STRANGE_PORTAL_ENTRY.x, this.pos.z - STRANGE_PORTAL_ENTRY.z);
    if (pDist < 2.25 && Math.abs(this.pos.y - getTerrainHeight(0, -12)) < 4.5 && this.portalCooldown <= 0) {
      this.portalCooldown = 3.5;
      this.activateEncounter('strange_portal');
      this.pos.set(STRANGE_PORTAL_EXIT.x, STRANGE_PORTAL_EXIT.y, STRANGE_PORTAL_EXIT.z);
      this.vel.set(-3.5, 3.5, 6.2);
      this.grounded = false;
      if (!this.ridingBroom) this.gliding = true;
      this.wingEnergy = this.maxWingEnergy;
      this.spawnParticles(this.pos.x, this.pos.y, this.pos.z, 26, '#fb923c', 5.5, 0.9, 0.6);
      sound.playWingCollect();
    }

    if (this.summonedPortalTimer > 0) {
      this.summonedPortalTimer -= dt;
      if (this.summonedPortalTimer <= 0) {
        this.summonedPortalGroup.visible = false;
      } else {
        const sd = Math.hypot(
          this.pos.x - this.summonedPortalPos.x,
          this.pos.y + 1.0 - this.summonedPortalPos.y,
          this.pos.z - this.summonedPortalPos.z,
        );
        if (sd < 1.85 && this.portalCooldown <= 0) {
          this.portalCooldown = 2.0;
          this.warpThroughSummonedPortal();
        }
      }
    }

    // 7. 自动拾取 7 枚失落光翼
    for (const wl of WINGED_LIGHTS) {
      if (store.collectedLights.includes(wl.id)) continue;
      const wy = getTerrainHeight(wl.x, wl.z) + (wl.yOffset ?? 1.1);
      const d = Math.hypot(this.pos.x - wl.x, this.pos.y + 0.85 - wy, this.pos.z - wl.z);
      if (d < 2.25) {
        if (store.collectWingedLight(wl.id)) {
          const mesh = this.landmarks.wingedLightMeshes.get(wl.id);
          if (mesh) mesh.visible = false;
          this.maxWingEnergy = 3 + useWorldStore.getState().collectedLights.length;
          this.wingEnergy = this.maxWingEnergy;
          this.character.setWingedLightCount(useWorldStore.getState().collectedLights.length);
          this.spawnParticles(wl.x, wy, wl.z, 26, '#fef08a', 5.2, 0.95, 0.5);
        }
      }
    }

    this.syncNearestInteractableAndHud();
  }

  private syncNearestInteractableAndHud() {
    const store = useWorldStore.getState();

    // 动态同步伙伴 NPC 互动文案（操作荧时偶遇芙宁娜，操作芙宁娜时偶遇荧，绝不撞脸！）
    for (const spot of this.landmarks.interactables) {
      if (spot.id === 'tokyo_npc_talk') {
        if (store.playableCharacter === 'lumine') {
          spot.label = '与水神「芙宁娜」招呼问路';
          spot.icon = '👑';
        } else {
          spot.label = '与旅行者「荧」招呼问路';
          spot.icon = '✨';
        }
      }
    }

    // 检索最近的可交互场景/功能/魔法道具
    let bestSpot: WorldInteractableSpot | null = null;
    let bestDist = Infinity;
    for (const spot of this.landmarks.interactables) {
      const d = Math.hypot(this.pos.x - spot.x, this.pos.z - spot.z);
      const dy = Math.abs(this.pos.y - spot.y);
      if (d <= spot.radius && dy < 3.4 && d < bestDist) {
        bestDist = d;
        bestSpot = spot;
      }
    }
    this.nearestInteractable = bestSpot;

    let nearPrompt: string | null = null;
    for (const enc of ENCOUNTERS) {
      const d = Math.hypot(this.pos.x - enc.x, this.pos.z - enc.z);
      if (d < enc.triggerRadius) {
        if (!enc.requiresCall && !store.discoveredEncounters.includes(enc.id)) {
          this.activateEncounter(enc.id);
        } else if (enc.requiresCall && !bestSpot) {
          nearPrompt = store.discoveredEncounters.includes(enc.id)
            ? `点击魔法「1 星辉」或按 F · 再次共鸣「${enc.name.split(' · ')[0]}」`
            : `点击魔法「1 星辉」或按 F · 唤醒奇遇「${enc.name.split(' · ')[0]}」`;
        }
      }
    }

    if (this.sitting) {
      nearPrompt = '小憩观景中 · 滑动行走或按「▲ 上升 / E」起身';
    } else if (bestSpot) {
      nearPrompt = `靠近可互动：点击右下「${bestSpot.icon} ${bestSpot.label}」或按 E 键`;
    }

    const biome = getBiomeAt(this.pos.x, this.pos.z);
    store.syncHudState({
      wingEnergy: this.wingEnergy,
      maxWingEnergy: this.maxWingEnergy,
      isGliding: this.gliding,
      ridingBroom: this.ridingBroom,
      sitting: this.sitting,
      anemoFlightLeft: this.anemoFlightTimer,
      sodaBuffLeft: this.sodaBuffTimer,
      biome: biome.name,
      nearPrompt,
      activeInteraction: this.sitting
        ? { id: 'stand_up', label: '结束小憩起身', icon: '🚶', category: 'functional' }
        : bestSpot
          ? { id: bestSpot.id, label: bestSpot.label, icon: bestSpot.icon, category: bestSpot.category }
          : null,
      radar: {
        x: this.pos.x,
        y: this.pos.y,
        z: this.pos.z,
        facingYaw: this.facingYaw,
        camYaw: this.camYaw,
      },
    });
  }

  private updateAtmosphere(dt: number) {
    const mode = useWorldStore.getState().timeOfDay;
    const p = THEME_PALETTES[mode];
    const k = Math.min(1, dt * 2.4);

    this.curFog.lerp(p.fog, k);
    this.curKey.lerp(p.key, k);
    this.curHemiSky.lerp(p.hemiSky, k);
    this.curHemiGnd.lerp(p.hemiGnd, k);
    this.curNight += (p.nightFactor - this.curNight) * k;

    // 同步全局三渲二冷暖赛璐璐阴影染色与逆光金边！
    this.sharedCel.uRimColor.value.lerp(p.celRim, k);
    this.sharedCel.uShadowTint.value.lerp(p.celShadowTint, k);
    this.sharedCel.uOutlineFogColor.value.copy(this.curFog);

    (this.scene.fog as THREE.FogExp2).color.copy(this.curFog);
    this.keyLight.color.copy(this.curKey);
    this.keyLight.intensity += (p.keyInt - this.keyLight.intensity) * k;
    this.hemiLight.color.copy(this.curHemiSky);
    this.hemiLight.groundColor.copy(this.curHemiGnd);
    this.hemiLight.intensity += (p.hemiInt - this.hemiLight.intensity) * k;
    this.bloomPass.strength += (p.bloom - this.bloomPass.strength) * k;

    const su = this.landmarks.skyUniforms;
    su.uZenith.value.lerp(p.zenith, k);
    su.uMid.value.lerp(p.mid, k);
    su.uHorizon.value.lerp(p.horizon, k);
    su.uSunDir.value.lerp(p.sunDir, k).normalize();
    su.uSunColor.value.lerp(p.sunColor, k);
    su.uTime.value = this.elapsed;
    su.uStarAlpha.value = this.curNight;

    const tu = this.landmarks.terrainUniforms;
    tu.uSunDir.value.copy(su.uSunDir.value);
    tu.uSunColor.value.copy(this.curKey);
    tu.uShadowColor.value.lerp(p.shadow, k);
    tu.uFogColor.value.copy(this.curFog);
    tu.uTime.value = this.elapsed;

    const wu = this.landmarks.waterUniforms;
    wu.uTime.value = this.elapsed;
    wu.uShallow.value.lerp(p.waterShallow, k);
    wu.uDeep.value.lerp(p.waterDeep, k);
    wu.uSkyReflect.value.copy(su.uMid.value);
    wu.uFogColor.value.copy(this.curFog);
    wu.uSunDir.value.copy(su.uSunDir.value);

    const gu = this.landmarks.grassUniforms;
    gu.uTime.value = this.elapsed;
    gu.uFogColor.value.copy(this.curFog);
    gu.uTint.value.lerp(p.grassTint, k);

    const mtCol =
      mode === 'sunset' ? new THREE.Color('#b47596') : mode === 'starlight' ? new THREE.Color('#1a2b4f') : new THREE.Color('#7da8db');
    this.landmarks.distantMountainsMat.color.lerp(mtCol, k);
    const rayOpacity = mode === 'starlight' ? 0.035 : mode === 'sunset' ? 0.11 : 0.085;
    for (const r of this.landmarks.godRays) {
      (r.material as THREE.MeshBasicMaterial).opacity = rayOpacity;
      (r.material as THREE.MeshBasicMaterial).color.copy(p.sunColor);
    }

    for (const pl of this.landmarks.pointLights) {
      pl.intensity = 1.15 + this.curNight * 1.85;
    }
  }

  private updateWorldAnimations(dt: number) {
    const t = this.elapsed;
    const store = useWorldStore.getState();

    // 1. 东京 24H 便利店感应自动滑门 + 屋顶空调风扇旋转 + 街角少女挥手
    if (this.konbiniChimeCooldown > 0) this.konbiniChimeCooldown -= dt;
    const distToKonbiniDoor = Math.hypot(
      this.pos.x - this.landmarks.konbiniWorldPos.x,
      this.pos.z - this.landmarks.konbiniWorldPos.z,
    );
    const wantDoorOpen = distToKonbiniDoor < 4.2 ? 1 : 0;
    if (wantDoorOpen === 1 && this.konbiniDoorOpen < 0.15 && this.konbiniChimeCooldown <= 0 && store.view === 'EXPLORING') {
      this.konbiniChimeCooldown = 7.0;
      sound.playKonbiniChime();
    }
    this.konbiniDoorOpen += (wantDoorOpen - this.konbiniDoorOpen) * Math.min(1, dt * 6.5);
    this.landmarks.konbiniDoorL.position.x = this.landmarks.konbiniDoorBaseLX - this.konbiniDoorOpen * 0.84;
    this.landmarks.konbiniDoorR.position.x = this.landmarks.konbiniDoorBaseRX + this.konbiniDoorOpen * 0.84;

    for (const fan of this.landmarks.acFanMeshes) {
      fan.rotation.z = t * 9.5;
    }

    this.landmarks.npcGroup.position.y = getTerrainHeight(6.5, -1.5);
    if (this.npcWaveTimer > 0) this.npcWaveTimer -= dt;
    this.landmarks.npcUpdate?.(t, this.npcWaveTimer > 0, store.playableCharacter);

    // 2. 纽约出租车喇叭弹跳双闪 & 消防栓持续喷泉粒子
    if (this.taxiBounceTimer > 0) {
      this.taxiBounceTimer -= dt;
      this.landmarks.nycTaxiGroup.position.y = 0.22 + Math.abs(Math.sin(t * 18)) * 0.18;
      this.landmarks.nycTaxiHeadlights.emissiveIntensity = Math.floor(t * 14) % 2 === 0 ? 3.5 : 0.7;
    } else {
      this.landmarks.nycTaxiGroup.position.y = 0.22;
      this.landmarks.nycTaxiHeadlights.emissiveIntensity = 1.6;
    }

    if (this.hydrantFountainTimer > 0) {
      this.hydrantFountainTimer -= dt;
      this.spawnParticles(
        this.landmarks.hydrantPos.x,
        this.landmarks.hydrantPos.y,
        this.landmarks.hydrantPos.z,
        2,
        '#7dd3fc',
        4.6,
        0.75,
        1.8,
      );
    }

    // 3. 东南亚双浮筒螃蟹船海浪轻摇 & 海面许愿河灯漂流
    this.landmarks.outriggerBoat.position.y = this.landmarks.outriggerBaseY + Math.sin(t * 2.1) * 0.07;
    this.landmarks.outriggerBoat.rotation.z = Math.sin(t * 1.7) * 0.05;

    for (let i = this.waterLanterns.length - 1; i >= 0; i--) {
      const wl = this.waterLanterns[i];
      wl.life += dt;
      wl.group.position.x += wl.vx * dt;
      wl.group.position.z += wl.vz * dt;
      wl.group.position.y = WATER_Y + 0.08 + Math.sin(t * 2.6 + wl.phase) * 0.04;
      wl.group.rotation.y += dt * 0.8;
      if (wl.life >= wl.maxLife) {
        this.scene.remove(wl.group);
        this.waterLanterns.splice(i, 1);
      }
    }

    // 4. 上海外滩 3D 升空烟花爆炸！
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.life += dt;
      fw.mesh.position.addScaledVector(fw.vel, dt);
      fw.vel.y -= 4.5 * dt;
      if (fw.life >= fw.fuse) {
        this.spawnParticles(fw.mesh.position.x, fw.mesh.position.y, fw.mesh.position.z, 26, fw.colorHex, 7.2, 1.15, 2.2);
        sound.playSpiritEcho(0.01);
        this.scene.remove(fw.mesh);
        fw.mesh.geometry.dispose();
        (fw.mesh.material as THREE.Material).dispose();
        this.fireworks.splice(i, 1);
      }
    }

    // 5. 奇异博士法阵门、随地召唤门、风神浮空法阵、环身守护神、天空岛三环浑天仪
    this.landmarks.portalRuneA.rotation.z = t * 1.25;
    this.landmarks.portalRuneB.rotation.z = -t * 1.95;

    if (this.summonedPortalGroup.visible) {
      this.summonedPortalGroup.children[0].rotation.z = t * 1.8;
      this.summonedPortalGroup.children[1].rotation.z = -t * 2.4;
    }

    if (this.anemoVortexMesh.visible) {
      this.anemoVortexMesh.rotation.y = t * 4.2;
    }

    if (this.patronusOrbitTimer > 0) {
      this.patronusOrbitTimer -= dt;
      if (this.patronusOrbitTimer <= 0) {
        this.playerPatronusOrb.visible = false;
      } else {
        const oa = t * 3.4;
        this.playerPatronusOrb.position.set(
          this.pos.x + Math.cos(oa) * 1.45,
          this.pos.y + 1.15 + Math.sin(t * 4.5) * 0.22,
          this.pos.z + Math.sin(oa) * 1.45,
        );
        this.playerPatronusOrb.rotation.y = -oa;
      }
    }

    if (this.armillaryBoostTimer > 0) this.armillaryBoostTimer -= dt;
    const armSpeed = this.armillaryBoostTimer > 0 ? 3.8 : 0.75;
    this.landmarks.armillaryRings.forEach((ring, idx) => {
      ring.rotation.x = t * armSpeed * (idx % 2 === 0 ? 1 : -0.8) + idx;
      ring.rotation.y = t * armSpeed * 0.9 + idx * 1.1;
    });

    this.landmarks.astrolabeRings.forEach((r, idx) => {
      r.rotation.x = t * 1.1 + idx;
      r.rotation.y = t * 0.8 + idx * 0.7;
    });

    // 6. 苍天风晶蝶高空巡航、霍格沃茨蜡烛/金色飞贼、梵高星涡、雷神之锤与美队盾牌
    const ma = t * 0.22;
    this.landmarks.mantaGroup.position.set(Math.cos(ma) * 30, 21.5 + Math.sin(t * 0.8) * 1.8, 12 + Math.sin(ma) * 28);
    this.landmarks.mantaGroup.rotation.y = -ma;
    const flap = Math.sin(t * 2.8) * 0.34;
    this.landmarks.mantaLeftWing.rotation.z = -flap;
    this.landmarks.mantaRightWing.rotation.z = flap;

    for (const c of this.landmarks.hogwartsCandles) {
      c.mesh.position.y = c.baseY + Math.sin(t * 2.1 + c.phase) * 0.22;
    }
    this.landmarks.snitchGroup.position.set(
      Math.sin(t * 2.2) * 3.1,
      2.9 + Math.sin(t * 3.8) * 0.65,
      1.6 + Math.sin(t * 4.4) * 1.4,
    );
    this.landmarks.snitchGroup.rotation.y = t * 3.5;
    const sf = Math.sin(t * 32) * 0.75;
    this.landmarks.snitchWings[0].rotation.z = sf;
    this.landmarks.snitchWings[1].rotation.z = -sf;
    if (this.landmarks.patronusGroup.visible) {
      this.landmarks.patronusGroup.rotation.y = t * 1.4;
      this.landmarks.patronusGroup.position.y = 3.0 + Math.sin(t * 2.4) * 0.25;
    }
    if (this.landmarks.hogwartsBroomProp.visible) {
      this.landmarks.hogwartsBroomProp.position.y = 1.63 + Math.sin(t * 2.8) * 0.14;
    }

    this.landmarks.vanGoghVortex.rotation.z = t * 0.9;

    if (this.thorAnimTimer > 0) {
      this.thorAnimTimer -= dt;
      this.landmarks.thorLightning.visible = this.thorAnimTimer > 2.8 && Math.floor(t * 20) % 2 === 0;
      this.landmarks.mjolnirGroup.position.y = this.landmarks.mjolnirBaseY + 2.1 + Math.sin(t * 5) * 0.18;
      this.landmarks.mjolnirGroup.rotation.y = t * 4.5;
      this.landmarks.mjolnirGroup.rotation.z = 0;
      this.landmarks.capShieldMesh.rotation.y += dt * 7.5;
    } else {
      this.landmarks.thorLightning.visible = false;
      const lifted = store.discoveredEncounters.includes('marvel_mjolnir');
      const targetY = lifted ? this.landmarks.mjolnirBaseY + 1.35 + Math.sin(t * 2.6) * 0.15 : this.landmarks.mjolnirBaseY;
      this.landmarks.mjolnirGroup.position.y += (targetY - this.landmarks.mjolnirGroup.position.y) * Math.min(1, dt * 4);
      if (lifted) this.landmarks.mjolnirGroup.rotation.y += dt * 1.2;
    }

    // 7. 散落光翼、弹力菇、风带、体积云、花瓣光尘、孔明灯、流星与粒子池
    for (const [, g] of this.landmarks.wingedLightMeshes) {
      if (g.visible) g.rotation.y = t * 1.6;
    }
    for (const [, m] of this.landmarks.mushroomMeshes) {
      if (m.bounce > 0.01) {
        m.bounce *= Math.exp(-10 * dt);
        m.group.scale.set(1 + m.bounce * 0.24, 1 - m.bounce * 0.2, 1 + m.bounce * 0.24);
      } else {
        m.group.scale.set(1, 1, 1);
      }
    }
    for (const u of this.landmarks.updraftRibbons) {
      u.rotation.y = t * 1.5;
    }
    for (const cl of this.landmarks.cumulusClouds) {
      cl.mesh.position.x = cl.baseX + Math.sin(t * cl.speed + cl.phase) * 7.5;
    }
    for (let i = 0; i < this.landmarks.ambientMoteSeeds.length; i++) {
      const m = this.landmarks.ambientMoteSeeds[i];
      const wx = m.x + Math.sin(t * 0.55 + m.phase) * 2.6;
      const wz = m.z + Math.cos(t * 0.48 + m.phase) * 2.6;
      const wy = Math.max(WATER_Y + 0.8, getTerrainHeight(wx, wz)) + ((m.y + t * m.speed * 0.55) % 9.5);
      this.dummy.position.set(wx, wy, wz);
      this.dummy.rotation.set(t * 1.8 + m.phase, t * 1.4, m.phase);
      this.dummy.scale.setScalar(0.8 + Math.sin(t * 3 + m.phase) * 0.25);
      this.dummy.updateMatrix();
      this.landmarks.ambientMotes.setMatrixAt(i, this.dummy.matrix);
    }
    this.landmarks.ambientMotes.instanceMatrix.needsUpdate = true;

    if (store.discoveredEncounters.includes('summit_infinity')) {
      for (let i = 0; i < this.landmarks.skyLanternSeeds.length; i++) {
        const s = this.landmarks.skyLanternSeeds[i];
        const y = ((s.y + t * s.speed) % 34) + 3;
        this.dummy.position.set(s.x + Math.sin(t * 0.6 + s.phase) * 1.5, y, s.z + Math.cos(t * 0.5 + s.phase) * 1.5);
        this.dummy.rotation.set(0, t * 0.4 + s.phase, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.landmarks.skyLanterns.setMatrixAt(i, this.dummy.matrix);
      }
      this.landmarks.skyLanterns.instanceMatrix.needsUpdate = true;
    }

    for (let i = this.callWaves.length - 1; i >= 0; i--) {
      const w = this.callWaves[i];
      w.life += dt;
      if (w.life >= w.maxLife) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        (w.mesh.material as THREE.Material).dispose();
        this.callWaves.splice(i, 1);
      } else {
        const ratio = w.life / w.maxLife;
        w.mesh.scale.setScalar(1 + ratio * 16);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - ratio) * 0.82;
      }
    }

    if (this.guideBeaconTimer > 0) {
      this.guideBeaconTimer -= dt;
      const nextEnc = ENCOUNTERS.find((e) => !store.discoveredEncounters.includes(e.id));
      if (nextEnc && this.guideBeaconTimer > 0) {
        const dx = nextEnc.x - this.pos.x;
        const dz = nextEnc.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 4) {
          const distShow = Math.min(4.2, d - 1.5);
          const bx = this.pos.x + (dx / d) * distShow;
          const by = this.pos.y + 2.45 + Math.sin(t * 5) * 0.16;
          const bz = this.pos.z + (dz / d) * distShow;
          // 绝不在相机镜头正前方 3.5m 内贴脸遮挡画面！
          const camDist = Math.hypot(bx - this.camera.position.x, by - this.camera.position.y, bz - this.camera.position.z);
          this.guideBeaconMesh.visible = camDist > 3.5;
          this.guideBeaconMesh.position.set(bx, by, bz);
          this.guideBeaconMesh.rotation.y = t * 3;
        } else {
          this.guideBeaconMesh.visible = false;
        }
      } else {
        this.guideBeaconMesh.visible = false;
      }
    }

    if (store.meteorShowerActive || store.timeOfDay === 'starlight') {
      this.meteorSpawnTimer -= dt;
      if (this.meteorSpawnTimer <= 0) {
        this.meteorSpawnTimer = store.meteorShowerActive ? 1.1 : 3.2;
        this.spawnMeteor();
      }
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.life += dt;
      m.mesh.position.addScaledVector(m.vel, dt);
      (m.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - m.life / m.maxLife);
      if (m.life >= m.maxLife) {
        this.scene.remove(m.mesh);
        m.mesh.geometry.dispose();
        (m.mesh.material as THREE.Material).dispose();
        this.meteors.splice(i, 1);
      }
    }

    let dirtyP = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirtyP = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
      } else {
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        this.dummy.position.copy(p.pos);
        this.dummy.scale.setScalar(Math.max(0.01, p.size * (1 - p.life / p.maxLife)));
      }
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirtyP) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateCamera(dt: number) {
    const store = useWorldStore.getState();
    const view = store.view;
    const isPortrait = this.camera.aspect < 0.85;

    // 处理镜头一键回正插值
    if (this.recenterTargetYaw !== null) {
      let diff = this.recenterTargetYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, dt * 9);
      if (Math.abs(diff) < 0.015) this.recenterTargetYaw = null;
    }

    if (view === 'TITLE') {
      // 封面特写微绕镜头：既能看清原神三渲二金发旅行者正面/侧颜质感，又能饱览后方东京便利店与奇异门！
      const sway = Math.sin(this.elapsed * 0.28) * 1.8;
      const desired = new THREE.Vector3(this.pos.x + sway + 1.2, this.pos.y + 2.35, this.pos.z + (isPortrait ? 7.6 : 6.4));
      const look = new THREE.Vector3(this.pos.x + 0.3, this.pos.y + 1.48, this.pos.z - 5.5);
      this.smoothCamPos.lerp(desired, Math.min(1, dt * 3));
      this.smoothLookAt.lerp(look, Math.min(1, dt * 3));
    } else {
      const preset = CAMERA_PRESETS[store.cameraMode];
      if (Math.abs(this.camera.fov - preset.fov) > 0.1) {
        this.camera.fov += (preset.fov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }

      const rawDist =
        (this.gliding || this.ridingBroom ? preset.glideDist : preset.dist) *
        (isPortrait ? 1.16 : 1) *
        this.camZoomScale;
      const pitch = Math.max(-0.08, Math.min(0.84, this.camPitch + preset.pitchBias));
      const horiz = Math.cos(pitch) * rawDist;

      const pivot = new THREE.Vector3(this.pos.x, this.pos.y + preset.lookY, this.pos.z);
      const desired = new THREE.Vector3(
        this.pos.x + Math.sin(this.camYaw) * horiz,
        this.pos.y + 1.45 + Math.sin(pitch) * rawDist,
        this.pos.z + Math.cos(this.camYaw) * horiz,
      );

      // 核心：相机弹簧臂防穿模射线检测（撞墙/撞楼自动平滑前推，永不穿入建筑内部！）
      const safeCam = this.landmarks.collision.resolveCameraPosition(
        pivot,
        desired,
        getTerrainHeight,
        WATER_Y,
        0.38,
        1.55,
      );

      this.smoothCamPos.lerp(safeCam, Math.min(1, dt * 9.5));
      this.smoothLookAt.lerp(pivot, Math.min(1, dt * 11));
    }

    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookAt);

    this.keyLight.position.set(this.pos.x + 34, this.pos.y + 48, this.pos.z + 28);
    this.keyLight.target.position.copy(this.pos);
    this.keyLight.target.updateMatrixWorld();
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.04, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    this.stepPlayer(dt);

    const store = useWorldStore.getState();
    this.character.setPlayableCharacter(store.playableCharacter);
    this.character.root.position.copy(this.pos);
    this.character.root.rotation.y = this.facingYaw;
    const hSpd = Math.hypot(this.vel.x, this.vel.z);
    this.character.update({
      dt,
      time: this.elapsed,
      horizSpeed: hSpd,
      turnRate: this.currentTurnRate,
      grounded: this.grounded,
      gliding: this.gliding,
      ridingBroom: this.ridingBroom,
      sitting: this.sitting,
      pose: store.view === 'PHOTO' ? store.photoPose : 'normal',
      energyRatio: this.wingEnergy / Math.max(1, this.maxWingEnergy),
      nightFactor: this.curNight,
    });

    const baseFloor = Math.max(WATER_Y + 0.02, getTerrainHeight(this.pos.x, this.pos.z) + 0.03);
    const supportY = this.landmarks.collision.getSupportFloorY(
      this.pos.x,
      this.pos.z,
      this.pos.y,
      PLAYER_RADIUS,
      baseFloor,
    );
    this.charShadow.position.set(this.pos.x, supportY + 0.03, this.pos.z);
    const heightAbove = Math.max(0, this.pos.y - supportY);
    const shScale = Math.max(0.32, 1 - heightAbove * 0.06);
    this.charShadow.scale.setScalar(shScale);

    this.updateAtmosphere(dt);
    this.updateWorldAnimations(dt);
    this.updateCamera(dt);
    this.composer.render();
  };

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.cleanupEvents();
    this.character.dispose();
    this.landmarks.disposables.forEach((d) => d.dispose());
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
