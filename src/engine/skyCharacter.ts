import * as THREE from 'three';
import { MMDLoader } from 'three/examples/jsm/loaders/MMDLoader.js';
import { CharacterPose, PlayableCharacterId } from '../types/world';
import { SharedCelUniforms, applyAnimeOutlines, createCelMaterial, getGenshinCelRamp } from './celMaterials';

export interface CharacterUpdateParams {
  dt: number;
  time: number;
  horizSpeed: number;
  turnRate?: number;
  grounded: boolean;
  gliding: boolean;
  ridingBroom: boolean;
  sitting: boolean;
  pose: CharacterPose;
  energyRatio: number;
  nightFactor: number;
}

const MMD_WORLD_SCALE = 0.088;

const MODEL_PATHS: Record<PlayableCharacterId, string> = {
  lumine: '/models/lumine/lumine.pmx',
  furina: '/models/furina/furina.pmx',
};

interface RiggedPmxInstance {
  wrapper: THREE.Group;
  mesh: THREE.SkinnedMesh;
  outlineMesh: THREE.SkinnedMesh;
  bones: Map<string, THREE.Bone>;
  restPos: Map<string, THREE.Vector3>;
  restQuat: Map<string, THREE.Quaternion>;
  leftRibbonChain: THREE.Bone[];
  rightRibbonChain: THREE.Bone[];
  hairBones: THREE.Bone[];
  frontSkirtRoots: THREE.Bone[];
  backSkirtRoots: THREE.Bone[];
  blinkMorphIdx: number;
  smileMorphIdx: number;
  happyMorphIdx: number;
  createdMaterials: THREE.Material[];
}

function createSafeMMDLoader(): MMDLoader {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) return url;
    return url.replace(/\\/g, '/');
  });
  return new MMDLoader(manager);
}

/**
 * 原神官方角色专用三渲二材质（彻底解决 HoYoverse 贴图 Alpha 通道存高光遮罩导致皮肤/身体透明与透视深度错乱的顽疾！）：
 * 1. 强制 `NormalBlending` + `transparent: false` + `depthWrite: true` + `depthTest: true`
 * 2. 在片元着色器中将贴图 Alpha 通道还原为「鎏金饰件高光遮罩」，并强制 `diffuseColor.a = 1.0` 保证肌肤、脸庞、秀发与服饰 100% 实体不透明！
 * 3. 对五官眼睫层启用负向 `polygonOffset`，彻底消除远近景眉眼闪烁与透视穿插。
 */
function createGenshinCharacterSlotMaterial(
  shared: SharedCelUniforms,
  srcMat: THREE.Material & {
    name?: string;
    map?: THREE.Texture | null;
    color?: THREE.Color;
    diffuse?: THREE.Color;
    side?: THREE.Side;
  },
  charId: PlayableCharacterId,
): { mainMat: THREE.Material; includeInOutline: boolean } {
  const name = srcMat.name || '';
  // 隐藏 MMD 球面贴图壳层 (髪+/髮+) 与重复裙摆壳层 (裙摆+/裙1+/裙2+)，彻底杜绝透明重影与错误 UV 高光块！
  const isDuplicateOverlay = /裙摆\+|裙1\+|裙2\+|髪\+|髮\+/.test(name);

  if (isDuplicateOverlay) {
    return {
      mainMat: new THREE.MeshBasicMaterial({ visible: false }),
      includeInOutline: false,
    };
  }

  const isBaseFace = /^(颜|顔)$/.test(name);
  const isMouthInner = /^(口|口舌|齿)$/.test(name);
  const isEyeSclera = /^白目$/.test(name);
  const isEyeIris = /^目$/.test(name);
  const isTopFaceDecal = /^(颜2|二重|睫|眉|星目)$/.test(name);
  const isFacePart = isBaseFace || isMouthInner || isEyeSclera || isEyeIris || isTopFaceDecal;
  const isSkin = /^肌$/.test(name) || isBaseFace;
  const isHair = /^(髪|髮|髮2)$/.test(name);
  const isElementGem = /元素|神之眼/.test(name);

  if (srcMat.map) {
    srcMat.map.colorSpace = THREE.SRGBColorSpace;
  }

  // 头部面皮、口腔内腔与身体闭合肌肤使用 FrontSide 杜绝口腔穿出后脑勺；单层布料（礼服燕尾、衣袖、帽檐、裙摆、发丝）使用 DoubleSide 保证 360° 无死角实体感！
  const useFrontSideOnly = isBaseFace || isMouthInner || isEyeSclera || /^肌$/.test(name);

  const baseColor = srcMat.diffuse
    ? srcMat.diffuse.clone()
    : srcMat.color
      ? srcMat.color.clone()
      : new THREE.Color('#ffffff');

  // 原神正统自发光提亮准则：绑定原贴图作为 emissiveMap，让亮色肌肤/白裙通透发光，同时让深色眼睫/瞳孔/礼服暗部保持浓郁深邃绝不发灰！
  const emissiveCol = isElementGem
    ? new THREE.Color(charId === 'lumine' ? '#34d399' : '#38bdf8')
    : isSkin || isFacePart
      ? new THREE.Color('#fff2ec')
      : new THREE.Color('#eef2ff');

  const polyFactor = isTopFaceDecal ? -2 : isEyeIris ? -1 : isMouthInner ? 3 : 0;
  const polyUnits = isTopFaceDecal ? -3 : isEyeIris ? -1 : isMouthInner ? 6 : 0;

  const mat = new THREE.MeshToonMaterial({
    color: baseColor,
    map: srcMat.map ?? null,
    gradientMap: getGenshinCelRamp(isSkin || isFacePart),
    emissive: emissiveCol,
    emissiveMap: isElementGem ? null : (srcMat.map ?? null),
    emissiveIntensity: isElementGem ? 1.55 : isSkin || isFacePart ? 0.24 : 0.16,
    side: useFrontSideOnly ? THREE.FrontSide : THREE.DoubleSide,
    transparent: false,
    opacity: 1.0,
    blending: THREE.NormalBlending,
    depthWrite: true,
    depthTest: true,
    polygonOffset: polyFactor !== 0,
    polygonOffsetFactor: polyFactor,
    polygonOffsetUnits: polyUnits,
  });

  const rimVal = isFacePart ? 0.08 : isSkin ? 0.24 : isHair ? 0.46 : 0.36;
  const specVal = isHair ? 0.52 : isFacePart || isSkin ? 0.0 : 0.32;

  mat.customProgramCacheKey = () => `genshin_char_opaque_v4_${isSkin ? 'skin' : isHair ? 'hair' : 'cloth'}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = shared.uRimColor;
    shader.uniforms.uShadowTint = shared.uShadowTint;
    shader.uniforms.uRimStrength = { value: rimVal };
    shader.uniforms.uSpecStrength = { value: specVal };

    shader.fragmentShader =
      /* glsl */ `
      uniform vec3 uRimColor;
      uniform vec3 uShadowTint;
      uniform float uRimStrength;
      uniform float uSpecStrength;
      float vGenshinSpecMask = 0.0;
      ` + shader.fragmentShader;

    // 核心修复：读取贴图 RGB 后将 HoYoverse 存于 Alpha 通道的高光遮罩提取至 vGenshinSpecMask，并强制 diffuseColor.a = 1.0！
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        vGenshinSpecMask = sampledDiffuseColor.a;
        diffuseColor.rgb *= sampledDiffuseColor.rgb;
      #endif
      diffuseColor.a = 1.0;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      /* glsl */ `
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= mix(vec3(1.0), uShadowTint * 1.25, ${isSkin ? '0.22' : '0.52'});

      vec3 viewDirChar = normalize(vViewPosition);
      float ndvChar = clamp(dot(normalize(normal), viewDirChar), 0.0, 1.0);
      float rimChar = smoothstep(0.62, 0.88, 1.0 - ndvChar) * uRimStrength;
      reflectedLight.directDiffuse += diffuseColor.rgb * uRimColor * rimChar * 0.48;

      // 利用原神贴图原生 Alpha 鎏金遮罩点亮服饰金属镶边与秀发天使环高光！
      float metalShine = smoothstep(0.78, 0.88, ndvChar) * (uSpecStrength + vGenshinSpecMask * 0.32);
      reflectedLight.directDiffuse += uRimColor * metalShine * 0.24;
      `,
    );
  };

  return {
    mainMat: mat,
    includeInOutline: !(isBaseFace || isMouthInner || isEyeSclera || isEyeIris || isTopFaceDecal || isElementGem),
  };
}

/**
 * 构建 100% 不透明防穿插的原神官方高模骨骼实例 + 深度偏移防闪烁手绘描边层
 */
function buildGenshinRigFromPmx(
  mesh: THREE.SkinnedMesh,
  charId: PlayableCharacterId,
  shared: SharedCelUniforms,
): RiggedPmxInstance {
  mesh.scale.setScalar(MMD_WORLD_SCALE);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  const oldMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const newMainMats: THREE.Material[] = [];
  const outlineMats: THREE.Material[] = [];
  const createdMaterials: THREE.Material[] = [];

  // 带有正向深度偏移 (polygonOffset) 的骨骼同步三渲二描边材质：PMX 局部单位 * 0.088 缩放后约 8.4mm 纤细墨线，绝不在腿部/衣褶表面产生灰点闪烁！
  const outlineVisibleMat = new THREE.MeshBasicMaterial({
    color: '#261822',
    side: THREE.BackSide,
    depthWrite: true,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 3,
  });
  outlineVisibleMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <skinning_vertex>',
      /* glsl */ `
      #include <skinning_vertex>
      transformed += normalize( objectNormal ) * 0.095;
      `,
    );
  };
  const outlineHiddenMat = new THREE.MeshBasicMaterial({ visible: false });
  createdMaterials.push(outlineVisibleMat, outlineHiddenMat);

  for (const oldM of oldMats) {
    const { mainMat, includeInOutline } = createGenshinCharacterSlotMaterial(
      shared,
      oldM as THREE.Material & { name?: string; map?: THREE.Texture | null; color?: THREE.Color; diffuse?: THREE.Color },
      charId,
    );
    newMainMats.push(mainMat);
    createdMaterials.push(mainMat);
    outlineMats.push(includeInOutline ? outlineVisibleMat : outlineHiddenMat);
    // 立即释放 MMDLoader 原始带透明陷阱的 MMDToonMaterial
    oldM.dispose();
  }

  mesh.material = newMainMats;

  const outlineMesh = new THREE.SkinnedMesh(mesh.geometry, outlineMats);
  outlineMesh.scale.copy(mesh.scale);
  outlineMesh.bind(mesh.skeleton, mesh.bindMatrix);
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  outlineMesh.frustumCulled = false;

  const bones = new Map<string, THREE.Bone>();
  const restPos = new Map<string, THREE.Vector3>();
  const restQuat = new Map<string, THREE.Quaternion>();

  for (const b of mesh.skeleton.bones) {
    if (!bones.has(b.name)) {
      bones.set(b.name, b);
      restPos.set(b.name, b.position.clone());
      restQuat.set(b.name, b.quaternion.clone());
    }
  }

  const leftRibbonChain: THREE.Bone[] = [];
  const rightRibbonChain: THREE.Bone[] = [];
  for (let i = 0; i <= 18; i++) {
    const lb = bones.get(`左带_${i}_1`);
    if (lb) leftRibbonChain.push(lb);
    const rb = bones.get(`右带_${i}_1`);
    if (rb) rightRibbonChain.push(rb);
  }

  const hairBones: THREE.Bone[] = [];
  for (const [bName, b] of bones) {
    if (/^\+Hair|^头饰[12]_[0-2]|髮|前髪|横髪|後髪/.test(bName)) {
      hairBones.push(b);
    }
  }

  const frontSkirtRoots: THREE.Bone[] = [];
  const backSkirtRoots: THREE.Bone[] = [];
  for (const idx of [0, 1, 2, 8, 9]) {
    const sb = bones.get(`Q_0_${idx}`);
    if (sb) frontSkirtRoots.push(sb);
  }
  for (const idx of [4, 5, 6]) {
    const sb = bones.get(`Q_0_${idx}`);
    if (sb) backSkirtRoots.push(sb);
  }

  const dict = mesh.morphTargetDictionary ?? {};
  const findMorph = (candidates: string[]): number => {
    for (const key of candidates) {
      if (dict[key] !== undefined) return dict[key];
    }
    return -1;
  };

  const wrapper = new THREE.Group();
  wrapper.add(mesh);
  wrapper.add(outlineMesh);

  return {
    wrapper,
    mesh,
    outlineMesh,
    bones,
    restPos,
    restQuat,
    leftRibbonChain,
    rightRibbonChain,
    hairBones,
    frontSkirtRoots,
    backSkirtRoots,
    blinkMorphIdx: findMorph(['まばたき']),
    smileMorphIdx: findMorph(['口角上げ']),
    happyMorphIdx: findMorph(['笑い', 'にこり']),
    createdMaterials,
  };
}

function setBoneEulerOffset(rig: RiggedPmxInstance, boneName: string, rx: number, ry: number, rz: number): void {
  const b = rig.bones.get(boneName);
  const rq = rig.restQuat.get(boneName);
  if (!b || !rq) return;
  const e = new THREE.Euler(rx, ry, rz, 'YXZ');
  const dq = new THREE.Quaternion().setFromEuler(e);
  b.quaternion.copy(rq).multiply(dq);
}

function setDualLegPose(
  rig: RiggedPmxInstance,
  side: '左' | '右',
  hipRx: number,
  hipRz: number,
  kneeRx: number,
  ankleRx: number,
): void {
  const safeKnee = Math.max(0, kneeRx);
  for (const suffix of ['', 'D']) {
    setBoneEulerOffset(rig, `${side}足${suffix}`, hipRx, 0, hipRz);
    setBoneEulerOffset(rig, `${side}ひざ${suffix}`, safeKnee, 0, 0);
    setBoneEulerOffset(rig, `${side}足首${suffix}`, ankleRx, 0, 0);
  }
}

/**
 * 构建正统原神「星汉苍天风之翼（Wings of First Flight / Companionship）」流线雕花羽翼几何体（彻底告别三角小彩旗！）
 */
function buildSculptedGenshinWindGlider(
  shared: SharedCelUniforms,
  disposables: Array<{ dispose: () => void }>,
): { root: THREE.Group; leftWing: THREE.Group; rightWing: THREE.Group } {
  const root = new THREE.Group();
  const goldMat = createCelMaterial(shared, { color: '#eab348', rimStrength: 0.5, specStrength: 0.88 });
  const royalBlueMat = createCelMaterial(shared, {
    color: '#1e3a8a',
    emissive: '#1d4ed8',
    emissiveIntensity: 0.25,
    rimStrength: 0.45,
  });
  const skyFeatherMat = createCelMaterial(shared, {
    color: '#7dd3fc',
    emissive: '#38bdf8',
    emissiveIntensity: 0.35,
    rimStrength: 0.52,
  });
  const ivoryFeatherMat = createCelMaterial(shared, { color: '#f8fafc', rimStrength: 0.4 });
  disposables.push(goldMat, royalBlueMat, skyFeatherMat, ivoryFeatherMat);

  // 中央背部四芒星鎏金徽章枢轴
  const centerCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldMat);
  centerCrest.scale.set(1.1, 1.4, 0.45);
  root.add(centerCrest);

  // 单片流线弯刀形风之翼羽翎 ExtrudeGeometry
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, 0);
  featherShape.quadraticCurveTo(0.07, -0.18, 0.045, -0.52);
  featherShape.quadraticCurveTo(0.01, -0.74, -0.02, -0.82);
  featherShape.quadraticCurveTo(-0.06, -0.56, -0.042, -0.18);
  featherShape.closePath();
  const featherGeo = new THREE.ExtrudeGeometry(featherShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  featherGeo.translate(0, 0, -0.007);
  disposables.push(featherGeo);

  const buildWingSide = (side: -1 | 1): THREE.Group => {
    const wing = new THREE.Group();

    // 流线双曲弧形鎏金主翼骨（CatmullRomCurve3）
    const sparCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.05, 0.02, 0),
      new THREE.Vector3(side * 0.36, 0.22, -0.03),
      new THREE.Vector3(side * 0.82, 0.26, -0.06),
      new THREE.Vector3(side * 1.24, 0.08, -0.09),
    ]);
    const sparGeo = new THREE.TubeGeometry(sparCurve, 18, 0.022, 8, false);
    disposables.push(sparGeo);
    const sparMesh = new THREE.Mesh(sparGeo, goldMat);
    wing.add(sparMesh);

    // 上层深蓝星空覆羽护甲
    const upperCoverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.1, -0.02, -0.01),
      new THREE.Vector3(side * 0.48, 0.14, -0.04),
      new THREE.Vector3(side * 0.96, 0.14, -0.07),
    ]);
    const coverGeo = new THREE.TubeGeometry(upperCoverCurve, 14, 0.045, 8, false);
    disposables.push(coverGeo);
    const coverMesh = new THREE.Mesh(coverGeo, royalBlueMat);
    coverMesh.scale.z = 0.35;
    wing.add(coverMesh);

    // 7 枚由长及短呈扇形舒展的弧形风之翼主飞羽（蓝白交错，极具原神辨识度！）
    const featherSpecs: Array<[number, number, number, number]> = [
      [0.18, 0.08, 0.72, 0.18],
      [0.33, 0.16, 0.88, 0.28],
      [0.49, 0.2, 0.98, 0.38],
      [0.65, 0.21, 1.05, 0.48],
      [0.81, 0.19, 0.96, 0.6],
      [0.97, 0.15, 0.84, 0.72],
      [1.12, 0.09, 0.68, 0.86],
    ];
    featherSpecs.forEach(([fx, fy, fScale, splay], idx) => {
      const mat = idx % 2 === 0 ? skyFeatherMat : idx % 3 === 1 ? royalBlueMat : ivoryFeatherMat;
      const fMesh = new THREE.Mesh(featherGeo, mat);
      fMesh.position.set(side * fx, fy, -0.03 - idx * 0.008);
      fMesh.scale.set(side * fScale, fScale, 1);
      fMesh.rotation.z = side * splay;
      wing.add(fMesh);
    });

    return wing;
  };

  const leftWing = buildWingSide(-1);
  const rightWing = buildWingSide(1);
  root.add(leftWing, rightWing);
  applyAnimeOutlines(root, shared, disposables, { thickness: 0.011, color: '#1e1b2e' });

  return { root, leftWing, rightWing };
}

/**
 * 构建正统流线 S 弯红木柄 + 束尾金箍「光轮 2000 魔法飞天扫帚」高模
 */
export function buildSculptedNimbusBroom(
  shared: SharedCelUniforms,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const broom = new THREE.Group();
  const mahoganyMat = createCelMaterial(shared, { color: '#5c2c18', rimStrength: 0.38, specStrength: 0.68 });
  const goldMat = createCelMaterial(shared, { color: '#eab348', rimStrength: 0.5, specStrength: 0.88 });
  const bristleMat = createCelMaterial(shared, { color: '#b8833a', rimStrength: 0.36 });
  const darkBristleMat = createCelMaterial(shared, { color: '#855824', rimStrength: 0.3 });
  disposables.push(mahoganyMat, goldMat, bristleMat, darkBristleMat);

  // S 型微曲符合人体工学的红木扫帚长柄
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.04, 0.98),
    new THREE.Vector3(0, 0.02, 0.42),
    new THREE.Vector3(0, -0.02, -0.15),
    new THREE.Vector3(0, 0.03, -0.68),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 22, 0.032, 10, false);
  disposables.push(handleGeo);
  broom.add(new THREE.Mesh(handleGeo, mahoganyMat));

  // 前端鎏金铭牌箍与双侧黄铜脚踏马镫
  const noseCap = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.14, 10), goldMat);
  noseCap.rotation.x = Math.PI / 2;
  noseCap.position.set(0, 0.04, 1.03);
  broom.add(noseCap);

  for (const bz of [-0.66, -0.92]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 18), goldMat);
    band.position.set(0, 0.02, bz);
    broom.add(band);
  }
  for (const sx of [-1, 1]) {
    const stirrup = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), goldMat);
    stirrup.position.set(sx * 0.09, -0.12, -0.05);
    stirrup.rotation.z = sx * 0.35;
    broom.add(stirrup);
  }

  // 流线扁椭圆水滴形束尾柳枝扫帚尾（Lathe 旋转后压扁 + 多束分股尾羽，彻底告别大圆饼！）
  const tailPoints = [
    new THREE.Vector2(0.035, 0),
    new THREE.Vector2(0.14, 0.22),
    new THREE.Vector2(0.17, 0.52),
    new THREE.Vector2(0.11, 0.82),
    new THREE.Vector2(0.01, 1.05),
  ];
  const tailGeo = new THREE.LatheGeometry(tailPoints, 14);
  tailGeo.rotateX(-Math.PI / 2);
  disposables.push(tailGeo);
  const tailCore = new THREE.Mesh(tailGeo, bristleMat);
  tailCore.scale.set(0.82, 0.68, 1.0);
  tailCore.position.set(0, 0.02, -0.66);
  broom.add(tailCore);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const twig = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.72, 7), i % 2 === 0 ? darkBristleMat : bristleMat);
    twig.rotation.x = -Math.PI / 2;
    twig.position.set(Math.cos(a) * 0.075, 0.02 + Math.sin(a) * 0.055, -1.12);
    broom.add(twig);
  }

  applyAnimeOutlines(broom, shared, disposables, { thickness: 0.012, color: '#241512' });
  return broom;
}

export class SkyWandererCharacter {
  public readonly root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private sharedCel: SharedCelUniforms;
  private rigs = new Map<PlayableCharacterId, RiggedPmxInstance>();
  private loadingSet = new Set<PlayableCharacterId>();
  private activeCharId: PlayableCharacterId = 'lumine';

  private windGliderGroup: THREE.Group;
  private leftGliderWing: THREE.Group;
  private rightGliderWing: THREE.Group;
  private gliderUnfold = 0;

  private broomGroup: THREE.Group;
  private haloLight: THREE.PointLight;
  private loader = createSafeMMDLoader();
  private disposables: Array<{ dispose: () => void }> = [];

  private walkCycle = 0;
  private honkFlash = 0;
  private smoothBankZ = 0;

  constructor(shared: SharedCelUniforms) {
    this.sharedCel = shared;
    this.root.add(this.bodyPivot);

    const glider = buildSculptedGenshinWindGlider(shared, this.disposables);
    this.windGliderGroup = glider.root;
    this.leftGliderWing = glider.leftWing;
    this.rightGliderWing = glider.rightWing;
    this.windGliderGroup.position.set(0, 1.24, -0.11);
    this.windGliderGroup.visible = false;
    this.bodyPivot.add(this.windGliderGroup);

    this.broomGroup = buildSculptedNimbusBroom(shared, this.disposables);
    this.broomGroup.position.set(0, 0.62, 0.04);
    this.broomGroup.visible = false;
    this.bodyPivot.add(this.broomGroup);

    this.haloLight = new THREE.PointLight('#ffe29a', 0, 6.5, 1.8);
    this.haloLight.position.set(0, 1.35, 0.35);
    this.bodyPivot.add(this.haloLight);

    this.ensureModelLoaded('lumine');
  }

  public isLoaded(): boolean {
    return this.rigs.has(this.activeCharId);
  }

  public setPlayableCharacter(charId: PlayableCharacterId): void {
    if (this.activeCharId === charId && this.rigs.has(charId)) return;
    this.activeCharId = charId;
    for (const [id, rig] of this.rigs) {
      rig.wrapper.visible = id === charId;
    }
    this.ensureModelLoaded(charId);
  }

  private ensureModelLoaded(charId: PlayableCharacterId): void {
    if (this.rigs.has(charId) || this.loadingSet.has(charId)) return;
    this.loadingSet.add(charId);

    this.loader.load(
      MODEL_PATHS[charId],
      (mesh) => {
        this.loadingSet.delete(charId);
        const rig = buildGenshinRigFromPmx(mesh, charId, this.sharedCel);
        rig.wrapper.visible = this.activeCharId === charId;
        this.rigs.set(charId, rig);
        this.bodyPivot.add(rig.wrapper);
      },
      undefined,
      (err) => {
        this.loadingSet.delete(charId);
        console.error(`Failed to load Genshin PMX model ${charId}:`, err);
      },
    );
  }

  public triggerHonkFlash(): void {
    this.honkFlash = 1.0;
  }

  public setWingedLightCount(_collected: number): void {
    // Wind glider energy stars are displayed cleanly on the Genshin HUD
  }

  public update(params: CharacterUpdateParams): void {
    const {
      dt,
      time,
      horizSpeed,
      turnRate = 0,
      grounded,
      gliding,
      ridingBroom,
      sitting,
      pose,
      nightFactor,
    } = params;

    this.broomGroup.visible = ridingBroom;
    const wantGlider = gliding && !ridingBroom && !sitting;
    const targetUnfold = wantGlider ? 1 : 0;
    this.gliderUnfold += (targetUnfold - this.gliderUnfold) * Math.min(1, dt * 12);
    this.windGliderGroup.visible = this.gliderUnfold > 0.03;

    if (this.windGliderGroup.visible) {
      this.windGliderGroup.scale.setScalar(Math.max(0.05, this.gliderUnfold));
      const wingBreath = Math.sin(time * 4.6) * 0.08;
      this.leftGliderWing.rotation.y = 0.14 + wingBreath;
      this.rightGliderWing.rotation.y = -0.14 - wingBreath;
    }

    // 转向与滑翔动态侧倾（原神丝滑过弯手感！）
    const targetBank = sitting ? 0 : Math.max(-0.26, Math.min(0.26, -turnRate * (gliding || ridingBroom ? 0.12 : 0.05)));
    this.smoothBankZ += (targetBank - this.smoothBankZ) * Math.min(1, dt * 8);
    this.bodyPivot.rotation.z = this.smoothBankZ;

    if (this.honkFlash > 0) this.honkFlash = Math.max(0, this.honkFlash - dt * 2.1);
    this.haloLight.intensity = nightFactor * 0.42 + this.honkFlash * 0.5;

    const rig = this.rigs.get(this.activeCharId);
    if (!rig) return;

    const k = Math.min(1, dt * 11);

    const influences = rig.mesh.morphTargetInfluences;
    if (influences) {
      const blinkCycle = time % 4.1;
      const blinkVal = blinkCycle < 0.15 ? Math.sin((blinkCycle / 0.15) * Math.PI) : 0;

      if (rig.blinkMorphIdx >= 0) {
        influences[rig.blinkMorphIdx] = pose === 'cheer' ? 0 : blinkVal;
      }
      if (rig.happyMorphIdx >= 0) {
        influences[rig.happyMorphIdx] = pose === 'cheer' ? 0.88 : 0;
      }
      if (rig.smileMorphIdx >= 0) {
        influences[rig.smileMorphIdx] = pose === 'wave' ? 0.25 : 0;
      }
    }

    let leftHipRx = 0;
    let rightHipRx = 0;
    let frontSkirtLift = 0;
    let backSkirtLift = 0;

    if (sitting) {
      this.bodyPivot.position.y += (-0.42 - this.bodyPivot.position.y) * k;
      this.bodyPivot.rotation.x += (0 - this.bodyPivot.rotation.x) * k;
      const calfSway = Math.sin(time * 2.3) * 0.12;
      leftHipRx = -1.35;
      rightHipRx = -1.35;
      setDualLegPose(rig, '左', leftHipRx, 0.05, 1.32 + calfSway, 0.1);
      setDualLegPose(rig, '右', rightHipRx, -0.05, 1.32 - calfSway, 0.1);
      setBoneEulerOffset(rig, '上半身', -0.04, 0, 0);
      setBoneEulerOffset(rig, '上半身2', 0.03, 0, 0);
      setBoneEulerOffset(rig, '頭', 0.04, Math.sin(time * 1.1) * 0.08, 0);
      setBoneEulerOffset(rig, '左腕', 0, -0.36, -0.32);
      setBoneEulerOffset(rig, '左ひじ', 0, -0.42, 0);
      setBoneEulerOffset(rig, '右腕', 0, 0.36, 0.32);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.42, 0);
      frontSkirtLift = -1.2;
    } else if (ridingBroom) {
      this.bodyPivot.position.y = 0.08 + Math.sin(time * 4.2) * 0.04;
      this.bodyPivot.rotation.x += (0.14 + Math.min(0.18, horizSpeed * 0.012) - this.bodyPivot.rotation.x) * k;
      leftHipRx = -0.58;
      rightHipRx = -0.58;
      setDualLegPose(rig, '左', leftHipRx, 0.16, 0.95, 0.25);
      setDualLegPose(rig, '右', rightHipRx, -0.16, 0.95, 0.25);
      setBoneEulerOffset(rig, '上半身', 0.14, 0, 0);
      setBoneEulerOffset(rig, '上半身2', 0.08, 0, 0);
      setBoneEulerOffset(rig, '頭', -0.16, 0, 0);
      setBoneEulerOffset(rig, '左腕', 0, -0.55, -0.28);
      setBoneEulerOffset(rig, '左ひじ', 0, -0.45, 0);
      setBoneEulerOffset(rig, '右腕', 0, 0.55, 0.28);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.45, 0);
      frontSkirtLift = -0.68;
      backSkirtLift = 0.35;
    } else if (pose === 'wave' && horizSpeed < 0.4) {
      this.bodyPivot.position.y = Math.sin(time * 2.5) * 0.015;
      this.bodyPivot.rotation.x *= Math.exp(-8 * dt);
      setDualLegPose(rig, '左', 0, 0.03, 0.03, 0);
      setDualLegPose(rig, '右', 0, -0.03, 0.03, 0);
      setBoneEulerOffset(rig, '上半身', 0, 0.06, 0.04);
      setBoneEulerOffset(rig, '頭', 0.03, -0.06, 0.08);
      setBoneEulerOffset(rig, '左腕', 0, -0.08, -0.34);
      setBoneEulerOffset(rig, '左ひじ', 0, -0.2, 0);
      setBoneEulerOffset(rig, '右腕', 0, 0.18, -1.35 + Math.sin(time * 8.0) * 0.22);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.35 + Math.sin(time * 8.0) * 0.25, 0);
    } else if (pose === 'cheer' && horizSpeed < 0.4) {
      this.bodyPivot.position.y = Math.abs(Math.sin(time * 5.0)) * 0.08;
      this.bodyPivot.rotation.x *= Math.exp(-8 * dt);
      setDualLegPose(rig, '左', -0.1, 0.06, 0.22, 0.1);
      setDualLegPose(rig, '右', 0.08, -0.06, 0.12, 0.05);
      setBoneEulerOffset(rig, '上半身', -0.08, 0, 0);
      setBoneEulerOffset(rig, '頭', -0.08, 0, Math.sin(time * 5) * 0.06);
      setBoneEulerOffset(rig, '左腕', 0, -0.15, 1.32 + Math.sin(time * 9) * 0.14);
      setBoneEulerOffset(rig, '左ひじ', 0, -0.28, 0);
      setBoneEulerOffset(rig, '右腕', 0, 0.15, -1.32 - Math.sin(time * 9) * 0.14);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.28, 0);
    } else if (gliding) {
      this.bodyPivot.position.y = Math.sin(time * 4.0) * 0.045;
      this.bodyPivot.rotation.x += (0.34 - this.bodyPivot.rotation.x) * k;
      leftHipRx = 0.22 + Math.sin(time * 3.6) * 0.06;
      rightHipRx = 0.36 - Math.sin(time * 3.6) * 0.06;
      setDualLegPose(rig, '左', leftHipRx, 0.05, 0.45, 0.32);
      setDualLegPose(rig, '右', rightHipRx, -0.05, 0.62, 0.35);
      setBoneEulerOffset(rig, '上半身', 0.1, 0, 0);
      setBoneEulerOffset(rig, '上半身2', 0.08, 0, 0);
      setBoneEulerOffset(rig, '頭', -0.26, 0, 0);
      setBoneEulerOffset(rig, '左腕', 0, 0.16, 0.42);
      setBoneEulerOffset(rig, '左ひじ', 0, -0.18, 0);
      setBoneEulerOffset(rig, '右腕', 0, -0.16, -0.42);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.18, 0);
      backSkirtLift = 0.52;
    } else if (grounded && horizSpeed > 0.25) {
      this.walkCycle += dt * (4.8 + horizSpeed * 0.92);
      const stride = Math.min(0.68, 0.18 + horizSpeed * 0.058);
      const s = Math.sin(this.walkCycle);
      const c = Math.cos(this.walkCycle);

      leftHipRx = -s * stride;
      rightHipRx = s * stride;
      const leftKnee = Math.max(0.06, (c * 0.5 + 0.45) * stride * 1.25);
      const rightKnee = Math.max(0.06, (-c * 0.5 + 0.45) * stride * 1.25);

      setDualLegPose(rig, '左', leftHipRx, 0.02, leftKnee, -leftKnee * 0.35);
      setDualLegPose(rig, '右', rightHipRx, -0.02, rightKnee, -rightKnee * 0.35);

      const torsoTwist = s * 0.12;
      const forwardLean = Math.min(0.14, horizSpeed * 0.014);
      setBoneEulerOffset(rig, '下半身', 0, -torsoTwist * 0.7, 0);
      setBoneEulerOffset(rig, '上半身', forwardLean * 0.6, torsoTwist, 0);
      setBoneEulerOffset(rig, '上半身2', forwardLean * 0.5, torsoTwist * 0.6, 0);
      setBoneEulerOffset(rig, '頭', -forwardLean * 0.5, -torsoTwist * 0.7, 0);

      const armSwing = s * stride * 0.85;
      setBoneEulerOffset(rig, '左腕', 0, armSwing, -0.26);
      setBoneEulerOffset(rig, '左ひじ', 0, -0.32 - Math.max(0, -armSwing) * 0.45, 0);
      setBoneEulerOffset(rig, '右腕', 0, armSwing, 0.26);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.32 + Math.max(0, armSwing) * 0.45, 0);

      this.bodyPivot.position.y = Math.abs(Math.cos(this.walkCycle)) * 0.055;
      this.bodyPivot.rotation.x += (forwardLean * 0.4 - this.bodyPivot.rotation.x) * k;

      frontSkirtLift = Math.min(leftHipRx, rightHipRx) * 0.85 - 0.1;
      backSkirtLift = Math.max(leftHipRx, rightHipRx) * 0.75 + 0.12;
    } else {
      this.bodyPivot.position.y = Math.sin(time * 2.1) * 0.012;
      this.bodyPivot.rotation.x *= Math.exp(-8 * dt);
      const breath = Math.sin(time * 2.1);

      setDualLegPose(rig, '左', 0, 0.025, 0.03, 0);
      setDualLegPose(rig, '右', -0.03, -0.025, 0.05, 0);
      setBoneEulerOffset(rig, '下半身', 0, 0.03, 0);
      setBoneEulerOffset(rig, '上半身', breath * 0.018, -0.02, 0);
      setBoneEulerOffset(rig, '上半身2', breath * 0.02, -0.02, 0);
      setBoneEulerOffset(rig, '頭', Math.sin(time * 1.4) * 0.025, Math.sin(time * 0.9) * 0.04, 0.02);

      setBoneEulerOffset(rig, '左肩', 0, 0, -0.08);
      setBoneEulerOffset(rig, '右肩', 0, 0, 0.08);
      setBoneEulerOffset(rig, '左腕', 0.05, -0.1, -0.52 + breath * 0.02);
      setBoneEulerOffset(rig, '左ひじ', 0, -0.24, -0.06);
      setBoneEulerOffset(rig, '右腕', 0.05, 0.1, 0.52 - breath * 0.02);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.24, 0.06);
    }

    this.windGliderGroup.rotation.x = gliding ? -0.22 : 0;

    const windFlutter = Math.sin(time * 3.4) * 0.04;
    for (const sb of rig.frontSkirtRoots) {
      const rq = rig.restQuat.get(sb.name);
      if (rq) {
        sb.quaternion.copy(rq).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(frontSkirtLift + windFlutter, 0, 0)));
      }
    }
    for (const sb of rig.backSkirtRoots) {
      const rq = rig.restQuat.get(sb.name);
      if (rq) {
        sb.quaternion.copy(rq).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(backSkirtLift + windFlutter, 0, 0)));
      }
    }

    const ribbonAmp = gliding || ridingBroom ? 0.085 : 0.025 + Math.min(0.05, horizSpeed * 0.006);
    const ribbonFreq = gliding || ridingBroom ? 8.5 : 3.2 + horizSpeed * 0.45;
    const ribbonSweep = gliding || ridingBroom ? 0.055 : Math.min(0.04, horizSpeed * 0.004);

    const animateRibbon = (chain: THREE.Bone[], phaseOffset: number) => {
      for (let i = 0; i < chain.length; i++) {
        const b = chain[i];
        const rq = rig.restQuat.get(b.name);
        if (!rq) continue;
        const waveX = ribbonSweep + Math.sin(time * ribbonFreq - i * 0.36 + phaseOffset) * ribbonAmp;
        const waveZ = Math.cos(time * (ribbonFreq * 0.8) - i * 0.32 + phaseOffset) * ribbonAmp * 0.5;
        b.quaternion.copy(rq).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(waveX, 0, waveZ)));
      }
    };
    animateRibbon(rig.leftRibbonChain, 0);
    animateRibbon(rig.rightRibbonChain, 1.4);

    for (let i = 0; i < rig.hairBones.length; i++) {
      const hb = rig.hairBones[i];
      const rq = rig.restQuat.get(hb.name);
      if (!rq) continue;
      const hSway = Math.sin(time * 2.8 + i * 0.7) * (0.022 + Math.min(0.045, horizSpeed * 0.005));
      hb.quaternion.copy(rq).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(hSway, 0, hSway * 0.6)));
    }
  }

  public dispose(): void {
    for (const [, rig] of this.rigs) {
      rig.createdMaterials.forEach((m) => m.dispose());
      rig.mesh.geometry.dispose();
    }
    this.disposables.forEach((d) => d.dispose());
  }
}

export function createGenshinCompanionNPC(
  shared: SharedCelUniforms,
  disposables: Array<{ dispose: () => void }>,
): {
  group: THREE.Group;
  rightArm: THREE.Group;
  updateCompanion?: (time: number, waving: boolean, playerCharId?: PlayableCharacterId) => void;
  isLoaded?: () => boolean;
} {
  const group = new THREE.Group();
  const rightArmDummy = new THREE.Group();
  const loader = createSafeMMDLoader();
  const companionRigs = new Map<PlayableCharacterId, RiggedPmxInstance>();
  const loadingNpc = new Set<PlayableCharacterId>();
  let currentNpcId: PlayableCharacterId = 'furina';

  const ensureNpcRig = (npcId: PlayableCharacterId) => {
    if (companionRigs.has(npcId) || loadingNpc.has(npcId)) return;
    loadingNpc.add(npcId);
    loader.load(
      MODEL_PATHS[npcId],
      (mesh) => {
        loadingNpc.delete(npcId);
        const built = buildGenshinRigFromPmx(mesh, npcId, shared);
        built.createdMaterials.forEach((m) => disposables.push(m));
        disposables.push(built.mesh.geometry);
        built.wrapper.visible = currentNpcId === npcId;
        companionRigs.set(npcId, built);
        group.add(built.wrapper);
      },
      undefined,
      (err) => {
        loadingNpc.delete(npcId);
        console.error(`Failed to load ${npcId} companion PMX:`, err);
      },
    );
  };

  ensureNpcRig('furina');

  const updateCompanion = (time: number, waving: boolean, playerCharId: PlayableCharacterId = 'lumine') => {
    const desiredNpc: PlayableCharacterId = playerCharId === 'lumine' ? 'furina' : 'lumine';
    if (desiredNpc !== currentNpcId) {
      currentNpcId = desiredNpc;
      ensureNpcRig(desiredNpc);
      for (const [id, r] of companionRigs) {
        r.wrapper.visible = id === desiredNpc;
      }
    }

    const rig = companionRigs.get(currentNpcId);
    if (!rig) return;
    rig.wrapper.visible = true;

    const influences = rig.mesh.morphTargetInfluences;
    if (influences) {
      const bc = (time + 1.4) % 4.3;
      if (rig.blinkMorphIdx >= 0) {
        influences[rig.blinkMorphIdx] = bc < 0.15 ? Math.sin((bc / 0.15) * Math.PI) : 0;
      }
      if (rig.smileMorphIdx >= 0) {
        influences[rig.smileMorphIdx] = waving ? 0.28 : 0;
      }
    }

    const breath = Math.sin(time * 2.0);
    setDualLegPose(rig, '左', 0, 0.02, 0.03, 0);
    setDualLegPose(rig, '右', -0.02, -0.02, 0.04, 0);
    setBoneEulerOffset(rig, '上半身', breath * 0.018, waving ? 0.06 : 0.02, 0);
    setBoneEulerOffset(rig, '頭', Math.sin(time * 1.3) * 0.03, Math.sin(time * 0.8) * 0.05, waving ? 0.08 : 0.02);
    setBoneEulerOffset(rig, '左肩', 0, 0, -0.08);
    setBoneEulerOffset(rig, '左腕', 0.05, -0.1, -0.52 + breath * 0.02);
    setBoneEulerOffset(rig, '左ひじ', 0, -0.24, -0.06);

    if (waving) {
      setBoneEulerOffset(rig, '右肩', 0, 0, 0);
      setBoneEulerOffset(rig, '右腕', 0, 0.18, -1.32 + Math.sin(time * 8.5) * 0.24);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.36 + Math.sin(time * 8.5) * 0.22, 0);
    } else {
      setBoneEulerOffset(rig, '右肩', 0, 0, 0.08);
      setBoneEulerOffset(rig, '右腕', 0.05, 0.1, 0.52 - breath * 0.02);
      setBoneEulerOffset(rig, '右ひじ', 0, 0.24, 0.06);
    }
  };

  return {
    group,
    rightArm: rightArmDummy,
    updateCompanion,
    isLoaded: () => companionRigs.has('furina'),
  };
}
