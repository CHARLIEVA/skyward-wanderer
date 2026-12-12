import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createAnimeRoofTileTexture,
  createCelestiaAltarTexture,
  createMushroomCapTexture,
  createPlatform934Texture,
  createSculptedBrickTexture,
  createStrangeRuneTexture,
} from './artTextures';
import { SharedCelUniforms, applyAnimeOutlines, createCelMaterial } from './celMaterials';
import { CollisionWorld, localToWorldDeltaXZ } from './collision';
import { DetailedDistrictRefs, WorldInteractableSpot, buildDetailedDistricts } from './detailedDistricts';
import {
  createGenshinSkyDome,
  createGenshinTerrain,
  createGenshinWater,
  createGenshinWindGrass,
} from './genshinShaders';
import { buildSculptedNimbusBroom } from './skyCharacter';
import {
  MUSHROOM_PADS,
  STRANGE_PORTAL_ENTRY,
  UPDRAFTS,
  WATER_Y,
  WINGED_LIGHTS,
  getTerrainHeight,
} from './terrain';

export interface WorldLandmarkRefs extends DetailedDistrictRefs {
  skyUniforms: ReturnType<typeof createGenshinSkyDome>['uniforms'];
  terrainUniforms: ReturnType<typeof createGenshinTerrain>['uniforms'];
  waterUniforms: ReturnType<typeof createGenshinWater>['uniforms'];
  grassUniforms: ReturnType<typeof createGenshinWindGrass>['uniforms'];
  collision: CollisionWorld;
  interactables: WorldInteractableSpot[];
  portalRuneA: THREE.Mesh;
  portalRuneB: THREE.Mesh;
  mantaGroup: THREE.Group;
  mantaLeftWing: THREE.Mesh;
  mantaRightWing: THREE.Mesh;
  snitchGroup: THREE.Group;
  snitchWings: [THREE.Mesh, THREE.Mesh];
  hogwartsCandles: Array<{ mesh: THREE.Group; baseY: number; phase: number }>;
  hogwartsBroomProp: THREE.Group;
  patronusGroup: THREE.Group;
  cauldronWorldPos: THREE.Vector3;
  armillaryRings: THREE.Mesh[];
  summitBeams: THREE.Mesh[];
  astrolabeRings: THREE.Mesh[];
  skyLanterns: THREE.InstancedMesh;
  skyLanternSeeds: Array<{ x: number; y: number; z: number; speed: number; phase: number }>;
  wingedLightMeshes: Map<string, THREE.Group>;
  mushroomMeshes: Map<string, { group: THREE.Group; bounce: number }>;
  updraftRibbons: THREE.Group[];
  ambientMotes: THREE.InstancedMesh;
  ambientMoteSeeds: Array<{ x: number; y: number; z: number; speed: number; phase: number; color: THREE.Color }>;
  godRays: THREE.Mesh[];
  distantMountainsMat: THREE.MeshBasicMaterial;
  cumulusClouds: Array<{ mesh: THREE.Group; baseX: number; speed: number; phase: number }>;
  pointLights: THREE.PointLight[];
  disposables: Array<{ dispose: () => void }>;
}

/**
 * 原神 / 吉卜力手绘感树冠核心技术：
 * 1. 顶点色由顶部暖阳亮色向底部冷调青紫柔和过渡
 * 2. 将每个树丛团块的顶点法线向整个树冠球心外投射（Spherical Canopy Normal Projection），
 *    彻底消除二十面体折面棱角感，在赛璐璐光照下呈现丝滑如手绘插画的云团树叶！
 */
function createPainterlyCanopyPuffGeo(
  radius: number,
  topHex: string,
  midHex: string,
  botHex: string,
  offsetFromCanopyCenter: THREE.Vector3,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const norms = new Float32Array(pos.count * 3);

  const cTop = new THREE.Color(topHex);
  const cMid = new THREE.Color(midHex);
  const cBot = new THREE.Color(botHex);
  const cTmp = new THREE.Color();
  const vLocal = new THREE.Vector3();
  const vRadial = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // 柔和树叶簇起伏轮廓
    const lobe =
      1 +
      Math.sin(x * 3.4 + z * 2.8) * 0.08 +
      Math.cos(z * 3.9 - y * 2.5) * 0.07 +
      Math.sin((x + y + z) * 5.2) * 0.035;
    const nx = x * lobe;
    const ny = y * lobe * 0.84;
    const nz = z * lobe;
    pos.setXYZ(i, nx, ny, nz);

    // 高度三段插画渐变
    const worldRelY = ny + offsetFromCanopyCenter.y;
    const t = Math.max(0, Math.min(1, (worldRelY + radius * 1.15) / (radius * 2.4)));
    if (t < 0.5) {
      cTmp.copy(cBot).lerp(cMid, t * 2.0);
    } else {
      cTmp.copy(cMid).lerp(cTop, (t - 0.5) * 2.0);
    }
    cols[i * 3] = cTmp.r;
    cols[i * 3 + 1] = cTmp.g;
    cols[i * 3 + 2] = cTmp.b;

    // 球面法线外投射：融合 80% 树冠整体球面法线 + 20% 子团块球面法线
    vLocal.set(nx, ny, nz).normalize();
    vRadial
      .set(nx + offsetFromCanopyCenter.x * 0.72, ny + offsetFromCanopyCenter.y * 0.72 + 0.35, nz + offsetFromCanopyCenter.z * 0.72)
      .normalize();
    vRadial.lerp(vLocal, 0.22).normalize();
    norms[i * 3] = vRadial.x;
    norms[i * 3 + 1] = vRadial.y;
    norms[i * 3 + 2] = vRadial.z;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
  return geo;
}

/**
 * 构建 360° 连续分形山脊线（原神蒙德/龙脊雪山式空气透视群峰，彻底告别三角圆锥金字塔！）
 */
function createSculptedMountainRingGeo(
  baseRadius: number,
  minHeight: number,
  maxHeight: number,
  seedPhase: number,
  snowCrest: boolean,
): THREE.BufferGeometry {
  const segs = 160;
  const rings = 9;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color('#eef7ff');    // 山脚融入地平线薄雾
  const cSlope = new THREE.Color('#8cb2e0');   // 山腰空气透视蓝紫
  const cUpper = new THREE.Color('#b6cff0');   // 高坡清透受光岩壁
  const cSnow = new THREE.Color('#ffffff');    // 峰顶暖白积雪高光
  const cTmp = new THREE.Color();

  for (let iy = 0; iy <= rings; iy++) {
    const v = iy / rings; // 0 = 山脚, 1 = 山脊顶线
    for (let ix = 0; ix <= segs; ix++) {
      const a = (ix / segs) * Math.PI * 2;
      // 多频锐利山脊 FBM（1 - |sin| 塑造真实高山峻岭鞍部与主峰！）
      const r1 = 1.0 - Math.abs(Math.sin(a * 3.0 + seedPhase));
      const r2 = 1.0 - Math.abs(Math.sin(a * 7.0 - seedPhase * 1.7));
      const r3 = Math.sin(a * 13.0 + seedPhase * 2.3) * 0.5 + 0.5;
      const r4 = Math.cos(a * 23.0 - seedPhase) * 0.5 + 0.5;
      const peakFactor = Math.pow(r1 * 0.52 + r2 * 0.31 + r3 * 0.12 + r4 * 0.05, 1.25);

      // 留出正南海面远眺豁口更通透，北侧天空岛背后主峰更巍峨
      const northBoost = 1.0 + Math.max(0, -Math.sin(a)) * 0.38;
      const ridgeH = (minHeight + (maxHeight - minHeight) * peakFactor) * northBoost;

      const y = -5.0 + v * (ridgeH + 5.0);
      // 山腰向内微收并随高度产生山脊折线位移
      const ridgeJog = Math.sin(a * 11.0 + v * 2.4 + seedPhase) * (1.0 - v) * 4.2;
      const rad = baseRadius + (1.0 - v) * 18.0 + ridgeJog;

      positions.push(Math.cos(a) * rad, y, Math.sin(a) * rad);

      if (v < 0.32) {
        cTmp.copy(cBase).lerp(cSlope, v / 0.32);
      } else if (v < 0.76) {
        cTmp.copy(cSlope).lerp(cUpper, (v - 0.32) / 0.44);
      } else {
        cTmp.copy(cUpper).lerp(snowCrest ? cSnow : cUpper, (v - 0.76) / 0.24);
      }
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }

  const stride = segs + 1;
  for (let iy = 0; iy < rings; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构建新海诚 / 原神式平底绵软积云球体 + 通透逆光银边着色器（彻底消除灰色多面体石头云！）
 */
function createFluffyCloudPuffGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 22, 16);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // 积云底部自然柔平，顶部饱满蓬松
    const flatY = y < -0.28 ? -0.28 + (y + 0.28) * 0.28 : y;
    pos.setXYZ(i, x, flatY, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构建三渲二（NPR Cel-Shading + 闭合手绘描边 + 全碰撞防穿模）184m 原神标准开放大世界
 */
export function buildOpenWorld(scene: THREE.Scene, shared: SharedCelUniforms): WorldLandmarkRefs {
  const disposables: Array<{ dispose: () => void }> = [];
  const pointLights: THREE.PointLight[] = [];
  const collision = new CollisionWorld();
  const interactables: WorldInteractableSpot[] = [];

  // ==================== 1. 原神级 GLSL 苍穹、岩草石板地形、岸浪水体、3200 株风浪草海 ====================
  const sky = createGenshinSkyDome();
  scene.add(sky.mesh);

  const terrain = createGenshinTerrain();
  scene.add(terrain.mesh);

  const water = createGenshinWater();
  scene.add(water.mesh);

  const grass = createGenshinWindGrass();
  scene.add(grass.mesh);

  const stoneTex = createSculptedBrickTexture('#e6dbc8', '#bdb09c');
  const redBrickTex = createSculptedBrickTexture('#9c4438', '#6e332c');
  const slateRoofTex = createAnimeRoofTileTexture('#334155', '#1e293b');
  const celestiaAltarTex = createCelestiaAltarTexture();
  disposables.push(stoneTex, redBrickTex, slateRoofTex, celestiaAltarTex);

  const stoneMat = createCelMaterial(shared, { map: stoneTex, rimStrength: 0.3 });
  const creamStoneMat = createCelMaterial(shared, { color: '#f4ede0', rimStrength: 0.34 });
  const altarFloorMat = createCelMaterial(shared, {
    map: celestiaAltarTex,
    emissiveMap: celestiaAltarTex,
    emissive: '#fff3c4',
    emissiveIntensity: 0.22,
    rimStrength: 0.28,
  });
  const redBrickMat = createCelMaterial(shared, { map: redBrickTex, rimStrength: 0.32 });
  const slateRoofMat = createCelMaterial(shared, { map: slateRoofTex, rimStrength: 0.42, specStrength: 0.5 });
  const darkMetalMat = createCelMaterial(shared, { color: '#263040', rimStrength: 0.38, specStrength: 0.65 });
  const goldMat = createCelMaterial(shared, { color: '#eab348', rimStrength: 0.5, specStrength: 0.88 });
  const woodMat = createCelMaterial(shared, { color: '#7c4f30', rimStrength: 0.3 });
  const barkMat = createCelMaterial(shared, { color: '#6b442a', rimStrength: 0.26 });
  disposables.push(
    stoneMat,
    creamStoneMat,
    altarFloorMat,
    redBrickMat,
    slateRoofMat,
    darkMetalMat,
    goldMat,
    woodMat,
    barkMat,
  );

  // ==================== 2. 原神球面法线手绘树冠、连续弯弧椰林与水晶矿岩簇 ====================
  const foliageCelMat = createCelMaterial(shared, {
    vertexColors: true,
    emissive: '#e8f5c8',
    emissiveIntensity: 0.08,
    rimStrength: 0.42,
  });
  const sakuraFoliageMat = createCelMaterial(shared, {
    vertexColors: true,
    emissive: '#ffdbe8',
    emissiveIntensity: 0.14,
    rimStrength: 0.46,
  });
  disposables.push(foliageCelMat, sakuraFoliageMat);

  const puffOffsets: Array<[number, number, number, number]> = [
    [0, 3.32, 0, 1.12],
    [-1.02, 2.74, 0.38, 0.84],
    [0.98, 2.82, -0.32, 0.86],
    [0.28, 2.92, 0.94, 0.78],
    [-0.42, 3.76, -0.58, 0.78],
    [0.45, 3.85, 0.35, 0.72],
  ];
  const canopyCenter = new THREE.Vector3(0, 3.15, 0);

  const mondstadtPuffGeos = puffOffsets.map(([px, py, pz]) => {
    const g = createPainterlyCanopyPuffGeo(
      1.38,
      '#c8f06a',
      '#58b85c',
      '#24665c',
      new THREE.Vector3(px, py, pz).sub(canopyCenter),
    );
    disposables.push(g);
    return g;
  });

  const sakuraPuffGeos = puffOffsets.map(([px, py, pz]) => {
    const g = createPainterlyCanopyPuffGeo(
      1.35,
      '#fff0f5',
      '#ffadc6',
      '#c45b84',
      new THREE.Vector3(px, py, pz).sub(canopyCenter),
    );
    disposables.push(g);
    return g;
  });

  const cypressOffsets: Array<[number, number, number, number]> = [
    [0, 2.35, 0, 0.96],
    [0.16, 3.35, -0.08, 0.82],
    [-0.14, 4.3, 0.08, 0.66],
    [0.08, 5.15, -0.04, 0.48],
    [0, 5.85, 0, 0.3],
  ];
  const vangoghPuffGeos = cypressOffsets.map(([px, py, pz]) => {
    const g = createPainterlyCanopyPuffGeo(
      1.18,
      '#4682b4',
      '#1e4478',
      '#0e1e3d',
      new THREE.Vector3(px, py - 3.6, pz),
    );
    disposables.push(g);
    return g;
  });

  const treesRoot = new THREE.Group();
  const addOrganicTree = (tx: number, tz: number, scale: number, style: 'mondstadt' | 'sakura' | 'vangogh') => {
    const ty = getTerrainHeight(tx, tz);
    if (ty < 0.75) return;
    const g = new THREE.Group();
    g.position.set(tx, ty - 0.14, tz);
    g.rotation.y = (tx * 1.7 + tz * 0.9) % (Math.PI * 2);
    g.scale.setScalar(scale);

    // 自然弯曲树干 + 3 条根部抓地侧根 + 2 条伸入树冠的分叉枝干
    const leanX = Math.sin(tx * 0.7) * 0.16;
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanX * 0.5, 0.9, 0.04),
      new THREE.Vector3(leanX, 1.85, -0.03),
      new THREE.Vector3(leanX * 0.7, 2.75, 0),
    ]);
    const trunkGeo = new THREE.TubeGeometry(trunkCurve, 10, 0.23, 8, false);
    disposables.push(trunkGeo);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.castShadow = true;
    g.add(trunk);

    // 根部宽展树根裙座
    const rootBase = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.68, 7), barkMat);
    rootBase.position.y = 0.28;
    g.add(rootBase);

    for (const [bx, bz, rotZ] of [
      [-0.38, 0.12, 0.62],
      [0.42, -0.14, -0.58],
    ]) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 1.25, 7), barkMat);
      branch.position.set(leanX + bx, 2.35, bz);
      branch.rotation.z = rotZ;
      g.add(branch);
    }

    if (style === 'vangogh') {
      cypressOffsets.forEach(([px, py, pz, ps], idx) => {
        const m = new THREE.Mesh(vangoghPuffGeos[idx], foliageCelMat);
        m.userData.noOutline = true; // 树冠不加粗黑描边，保持吉卜力/原神插画柔润感！
        m.position.set(px, py, pz);
        m.scale.setScalar(ps);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      });
    } else {
      const geos = style === 'sakura' ? sakuraPuffGeos : mondstadtPuffGeos;
      const mat = style === 'sakura' ? sakuraFoliageMat : foliageCelMat;
      puffOffsets.forEach(([px, py, pz, ps], idx) => {
        const m = new THREE.Mesh(geos[idx], mat);
        m.userData.noOutline = true;
        m.position.set(px, py, pz);
        m.scale.setScalar(ps);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      });
    }

    treesRoot.add(g);

    collision.addCylinder({
      id: `tree_${tx}_${tz}`,
      cx: tx,
      cz: tz,
      radius: 0.4 * scale,
      minY: ty - 0.2,
      maxY: ty + 3.8 * scale,
      blocksCamera: false,
    });
  };

  // 东南亚海岛流线弧形椰子树（连续平滑弯弧树干 + 竹节环纹 + 11 片舒展羽状椰叶 + 金椰果簇！）
  const palmLeafMat = createCelMaterial(shared, {
    color: '#4eb85e',
    emissive: '#86efac',
    emissiveIntensity: 0.08,
    side: THREE.DoubleSide,
    rimStrength: 0.44,
  });
  const coconutMat = createCelMaterial(shared, { color: '#925d2c', rimStrength: 0.35, specStrength: 0.4 });
  disposables.push(palmLeafMat, coconutMat);

  const leafGeo = new THREE.PlaneGeometry(0.76, 2.85, 4, 8);
  leafGeo.translate(0, 1.42, 0);
  const lp = leafGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < lp.count; i++) {
    const lx = lp.getX(i);
    const ly = lp.getY(i);
    const t = ly / 2.85;
    const widthProfile = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.92 + 0.14;
    // 椰叶中脉拱起、两侧羽叶微垂
    const vFold = -Math.abs(lx) * 0.26;
    lp.setX(i, lx * widthProfile);
    lp.setZ(i, t * t * 1.28 + vFold);
  }
  leafGeo.computeVertexNormals();
  disposables.push(leafGeo);

  const palmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, 1.25, 0),
    new THREE.Vector3(0.76, 2.55, 0),
    new THREE.Vector3(1.38, 3.85, 0),
    new THREE.Vector3(1.95, 4.85, 0),
  ]);
  const palmTrunkGeo = new THREE.TubeGeometry(palmCurve, 20, 0.16, 10, false);
  // 树干自下而上自然收细
  const ptp = palmTrunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ptp.count; i++) {
    const py = ptp.getY(i);
    const t = Math.max(0, Math.min(1, py / 4.85));
    const centerOnCurve = palmCurve.getPoint(t);
    const taper = 1.25 - t * 0.52 + Math.sin(t * 36) * 0.04; // 自带椰树环纹竹节凹凸！
    ptp.setX(i, centerOnCurve.x + (ptp.getX(i) - centerOnCurve.x) * taper);
    ptp.setZ(i, centerOnCurve.z + (ptp.getZ(i) - centerOnCurve.z) * taper);
  }
  palmTrunkGeo.computeVertexNormals();
  disposables.push(palmTrunkGeo);

  const addPalmTree = (tx: number, tz: number, leanAngle: number, scale = 1) => {
    const ty = getTerrainHeight(tx, tz);
    const g = new THREE.Group();
    g.position.set(tx, ty - 0.14, tz);
    g.rotation.y = leanAngle;
    g.scale.setScalar(scale);

    const trunkMesh = new THREE.Mesh(palmTrunkGeo, woodMat);
    trunkMesh.castShadow = true;
    g.add(trunkMesh);

    const crown = new THREE.Group();
    crown.position.set(1.96, 4.86, 0);
    for (let k = 0; k < 11; k++) {
      const leaf = new THREE.Mesh(leafGeo, palmLeafMat);
      leaf.userData.noOutline = true;
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = (k / 11) * Math.PI * 2;
      leaf.rotation.x = 0.56 + (k % 3) * 0.18;
      leaf.castShadow = true;
      crown.add(leaf);
    }
    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2;
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), coconutMat);
      nut.scale.set(1, 1.18, 1);
      nut.position.set(Math.cos(a) * 0.22, -0.16, Math.sin(a) * 0.22);
      crown.add(nut);
    }
    g.add(crown);
    treesRoot.add(g);

    collision.addCylinder({
      id: `palm_${tx}_${tz}`,
      cx: tx,
      cz: tz,
      radius: 0.35 * scale,
      minY: ty - 0.2,
      maxY: ty + 3.8 * scale,
      blocksCamera: false,
    });
  };

  // 原神蒙德/层岩风格分层山岩簇 + 发光「萃凝水晶矿（Crystal Chunk）」！（彻底告别十二面体几何球！）
  const rockLightMat = createCelMaterial(shared, { color: '#9aa3ad', rimStrength: 0.32 });
  const rockDarkMat = createCelMaterial(shared, { color: '#6e7785', rimStrength: 0.28 });
  const crystalCyanMat = createCelMaterial(shared, {
    color: '#7dd3fc',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.35,
    rimStrength: 0.65,
    specStrength: 0.95,
  });
  const crystalVioletMat = createCelMaterial(shared, {
    color: '#d8b4fe',
    emissive: '#9333ea',
    emissiveIntensity: 1.25,
    rimStrength: 0.65,
    specStrength: 0.95,
  });
  const rockSlabGeo = new RoundedBoxGeometry(1.4, 0.95, 1.15, 3, 0.16);
  const crystalPrismGeo = new THREE.CylinderGeometry(0.02, 0.18, 1.05, 6);
  disposables.push(rockLightMat, rockDarkMat, crystalCyanMat, crystalVioletMat, rockSlabGeo, crystalPrismGeo);

  [
    [-12, 16, 1.25],
    [18, 18, 1.1],
    [-26, 12, 1.5],
    [22, -18, 1.45],
    [-14, -22, 1.35],
    [16, -42, 1.65],
    [-16, -42, 1.55],
  ].forEach(([rx, rz, sc], idx) => {
    const ry = getTerrainHeight(rx, rz);
    const rg = new THREE.Group();
    rg.position.set(rx, ry - 0.08, rz);
    rg.rotation.y = idx * 1.15;
    rg.scale.setScalar(sc);

    // 三块高低错落的斜切岩层
    const mainSlab = new THREE.Mesh(rockSlabGeo, rockLightMat);
    mainSlab.position.set(0, 0.42, 0);
    mainSlab.rotation.set(0.12, 0.2, -0.14);
    mainSlab.castShadow = true;
    mainSlab.receiveShadow = true;
    rg.add(mainSlab);

    const sideSlab = new THREE.Mesh(rockSlabGeo, rockDarkMat);
    sideSlab.scale.set(0.75, 0.68, 0.82);
    sideSlab.position.set(0.62, 0.26, 0.36);
    sideSlab.rotation.set(-0.16, 0.65, 0.22);
    sideSlab.castShadow = true;
    rg.add(sideSlab);

    const mossCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.95, 0.22, 0.82, 2, 0.08),
      createCelMaterial(shared, { color: '#6fc25e', rimStrength: 0.35 }),
    );
    mossCap.position.set(-0.06, 0.84, -0.02);
    mossCap.rotation.set(0.12, 0.2, -0.14);
    rg.add(mossCap);

    // 岩缝间生长的原神发光六棱水晶矿簇！
    const cMat = idx % 2 === 0 ? crystalCyanMat : crystalVioletMat;
    for (const [cx, cy, cz, rxRot, rzRot, cScale] of [
      [0.42, 0.75, -0.18, 0.32, -0.38, 1.0],
      [0.64, 0.62, 0.05, -0.25, -0.58, 0.76],
      [0.26, 0.68, 0.14, 0.44, 0.24, 0.65],
    ]) {
      const shard = new THREE.Mesh(crystalPrismGeo, cMat);
      shard.userData.noOutline = true;
      shard.position.set(cx, cy, cz);
      shard.rotation.set(rxRot, idx, rzRot);
      shard.scale.setScalar(cScale);
      rg.add(shard);
    }

    treesRoot.add(rg);
    collision.addCylinder({
      id: `rock_${idx}`,
      cx: rx,
      cz: rz,
      radius: sc * 1.05,
      minY: ry - 0.5,
      maxY: ry + sc * 0.95,
      walkableTop: true,
      blocksCamera: false,
    });
  });

  [
    [18, -3, 1.15],
    [17, -14, 1.05],
    [5, -18, 0.95],
  ].forEach(([x, z, s]) => addOrganicTree(x, z, s, 'sakura'));
  [
    [-16, 12, 1.1],
    [22, 16, 1.2],
    [43, 10, 1.25],
    [41, -4, 1.15],
    [24, 18, 1.1],
    [46, 2, 1.3],
    [-18, -14, 1.15],
    [17, -20, 1.15],
  ].forEach(([x, z, s]) => addOrganicTree(x, z, s, 'mondstadt'));
  [
    [-46, -6, 1.35],
    [-45, 5, 1.2],
    [-31, -9, 1.25],
  ].forEach(([x, z, s]) => addOrganicTree(x, z, s, 'vangogh'));

  addPalmTree(-7.2, 39.5, 0.6, 1.12);
  addPalmTree(3.5, 42.0, 3.8, 1.04);
  addPalmTree(-6.5, 44.0, 1.4, 0.96);
  addPalmTree(4.6, 37.5, 2.7, 1.08);
  addPalmTree(-9.5, 25.0, 0.4, 1.12);
  addPalmTree(6.5, 24.5, 2.9, 1.08);

  // 仅为树干与山岩施加纤细手绘描边（所有树冠与椰叶均标记 noOutline 保持柔和插画层次！）
  applyAnimeOutlines(treesRoot, shared, disposables, { thickness: 0.018, color: '#2b222c' });
  scene.add(treesRoot);

  // ==================== 3. 四大城市与海岛高精度原神标准三渲二建筑街区 ====================
  const districts = buildDetailedDistricts(scene, shared, collision, interactables, pointLights, disposables);

  // 奇异博士至尊法阵门 + 原神秘境雕花三叶结圆坛底座 (0, -12)
  const portalY = getTerrainHeight(STRANGE_PORTAL_ENTRY.x, STRANGE_PORTAL_ENTRY.z);
  const portalGroup = new THREE.Group();
  portalGroup.position.set(STRANGE_PORTAL_ENTRY.x, portalY + 2.55, STRANGE_PORTAL_ENTRY.z);

  const portalDais = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.45, 2.2, 28), stoneMat);
  portalDais.position.y = -3.52;
  portalDais.receiveShadow = true;
  portalGroup.add(portalDais);

  const portalInlay = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.08, 28), altarFloorMat);
  portalInlay.position.y = -2.41;
  portalInlay.receiveShadow = true;
  portalGroup.add(portalInlay);

  for (const px of [-2.85, 2.85]) {
    const obelisk = new THREE.Mesh(new RoundedBoxGeometry(0.48, 2.1, 0.48, 2, 0.05), creamStoneMat);
    obelisk.position.set(px, -1.4, 0);
    obelisk.castShadow = true;
    portalGroup.add(obelisk);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
    cap.position.set(px, -0.15, 0);
    portalGroup.add(cap);
  }
  applyAnimeOutlines(portalGroup, shared, disposables, { thickness: 0.02 });

  const runeTex = createStrangeRuneTexture();
  disposables.push(runeTex);
  const runeMat = new THREE.MeshBasicMaterial({
    map: runeTex,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const portalRuneA = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), runeMat);
  portalRuneA.userData.noOutline = true;
  portalGroup.add(portalRuneA);
  const portalRuneB = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), runeMat);
  portalRuneB.userData.noOutline = true;
  portalRuneB.position.z = 0.08;
  portalGroup.add(portalRuneB);

  const portalLight = new THREE.PointLight('#fb923c', 2.4, 15, 1.6);
  portalGroup.add(portalLight);
  pointLights.push(portalLight);
  scene.add(portalGroup);

  // 原神巨型流光「苍天风晶蝶 / 浮空云鳐」（彻底替换旧版长方体砖块翅膀，改为流线鎏金晶翼！）
  const mantaGroup = new THREE.Group();
  const crystalflyCoreMat = createCelMaterial(shared, {
    color: '#e0f2fe',
    emissive: '#38bdf8',
    emissiveIntensity: 0.85,
    rimStrength: 0.6,
  });
  const crystalflyWingMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#22d3ee',
    emissiveIntensity: 0.95,
    transparent: true,
    opacity: 0.84,
    roughness: 0.15,
    side: THREE.DoubleSide,
  });
  disposables.push(crystalflyCoreMat, crystalflyWingMat);

  // 梭形晶核躯体 + 额前鎏金冠角 + 双飘带尾羽
  const mantaBody = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), crystalflyCoreMat);
  mantaBody.scale.set(0.85, 0.55, 2.6);
  mantaBody.userData.noOutline = true;
  mantaGroup.add(mantaBody);

  const mantaCrest = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 8, 20), goldMat);
  mantaCrest.rotation.x = Math.PI / 2;
  mantaCrest.position.set(0, 0.15, 0.45);
  mantaGroup.add(mantaCrest);

  for (const sx of [-1, 1]) {
    const streamerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.18, 0, -1.1),
      new THREE.Vector3(sx * 0.45, -0.12, -2.4),
      new THREE.Vector3(sx * 0.25, 0.14, -3.8),
    ]);
    const stGeo = new THREE.TubeGeometry(streamerCurve, 14, 0.04, 6, false);
    disposables.push(stGeo);
    const stMesh = new THREE.Mesh(stGeo, goldMat);
    stMesh.userData.noOutline = true;
    mantaGroup.add(stMesh);
  }

  // 流线蝶翼 ExtrudeGeometry（右侧基准 +X，左侧镜像 -X）
  const createSculptedSkyWing = (side: -1 | 1): THREE.Mesh => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.55);
    sh.bezierCurveTo(side * 1.15, 1.35, side * 2.65, 1.1, side * 3.35, 0.25);
    sh.bezierCurveTo(side * 2.95, -0.38, side * 2.05, -0.45, side * 1.65, -0.78);
    sh.bezierCurveTo(side * 1.15, -1.32, side * 0.42, -1.05, 0, -0.48);
    sh.closePath();
    const wGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
    wGeo.rotateX(-Math.PI / 2);
    disposables.push(wGeo);
    const wingMesh = new THREE.Mesh(wGeo, crystalflyWingMat);
    wingMesh.userData.noOutline = true;

    // 蝶翼前缘鎏金翼脉弧线
    const veinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.03, -0.45),
      new THREE.Vector3(side * 1.35, 0.05, -0.92),
      new THREE.Vector3(side * 3.18, 0.03, -0.22),
    ]);
    const veinGeo = new THREE.TubeGeometry(veinCurve, 14, 0.035, 6, false);
    disposables.push(veinGeo);
    const vein = new THREE.Mesh(veinGeo, goldMat);
    vein.userData.noOutline = true;
    wingMesh.add(vein);
    return wingMesh;
  };

  const mantaRightWing = createSculptedSkyWing(1);
  mantaRightWing.position.set(0.28, 0.02, 0.15);
  mantaGroup.add(mantaRightWing);

  const mantaLeftWing = createSculptedSkyWing(-1);
  mantaLeftWing.position.set(-0.28, 0.02, 0.15);
  mantaGroup.add(mantaLeftWing);
  scene.add(mantaGroup);

  // ==================== 4. 霍格沃茨 9¾ 哥特古堡庭院（蒙德大教堂×英伦哥特原神标准重构！）(34, 5) ====================
  const hgX = 34;
  const hgZ = 5;
  const hgY = getTerrainHeight(hgX, hgZ);
  const hgYaw = -Math.PI * 0.38;
  const hgGroup = new THREE.Group();
  hgGroup.position.set(hgX, hgY, hgZ);
  hgGroup.rotation.y = hgYaw;

  const hgTopLocal = 0.18;
  const hgBase = new THREE.Mesh(new RoundedBoxGeometry(11.2, 2.6, 9.2, 3, 0.1), stoneMat);
  hgBase.position.set(-0.6, hgTopLocal - 1.3, 0.9);
  hgBase.receiveShadow = true;
  hgGroup.add(hgBase);

  // 庭院石砖雕花围边腰线
  const hgCurb = new THREE.Mesh(new RoundedBoxGeometry(11.45, 0.22, 9.45, 2, 0.05), creamStoneMat);
  hgCurb.position.set(-0.6, hgTopLocal - 0.08, 0.9);
  hgGroup.add(hgCurb);

  collision.addLocalOBB('hogwarts_courtyard_obb', hgX, hgY, hgZ, hgYaw, -0.6, hgTopLocal - 2.6, 0.9, 11.2, 2.6, 9.2, 0, {
    walkableTop: true,
    blocksCamera: false,
  });

  // 左翼哥特式天文钟楼尖塔（底座斜坡裙墙 + 悬挑石托齿饰 + 哥特尖拱花窗 + 天文金钟盘 + 阁楼老虎窗 + 鎏金星象风向标！）
  const turret = new THREE.Group();
  turret.position.set(-4.55, hgTopLocal, -0.85);

  const turretPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.78, 1.35, 16), stoneMat);
  turretPlinth.position.y = 0.67;
  turretPlinth.castShadow = true;
  turret.add(turretPlinth);

  const turretBody = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.48, 6.6, 16), redBrickMat);
  turretBody.position.y = 4.5;
  turretBody.castShadow = true;
  turret.add(turretBody);

  // 中层石雕腰线与顶部哥特悬挑垛口（Machicolations）
  const midBelt = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.26, 16), creamStoneMat);
  midBelt.position.y = 4.4;
  turret.add(midBelt);

  const corbelRing = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.42, 0.58, 16), stoneMat);
  corbelRing.position.y = 7.75;
  turret.add(corbelRing);

  for (let c = 0; c < 12; c++) {
    const ca = (c / 12) * Math.PI * 2;
    const merlon = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.42, 0.24, 2, 0.03), creamStoneMat);
    merlon.position.set(Math.cos(ca) * 1.54, 8.15, Math.sin(ca) * 1.54);
    merlon.rotation.y = -ca;
    turret.add(merlon);
  }

  const turretRoof = new THREE.Mesh(new THREE.ConeGeometry(1.82, 4.1, 16), slateRoofMat);
  turretRoof.position.y = 10.1;
  turretRoof.castShadow = true;
  turret.add(turretRoof);

  // 尖顶哥特老虎窗（Spire Dormer）+ 塔尖星芒风向标
  const dormer = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.88, 0.95, 2, 0.04), creamStoneMat);
  dormer.position.set(0, 9.15, 1.12);
  turret.add(dormer);
  const dormerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.65, 4), slateRoofMat);
  dormerRoof.rotation.y = Math.PI / 4;
  dormerRoof.position.set(0, 9.85, 1.15);
  turret.add(dormerRoof);

  const spireRod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 1.35, 8), goldMat);
  spireRod.position.y = 12.55;
  turret.add(spireRod);
  const spireStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
  spireStar.position.y = 13.25;
  turret.add(spireStar);

  // 立体哥特石框发光花窗 + 天文塔金边大钟
  const warmWinMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#f59e0b', emissiveIntensity: 2.0 });
  disposables.push(warmWinMat);
  for (const [wy, rotY] of [
    [2.85, 0],
    [5.65, 0],
    [5.65, Math.PI * 0.5],
    [5.65, -Math.PI * 0.5],
  ]) {
    const wg = new THREE.Group();
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new RoundedBoxGeometry(0.76, 1.32, 0.18, 2, 0.04), creamStoneMat);
    frame.position.set(0, wy, 1.42);
    wg.add(frame);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 1.05), warmWinMat);
    pane.userData.noOutline = true;
    pane.position.set(0, wy, 1.52);
    wg.add(pane);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.06, 0.06), darkMetalMat);
    mullion.position.set(0, wy, 1.53);
    wg.add(mullion);
    turret.add(wg);
  }

  // 哥特天文钟面
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 10, 24), goldMat);
  clockRim.position.set(0, 7.05, 1.48);
  turret.add(clockRim);
  const clockDial = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 24),
    new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#0f172a', emissiveIntensity: 0.5 }),
  );
  clockDial.userData.noOutline = true;
  clockDial.position.set(0, 7.05, 1.49);
  turret.add(clockDial);
  const handA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.04), goldMat);
  handA.position.set(0, 7.18, 1.52);
  turret.add(handA);
  const handB = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.04), goldMat);
  handB.position.set(0.11, 7.05, 1.52);
  turret.add(handB);

  hgGroup.add(turret);
  collision.addLocalCylinder('hogwarts_turret', hgX, hgY, hgZ, hgYaw, -4.55, hgTopLocal, -0.85, 1.62, 12.2);

  // 9¾ 红砖高架拱桥（附阶梯扶壁 Buttresses + 维多利亚铸铁站台壁灯 + 桥顶石垛口！）
  for (const px of [-2.6, 2.6]) {
    const pier = new THREE.Mesh(new RoundedBoxGeometry(1.48, 4.35, 1.62, 3, 0.08), redBrickMat);
    pier.position.set(px, hgTopLocal + 2.17, 0);
    pier.castShadow = true;
    hgGroup.add(pier);

    // 阶梯哥特石扶壁
    const buttress = new THREE.Mesh(new RoundedBoxGeometry(0.52, 2.8, 1.95, 2, 0.05), stoneMat);
    buttress.position.set(px + (px < 0 ? -0.78 : 0.78), hgTopLocal + 1.4, 0);
    hgGroup.add(buttress);

    const cap = new THREE.Mesh(new RoundedBoxGeometry(1.76, 0.38, 1.82, 2, 0.04), creamStoneMat);
    cap.position.set(px, hgTopLocal + 4.35, 0);
    hgGroup.add(cap);

    // 英伦国王十字车站复古锻铁壁灯
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.55), darkMetalMat);
    bracket.position.set(px, hgTopLocal + 3.45, 0.96);
    hgGroup.add(bracket);
    const stationLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.36, 6), warmWinMat);
    stationLantern.userData.noOutline = true;
    stationLantern.position.set(px, hgTopLocal + 3.28, 1.18);
    hgGroup.add(stationLantern);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 6), darkMetalMat);
    lanternCap.position.set(px, hgTopLocal + 3.52, 1.18);
    hgGroup.add(lanternCap);

    collision.addLocalOBB(`hogwarts_pier_${px}`, hgX, hgY, hgZ, hgYaw, px, hgTopLocal, 0, 1.6, 4.5, 1.72);
  }

  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    const vx = Math.cos(a) * 2.25;
    const vy = hgTopLocal + 4.1 + Math.sin(a) * 2.0;
    const isKeystone = i === 5;
    const block = new THREE.Mesh(
      new RoundedBoxGeometry(isKeystone ? 0.84 : 0.72, isKeystone ? 1.02 : 0.85, isKeystone ? 1.58 : 1.45, 2, 0.05),
      isKeystone ? creamStoneMat : i % 2 === 0 ? redBrickMat : stoneMat,
    );
    block.position.set(vx, vy, 0);
    block.rotation.z = a - Math.PI / 2;
    block.castShadow = true;
    hgGroup.add(block);
  }

  const topWall = new THREE.Mesh(new RoundedBoxGeometry(7.6, 0.78, 1.66, 3, 0.08), stoneMat);
  topWall.position.set(0, hgTopLocal + 6.32, 0);
  hgGroup.add(topWall);
  // 桥顶哥特女墙垛口
  for (let mx = -3.3; mx <= 3.3; mx += 1.1) {
    const crenel = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.42, 0.32, 2, 0.03), creamStoneMat);
    crenel.position.set(mx, hgTopLocal + 6.9, 0.64);
    hgGroup.add(crenel);
  }
  collision.addLocalOBB('hogwarts_arch_top', hgX, hgY, hgZ, hgYaw, 0, hgTopLocal + 5.6, 0, 7.6, 1.25, 1.68, 0, {
    walkableTop: true,
  });

  // 名场面精雕：半截穿入 9¾ 红砖柱的锻铁行李推车 + 双层黄铜扣皮箱 + 镂空金笼中的雪白猫头鹰「海德薇」！
  const trolley = new THREE.Group();
  trolley.position.set(2.6, hgTopLocal, 0.96);
  const cartDeck = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.09, 0.78, 2, 0.02), darkMetalMat);
  cartDeck.position.y = 0.28;
  trolley.add(cartDeck);
  for (const wx of [-0.38, 0.38]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 16), darkMetalMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(wx, 0.16, 0.22);
    trolley.add(wheel);
    const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8), darkMetalMat);
    upright.position.set(wx, 0.62, 0.34);
    trolley.add(upright);
  }
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), darkMetalMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 0.95, 0.36);
  trolley.add(handleBar);

  const leatherMat = createCelMaterial(shared, { color: '#7c2d12', rimStrength: 0.34 });
  const greenTrunkMat = createCelMaterial(shared, { color: '#14532d', rimStrength: 0.34 });
  disposables.push(leatherMat, greenTrunkMat);

  const trunk1 = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.36, 0.56, 2, 0.04), leatherMat);
  trunk1.position.set(0, 0.5, 0.04);
  trolley.add(trunk1);
  for (const sx of [-0.24, 0.24]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.58), goldMat);
    strap.position.set(sx, 0.5, 0.04);
    trolley.add(strap);
  }
  const trunk2 = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.26, 0.44, 2, 0.03), greenTrunkMat);
  trunk2.position.set(-0.04, 0.8, 0.05);
  trunk2.rotation.y = 0.12;
  trolley.add(trunk2);

  // 笼中雪鸮海德薇（Hedwig）+ 金丝拱顶鸟笼
  const cageGroup = new THREE.Group();
  cageGroup.position.set(0.06, 1.12, 0.08);
  const cageBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 14), goldMat);
  cageBase.position.y = -0.18;
  cageGroup.add(cageBase);
  for (let b = 0; b < 4; b++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.014, 6, 18), goldMat);
    hoop.rotation.y = (b / 4) * Math.PI;
    cageGroup.add(hoop);
  }
  const owlWhiteMat = createCelMaterial(shared, { color: '#f8fafc', rimStrength: 0.4 });
  disposables.push(owlWhiteMat);
  const owlBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), owlWhiteMat);
  owlBody.scale.set(0.9, 1.25, 0.9);
  owlBody.position.y = -0.04;
  cageGroup.add(owlBody);
  const owlHead = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), owlWhiteMat);
  owlHead.position.set(0, 0.09, 0.02);
  cageGroup.add(owlHead);
  trolley.add(cageGroup);
  hgGroup.add(trolley);

  // 格兰芬多绯红金边双挂旗 + 9¾ 复古锻铁铭牌
  const bannerMat = createCelMaterial(shared, { color: '#b91c1c', side: THREE.DoubleSide });
  disposables.push(bannerMat);
  for (const bx of [-2.6, 2.6]) {
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 2.25), bannerMat);
    ban.userData.noOutline = true;
    ban.position.set(bx, hgTopLocal + 2.35, 0.84);
    hgGroup.add(ban);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.25), goldMat);
    stripe.userData.noOutline = true;
    stripe.position.set(bx, hgTopLocal + 2.35, 0.86);
    hgGroup.add(stripe);
  }

  const sign934Tex = createPlatform934Texture();
  disposables.push(sign934Tex);
  const signBacking = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.16, 32), goldMat);
  signBacking.rotation.x = Math.PI / 2;
  signBacking.position.set(0, hgTopLocal + 6.32, 0.88);
  hgGroup.add(signBacking);
  const signFaceMat = createCelMaterial(shared, { map: sign934Tex, rimStrength: 0.2 });
  disposables.push(signFaceMat);
  const signFront = new THREE.Mesh(new THREE.CircleGeometry(0.96, 32), signFaceMat);
  signFront.userData.noOutline = true;
  signFront.position.set(0, hgTopLocal + 6.32, 0.98);
  hgGroup.add(signFront);
  const signBack = new THREE.Mesh(new THREE.CircleGeometry(0.96, 32), signFaceMat);
  signBack.userData.noOutline = true;
  signBack.rotation.y = Math.PI;
  signBack.position.set(0, hgTopLocal + 6.32, 0.78);
  hgGroup.add(signBack);

  // 分院帽雕花石台 + 悬浮摊开魔法禁书讲台 + 炭火三足魔药大坩埚！
  const hatPed = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.86, 1.25, 16), creamStoneMat);
  hatPed.position.set(0.3, hgTopLocal + 0.62, 2.55);
  hatPed.castShadow = true;
  hgGroup.add(hatPed);
  const hatTrimRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 8, 20), goldMat);
  hatTrimRing.rotation.x = Math.PI / 2;
  hatTrimRing.position.set(0.3, hgTopLocal + 1.24, 2.55);
  hgGroup.add(hatTrimRing);
  collision.addLocalCylinder('hogwarts_hat_pedestal', hgX, hgY, hgZ, hgYaw, 0.3, hgTopLocal, 2.55, 0.84, 1.85, {
    blocksCamera: false,
  });

  const hatMat = createCelMaterial(shared, { color: '#5c3824', rimStrength: 0.36 });
  disposables.push(hatMat);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.9, 0.1, 18), hatMat);
  hatBrim.position.set(0.3, hgTopLocal + 1.3, 2.55);
  hgGroup.add(hatBrim);
  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 8, 18), goldMat);
  hatBand.rotation.x = Math.PI / 2;
  hatBand.position.set(0.3, hgTopLocal + 1.36, 2.55);
  hgGroup.add(hatBand);
  const hatMid = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.78, 14), hatMat);
  hatMid.position.set(0.3, hgTopLocal + 1.7, 2.55);
  hatMid.rotation.z = -0.14;
  hgGroup.add(hatMid);
  const hatTip = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.58, 12), hatMat);
  hatTip.position.set(0.53, hgTopLocal + 2.1, 2.55);
  hatTip.rotation.z = -0.72;
  hgGroup.add(hatTip);

  // 魔法讲台与摊开的发光符文魔导书（原神法器质感！）
  const lectern = new THREE.Group();
  lectern.position.set(1.38, hgTopLocal, 3.65);
  lectern.rotation.y = -0.45;
  const lecPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, 1.05, 10), woodMat);
  lecPost.position.y = 0.52;
  lectern.add(lecPost);
  const lecDesk = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.08, 0.48, 2, 0.02), woodMat);
  lecDesk.position.y = 1.06;
  lecDesk.rotation.x = 0.35;
  lectern.add(lecDesk);
  const pageMat = new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fde68a', emissiveIntensity: 0.9 });
  disposables.push(pageMat);
  for (const pxSide of [-1, 1]) {
    const page = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.04, 0.38, 2, 0.01), pageMat);
    page.position.set(pxSide * 0.14, 1.16, 0.02);
    page.rotation.set(0.35, 0, -pxSide * 0.18);
    lectern.add(page);
  }
  hgGroup.add(lectern);

  // 三足炭火翠绿魔药坩埚 + 木柄搅拌勺 + 升腾气泡
  const cauldron = new THREE.Group();
  cauldron.position.set(2.35, hgTopLocal, 2.85);
  const emberBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.52, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#ea580c', emissiveIntensity: 2.2 }),
  );
  emberBed.userData.noOutline = true;
  emberBed.position.y = 0.06;
  cauldron.add(emberBed);
  for (let l = 0; l < 3; l++) {
    const la = (l / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.38, 8), darkMetalMat);
    leg.position.set(Math.cos(la) * 0.38, 0.2, Math.sin(la) * 0.38);
    leg.rotation.z = Math.cos(la) * 0.25;
    cauldron.add(leg);
  }
  const potBody = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), darkMetalMat);
  potBody.scale.y = 0.82;
  potBody.position.y = 0.56;
  cauldron.add(potBody);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.08, 8, 22), darkMetalMat);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.92;
  cauldron.add(potRim);
  for (const hx of [-0.58, 0.58]) {
    const handleRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 14), goldMat);
    handleRing.position.set(hx, 0.66, 0);
    cauldron.add(handleRing);
  }
  const potionMat = new THREE.MeshStandardMaterial({ color: '#6ee7b7', emissive: '#10b981', emissiveIntensity: 2.3 });
  disposables.push(potionMat);
  const potionLiquid = new THREE.Mesh(new THREE.CircleGeometry(0.47, 20), potionMat);
  potionLiquid.userData.noOutline = true;
  potionLiquid.rotation.x = -Math.PI / 2;
  potionLiquid.position.y = 0.93;
  cauldron.add(potionLiquid);
  for (const [bx, by, bz, br] of [
    [-0.14, 0.98, 0.08, 0.07],
    [0.16, 1.04, -0.1, 0.055],
    [0.02, 1.14, 0.12, 0.045],
  ]) {
    const bub = new THREE.Mesh(new THREE.SphereGeometry(br, 10, 10), potionMat);
    bub.userData.noOutline = true;
    bub.position.set(bx, by, bz);
    cauldron.add(bub);
  }
  const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.72, 8), woodMat);
  ladle.position.set(-0.22, 1.12, -0.15);
  ladle.rotation.set(0.32, 0, 0.36);
  cauldron.add(ladle);

  hgGroup.add(cauldron);
  collision.addLocalCylinder('hogwarts_cauldron', hgX, hgY, hgZ, hgYaw, 2.35, hgTopLocal, 2.85, 0.66, 1.1, {
    blocksCamera: false,
  });

  // 雕花黄铜底座 + 高模流线 S 弯红木「光轮 2000 魔法飞天扫帚」悬浮展示架！
  const broomStand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.24, 14), creamStoneMat);
  broomStand.position.set(-2.35, hgTopLocal + 0.12, 2.55);
  hgGroup.add(broomStand);
  const broomHalo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.03, 8, 22), goldMat);
  broomHalo.rotation.x = Math.PI / 2;
  broomHalo.position.set(-2.35, hgTopLocal + 0.26, 2.55);
  hgGroup.add(broomHalo);

  const hogwartsBroomProp = buildSculptedNimbusBroom(shared, disposables);
  hogwartsBroomProp.position.set(-2.35, hgTopLocal + 1.45, 2.55);
  hogwartsBroomProp.rotation.set(0.08, Math.PI * 0.62, 0.1);
  hgGroup.add(hogwartsBroomProp);

  const hogwartsCandles: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = [];
  const flameMat = new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fbbf24', emissiveIntensity: 2.4 });
  disposables.push(flameMat);
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const a = (i / 14) * Math.PI * 2;
    const rad = 2.6 + (i % 3) * 1.15;
    const by = 3.2 + (i % 4) * 0.72;
    cg.position.set(Math.cos(a) * rad, by, Math.sin(a) * rad + 1.1);
    cg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.58, 10), creamStoneMat));
    const fl = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), flameMat);
    fl.userData.noOutline = true;
    fl.scale.set(0.7, 1.6, 0.7);
    fl.position.y = 0.37;
    cg.add(fl);
    hgGroup.add(cg);
    hogwartsCandles.push({ mesh: cg, baseY: by, phase: i * 0.85 });
  }

  const snitchGroup = new THREE.Group();
  snitchGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), goldMat));
  const swMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fde047',
    emissiveIntensity: 1.5,
    side: THREE.DoubleSide,
  });
  disposables.push(swMat);
  const swGeo = new THREE.PlaneGeometry(0.6, 0.18);
  swGeo.translate(0.3, 0, 0);
  disposables.push(swGeo);
  const swR = new THREE.Mesh(swGeo, swMat);
  swR.userData.noOutline = true;
  const swL = new THREE.Mesh(swGeo, swMat);
  swL.userData.noOutline = true;
  swL.rotation.y = Math.PI;
  snitchGroup.add(swR, swL);
  hgGroup.add(snitchGroup);

  const patronusGroup = new THREE.Group();
  patronusGroup.position.set(0.3, 3.2, 2.55);
  patronusGroup.visible = false;
  const patMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#38bdf8',
    emissiveIntensity: 2.3,
    transparent: true,
    opacity: 0.82,
  });
  disposables.push(patMat);
  const patRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.065, 10, 36), patMat);
  patRing.userData.noOutline = true;
  patRing.rotation.x = Math.PI / 2;
  const patCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), patMat);
  patCore.userData.noOutline = true;
  patronusGroup.add(patRing, patCore);
  hgGroup.add(patronusGroup);

  const hgLight = new THREE.PointLight('#fbbf24', 2.0, 18, 1.6);
  hgLight.position.set(0, 4.2, 2.0);
  hgGroup.add(hgLight);
  pointLights.push(hgLight);

  applyAnimeOutlines(hgGroup, shared, disposables, { thickness: 0.021, color: '#2b1c1c' });
  scene.add(hgGroup);

  const [broomWX, broomWZ] = localToWorldDeltaXZ(-2.35, 2.55, hgYaw);
  interactables.push({
    id: 'nimbus_broom_toggle',
    label: '骑乘 / 降落「光轮 2000 飞天扫帚」',
    icon: '🧹',
    category: 'magic',
    x: hgX + broomWX,
    y: hgY + hgTopLocal,
    z: hgZ + broomWZ,
    radius: 3.2,
  });

  const [caulWX, caulWZ] = localToWorldDeltaXZ(2.35, 2.85, hgYaw);
  const cauldronWorldPos = new THREE.Vector3(hgX + caulWX, hgY + hgTopLocal + 0.95, hgZ + caulWZ);
  interactables.push({
    id: 'hogwarts_potion_brew',
    label: '调配福灵剂魔药 · 呼神护卫',
    icon: '🧪',
    category: 'magic',
    x: cauldronWorldPos.x,
    y: cauldronWorldPos.y,
    z: cauldronWorldPos.z,
    radius: 3.1,
  });

  // ==================== 5. 原神正统天空岛（Celestia）· 三叶结圣坛 × 8 柱悬浮断拱遗迹 × 浑天仪 × 六色神圣台座 (0, -48) ====================
  const smX = 0;
  const smZ = -48;
  const smY = getTerrainHeight(smX, smZ);
  const smGroup = new THREE.Group();
  smGroup.position.set(smX, smY, smZ);

  const smTopLocal = 0.55;
  const smFloor = new THREE.Mesh(new THREE.CylinderGeometry(8.0, 9.3, 3.8, 40), stoneMat);
  smFloor.position.y = smTopLocal - 1.9;
  smFloor.receiveShadow = true;
  smGroup.add(smFloor);

  // 天空岛鎏金三叶结星盘大理石镶嵌地面 + 外圈黄金包边环！
  const smMandala = new THREE.Mesh(new THREE.CylinderGeometry(7.72, 7.72, 0.08, 40), altarFloorMat);
  smMandala.position.y = smTopLocal - 0.02;
  smMandala.receiveShadow = true;
  smGroup.add(smMandala);

  const smGoldRim = new THREE.Mesh(new THREE.TorusGeometry(7.92, 0.14, 10, 48), goldMat);
  smGoldRim.rotation.x = Math.PI / 2;
  smGoldRim.position.y = smTopLocal;
  smGroup.add(smGoldRim);

  collision.addCylinder({
    id: 'celestia_altar_plinth',
    cx: smX,
    cz: smZ,
    radius: 8.15,
    minY: smY + smTopLocal - 3.8,
    maxY: smY + smTopLocal,
    walkableTop: true,
    blocksCamera: false,
  });

  // 正南方登天白玉阶 + 两侧白玉护栏与金色星芒柱头
  for (let st = 0; st < 6; st++) {
    const stepY = smTopLocal - (st + 1) * 0.32;
    const stepZ = 7.6 + st * 0.72;
    const step = new THREE.Mesh(new RoundedBoxGeometry(4.8, 1.8, 0.9, 2, 0.04), creamStoneMat);
    step.position.set(0, stepY - 0.9, stepZ);
    smGroup.add(step);

    if (st === 0 || st === 5) {
      for (const sx of [-2.45, 2.45]) {
        const post = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.85, 0.36, 2, 0.04), creamStoneMat);
        post.position.set(sx, stepY + 0.42, stepZ);
        smGroup.add(post);
        const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
        jewel.position.set(sx, stepY + 0.98, stepZ);
        smGroup.add(jewel);
      }
    }

    collision.addOBB({
      id: `celestia_step_obb_${st}`,
      cx: smX,
      cz: smZ + stepZ,
      halfW: 2.4,
      halfD: 0.48,
      minY: smY + stepY - 1.8,
      maxY: smY + stepY,
      yaw: 0,
      walkableTop: true,
      blocksCamera: false,
    });
  }

  // 8 座原神登录界面同款凹槽罗马神殿石柱 + 顶部弧形残垣断拱 + 悬浮黄金神之方块！
  for (let p = 0; p < 8; p++) {
    // 避开正南迎宾主阶梯口 (p=2 -> 90° 即 +Z 方向留空做敞开大门！)
    const a = (p / 8) * Math.PI * 2;
    if (Math.abs(Math.sin(a) - 1) < 0.15) continue;

    const px = Math.cos(a) * 7.15;
    const pz = Math.sin(a) * 7.15;
    const colH = p % 2 === 0 ? 5.8 : 4.5;

    const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.96, 0.38, 0.96, 2, 0.04), creamStoneMat);
    plinth.position.set(px, smTopLocal + 0.19, pz);
    smGroup.add(plinth);

    const ruinCol = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.36, colH, 12), creamStoneMat);
    ruinCol.position.set(px, smTopLocal + 0.38 + colH * 0.5, pz);
    ruinCol.castShadow = true;
    smGroup.add(ruinCol);

    const goldRingLow = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.04, 8, 18), goldMat);
    goldRingLow.rotation.x = Math.PI / 2;
    goldRingLow.position.set(px, smTopLocal + 0.46, pz);
    smGroup.add(goldRingLow);

    const cap = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.34, 1.02, 2, 0.05), goldMat);
    cap.position.set(px, smTopLocal + 0.38 + colH + 0.16, pz);
    smGroup.add(cap);

    // 偶数高柱上方承载断拱石梁与悬浮天理金方块
    if (p % 2 === 0) {
      const lintel = new THREE.Mesh(new RoundedBoxGeometry(2.35, 0.44, 0.72, 2, 0.05), creamStoneMat);
      lintel.position.set(px, smTopLocal + colH + 0.92, pz);
      lintel.rotation.y = -a;
      smGroup.add(lintel);

      const floatCube = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.42, 0.42, 2, 0.04), goldMat);
      floatCube.position.set(px * 0.92, smTopLocal + colH + 1.85, pz * 0.92);
      floatCube.rotation.set(0.6, a, 0.5);
      smGroup.add(floatCube);
    }

    collision.addCylinder({
      id: `celestia_ruin_col_${p}`,
      cx: smX + px,
      cz: smZ + pz,
      radius: 0.48,
      minY: smY + smTopLocal,
      maxY: smY + smTopLocal + colH + 0.65,
      blocksCamera: false,
    });
  }

  const celestiaRing = new THREE.Mesh(new THREE.TorusGeometry(6.15, 0.22, 12, 56), creamStoneMat);
  celestiaRing.rotation.x = Math.PI / 2;
  celestiaRing.position.y = smTopLocal + 7.15;
  smGroup.add(celestiaRing);
  const celestiaGoldHalo = new THREE.Mesh(new THREE.TorusGeometry(6.48, 0.06, 8, 56), goldMat);
  celestiaGoldHalo.rotation.x = Math.PI / 2;
  celestiaGoldHalo.position.y = smTopLocal + 7.15;
  smGroup.add(celestiaGoldHalo);

  // 六色神圣元素/无限宝石雕花束腰台座（原神秘境机关台造型！）
  const infinityColors = ['#3b82f6', '#ef4444', '#a855f7', '#facc15', '#22c55e', '#f97316'];
  const summitBeams: THREE.Mesh[] = [];
  const astrolabeRings: THREE.Mesh[] = [];

  infinityColors.forEach((hex, idx) => {
    const a = (idx / 6) * Math.PI * 2;
    const ox = Math.cos(a) * 5.15;
    const oz = Math.sin(a) * 5.15;

    const pedGroup = new THREE.Group();
    pedGroup.position.set(ox, smTopLocal, oz);

    const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.55, 8), creamStoneMat);
    pBase.position.y = 0.27;
    pedGroup.add(pBase);

    const pShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.45, 8), creamStoneMat);
    pShaft.position.y = 1.75;
    pShaft.castShadow = true;
    pedGroup.add(pShaft);

    const pCollar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 16), goldMat);
    pCollar.rotation.x = Math.PI / 2;
    pCollar.position.y = 2.95;
    pedGroup.add(pCollar);

    const pCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.36, 0.52, 8), creamStoneMat);
    pCrown.position.y = 3.25;
    pedGroup.add(pCrown);

    smGroup.add(pedGroup);

    collision.addCylinder({
      id: `celestia_obelisk_${idx}`,
      cx: smX + ox,
      cz: smZ + oz,
      radius: 0.65,
      minY: smY + smTopLocal,
      maxY: smY + smTopLocal + 3.8,
      blocksCamera: false,
    });

    const gemMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: hex,
      emissiveIntensity: 2.4,
      roughness: 0.15,
    });
    disposables.push(gemMat);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), gemMat);
    gem.userData.noOutline = true;
    gem.scale.set(0.85, 1.28, 0.85);
    gem.position.set(ox, smTopLocal + 4.35, oz);
    smGroup.add(gem);

    const astro = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 8, 24), goldMat);
    astro.position.set(ox, smTopLocal + 4.35, oz);
    smGroup.add(astro);
    astrolabeRings.push(astro);

    const beamMat = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(beamMat);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 36, 12, 1, true), beamMat);
    beam.userData.noOutline = true;
    beam.position.set(ox, smTopLocal + 22, oz);
    beam.visible = false;
    smGroup.add(beam);
    summitBeams.push(beam);
  });

  // 中央天空岛黄金三环星象浑天仪（带四方羽翼支座与星轨珠点！）
  const brazierBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.72, 0.45, 24), creamStoneMat);
  brazierBase.position.y = smTopLocal + 0.22;
  smGroup.add(brazierBase);
  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.32, 0.85, 24), goldMat);
  brazier.position.y = smTopLocal + 0.85;
  smGroup.add(brazier);

  for (let f = 0; f < 4; f++) {
    const fa = (f / 4) * Math.PI * 2;
    const fin = new THREE.Mesh(new RoundedBoxGeometry(0.18, 1.35, 0.65, 2, 0.04), goldMat);
    fin.position.set(Math.cos(fa) * 1.18, smTopLocal + 1.35, Math.sin(fa) * 1.18);
    fin.rotation.y = -fa;
    smGroup.add(fin);
  }

  collision.addCylinder({
    id: 'celestia_center_brazier',
    cx: smX,
    cz: smZ,
    radius: 1.55,
    minY: smY + smTopLocal,
    maxY: smY + smTopLocal + 1.35,
    walkableTop: true,
    blocksCamera: false,
  });

  const armillaryRings: THREE.Mesh[] = [];
  [1.92, 1.52, 1.14].forEach((rad, rIdx) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.068, 10, 40), goldMat);
    ring.position.y = smTopLocal + 3.25;
    for (let n = 0; n < 4; n++) {
      const na = (n / 4) * Math.PI * 2 + rIdx * 0.4;
      const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), goldMat);
      node.position.set(Math.cos(na) * rad, Math.sin(na) * rad, 0);
      ring.add(node);
    }
    smGroup.add(ring);
    armillaryRings.push(ring);
  });

  const beaconMat = new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#facc15', emissiveIntensity: 2.6 });
  disposables.push(beaconMat);
  const beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 1), beaconMat);
  beaconOrb.userData.noOutline = true;
  beaconOrb.position.y = smTopLocal + 3.25;
  smGroup.add(beaconOrb);

  applyAnimeOutlines(smGroup, shared, disposables, { thickness: 0.022, color: '#262134' });
  scene.add(smGroup);

  interactables.push({
    id: 'celestia_armillary_resonance',
    label: '驱动浑天仪 · 六色无限天灯盛典',
    icon: '🌟',
    category: 'magic',
    x: smX,
    y: smY + smTopLocal,
    z: smZ + 2.2,
    radius: 3.8,
  });

  // ==================== 6. 7 枚原神风神瞳式失落光翼 + 5 朵须弥发光弹弹菇 + 4 处风柱 + 孔明灯 ====================
  const wingedLightMeshes = new Map<string, THREE.Group>();
  const wlCoreMat = new THREE.MeshStandardMaterial({ color: '#ecfeff', emissive: '#38bdf8', emissiveIntensity: 2.4 });
  const wlGoldMat = new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fde047', emissiveIntensity: 2.1 });
  const wlBeamMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(wlCoreMat, wlGoldMat, wlBeamMat);

  // 风神瞳流线小羽翼切片
  const oculiWingShape = new THREE.Shape();
  oculiWingShape.moveTo(0, 0);
  oculiWingShape.quadraticCurveTo(0.32, 0.34, 0.58, 0.22);
  oculiWingShape.quadraticCurveTo(0.38, -0.06, 0, -0.14);
  oculiWingShape.closePath();
  const oculiWingGeo = new THREE.ExtrudeGeometry(oculiWingShape, { depth: 0.02, bevelEnabled: false });
  disposables.push(oculiWingGeo);

  for (const wl of WINGED_LIGHTS) {
    const wy = getTerrainHeight(wl.x, wl.z);
    const g = new THREE.Group();
    g.position.set(wl.x, wy + (wl.yOffset ?? 1.15), wl.z);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), wlCoreMat);
    core.scale.set(0.78, 1.45, 0.78);
    g.add(core);

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.03, 8, 28), wlGoldMat);
    ringA.rotation.set(Math.PI * 0.35, 0.4, 0);
    g.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.025, 8, 28), wlCoreMat);
    ringB.rotation.set(-Math.PI * 0.35, -0.4, 0);
    g.add(ringB);

    for (const side of [-1, 1]) {
      const wMesh = new THREE.Mesh(oculiWingGeo, wlGoldMat);
      wMesh.position.set(side * 0.2, 0.05, 0);
      wMesh.scale.x = side;
      wMesh.rotation.z = side * 0.22;
      g.add(wMesh);
    }

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.22, 11, 10, 1, true), wlBeamMat);
    pillar.position.y = 5.5;
    g.add(pillar);
    scene.add(g);
    wingedLightMeshes.set(wl.id, g);
  }

  // 原神须弥风「三相弹弹菇（Bouncy Tri-Lakshana Mushrooms）」：微弯菌柄 + 发光菌褶 + 孢子环纹伞盖 + 伴生小蘑菇！
  const mushroomMeshes = new Map<string, { group: THREE.Group; bounce: number }>();
  const gillMat = createCelMaterial(shared, {
    color: '#fef3c7',
    emissive: '#fde68a',
    emissiveIntensity: 0.45,
    rimStrength: 0.3,
  });
  disposables.push(gillMat);

  for (const m of MUSHROOM_PADS) {
    const my = getTerrainHeight(m.x, m.z);
    const g = new THREE.Group();
    g.position.set(m.x, my, m.z);

    const capTex = createMushroomCapTexture(m.color, '#fef08a');
    disposables.push(capTex);
    const capMat = createCelMaterial(shared, {
      map: capTex,
      emissiveMap: capTex,
      emissive: m.color,
      emissiveIntensity: 0.42,
      rimStrength: 0.48,
    });
    disposables.push(capMat);

    // 柔和束腰菌柄 + 伞下菌环
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, m.height * 0.45, 0.04),
      new THREE.Vector3(0, m.height * 0.9, 0),
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 12, m.radius * 0.26, 12, false);
    disposables.push(stemGeo);
    const stem = new THREE.Mesh(stemGeo, creamStoneMat);
    stem.castShadow = true;
    g.add(stem);

    const collar = new THREE.Mesh(new THREE.ConeGeometry(m.radius * 0.46, 0.24, 14, 1, true), gillMat);
    collar.position.y = m.height * 0.62;
    g.add(collar);

    const underGills = new THREE.Mesh(new THREE.CylinderGeometry(m.radius * 0.94, m.radius * 0.3, 0.22, 20), gillMat);
    underGills.position.y = m.height * 0.84;
    g.add(underGills);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(m.radius, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), capMat);
    cap.scale.y = 0.56;
    cap.position.y = m.height * 0.84;
    cap.castShadow = true;
    g.add(cap);

    // 根部两朵发光伴生小幼菇
    for (const [bx, bz, bSc, tilt] of [
      [m.radius * 0.58, m.radius * 0.32, 0.34, -0.28],
      [-m.radius * 0.48, -m.radius * 0.38, 0.26, 0.32],
    ]) {
      const baby = new THREE.Group();
      baby.position.set(bx, 0, bz);
      baby.rotation.z = tilt;
      baby.scale.setScalar(bSc);
      const bStem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.0, 10), creamStoneMat);
      bStem.position.y = 0.5;
      baby.add(bStem);
      const bCap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
      bCap.scale.y = 0.58;
      bCap.position.y = 0.92;
      baby.add(bCap);
      g.add(baby);
    }

    applyAnimeOutlines(g, shared, disposables, { thickness: 0.017, color: '#241e38' });
    scene.add(g);
    mushroomMeshes.set(m.id, { group: g, bounce: 0 });
  }

  const updraftRibbons: THREE.Group[] = [];
  const windMat = new THREE.MeshBasicMaterial({
    color: '#a7f3d0',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const u of UPDRAFTS) {
    const uy = getTerrainHeight(u.x, u.z);
    const ug = new THREE.Group();
    ug.position.set(u.x, Math.max(WATER_Y, uy), u.z);
    for (let strand = 0; strand < 2; strand++) {
      const pts: THREE.Vector3[] = [];
      const phase0 = strand * Math.PI;
      for (let s = 0; s <= 20; s++) {
        const t = s / 20;
        const ang = phase0 + t * Math.PI * 3.5;
        const rad = u.radius * (0.42 + t * 0.22);
        pts.push(new THREE.Vector3(Math.cos(ang) * rad, 0.6 + t * 11.5, Math.sin(ang) * rad));
      }
      const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.022, 6, false);
      disposables.push(helixGeo);
      const ribbon = new THREE.Mesh(helixGeo, windMat);
      ribbon.userData.noOutline = true;
      ug.add(ribbon);
    }
    scene.add(ug);
    updraftRibbons.push(ug);
  }

  const lanternGeo = new THREE.CylinderGeometry(0.24, 0.17, 0.42, 8);
  const lanternMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fb923c', emissiveIntensity: 2.3 });
  const skyLanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, 28);
  const skyLanternSeeds: Array<{ x: number; y: number; z: number; speed: number; phase: number }> = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const rad = 10 + (i % 5) * 10;
    skyLanternSeeds.push({
      x: Math.cos(a) * rad,
      y: 2 + (i % 6) * 4,
      z: -12 + Math.sin(a) * rad,
      speed: 1.1 + (i % 4) * 0.35,
      phase: i * 1.3,
    });
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    skyLanterns.setMatrixAt(i, dummy.matrix);
  }
  skyLanterns.instanceMatrix.needsUpdate = true;
  scene.add(skyLanterns);

  // ==================== 7. 360° 原神双层分形远山群峰 + 新海诚发光积云海 + 丁达尔体积光 + 花瓣光尘 ====================
  const distantMountainsMat = new THREE.MeshBasicMaterial({
    color: '#88b2e2',
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    fog: false,
  });

  const innerRidgeGeo = createSculptedMountainRingGeo(126, 15, 34, 0.7, false);
  const outerAlpineGeo = createSculptedMountainRingGeo(152, 26, 56, 2.1, true);
  disposables.push(innerRidgeGeo, outerAlpineGeo);

  const innerMountains = new THREE.Mesh(innerRidgeGeo, distantMountainsMat);
  const outerMountains = new THREE.Mesh(outerAlpineGeo, distantMountainsMat);
  scene.add(outerMountains, innerMountains);

  // 新海诚 / 原神发光绵软积云自定义 ShaderMaterial（顶部奶油白高光、底部天青柔影、太阳方向流金银边，绝不发灰！）
  const cloudPuffGeo = createFluffyCloudPuffGeo();
  const cloudShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sky.uniforms.uSunDir,
      uHorizon: sky.uniforms.uHorizon,
      uZenith: sky.uniforms.uZenith,
      uRimColor: shared.uRimColor,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uHorizon;
      uniform vec3 uZenith;
      uniform vec3 uRimColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;
      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float sunLit = clamp(dot(n, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
        float topFactor = smoothstep(-0.32, 0.48, n.y * 0.65 + vLocalY * 0.45);

        // 云底呈现通透空气天蓝色，云顶呈现温暖阳光奶油白
        vec3 shadowCol = mix(uZenith, uHorizon, 0.68) * 0.92;
        vec3 litCol = mix(uHorizon, vec3(1.0, 0.99, 0.96), 0.75) + uRimColor * 0.12;
        float celStep = smoothstep(0.32, 0.62, topFactor * 0.72 + sunLit * 0.38);
        vec3 col = mix(shadowCol, litCol, celStep);

        // 积云边缘逆光银边
        float fresnel = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 2.2);
        col += uRimColor * fresnel * 0.24;

        gl_FragColor = vec4(col, 0.95);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
  disposables.push(cloudPuffGeo, cloudShaderMat);

  const cumulusClouds: Array<{ mesh: THREE.Group; baseX: number; speed: number; phase: number }> = [];
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const a = (i / 14) * Math.PI * 2;
    const rad = 58 + (i % 3) * 24;
    const cx = Math.cos(a) * rad;
    const cy = 28 + (i % 3) * 6.5;
    const cz = Math.sin(a) * rad;
    [
      [0, 0, 0, 5.4, 3.8, 4.4],
      [-4.4, -0.55, 0.7, 3.9, 2.8, 3.4],
      [4.6, -0.6, -0.5, 4.1, 2.9, 3.5],
      [-1.8, 1.45, -0.3, 3.3, 2.7, 3.1],
      [2.1, 1.25, 0.4, 3.1, 2.5, 2.9],
    ].forEach(([ox, oy, oz, sx, sy, sz]) => {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudShaderMat);
      puff.userData.noOutline = true;
      puff.position.set(ox, oy, oz);
      puff.scale.set(sx, sy, sz);
      cg.add(puff);
    });
    cg.position.set(cx, cy, cz);
    cg.lookAt(0, cy, 0);
    scene.add(cg);
    cumulusClouds.push({ mesh: cg, baseX: cx, speed: 0.05 + (i % 3) * 0.02, phase: i * 1.9 });
  }

  const godRayMat = new THREE.MeshBasicMaterial({
    color: '#fff5cf',
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const godRays: THREE.Mesh[] = [];
  [
    [0, 22, -12, 4.2],
    [12, 20, -6, 3.4],
    [-36, 24, -2, 4.4],
    [0, 32, -48, 5.2],
    [-2, 18, 40, 4.0],
  ].forEach(([rx, ry, rz, rad]) => {
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.45, rad * 1.35, 42, 14, 1, true), godRayMat);
    ray.position.set(rx, ry, rz);
    ray.rotation.set(0.18, 0, -0.32);
    scene.add(ray);
    godRays.push(ray);
  });

  const moteGeo = new THREE.PlaneGeometry(0.16, 0.16);
  const moteMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.88 });
  const ambientMotes = new THREE.InstancedMesh(moteGeo, moteMat, 120);
  const ambientMoteSeeds: Array<{ x: number; y: number; z: number; speed: number; phase: number; color: THREE.Color }> = [];
  const moteCols = ['#fffbeb', '#fde047', '#fbcfe8', '#bae6fd', '#a7f3d0'];
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const rad = 3 + ((i * 19) % 58);
    const col = new THREE.Color(moteCols[i % moteCols.length]);
    ambientMoteSeeds.push({
      x: Math.cos(a) * rad,
      y: 2 + (i % 12) * 1.1,
      z: Math.sin(a) * rad,
      speed: 0.7 + (i % 5) * 0.25,
      phase: i * 1.37,
      color: col,
    });
    ambientMotes.setColorAt(i, col);
  }
  if (ambientMotes.instanceColor) ambientMotes.instanceColor.needsUpdate = true;
  scene.add(ambientMotes);
  disposables.push(moteGeo, moteMat, godRayMat, distantMountainsMat, windMat, lanternGeo, lanternMat);

  return {
    ...districts,
    skyUniforms: sky.uniforms,
    terrainUniforms: terrain.uniforms,
    waterUniforms: water.uniforms,
    grassUniforms: grass.uniforms,
    collision,
    interactables,
    portalRuneA,
    portalRuneB,
    mantaGroup,
    mantaLeftWing,
    mantaRightWing,
    snitchGroup,
    snitchWings: [swL, swR],
    hogwartsCandles,
    hogwartsBroomProp,
    patronusGroup,
    cauldronWorldPos,
    armillaryRings,
    summitBeams,
    astrolabeRings,
    skyLanterns,
    skyLanternSeeds,
    wingedLightMeshes,
    mushroomMeshes,
    updraftRibbons,
    ambientMotes,
    ambientMoteSeeds,
    godRays,
    distantMountainsMat,
    cumulusClouds,
    pointLights,
    disposables,
  };
}
