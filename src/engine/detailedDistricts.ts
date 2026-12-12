import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { InteractionCategory } from '../types/world';
import {
  createAnimeRoofTileTexture,
  createCapShieldTexture,
  createCelestiaAltarTexture,
  createCityNeonTexture,
  createKonbiniFasciaTexture,
  createKonbiniShopfrontTexture,
  createMonaLisaTexture,
  createNordicHammerTexture,
  createNycBuildingTexture,
  createSculptedBrickTexture,
  createVanGoghStarryTexture,
  createVendingMachineTexture,
} from './artTextures';
import { SharedCelUniforms, applyAnimeOutlines, createCelMaterial } from './celMaterials';
import { CollisionWorld, localToWorldDeltaXZ } from './collision';
import { createGenshinCompanionNPC } from './skyCharacter';
import { WATER_Y, getTerrainHeight } from './terrain';

export interface WorldInteractableSpot {
  id: string;
  label: string;
  icon: string;
  category: InteractionCategory;
  x: number;
  y: number;
  z: number;
  radius: number;
  seatYaw?: number;
  seatPos?: THREE.Vector3;
}

export interface DetailedDistrictRefs {
  konbiniDoorL: THREE.Mesh;
  konbiniDoorR: THREE.Mesh;
  konbiniDoorBaseLX: number;
  konbiniDoorBaseRX: number;
  konbiniWorldPos: THREE.Vector3;
  acFanMeshes: THREE.Mesh[];
  npcGroup: THREE.Group;
  npcRightArm: THREE.Group;
  npcUpdate?: (time: number, waving: boolean, playerCharId?: 'lumine' | 'furina') => void;
  npcIsLoaded?: () => boolean;
  vanGoghVortex: THREE.Group;
  monaCanvasMat: THREE.MeshToonMaterial;
  monaSmileTex: THREE.CanvasTexture;
  monaWinkTex: THREE.CanvasTexture;
  outriggerBoat: THREE.Group;
  outriggerBaseY: number;
  nycTaxiGroup: THREE.Group;
  nycTaxiHeadlights: THREE.MeshStandardMaterial;
  hydrantPos: THREE.Vector3;
  starkSkyBeam: THREE.Mesh;
  mjolnirGroup: THREE.Group;
  mjolnirBaseY: number;
  thorLightning: THREE.Group;
  capShieldMesh: THREE.Mesh;
}

/**
 * 构建四大城市与海岛原神级高精度三渲二建筑街区 + 注册 100% 防穿模实体碰撞盒与可行走台阶栈桥
 */
export function buildDetailedDistricts(
  scene: THREE.Scene,
  shared: SharedCelUniforms,
  collision: CollisionWorld,
  interactables: WorldInteractableSpot[],
  pointLights: THREE.PointLight[],
  disposables: Array<{ dispose: () => void }>,
): DetailedDistrictRefs {
  const stoneTex = createSculptedBrickTexture('#e7decb', '#bfb29d');
  const redBrickTex = createSculptedBrickTexture('#a4483c', '#6e322b');
  const greyBrickTex = createSculptedBrickTexture('#7a828e', '#525864');
  const roofTileTex = createAnimeRoofTileTexture('#334155', '#1e293b');
  const nycBrickTex = createNycBuildingTexture('#9e5240');
  const nycSlateTex = createNycBuildingTexture('#475c78');
  const altarMedallionTex = createCelestiaAltarTexture();
  const nordicUruTex = createNordicHammerTexture();
  disposables.push(
    stoneTex,
    redBrickTex,
    greyBrickTex,
    roofTileTex,
    nycBrickTex,
    nycSlateTex,
    altarMedallionTex,
    nordicUruTex,
  );

  const stoneMat = createCelMaterial(shared, { map: stoneTex, rimStrength: 0.3 });
  const creamMat = createCelMaterial(shared, { color: '#f4ede1', rimStrength: 0.34 });
  const redBrickMat = createCelMaterial(shared, { map: redBrickTex, rimStrength: 0.32 });
  const greyBrickMat = createCelMaterial(shared, { map: greyBrickTex, rimStrength: 0.3 });
  const roofTileMat = createCelMaterial(shared, { map: roofTileTex, rimStrength: 0.4, specStrength: 0.45 });
  const darkIronMat = createCelMaterial(shared, { color: '#252f3f', rimStrength: 0.38, specStrength: 0.65 });
  const silverMetalMat = createCelMaterial(shared, { color: '#dbe4ef', rimStrength: 0.46, specStrength: 0.88 });
  const goldMat = createCelMaterial(shared, { color: '#eab348', rimStrength: 0.5, specStrength: 0.88 });
  const woodMat = createCelMaterial(shared, { color: '#8a5a38', rimStrength: 0.32 });
  const darkWoodMat = createCelMaterial(shared, { color: '#59361f', rimStrength: 0.3 });
  const bambooMat = createCelMaterial(shared, { color: '#cfa360', rimStrength: 0.35 });
  const thatchMat = createCelMaterial(shared, { color: '#dbb56a', rimStrength: 0.36 });
  const pavementMat = createCelMaterial(shared, { color: '#7d8696', rimStrength: 0.22 });
  const medallionFloorMat = createCelMaterial(shared, {
    map: altarMedallionTex,
    emissiveMap: altarMedallionTex,
    emissive: '#fff4cc',
    emissiveIntensity: 0.18,
    rimStrength: 0.28,
  });
  disposables.push(
    stoneMat,
    creamMat,
    redBrickMat,
    greyBrickMat,
    roofTileMat,
    darkIronMat,
    silverMetalMat,
    goldMat,
    woodMat,
    darkWoodMat,
    bambooMat,
    thatchMat,
    pavementMat,
    medallionFloorMat,
  );

  const toWorld = (gx: number, gy: number, gz: number, yaw: number, lx: number, ly: number, lz: number) => {
    const [dx, dz] = localToWorldDeltaXZ(lx, lz, yaw);
    return new THREE.Vector3(gx + dx, gy + ly, gz + dz);
  };

  /** 构建稻妻×日式精雕石灯笼（石基礎 + 竿柱 + 中台 + 暖光火袋 + 反宇笠顶 + 宝珠） */
  const createStoneShrineLantern = (): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.22, 6), stoneMat);
    base.position.y = 0.11;
    g.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.82, 8), stoneMat);
    post.position.y = 0.62;
    post.castShadow = true;
    g.add(post);
    const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.16, 6), creamMat);
    shelf.position.y = 1.08;
    g.add(shelf);
    const lightBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: '#fff7ed', emissive: '#fb923c', emissiveIntensity: 2.1 }),
    );
    lightBox.userData.noOutline = true;
    lightBox.position.y = 1.32;
    g.add(lightBox);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.28, 6), roofTileMat);
    roof.position.y = 1.62;
    roof.castShadow = true;
    g.add(roof);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), creamMat);
    finial.position.y = 1.8;
    g.add(finial);
    return g;
  };

  // ============================================================================
  // 1. 东京街头 · 24H 微光便利店街区（稻妻×新海诚标准：金属框感应双门 + 室内冰柜与关东煮保温台 + 露天咖啡伞座 + 立体按键自贩机 + 反宇明神鸟居与双石灯笼）
  // ============================================================================
  const kbX = 11.5;
  const kbZ = -7.5;
  const kbY = getTerrainHeight(kbX, kbZ);
  const kbYaw = -Math.PI * 0.28;
  const konbini = new THREE.Group();
  konbini.position.set(kbX, kbY, kbZ);
  konbini.rotation.y = kbYaw;

  const kbPlinthTopLocal = 0.16;
  const kbPlinth = new THREE.Mesh(new RoundedBoxGeometry(11.2, 2.2, 9.4, 3, 0.08), pavementMat);
  kbPlinth.position.set(0, kbPlinthTopLocal - 1.1, 0.9);
  kbPlinth.receiveShadow = true;
  konbini.add(kbPlinth);

  // 人行道浅色花岗岩路缘石
  const kbCurb = new THREE.Mesh(new RoundedBoxGeometry(11.36, 0.18, 0.26, 2, 0.04), creamMat);
  kbCurb.position.set(0, kbPlinthTopLocal - 0.04, 5.48);
  konbini.add(kbCurb);

  collision.addLocalOBB('tokyo_sidewalk_obb', kbX, kbY, kbZ, kbYaw, 0, kbPlinthTopLocal - 2.2, 0.9, 11.2, 2.2, 9.4, 0, {
    walkableTop: true,
    blocksCamera: false,
  });

  const tactileLine = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 0.03, 0.32),
    createCelMaterial(shared, { color: '#facc15', rimStrength: 0.3 }),
  );
  tactileLine.userData.noOutline = true;
  tactileLine.position.set(0, kbPlinthTopLocal + 0.015, 2.95);
  konbini.add(tactileLine);

  for (let z = 0; z < 5; z++) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.035, 1.85),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
    );
    stripe.userData.noOutline = true;
    stripe.position.set(-2.6 + z * 1.3, kbPlinthTopLocal + 0.015, 4.2);
    konbini.add(stripe);
  }

  // 便利店主体墙体 + 底部深灰花岗岩踢脚线 + 门前迎宾地垫
  const kbBackWall = new THREE.Mesh(new RoundedBoxGeometry(7.8, 4.25, 0.55, 2, 0.05), creamMat);
  kbBackWall.position.set(0, 2.25, -2.95);
  kbBackWall.castShadow = true;
  konbini.add(kbBackWall);

  for (const sx of [-3.65, 3.65]) {
    const sideWall = new THREE.Mesh(new RoundedBoxGeometry(0.55, 4.25, 4.95, 2, 0.05), creamMat);
    sideWall.position.set(sx, 2.25, -0.75);
    sideWall.castShadow = true;
    konbini.add(sideWall);
  }

  const baseSkirt = new THREE.Mesh(new RoundedBoxGeometry(7.92, 0.38, 4.98, 2, 0.04), darkIronMat);
  baseSkirt.position.set(0, kbPlinthTopLocal + 0.19, -0.75);
  konbini.add(baseSkirt);

  const welcomeMat = new THREE.Mesh(
    new RoundedBoxGeometry(1.95, 0.04, 0.85, 2, 0.01),
    createCelMaterial(shared, { color: '#0f766e', rimStrength: 0.2 }),
  );
  welcomeMat.position.set(-1.79, kbPlinthTopLocal + 0.02, 2.08);
  konbini.add(welcomeMat);

  // 室内温暖木纹地砖 + 收银台 + 关东煮/肉包暖光玻璃保温柜 + 后排发光冷饮冰柜 + 3D 零食货架！
  const interiorFloor = new THREE.Mesh(
    new THREE.BoxGeometry(6.9, 0.12, 4.4),
    createCelMaterial(shared, { color: '#fde8c8', emissive: '#fef3c7', emissiveIntensity: 0.35 }),
  );
  interiorFloor.position.set(0, kbPlinthTopLocal + 0.06, -0.8);
  konbini.add(interiorFloor);

  const counter = new THREE.Mesh(new RoundedBoxGeometry(2.15, 1.05, 0.78, 2, 0.05), woodMat);
  counter.position.set(-2.0, kbPlinthTopLocal + 0.54, -1.55);
  konbini.add(counter);
  const cashRegister = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.38, 0.38, 2, 0.03), creamMat);
  cashRegister.position.set(-2.35, kbPlinthTopLocal + 1.22, -1.52);
  konbini.add(cashRegister);
  // 发光肉包蒸笼橱（Nikuman Steamer）
  const steamerCase = new THREE.Mesh(
    new RoundedBoxGeometry(0.56, 0.52, 0.44, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: '#fff7ed', emissive: '#fb923c', emissiveIntensity: 1.35 }),
  );
  steamerCase.userData.noOutline = true;
  steamerCase.position.set(-1.45, kbPlinthTopLocal + 1.3, -1.52);
  konbini.add(steamerCase);

  // 后墙冷光饮料冰柜（Chilled Drink Fridge Wall）
  const fridgeCabinet = new THREE.Mesh(
    new RoundedBoxGeometry(2.8, 2.45, 0.42, 2, 0.04),
    new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 0.85 }),
  );
  fridgeCabinet.userData.noOutline = true;
  fridgeCabinet.position.set(1.6, kbPlinthTopLocal + 1.32, -2.42);
  konbini.add(fridgeCabinet);

  const snackColors = ['#ef4444', '#38bdf8', '#22c55e', '#f59e0b', '#f472b6'];
  for (let r = 0; r < 2; r++) {
    const rack = new THREE.Group();
    rack.position.set(1.15, kbPlinthTopLocal, -1.6 + r * 1.15);
    const frame = new THREE.Mesh(new RoundedBoxGeometry(2.95, 1.85, 0.48, 2, 0.04), creamMat);
    frame.position.y = 0.94;
    rack.add(frame);
    for (let lv = 0; lv < 3; lv++) {
      const boxRow = new THREE.Mesh(
        new THREE.BoxGeometry(2.75, 0.25, 0.54),
        createCelMaterial(shared, {
          color: snackColors[(r * 2 + lv) % snackColors.length],
          emissive: snackColors[(r * 2 + lv) % snackColors.length],
          emissiveIntensity: 0.25,
        }),
      );
      boxRow.position.y = 0.45 + lv * 0.52;
      rack.add(boxRow);
    }
    konbini.add(rack);
  }

  // 正立面深色铝框落地橱窗 + 立体金属窗棂
  const fasciaTex = createKonbiniFasciaTexture();
  const shopTex = createKonbiniShopfrontTexture();
  const vendTex = createVendingMachineTexture();
  disposables.push(fasciaTex, shopTex, vendTex);

  const windowFrameOuter = new THREE.Mesh(new RoundedBoxGeometry(4.18, 3.25, 0.16, 2, 0.03), darkIronMat);
  windowFrameOuter.position.set(1.45, 1.98, 1.62);
  konbini.add(windowFrameOuter);

  const rightDisplayWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.96, 3.04),
    new THREE.MeshStandardMaterial({
      map: shopTex,
      emissiveMap: shopTex,
      emissive: '#fffbeb',
      emissiveIntensity: 0.75,
      roughness: 0.16,
    }),
  );
  rightDisplayWindow.userData.noOutline = true;
  rightDisplayWindow.position.set(1.45, 1.98, 1.71);
  konbini.add(rightDisplayWindow);

  // 自动门门头传感器横梁 + 带铝合金全包边框与不锈钢竖拉手的 3D 感应玻璃自动门！
  const doorHeader = new THREE.Mesh(new RoundedBoxGeometry(2.22, 0.26, 0.22, 2, 0.03), darkIronMat);
  doorHeader.position.set(-1.79, 3.06, 1.68);
  konbini.add(doorHeader);

  const glassDoorMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.36,
    transparent: true,
    opacity: 0.65,
    roughness: 0.1,
  });
  disposables.push(glassDoorMat);

  const createSlidingDoor = (xPos: number, handleOffset: number): THREE.Mesh => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.75, 0.07), glassDoorMat);
    door.userData.noOutline = true;
    door.position.set(xPos, 1.56, 1.65);
    // 门扇上下铝合金横档 + 防撞腰条 + 银色竖向门拉手
    for (const fy of [-1.32, 0.05, 1.32]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.1, 0.1), darkIronMat);
      bar.position.y = fy;
      door.add(bar);
    }
    const pullBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 8), silverMetalMat);
    pullBar.position.set(handleOffset, 0.05, 0.07);
    door.add(pullBar);
    konbini.add(door);
    return door;
  };
  const konbiniDoorBaseLX = -2.28;
  const konbiniDoorBaseRX = -1.3;
  const konbiniDoorL = createSlidingDoor(konbiniDoorBaseLX, 0.36);
  const konbiniDoorR = createSlidingDoor(konbiniDoorBaseRX, -0.36);

  // 日系绿白橙立体条纹斜坡遮阳雨棚 + 锻铁斜拉杆
  const awningGroup = new THREE.Group();
  awningGroup.position.set(0, 3.5, 2.2);
  awningGroup.rotation.x = 0.28;
  const awningCols = ['#10b981', '#fffdf8', '#f97316', '#fffdf8', '#10b981', '#fffdf8', '#0ea5e9', '#fffdf8'];
  for (let i = 0; i < 8; i++) {
    const seg = new THREE.Mesh(
      new RoundedBoxGeometry(0.96, 0.12, 1.22, 2, 0.03),
      createCelMaterial(shared, { color: awningCols[i] }),
    );
    seg.position.x = -3.36 + i * 0.96;
    seg.castShadow = true;
    awningGroup.add(seg);
  }
  konbini.add(awningGroup);

  // 屋顶檐口双层压顶线脚 + 发光三色灯箱招牌 + 旋转风扇空调外机！
  const kbRoofSlab = new THREE.Mesh(new RoundedBoxGeometry(8.24, 0.78, 5.7, 3, 0.06), creamMat);
  kbRoofSlab.position.set(0, 4.46, -0.6);
  kbRoofSlab.castShadow = true;
  kbRoofSlab.receiveShadow = true;
  konbini.add(kbRoofSlab);

  const roofCoping = new THREE.Mesh(new RoundedBoxGeometry(8.46, 0.18, 5.92, 2, 0.04), darkIronMat);
  roofCoping.position.set(0, 4.9, -0.6);
  konbini.add(roofCoping);

  const fascia = new THREE.Mesh(
    new THREE.PlaneGeometry(7.85, 0.88),
    new THREE.MeshStandardMaterial({ map: fasciaTex, emissiveMap: fasciaTex, emissive: '#ffffff', emissiveIntensity: 0.88 }),
  );
  fascia.userData.noOutline = true;
  fascia.position.set(0, 4.46, 2.28);
  konbini.add(fascia);

  const acFanMeshes: THREE.Mesh[] = [];
  for (const ax of [-2.1, -0.45]) {
    const acBox = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.86, 0.64, 2, 0.04), creamMat);
    acBox.position.set(ax, 5.38, -1.5);
    acBox.castShadow = true;
    konbini.add(acBox);

    const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 16), darkIronMat);
    grill.rotation.x = Math.PI / 2;
    grill.position.set(ax - 0.15, 5.39, -1.16);
    konbini.add(grill);

    const fan = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.08), goldMat);
    fan.position.set(ax - 0.15, 5.39, -1.12);
    konbini.add(fan);
    acFanMeshes.push(fan);
  }
  for (const rx of [-3.7, 0, 3.7]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), darkIronMat);
    post.position.set(rx, 5.32, 1.9);
    konbini.add(post);
  }
  const roofRail = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.06, 0.06), darkIronMat);
  roofRail.position.set(0, 5.64, 1.9);
  konbini.add(roofRail);

  collision.addLocalOBB('tokyo_konbini_building', kbX, kbY, kbZ, kbYaw, 0, 0, -0.65, 7.9, 4.96, 4.9, 0, {
    walkableTop: true,
    blocksCamera: true,
  });

  // 橱窗外精致露天咖啡圆桌与遮阳伞椅组（极具现代日系街角生活气息！）
  const cafeSet = new THREE.Group();
  cafeSet.position.set(1.55, kbPlinthTopLocal, 2.48);
  const cTableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.24, 0.72, 10), darkIronMat);
  cTableLeg.position.y = 0.36;
  cafeSet.add(cTableLeg);
  const cTableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 18), creamMat);
  cTableTop.position.y = 0.74;
  cTableTop.castShadow = true;
  cafeSet.add(cTableTop);
  const cUmbrellaPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.15, 8), silverMetalMat);
  cUmbrellaPole.position.y = 1.1;
  cafeSet.add(cUmbrellaPole);
  const cUmbrellaCanopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.08, 0.44, 8),
    createCelMaterial(shared, { color: '#10b981', rimStrength: 0.4 }),
  );
  cUmbrellaCanopy.position.y = 2.22;
  cUmbrellaCanopy.castShadow = true;
  cafeSet.add(cUmbrellaCanopy);
  for (const cxSide of [-0.72, 0.72]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.44, 12), woodMat);
    stool.position.set(cxSide, 0.22, 0.08);
    cafeSet.add(stool);
  }
  konbini.add(cafeSet);

  // 高精度 24H 饮料自动贩卖机（带顶檐灯帽 + 发光立体选品按钮排 + 投币口 + 深色取货挡板 + 双色分类回收桶！）
  const vendGroup = new THREE.Group();
  vendGroup.position.set(4.42, kbPlinthTopLocal, 0.85);
  const vendBody = new THREE.Mesh(new RoundedBoxGeometry(1.28, 2.26, 0.94, 2, 0.05), creamMat);
  vendBody.position.y = 1.13;
  vendBody.castShadow = true;
  vendGroup.add(vendBody);
  const vendHood = new THREE.Mesh(
    new RoundedBoxGeometry(1.34, 0.18, 1.04, 2, 0.04),
    createCelMaterial(shared, { color: '#dc2626', rimStrength: 0.4 }),
  );
  vendHood.position.set(0, 2.28, 0.03);
  vendGroup.add(vendHood);
  const vendFront = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 2.02),
    new THREE.MeshStandardMaterial({ map: vendTex, emissiveMap: vendTex, emissive: '#ffffff', emissiveIntensity: 0.8 }),
  );
  vendFront.userData.noOutline = true;
  vendFront.position.set(0, 1.14, 0.48);
  vendGroup.add(vendFront);
  const buttonStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.1, 0.06),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#38bdf8', emissiveIntensity: 1.8 }),
  );
  buttonStrip.userData.noOutline = true;
  buttonStrip.position.set(0, 0.88, 0.5);
  vendGroup.add(buttonStrip);
  const pickupFlap = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.28, 0.08, 2, 0.02), darkIronMat);
  pickupFlap.position.set(0, 0.36, 0.48);
  vendGroup.add(pickupFlap);

  for (const [bx, bCol] of [
    [0.95, '#0ea5e9'],
    [1.48, '#22c55e'],
  ] as const) {
    const bin = new THREE.Mesh(
      new RoundedBoxGeometry(0.48, 0.88, 0.52, 2, 0.04),
      createCelMaterial(shared, { color: bCol }),
    );
    bin.position.set(bx, 0.44, 0.05);
    vendGroup.add(bin);
  }
  konbini.add(vendGroup);

  collision.addLocalOBB('tokyo_vending', kbX, kbY, kbZ, kbYaw, 4.7, kbPlinthTopLocal, 0.85, 2.4, 2.35, 1.05, 0, {
    walkableTop: true,
    blocksCamera: false,
  });

  // 新海诚动画日式电线杆 + 瓷瓶绝缘子 + 商店街竖挂旗 + 鹅颈暖黄路灯！
  const poleGroup = new THREE.Group();
  poleGroup.position.set(4.95, kbPlinthTopLocal, 3.4);
  const poleTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.9, 10), greyBrickMat);
  poleTrunk.position.y = 3.45;
  poleTrunk.castShadow = true;
  poleGroup.add(poleTrunk);
  const transformer = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.74, 12), darkIronMat);
  transformer.position.set(-0.28, 4.95, 0);
  poleGroup.add(transformer);
  for (const cy of [5.85, 6.4]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.08), darkIronMat);
    arm.position.y = cy;
    poleGroup.add(arm);
    for (const ix of [-0.6, 0, 0.6]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 8), creamMat);
      ins.position.set(ix, cy + 0.1, 0);
      poleGroup.add(ins);
    }
  }
  // 商店街彩色垂挂旗
  const streetPennant = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 1.25),
    createCelMaterial(shared, { color: '#fb7185', side: THREE.DoubleSide, emissive: '#f43f5e', emissiveIntensity: 0.22 }),
  );
  streetPennant.userData.noOutline = true;
  streetPennant.position.set(-0.38, 3.25, 0);
  poleGroup.add(streetPennant);

  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), darkIronMat);
  lampArm.rotation.z = Math.PI * 0.38;
  lampArm.position.set(-0.5, 4.2, 0);
  poleGroup.add(lampArm);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.16, 12), silverMetalMat);
  lampShade.position.set(-0.95, 4.38, 0);
  poleGroup.add(lampShade);
  const streetBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fbbf24', emissiveIntensity: 2.3 }),
  );
  streetBulb.userData.noOutline = true;
  streetBulb.position.set(-0.95, 4.24, 0);
  poleGroup.add(streetBulb);
  konbini.add(poleGroup);

  collision.addLocalCylinder('tokyo_utility_pole', kbX, kbY, kbZ, kbYaw, 4.95, 0, 3.4, 0.22, 7.0, {
    blocksCamera: false,
  });

  // 樱花木艺长椅 + 配套樱花盆栽花坛（座面高度 0.48m 精准对齐原神角色坐姿大腿底面！）
  const tokyoBench = new THREE.Group();
  tokyoBench.position.set(3.2, kbPlinthTopLocal, 3.8);
  tokyoBench.rotation.y = -0.35;
  const seatPlank = new THREE.Mesh(new RoundedBoxGeometry(1.88, 0.08, 0.56, 2, 0.03), woodMat);
  seatPlank.position.y = 0.44;
  seatPlank.castShadow = true;
  tokyoBench.add(seatPlank);
  const backPlank = new THREE.Mesh(new RoundedBoxGeometry(1.88, 0.42, 0.09, 2, 0.03), woodMat);
  backPlank.position.set(0, 0.76, -0.24);
  backPlank.rotation.x = -0.14;
  tokyoBench.add(backPlank);
  for (const lx of [-0.78, 0.78]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.44, 0.52, 2, 0.02), darkIronMat);
    leg.position.set(lx, 0.22, 0);
    tokyoBench.add(leg);
    const armrest = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.07, 0.54, 2, 0.02), darkWoodMat);
    armrest.position.set(lx, 0.62, -0.02);
    tokyoBench.add(armrest);
  }
  // 长椅旁石砌樱花灌木花箱
  const planter = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.42, 0.68, 2, 0.04), stoneMat);
  planter.position.set(-1.35, 0.21, 0);
  tokyoBench.add(planter);
  const shrub = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 12, 10),
    createCelMaterial(shared, { color: '#fda4af', rimStrength: 0.4 }),
  );
  shrub.userData.noOutline = true;
  shrub.position.set(-1.35, 0.56, 0);
  tokyoBench.add(shrub);
  konbini.add(tokyoBench);

  // 稻妻风格反宇笠木明神鸟居（Myojin Torii）+ 金框神额 + 参道双石灯笼！
  const toriiMat = createCelMaterial(shared, { color: '#dc3828', rimStrength: 0.42, specStrength: 0.4 });
  disposables.push(toriiMat);
  const torii = new THREE.Group();
  torii.position.set(-4.55, kbPlinthTopLocal, 1.85);
  torii.rotation.y = 0.38;
  for (const px of [-1.28, 1.28]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 3.92, 12), toriiMat);
    p.position.set(px, 1.96, 0);
    p.castShadow = true;
    torii.add(p);
    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.38, 12), darkIronMat);
    baseFoot.position.set(px, 0.19, 0);
    torii.add(baseFoot);
  }
  // 反宇微翘顶梁（Kasagi + 两翼飞翘端头）
  const kasagi = new THREE.Mesh(new RoundedBoxGeometry(3.85, 0.24, 0.38, 2, 0.05), roofTileMat);
  kasagi.position.y = 3.96;
  torii.add(kasagi);
  for (const side of [-1, 1]) {
    const wingTip = new THREE.Mesh(new RoundedBoxGeometry(0.65, 0.22, 0.38, 2, 0.04), roofTileMat);
    wingTip.position.set(side * 1.98, 4.04, 0);
    wingTip.rotation.z = side * 0.22;
    torii.add(wingTip);
  }
  const shimaki = new THREE.Mesh(new RoundedBoxGeometry(3.55, 0.2, 0.32, 2, 0.04), toriiMat);
  shimaki.position.y = 3.74;
  torii.add(shimaki);
  const nuki = new THREE.Mesh(new RoundedBoxGeometry(3.08, 0.18, 0.22, 2, 0.04), toriiMat);
  nuki.position.y = 3.08;
  torii.add(nuki);
  // 中央鎏金匾额（额束 Gakuzuka）
  const plaque = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.66, 0.24, 2, 0.03), goldMat);
  plaque.position.y = 3.42;
  torii.add(plaque);

  const lanternGlow = new THREE.MeshStandardMaterial({ color: '#fff1f2', emissive: '#fb7185', emissiveIntensity: 2.1 });
  disposables.push(lanternGlow);
  for (const lx of [-0.95, 0.95]) {
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), lanternGlow);
    lan.userData.noOutline = true;
    lan.scale.set(0.85, 1.3, 0.85);
    lan.position.set(lx, 2.68, 0.16);
    torii.add(lan);
  }
  // 鸟居前左右一对精雕石灯笼
  for (const sx of [-1.62, 1.62]) {
    const sl = createStoneShrineLantern();
    sl.position.set(sx, 0, 0.95);
    torii.add(sl);
  }
  konbini.add(torii);

  const kbLight = new THREE.PointLight('#ffe8a8', 2.1, 18, 1.6);
  kbLight.position.set(0, 3.3, 3.2);
  konbini.add(kbLight);
  pointLights.push(kbLight);

  applyAnimeOutlines(konbini, shared, disposables, { thickness: 0.02, color: '#2a1f2d' });
  scene.add(konbini);

  const doorWorld = toWorld(kbX, kbY, kbZ, kbYaw, -1.78, kbPlinthTopLocal, 2.35);
  interactables.push({
    id: 'konbini_shop',
    label: '便利店补给 · 暖心饭团 (满光翼)',
    icon: '🍙',
    category: 'functional',
    x: doorWorld.x,
    y: doorWorld.y,
    z: doorWorld.z,
    radius: 3.2,
  });

  const vendWorld = toWorld(kbX, kbY, kbZ, kbYaw, 4.42, kbPlinthTopLocal, 1.95);
  interactables.push({
    id: 'vending_soda',
    label: '投币购买 · 星光波子汽水 (疾风加速)',
    icon: '🥤',
    category: 'functional',
    x: vendWorld.x,
    y: vendWorld.y,
    z: vendWorld.z,
    radius: 2.7,
  });

  // 精准坐姿锚点：kbPlinthTopLocal + 0.11 配合 bodyPivot.y = -0.42 使臀部底面刚好贴合 0.48m 木椅面，双脚自然悬垂！
  const benchInteractPos = toWorld(kbX, kbY, kbZ, kbYaw, 3.2, kbPlinthTopLocal, 3.85);
  const benchSeatPos = toWorld(kbX, kbY, kbZ, kbYaw, 3.22, kbPlinthTopLocal + 0.11, 3.84);
  interactables.push({
    id: 'tokyo_bench',
    label: '坐下小憩 · 东京街角赏樱',
    icon: '🪑',
    category: 'functional',
    x: benchInteractPos.x,
    y: benchInteractPos.y,
    z: benchInteractPos.z,
    radius: 2.3,
    seatPos: benchSeatPos,
    seatYaw: kbYaw - 0.35,
  });

  // 东京街角原神官方水神「芙宁娜」伙伴 NPC
  const npcY = getTerrainHeight(6.5, -1.5);
  const npcBuilt = createGenshinCompanionNPC(shared, disposables);
  npcBuilt.group.position.set(6.5, npcY, -1.5);
  npcBuilt.group.rotation.y = -0.6;
  scene.add(npcBuilt.group);
  collision.addCylinder({ id: 'tokyo_npc', cx: 6.5, cz: -1.5, radius: 0.38, minY: npcY, maxY: npcY + 1.65, blocksCamera: false });
  interactables.push({
    id: 'tokyo_npc_talk',
    label: '与水神「芙宁娜」招呼问路',
    icon: '👑',
    category: 'scene',
    x: 6.5,
    y: npcY,
    z: -1.5,
    radius: 2.8,
  });

  // ============================================================================
  // 2. 上海外滩 · 东方明珠太空球精雕塔 × 双层雕花阳台石库门洋房 × 梵高《星夜》立体浮雕活画廊 (-38, -2)
  // ============================================================================
  const shX = -38;
  const shZ = -2;
  const shY = getTerrainHeight(shX, shZ);
  const shYaw = Math.PI * 0.42;
  const shGroup = new THREE.Group();
  shGroup.position.set(shX, shY, shZ);
  shGroup.rotation.y = shYaw;

  const shTopLocal = 0.22;
  const bundPlinth = new THREE.Mesh(new RoundedBoxGeometry(15.8, 2.8, 8.8, 3, 0.1), stoneMat);
  bundPlinth.position.set(-0.3, shTopLocal - 1.4, 0.4);
  bundPlinth.receiveShadow = true;
  shGroup.add(bundPlinth);
  collision.addLocalOBB('shanghai_bund_terrace_obb', shX, shY, shZ, shYaw, -0.3, shTopLocal - 2.8, 0.4, 15.8, 2.8, 8.8, 0, {
    walkableTop: true,
    blocksCamera: false,
  });

  // 外滩江畔花岗岩宝瓶护栏 + 雕花望柱 + 复古双球铸铁华灯
  for (let bx = -6.8; bx <= 6.2; bx += 1.3) {
    const baluster = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.86, 8), creamMat);
    baluster.position.set(bx, shTopLocal + 0.43, -3.6);
    shGroup.add(baluster);
  }
  for (const px of [-7.0, -0.3, 6.4]) {
    const pierPost = new THREE.Mesh(new RoundedBoxGeometry(0.36, 1.06, 0.36, 2, 0.04), creamMat);
    pierPost.position.set(px, shTopLocal + 0.53, -3.6);
    shGroup.add(pierPost);
  }
  const railBar = new THREE.Mesh(new RoundedBoxGeometry(13.9, 0.14, 0.24, 2, 0.03), creamMat);
  railBar.position.set(-0.3, shTopLocal + 0.9, -3.6);
  shGroup.add(railBar);

  const warmGlobeMat = new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fde047', emissiveIntensity: 2.1 });
  disposables.push(warmGlobeMat);
  for (const lx of [-6.4, 5.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.65, 10), darkIronMat);
    post.position.set(lx, shTopLocal + 1.82, 3.82);
    shGroup.add(post);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.08), goldMat);
    cross.position.set(lx, shTopLocal + 3.48, 3.82);
    shGroup.add(cross);
    for (const gx of [-0.38, 0.38]) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), warmGlobeMat);
      globe.userData.noOutline = true;
      globe.position.set(lx + gx, shTopLocal + 3.66, 3.82);
      shGroup.add(globe);
    }
  }

  // 外滩观景长椅（含扶手，座面 0.48m 对齐角色坐姿！）
  const bundBench = new THREE.Group();
  bundBench.position.set(3.4, shTopLocal, 3.4);
  bundBench.rotation.y = Math.PI;
  const bbSeat = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.08, 0.56, 2, 0.03), woodMat);
  bbSeat.position.y = 0.44;
  bundBench.add(bbSeat);
  const bbBack = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.44, 0.09, 2, 0.03), woodMat);
  bbBack.position.set(0, 0.76, -0.24);
  bundBench.add(bbBack);
  for (const lx of [-0.78, 0.78]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.44, 0.52, 2, 0.02), darkIronMat);
    leg.position.set(lx, 0.22, 0);
    bundBench.add(leg);
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.07, 0.54, 2, 0.02), darkWoodMat);
    arm.position.set(lx, 0.62, -0.02);
    bundBench.add(arm);
  }
  shGroup.add(bundBench);

  // 高精度东方明珠广播电视塔（玻璃底座大厅 + 三斜撑巨腿 + 三筒立柱 + 中段五颗太空酒店小球 + 上下大明珠观光层 + 金顶天线！）
  const pearlTower = new THREE.Group();
  pearlTower.position.set(-5.3, shTopLocal, -1.1);
  const pearlPinkMat = createCelMaterial(shared, {
    color: '#f472b6',
    emissive: '#db2777',
    emissiveIntensity: 0.48,
    rimStrength: 0.52,
    specStrength: 0.78,
  });
  const glassLobbyMat = createCelMaterial(shared, {
    color: '#7dd3fc',
    emissive: '#0284c7',
    emissiveIntensity: 0.38,
    rimStrength: 0.5,
  });
  disposables.push(pearlPinkMat, glassLobbyMat);

  const towerPodium = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.45, 24), creamMat);
  towerPodium.position.y = 0.22;
  pearlTower.add(towerPodium);
  const lobbyDome = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), glassLobbyMat);
  lobbyDome.position.y = 0.42;
  pearlTower.add(lobbyDome);

  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.27, 4.95, 10), creamMat);
    leg.position.set(Math.cos(a) * 1.14, 2.15, Math.sin(a) * 1.14);
    leg.rotation.z = Math.cos(a) * 0.34;
    leg.rotation.x = -Math.sin(a) * 0.34;
    leg.castShadow = true;
    pearlTower.add(leg);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 11.5, 10), creamMat);
    col.position.set(Math.cos(a) * 0.44, 6.95, Math.sin(a) * 0.44);
    pearlTower.add(col);
  }
  // 中段标志性 5 颗太空酒店小球与结构连环
  for (let idx = 0; idx < 5; idx++) {
    const ringY = 6.55 + idx * 0.68;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 8, 20), creamMat);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = ringY;
    pearlTower.add(tie);
    const miniPearl = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), pearlPinkMat);
    miniPearl.position.y = ringY;
    pearlTower.add(miniPearl);
  }

  const lowerSphere = new THREE.Mesh(new THREE.SphereGeometry(1.64, 26, 20), pearlPinkMat);
  lowerSphere.position.y = 4.72;
  lowerSphere.castShadow = true;
  pearlTower.add(lowerSphere);
  const lowerDeckRing = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.11, 10, 32), goldMat);
  lowerDeckRing.rotation.x = Math.PI / 2;
  lowerDeckRing.position.y = 4.72;
  pearlTower.add(lowerDeckRing);
  const lowerWindowBand = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.66, 0.28, 28), glassLobbyMat);
  lowerWindowBand.position.y = 4.72;
  pearlTower.add(lowerWindowBand);

  const upperSphere = new THREE.Mesh(new THREE.SphereGeometry(1.16, 24, 20), pearlPinkMat);
  upperSphere.position.y = 10.75;
  pearlTower.add(upperSphere);
  const upperDeckRing = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.085, 10, 28), goldMat);
  upperDeckRing.rotation.x = Math.PI / 2;
  upperDeckRing.position.y = 10.75;
  pearlTower.add(upperDeckRing);

  const topCapsule = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 14), goldMat);
  topCapsule.position.y = 13.55;
  pearlTower.add(topCapsule);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.14, 3.85, 8), goldMat);
  antenna.position.y = 15.65;
  pearlTower.add(antenna);
  shGroup.add(pearlTower);

  collision.addLocalCylinder('oriental_pearl_tower', shX, shY, shZ, shYaw, -5.3, shTopLocal, -1.1, 1.9, 16.6);

  // 双层雕花上海石库门洋房（一楼巴洛克山花乌漆铜环门 + 二楼法式木百叶发光花窗与铸铁朱丽叶阳台 + 江南飞檐瓦顶 + 宫灯流苏！）
  const shNeonTex = createCityNeonTexture('上海 · 外滩微光', 'SHANGHAI BUND · GALLERY', '#7f1d1d', '#fde047');
  disposables.push(shNeonTex);
  const shikumen = new THREE.Group();
  shikumen.position.set(5.45, shTopLocal, 0.2);
  shikumen.rotation.y = -0.25;

  const skWall = new THREE.Mesh(new RoundedBoxGeometry(4.8, 5.6, 1.35, 3, 0.07), redBrickMat);
  skWall.position.y = 2.8;
  skWall.castShadow = true;
  shikumen.add(skWall);

  // 青灰砖拐角隅石与二楼石腰线
  const midCornice = new THREE.Mesh(new RoundedBoxGeometry(5.0, 0.2, 1.5, 2, 0.03), creamMat);
  midCornice.position.y = 3.55;
  shikumen.add(midCornice);

  for (const px of [-1.46, 1.46]) {
    const pilaster = new THREE.Mesh(new RoundedBoxGeometry(0.42, 3.35, 1.48, 2, 0.04), greyBrickMat);
    pilaster.position.set(px, 1.68, 0);
    shikumen.add(pilaster);
  }
  const pedimentArch = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.52, 22, 1, false, 0, Math.PI), creamMat);
  pedimentArch.rotation.z = Math.PI / 2;
  pedimentArch.rotation.y = Math.PI / 2;
  pedimentArch.position.set(0, 3.22, 0);
  shikumen.add(pedimentArch);
  const keystone = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.42, 1.58, 2, 0.03), goldMat);
  keystone.position.set(0, 3.92, 0);
  shikumen.add(keystone);

  const skDoor = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.88, 1.4), darkIronMat);
  skDoor.position.y = 1.45;
  shikumen.add(skDoor);
  for (const kx of [-0.38, 0.38]) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), goldMat);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(kx, 1.52, 0.72);
    shikumen.add(plate);
    const knocker = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 8, 16), goldMat);
    knocker.position.set(kx, 1.44, 0.74);
    shikumen.add(knocker);
  }

  // 二楼暖光雕花窗与欧式铸铁小阳台
  const shWinMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#f59e0b', emissiveIntensity: 1.75 });
  disposables.push(shWinMat);
  for (const wx of [-1.25, 1.25]) {
    const winFrame = new THREE.Mesh(new RoundedBoxGeometry(0.92, 1.22, 0.16, 2, 0.03), creamMat);
    winFrame.position.set(wx, 4.48, 0.68);
    shikumen.add(winFrame);
    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.02), shWinMat);
    winPane.userData.noOutline = true;
    winPane.position.set(wx, 4.48, 0.77);
    shikumen.add(winPane);
  }
  const julietSlab = new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.12, 0.56, 2, 0.03), creamMat);
  julietSlab.position.set(0, 3.86, 0.86);
  shikumen.add(julietSlab);
  const julietRail = new THREE.Mesh(new RoundedBoxGeometry(3.75, 0.48, 0.06, 2, 0.02), darkIronMat);
  julietRail.position.set(0, 4.16, 1.1);
  shikumen.add(julietRail);

  const lanternRedMat = new THREE.MeshStandardMaterial({ color: '#fecdd3', emissive: '#e11d48', emissiveIntensity: 2.3 });
  disposables.push(lanternRedMat);
  for (const lx of [-1.82, 1.82]) {
    const redLantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), lanternRedMat);
    redLantern.userData.noOutline = true;
    redLantern.scale.set(1, 1.25, 1);
    redLantern.position.set(lx, 3.05, 0.92);
    shikumen.add(redLantern);
    const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.26, 8), goldMat);
    tassel.position.set(lx, 2.66, 0.92);
    shikumen.add(tassel);
  }
  const skEave = new THREE.Mesh(new RoundedBoxGeometry(5.28, 0.36, 1.82, 2, 0.05), roofTileMat);
  skEave.position.y = 5.68;
  shikumen.add(skEave);

  const shSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.95, 1.32),
    new THREE.MeshStandardMaterial({ map: shNeonTex, emissiveMap: shNeonTex, emissive: '#ffffff', emissiveIntensity: 0.98 }),
  );
  shSign.userData.noOutline = true;
  shSign.position.set(0, 6.54, 0.48);
  shikumen.add(shSign);
  shGroup.add(shikumen);

  collision.addLocalOBB('shanghai_shikumen', shX, shY, shZ, shYaw, 5.45, shTopLocal, 0.2, 4.9, 5.9, 1.5, -0.25);

  // 梵高《星夜》立体浮雕活画廊（石雕底座 + 博物馆金柱护栏 + 多层巴洛克金框 + 跃出画布的 3D 立体旋转星云流带与金弯月！）
  const vgPedestal = new THREE.Mesh(new RoundedBoxGeometry(7.1, 0.65, 0.92, 2, 0.05), creamMat);
  vgPedestal.position.set(0, shTopLocal + 0.32, -0.2);
  shGroup.add(vgPedestal);

  const vgFrameOuter = new THREE.Mesh(new RoundedBoxGeometry(6.75, 5.2, 0.54, 3, 0.1), goldMat);
  vgFrameOuter.position.set(0, shTopLocal + 3.12, -0.2);
  vgFrameOuter.castShadow = true;
  shGroup.add(vgFrameOuter);

  const vgTex = createVanGoghStarryTexture();
  disposables.push(vgTex);
  const vgArt = new THREE.Mesh(
    new THREE.PlaneGeometry(5.92, 4.42),
    new THREE.MeshStandardMaterial({
      map: vgTex,
      emissiveMap: vgTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.5,
      roughness: 0.36,
    }),
  );
  vgArt.userData.noOutline = true;
  vgArt.position.set(0, shTopLocal + 3.12, 0.09);
  shGroup.add(vgArt);

  // 跃出画框悬浮在画布前方的 3D 梵高漩涡星云缎带与立体弯月！
  const swirlRibbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.1, shTopLocal + 3.55, 0.26),
    new THREE.Vector3(-0.85, shTopLocal + 4.15, 0.42),
    new THREE.Vector3(0.35, shTopLocal + 3.25, 0.48),
    new THREE.Vector3(1.45, shTopLocal + 3.85, 0.34),
  ]);
  const swirlGeo = new THREE.TubeGeometry(swirlRibbonCurve, 26, 0.075, 8, false);
  const swirlMat = createCelMaterial(shared, {
    color: '#93c5fd',
    emissive: '#3b82f6',
    emissiveIntensity: 0.85,
    rimStrength: 0.6,
  });
  disposables.push(swirlGeo, swirlMat);
  const swirlMesh = new THREE.Mesh(swirlGeo, swirlMat);
  swirlMesh.userData.noOutline = true;
  shGroup.add(swirlMesh);

  const crescent3D = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.085, 10, 24, Math.PI * 1.35),
    new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 2.0 }),
  );
  crescent3D.userData.noOutline = true;
  crescent3D.position.set(2.12, shTopLocal + 4.42, 0.34);
  crescent3D.rotation.z = 0.65;
  shGroup.add(crescent3D);

  // 画廊前鎏金隔离礼宾柱
  for (const sx of [-2.4, 2.4]) {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 0.88, 10), goldMat);
    stanchion.position.set(sx, shTopLocal + 0.44, 0.88);
    shGroup.add(stanchion);
  }

  collision.addLocalOBB('shanghai_vangogh_frame', shX, shY, shZ, shYaw, 0, shTopLocal, -0.2, 6.9, 5.5, 0.85);

  // 庆典烟花礼炮雕花铜座
  const fireworkLauncher = new THREE.Group();
  fireworkLauncher.position.set(-1.4, shTopLocal, 2.35);
  const fwBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 0.36, 16), creamMat);
  fwBase.position.y = 0.18;
  fireworkLauncher.add(fwBase);
  for (const fx of [-0.18, 0, 0.18]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.78, 12), goldMat);
    tube.position.set(fx, 0.6, 0);
    tube.rotation.z = fx * -0.42;
    fireworkLauncher.add(tube);
  }
  shGroup.add(fireworkLauncher);

  const vanGoghVortex = new THREE.Group();
  vanGoghVortex.position.set(0, shTopLocal + 6.25, -0.45);
  const vgStarMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 2.3 });
  disposables.push(vgStarMat);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const rad = 1.3 + (i % 3) * 1.0;
    const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), vgStarMat);
    st.userData.noOutline = true;
    st.position.set(Math.cos(a) * rad, Math.sin(a) * rad * 0.55, (i % 2) * 0.4);
    vanGoghVortex.add(st);
  }
  shGroup.add(vanGoghVortex);

  const shLight = new THREE.PointLight('#fbbf24', 2.0, 18, 1.5);
  shLight.position.set(0, 3.9, 3.2);
  shGroup.add(shLight);
  pointLights.push(shLight);

  applyAnimeOutlines(shGroup, shared, disposables, { thickness: 0.022, color: '#241e32' });
  scene.add(shGroup);

  const fwWorld = toWorld(shX, shY, shZ, shYaw, -1.4, shTopLocal, 2.35);
  interactables.push({
    id: 'bund_fireworks',
    label: '绽放上海外滩 × 星夜庆典烟花',
    icon: '🎆',
    category: 'scene',
    x: fwWorld.x,
    y: fwWorld.y,
    z: fwWorld.z,
    radius: 3.4,
  });

  const bundBenchInteractPos = toWorld(shX, shY, shZ, shYaw, 3.4, shTopLocal, 3.4);
  const bundBenchSeatPos = toWorld(shX, shY, shZ, shYaw, 3.4, shTopLocal + 0.11, 3.38);
  interactables.push({
    id: 'bund_bench',
    label: '坐下观景 · 外滩江风长椅',
    icon: '🪑',
    category: 'functional',
    x: bundBenchInteractPos.x,
    y: bundBenchInteractPos.y,
    z: bundBenchInteractPos.z,
    radius: 2.3,
    seatPos: bundBenchSeatPos,
    seatYaw: shYaw + Math.PI,
  });

  // ============================================================================
  // 3. 东南亚翡翠海岛 · 扶手拱形木栈桥 × 巴厘岛精雕茅草水上屋 × 传统翘首螃蟹木舟 × 枫丹鎏金肋拱蒙娜丽莎圆亭 (-2, 40)
  // ============================================================================
  const pierGroup = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const pz = 24.2 + i * 0.94;
    const t = i / 12;
    const archY = WATER_Y + 0.46 + Math.sin(t * Math.PI) * 0.5;
    const plank = new THREE.Mesh(new RoundedBoxGeometry(2.85, 0.16, 0.84, 2, 0.03), woodMat);
    plank.position.set(-2, archY, pz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pierGroup.add(plank);

    // 两侧连续木护栏横扶手
    if (i < 12) {
      const nextT = (i + 1) / 12;
      const nextY = WATER_Y + 0.46 + Math.sin(nextT * Math.PI) * 0.5;
      const midY = (archY + nextY) * 0.5 + 0.68;
      const pitch = Math.atan2(nextY - archY, 0.94);
      for (const px of [-1.32, 1.32]) {
        const rail = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.08, 1.02, 2, 0.02), bambooMat);
        rail.position.set(-2 + px, midY, pz + 0.47);
        rail.rotation.x = -pitch;
        pierGroup.add(rail);
      }
    }

    if (i % 3 === 0) {
      for (const px of [-1.32, 1.32]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.65, 8), darkWoodMat);
        post.position.set(-2 + px, archY - 0.52, pz);
        pierGroup.add(post);
        const pLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), warmGlobeMat);
        pLamp.userData.noOutline = true;
        pLamp.position.set(-2 + px, archY + 0.88, pz);
        pierGroup.add(pLamp);
      }
    }
  }
  applyAnimeOutlines(pierGroup, shared, disposables, { thickness: 0.019, color: '#2b1e19' });
  scene.add(pierGroup);

  collision.addSurface({
    id: 'sea_wooden_pier_arch',
    getHeightAt: (x, z) => {
      if (Math.abs(x + 2) <= 1.5 && z >= 23.7 && z <= 36.0) {
        const t = Math.max(0, Math.min(1, (z - 24.2) / (12 * 0.94)));
        return WATER_Y + 0.54 + Math.sin(t * Math.PI) * 0.5;
      }
      return null;
    },
  });

  // 巴厘岛×须弥雨林高精度水上度假屋（四角柚木立柱 + 百叶木窗 + 双层飞脊茅草顶 + 编织藤灯 + 软垫沙滩躺椅与果饮小几！）
  const vlX = 8.4;
  const vlZ = 37.5;
  const vlYaw = -0.5;
  const villa = new THREE.Group();
  villa.position.set(vlX, WATER_Y, vlZ);
  villa.rotation.y = vlYaw;

  for (const vx of [-2.4, 0, 2.4]) {
    for (const vz of [-2.2, 2.2]) {
      const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.6, 8), darkWoodMat);
      stilt.position.set(vx, 0.3, vz);
      villa.add(stilt);
    }
  }
  const deckTopY = 1.18;
  const villaDeck = new THREE.Mesh(new RoundedBoxGeometry(6.4, 0.24, 5.6, 2, 0.04), woodMat);
  villaDeck.position.y = deckTopY - 0.12;
  villaDeck.receiveShadow = true;
  villa.add(villaDeck);

  for (let st = 0; st < 3; st++) {
    const step = new THREE.Mesh(new RoundedBoxGeometry(2.1, 0.18, 0.65, 2, 0.03), woodMat);
    step.position.set(-1.5, 0.35 + st * 0.3, 3.05 - st * 0.45);
    villa.add(step);
  }
  collision.addWalkableRect('sea_villa_deck', vlX, vlZ, 6.6, 6.4, vlYaw, WATER_Y + deckTopY);

  // 竹编甲板立柱与双层横栏
  for (const bx of [-2.95, 2.95]) {
    for (const h of [0.35, 0.68]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.09, 5.2, 2, 0.02), bambooMat);
      rail.position.set(bx, deckTopY + h, 0);
      villa.add(rail);
    }
    for (let pz = -2.4; pz <= 2.4; pz += 1.2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.78, 8), darkWoodMat);
      post.position.set(bx, deckTopY + 0.39, pz);
      villa.add(post);
    }
  }

  // 度假木屋客室 + 四角柚木梁柱 + 热带木格栅窗 + 双层飞脊金茅草顶
  const villaRoom = new THREE.Mesh(new RoundedBoxGeometry(3.55, 2.3, 3.05, 2, 0.06), creamMat);
  villaRoom.position.set(0.8, deckTopY + 1.15, -0.55);
  villaRoom.castShadow = true;
  villa.add(villaRoom);
  for (const cx of [-0.92, 2.52]) {
    for (const cz of [-2.02, 0.92]) {
      const col = new THREE.Mesh(new RoundedBoxGeometry(0.22, 2.36, 0.22, 2, 0.03), darkWoodMat);
      col.position.set(cx, deckTopY + 1.18, cz);
      villa.add(col);
    }
  }
  collision.addLocalOBB('sea_villa_room', vlX, WATER_Y, vlZ, vlYaw, 0.8, deckTopY, -0.55, 3.65, 3.7, 3.15, 0, {
    walkableTop: false,
  });

  const thatchLower = new THREE.Mesh(new THREE.ConeGeometry(3.55, 1.42, 4), thatchMat);
  thatchLower.rotation.y = Math.PI / 4;
  thatchLower.position.set(0.8, deckTopY + 2.82, -0.55);
  thatchLower.castShadow = true;
  villa.add(thatchLower);

  const thatchUpper = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.32, 4), thatchMat);
  thatchUpper.rotation.y = Math.PI / 4;
  thatchUpper.position.set(0.8, deckTopY + 3.75, -0.55);
  villa.add(thatchUpper);

  const roofCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
  roofCrown.scale.set(0.7, 1.6, 0.7);
  roofCrown.position.set(0.8, deckTopY + 4.5, -0.55);
  villa.add(roofCrown);

  const villaDoorFrame = new THREE.Mesh(new RoundedBoxGeometry(1.96, 1.68, 0.14, 2, 0.03), darkWoodMat);
  villaDoorFrame.position.set(0.8, deckTopY + 1.02, 0.96);
  villa.add(villaDoorFrame);
  const villaDoorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 1.45),
    new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fbbf24', emissiveIntensity: 1.65 }),
  );
  villaDoorGlow.userData.noOutline = true;
  villaDoorGlow.position.set(0.8, deckTopY + 1.02, 1.04);
  villa.add(villaDoorGlow);

  // 檐下暖光藤编吊灯
  for (const lx of [-0.35, 1.95]) {
    const rattan = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), warmGlobeMat);
    rattan.userData.noOutline = true;
    rattan.scale.set(0.9, 1.25, 0.9);
    rattan.position.set(lx, deckTopY + 2.05, 1.22);
    villa.add(rattan);
  }

  // 度假躺椅（含木底座 + 象牙白软垫 + 斜靠头枕 + 热带果汁边几 + 珊瑚粉八骨遮阳伞！）
  const loungerFrame = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.18, 1.88, 2, 0.03), darkWoodMat);
  loungerFrame.position.set(-1.65, deckTopY + 0.14, 0.45);
  villa.add(loungerFrame);
  const loungerCushion = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.1, 1.78, 2, 0.03), creamMat);
  loungerCushion.position.set(-1.65, deckTopY + 0.27, 0.45);
  villa.add(loungerCushion);
  const loungerPillow = new THREE.Mesh(
    new RoundedBoxGeometry(0.76, 0.14, 0.42, 2, 0.04),
    createCelMaterial(shared, { color: '#fb7185', rimStrength: 0.35 }),
  );
  loungerPillow.position.set(-1.65, deckTopY + 0.38, -0.22);
  loungerPillow.rotation.x = 0.32;
  villa.add(loungerPillow);

  const sideTable = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.38, 12), bambooMat);
  sideTable.position.set(-2.32, deckTopY + 0.19, 0.55);
  villa.add(sideTable);
  const juiceCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.045, 0.16, 10),
    new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f97316', emissiveIntensity: 0.8 }),
  );
  juiceCup.userData.noOutline = true;
  juiceCup.position.set(-2.32, deckTopY + 0.45, 0.55);
  villa.add(juiceCup);

  const parasolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.4, 8), darkWoodMat);
  parasolPole.position.set(-2.22, deckTopY + 1.2, -0.1);
  villa.add(parasolPole);
  const parasolTop = new THREE.Mesh(
    new THREE.ConeGeometry(1.42, 0.56, 12),
    createCelMaterial(shared, { color: '#fb7185', rimStrength: 0.45 }),
  );
  parasolTop.position.set(-2.22, deckTopY + 2.38, -0.1);
  villa.add(parasolTop);

  applyAnimeOutlines(villa, shared, disposables, { thickness: 0.02, color: '#2b1e19' });
  scene.add(villa);

  // 躺椅床垫顶面 = WATER_Y + deckTopY + 0.32，设定 seatPos.y = WATER_Y + deckTopY - 0.05 使坐姿臀部精准落在白软垫上！
  const loungerInteractPos = toWorld(vlX, WATER_Y, vlZ, vlYaw, -1.65, deckTopY + 0.1, 0.55);
  const loungerSeatPos = toWorld(vlX, WATER_Y, vlZ, vlYaw, -1.65, deckTopY - 0.05, 0.62);
  interactables.push({
    id: 'island_lounger',
    label: '躺椅小憩 · 聆听东南亚海浪',
    icon: '🏖️',
    category: 'functional',
    x: loungerInteractPos.x,
    y: loungerInteractPos.y,
    z: loungerInteractPos.z,
    radius: 2.5,
    seatPos: loungerSeatPos,
    seatYaw: vlYaw,
  });

  // 传统翘首东南亚双浮筒螃蟹木舟（流线尖船首 ExtrudeGeometry 船体 + 船舱木横座板 + 弯曲横担 + 船头渔火灯笼，彻底告别胶囊香肠！）
  const outriggerBoat = new THREE.Group();
  const outriggerBaseY = WATER_Y + 0.1;
  outriggerBoat.position.set(-7.6, outriggerBaseY, 32.8);
  outriggerBoat.rotation.y = 0.55;

  const boatShape = new THREE.Shape();
  boatShape.moveTo(0, 1.95);
  boatShape.quadraticCurveTo(0.58, 0.95, 0.56, 0);
  boatShape.quadraticCurveTo(0.58, -0.95, 0, -1.95);
  boatShape.quadraticCurveTo(-0.58, -0.95, -0.56, 0);
  boatShape.quadraticCurveTo(-0.58, 0.95, 0, 1.95);
  const hullGeo = new THREE.ExtrudeGeometry(boatShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  disposables.push(hullGeo);
  const hullMesh = new THREE.Mesh(hullGeo, woodMat);
  hullMesh.position.y = 0.34;
  hullMesh.castShadow = true;
  outriggerBoat.add(hullMesh);

  // 船首与船尾上翘雕花木尖角 + 3 条船舱木座板
  for (const dir of [-1, 1]) {
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 8), darkWoodMat);
    prow.position.set(0, 0.52, dir * 1.92);
    prow.rotation.x = dir * 0.45;
    outriggerBoat.add(prow);
  }
  for (const sz of [-0.75, 0, 0.75]) {
    const thwart = new THREE.Mesh(new RoundedBoxGeometry(0.96, 0.06, 0.24, 2, 0.02), bambooMat);
    thwart.position.set(0, 0.4, sz);
    outriggerBoat.add(thwart);
  }
  const bowLantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), warmGlobeMat);
  bowLantern.userData.noOutline = true;
  bowLantern.position.set(0, 0.78, 1.96);
  outriggerBoat.add(bowLantern);

  for (const bz of [-0.96, 0.96]) {
    const boomCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.38, 0.08, bz),
      new THREE.Vector3(-0.7, 0.34, bz),
      new THREE.Vector3(0.7, 0.34, bz),
      new THREE.Vector3(1.38, 0.08, bz),
    ]);
    const boomGeo = new THREE.TubeGeometry(boomCurve, 12, 0.038, 8, false);
    disposables.push(boomGeo);
    outriggerBoat.add(new THREE.Mesh(boomGeo, darkWoodMat));
  }
  for (const bx of [-1.38, 1.38]) {
    const floatPontoon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 10), bambooMat);
    floatPontoon.rotation.x = Math.PI / 2;
    floatPontoon.position.set(bx, 0.05, 0);
    outriggerBoat.add(floatPontoon);
  }
  applyAnimeOutlines(outriggerBoat, shared, disposables, { thickness: 0.018, color: '#2b1e19' });
  scene.add(outriggerBoat);

  // 湖心岛：原神枫丹风格大理石肋拱圆亭（嵌金花纹石台 + 6 根科林斯金顶石柱 + 8 道鎏金穹顶肋骨 + 穹顶水晶吊灯 + 新绘厚涂蒙娜丽莎！）
  const mlX = -2;
  const mlZ = 40;
  const mlY = getTerrainHeight(mlX, mlZ);
  const mlGroup = new THREE.Group();
  mlGroup.position.set(mlX, mlY, mlZ);
  mlGroup.rotation.y = Math.PI;

  const mlStageTopLocal = 0.42;
  const mlStage = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.6, 2.8, 36), stoneMat);
  mlStage.position.y = mlStageTopLocal - 1.4;
  mlStage.receiveShadow = true;
  mlGroup.add(mlStage);

  const mlMedallion = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.65, 0.06, 36), medallionFloorMat);
  mlMedallion.position.y = mlStageTopLocal - 0.01;
  mlMedallion.receiveShadow = true;
  mlGroup.add(mlMedallion);

  collision.addCylinder({
    id: 'mona_lisa_pavilion_plinth',
    cx: mlX,
    cz: mlZ,
    radius: 5.05,
    minY: mlY + mlStageTopLocal - 2.8,
    maxY: mlY + mlStageTopLocal,
    walkableTop: true,
    blocksCamera: false,
  });

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lx = Math.cos(a) * 4.02;
    const lz = Math.sin(a) * 4.02;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 4.9, 14), creamMat);
    col.position.set(lx, mlStageTopLocal + 2.55, lz);
    col.castShadow = true;
    mlGroup.add(col);
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.3, 0.76, 2, 0.04), creamMat);
    base.position.set(lx, mlStageTopLocal + 0.15, lz);
    mlGroup.add(base);
    const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.04, 8, 16), goldMat);
    neckRing.rotation.x = Math.PI / 2;
    neckRing.position.set(lx, mlStageTopLocal + 4.88, lz);
    mlGroup.add(neckRing);
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.32, 0.8, 2, 0.04), goldMat);
    cap.position.set(lx, mlStageTopLocal + 5.06, lz);
    mlGroup.add(cap);

    collision.addLocalCylinder(`mona_col_${i}`, mlX, mlY, mlZ, Math.PI, lx, mlStageTopLocal, lz, 0.34, 5.2, {
      blocksCamera: false,
    });
  }

  const cornice = new THREE.Mesh(new THREE.TorusGeometry(4.02, 0.28, 12, 36), creamMat);
  cornice.rotation.x = Math.PI / 2;
  cornice.position.y = mlStageTopLocal + 5.32;
  mlGroup.add(cornice);
  const corniceGold = new THREE.Mesh(new THREE.TorusGeometry(4.26, 0.06, 8, 36), goldMat);
  corniceGold.rotation.x = Math.PI / 2;
  corniceGold.position.y = mlStageTopLocal + 5.32;
  mlGroup.add(corniceGold);

  const domeMat = createCelMaterial(shared, { color: '#f3ede0', rimStrength: 0.42, specStrength: 0.45 });
  disposables.push(domeMat);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4.0, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.45),
    domeMat,
  );
  dome.position.y = mlStageTopLocal + 5.32;
  mlGroup.add(dome);

  // 8 道枫丹皇家鎏金穹顶肋拱 + 顶部采光小亭尖顶
  for (let r = 0; r < 8; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(4.04, 0.065, 8, 24, Math.PI * 0.44), goldMat);
    rib.position.y = mlStageTopLocal + 5.32;
    rib.rotation.y = (r / 8) * Math.PI * 2;
    mlGroup.add(rib);
  }
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.75, 12), creamMat);
  cupola.position.y = mlStageTopLocal + 9.25;
  mlGroup.add(cupola);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.15, 12), goldMat);
  finial.position.y = mlStageTopLocal + 10.15;
  mlGroup.add(finial);

  // 穹顶中心垂挂枫丹水晶吊灯
  const chandelier = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), warmGlobeMat);
  chandelier.userData.noOutline = true;
  chandelier.position.y = mlStageTopLocal + 7.25;
  mlGroup.add(chandelier);

  const mlFrame = new THREE.Mesh(new RoundedBoxGeometry(3.98, 5.1, 0.44, 3, 0.08), goldMat);
  mlFrame.position.set(0, mlStageTopLocal + 2.68, 0);
  mlFrame.castShadow = true;
  mlGroup.add(mlFrame);
  collision.addLocalOBB('mona_lisa_frame', mlX, mlY, mlZ, Math.PI, 0, mlStageTopLocal, 0, 4.08, 5.15, 0.65);

  const monaSmileTex = createMonaLisaTexture(false);
  const monaWinkTex = createMonaLisaTexture(true);
  disposables.push(monaSmileTex, monaWinkTex);

  const monaCanvasMat = createCelMaterial(shared, {
    map: monaSmileTex,
    emissiveMap: monaSmileTex,
    emissive: '#fff4d6',
    emissiveIntensity: 0.34,
    rimStrength: 0.1,
  });
  disposables.push(monaCanvasMat);
  const mlArt = new THREE.Mesh(new THREE.PlaneGeometry(3.34, 4.42), monaCanvasMat);
  mlArt.userData.noOutline = true;
  mlArt.position.set(0, mlStageTopLocal + 2.68, 0.24);
  mlGroup.add(mlArt);

  const mlLight = new THREE.PointLight('#fde68a', 2.0, 16, 1.5);
  mlLight.position.set(0, 3.8, 2.4);
  mlGroup.add(mlLight);
  pointLights.push(mlLight);

  applyAnimeOutlines(mlGroup, shared, disposables, { thickness: 0.02, color: '#2b2028' });
  scene.add(mlGroup);

  interactables.push({
    id: 'sea_water_lanterns',
    label: '放飞海岛许愿河灯 · 蒙娜丽莎星雨',
    icon: '🪷',
    category: 'magic',
    x: -2,
    y: mlY + mlStageTopLocal,
    z: 36.2,
    radius: 3.4,
  });

  // ============================================================================
  // 4. 纽约街头时代广场 · 街角咖啡厅红砖大厦 + 箍铁木水塔 + 斯塔克流光摩天楼 + 流线黄出租车 + 崩裂陨石坑与卢恩雷神之锤 (-23, -29)
  // ============================================================================
  const mvX = -23;
  const mvZ = -29;
  const mvY = getTerrainHeight(mvX, mvZ);
  const mvGroup = new THREE.Group();
  mvGroup.position.set(mvX, mvY, mvZ);

  const mvTopLocal = 0.22;
  const mvPlaza = new THREE.Mesh(new RoundedBoxGeometry(15.4, 3.6, 13.2, 3, 0.1), stoneMat);
  mvPlaza.position.set(0, mvTopLocal - 1.8, -0.8);
  mvPlaza.receiveShadow = true;
  mvGroup.add(mvPlaza);

  collision.addOBB({
    id: 'nyc_times_square_plaza_obb',
    cx: mvX,
    cz: mvZ - 0.8,
    halfW: 7.7,
    halfD: 6.6,
    minY: mvY + mvTopLocal - 3.6,
    maxY: mvY + mvTopLocal,
    yaw: 0,
    walkableTop: true,
    blocksCamera: false,
  });

  for (let st = 0; st < 6; st++) {
    const stepTop = mvTopLocal - (st + 1) * 0.34;
    const stepZ = 6.0 + st * 0.72;
    const step = new THREE.Mesh(new RoundedBoxGeometry(7.2, 1.8, 0.95, 2, 0.04), creamMat);
    step.position.set(0, stepTop - 0.9, stepZ);
    step.receiveShadow = true;
    mvGroup.add(step);
    collision.addOBB({
      id: `nyc_step_obb_${st}`,
      cx: mvX,
      cz: mvZ + stepZ,
      halfW: 3.6,
      halfD: 0.48,
      minY: mvY + stepTop - 1.8,
      maxY: mvY + stepTop,
      yaw: 0,
      walkableTop: true,
      blocksCamera: false,
    });
  }

  const nycMatA = createCelMaterial(shared, {
    map: nycBrickTex,
    emissiveMap: nycBrickTex,
    emissive: '#fff1cc',
    emissiveIntensity: 0.42,
    rimStrength: 0.28,
  });
  const nycMatB = createCelMaterial(shared, {
    map: nycSlateTex,
    emissiveMap: nycSlateTex,
    emissive: '#e0f2fe',
    emissiveIntensity: 0.45,
    rimStrength: 0.32,
  });
  disposables.push(nycMatA, nycMatB);

  const bldgLeftGroup = new THREE.Group();
  bldgLeftGroup.position.set(-4.8, mvTopLocal, -4.4);
  const bldgLeft = new THREE.Mesh(new RoundedBoxGeometry(4.65, 11.4, 4.45, 2, 0.06), nycMatA);
  bldgLeft.position.y = 5.7;
  bldgLeft.castShadow = true;
  bldgLeftGroup.add(bldgLeft);

  // 一楼曼哈顿复古红棕雨棚咖啡橱窗（Broadway Corner Delicatessen）
  const deliAwning = new THREE.Mesh(
    new RoundedBoxGeometry(4.2, 0.36, 0.95, 2, 0.05),
    createCelMaterial(shared, { color: '#991b1b', rimStrength: 0.38 }),
  );
  deliAwning.position.set(0, 2.2, 2.52);
  deliAwning.rotation.x = 0.22;
  bldgLeftGroup.add(deliAwning);
  const deliWindow = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.5), shWinMat);
  deliWindow.userData.noOutline = true;
  deliWindow.position.set(0, 1.15, 2.25);
  bldgLeftGroup.add(deliWindow);

  for (const cy of [3.8, 7.6, 11.35]) {
    const corniceL = new THREE.Mesh(new RoundedBoxGeometry(5.0, 0.28, 4.8, 2, 0.04), creamMat);
    corniceL.position.y = cy;
    bldgLeftGroup.add(corniceL);
  }

  for (let fl = 0; fl < 3; fl++) {
    const fy = 2.75 + fl * 2.8;
    const balcony = new THREE.Mesh(new RoundedBoxGeometry(1.95, 0.12, 0.85, 2, 0.02), darkIronMat);
    balcony.position.set(0.3, fy, 2.58);
    bldgLeftGroup.add(balcony);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.55, 0.06), darkIronMat);
    guard.position.set(0.3, fy + 0.3, 2.98);
    bldgLeftGroup.add(guard);
    if (fl < 2) {
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.1, 0.08), darkIronMat);
      ladder.position.set(0.3, fy + 1.4, 2.7);
      ladder.rotation.z = fl % 2 === 0 ? 0.38 : -0.38;
      bldgLeftGroup.add(ladder);
    }
  }

  // 纽约屋顶雪松木储水塔 + 三道黑色铁箍环（Steel Hoops）
  const waterTower = new THREE.Group();
  waterTower.position.set(-0.6, 11.5, -0.4);
  for (const lx of [-0.55, 0.55]) {
    for (const lz of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.35, 8), darkIronMat);
      leg.position.set(lx, 0.65, lz);
      waterTower.add(leg);
    }
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 1.65, 16), woodMat);
  tank.position.y = 2.05;
  waterTower.add(tank);
  for (const hy of [1.55, 2.05, 2.55]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.03, 6, 20), darkIronMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    waterTower.add(hoop);
  }
  const tankRoof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.82, 16), roofTileMat);
  tankRoof.position.y = 3.28;
  waterTower.add(tankRoof);
  bldgLeftGroup.add(waterTower);
  mvGroup.add(bldgLeftGroup);

  collision.addOBB({
    id: 'nyc_brooklyn_tower',
    cx: mvX - 4.8,
    cz: mvZ - 4.4,
    halfW: 2.42,
    halfD: 2.38,
    minY: mvY + mvTopLocal,
    maxY: mvY + mvTopLocal + 11.5,
    yaw: 0,
    walkableTop: true,
    blocksCamera: true,
  });

  // 右翼：斯塔克曼哈顿退台摩天楼 + 竖向冰蓝电弧灯带 + 悬挑复仇者飞行甲板 + 时代广场巨幕！
  const bldgRightGroup = new THREE.Group();
  bldgRightGroup.position.set(4.6, mvTopLocal, -4.6);
  const tier1 = new THREE.Mesh(new RoundedBoxGeometry(5.05, 9.6, 4.65, 2, 0.06), nycMatB);
  tier1.position.y = 4.8;
  tier1.castShadow = true;
  bldgRightGroup.add(tier1);
  const tier2 = new THREE.Mesh(new RoundedBoxGeometry(3.65, 4.2, 3.45, 2, 0.06), nycMatB);
  tier2.position.y = 11.5;
  tier2.castShadow = true;
  bldgRightGroup.add(tier2);
  // 斯塔克大厦悬挑飞行起降平台（Stark Landing Pad）
  const landingDeck = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.32, 1.45, 2, 0.05), silverMetalMat);
  landingDeck.position.set(-0.4, 9.72, 2.35);
  bldgRightGroup.add(landingDeck);
  const starkFinMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#38bdf8', emissiveIntensity: 1.9 });
  disposables.push(starkFinMat);
  for (const fx of [-1.85, 1.85]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 13.2, 0.14), starkFinMat);
    fin.userData.noOutline = true;
    fin.position.set(fx, 6.8, 2.32);
    bldgRightGroup.add(fin);
  }

  const tier3 = new THREE.Mesh(new RoundedBoxGeometry(2.15, 2.4, 2.15, 2, 0.05), creamMat);
  tier3.position.y = 14.7;
  bldgRightGroup.add(tier3);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.18, 3.7, 8), goldMat);
  spire.position.y = 17.65;
  bldgRightGroup.add(spire);

  const nycNeonTex = createCityNeonTexture('NEW YORK · STARK', 'TIMES SQUARE · AVENGERS', '#1e3a8a', '#38bdf8');
  disposables.push(nycNeonTex);
  const billboard = new THREE.Mesh(
    new THREE.PlaneGeometry(4.85, 1.95),
    new THREE.MeshStandardMaterial({ map: nycNeonTex, emissiveMap: nycNeonTex, emissive: '#ffffff', emissiveIntensity: 1.05 }),
  );
  billboard.userData.noOutline = true;
  billboard.position.set(0, 7.2, 2.36);
  bldgRightGroup.add(billboard);

  const starkSkyBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.55, 42, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  starkSkyBeam.userData.noOutline = true;
  starkSkyBeam.position.y = 36;
  starkSkyBeam.visible = false;
  bldgRightGroup.add(starkSkyBeam);
  mvGroup.add(bldgRightGroup);

  collision.addOBB({
    id: 'nyc_stark_skyscraper',
    cx: mvX + 4.6,
    cz: mvZ - 4.6,
    halfW: 2.6,
    halfD: 2.4,
    minY: mvY + mvTopLocal,
    maxY: mvY + mvTopLocal + 15.8,
    yaw: 0,
    walkableTop: true,
    blocksCamera: true,
  });

  // 高精度三渲二流线纽约黄色出租车（斜引擎盖/后备箱 + 镀铬进气格栅 + 左右后视镜 + 黑白棋盘腰带 + 银色轮毂盖 + 发光 TAXI 顶牌！）
  const nycTaxiGroup = new THREE.Group();
  const taxiYaw = -0.55;
  nycTaxiGroup.position.set(4.8, mvTopLocal, 2.35);
  nycTaxiGroup.rotation.y = taxiYaw;
  const taxiYellow = createCelMaterial(shared, { color: '#facc15', rimStrength: 0.45, specStrength: 0.75 });
  const taxiGlass = createCelMaterial(shared, { color: '#334155', rimStrength: 0.5, specStrength: 0.88 });
  disposables.push(taxiYellow, taxiGlass);

  // 下盘主车身 + 微倾前引擎盖 + 后尾箱造型
  const tBody = new THREE.Mesh(new RoundedBoxGeometry(1.78, 0.58, 3.62, 3, 0.1), taxiYellow);
  tBody.position.y = 0.48;
  tBody.castShadow = true;
  nycTaxiGroup.add(tBody);

  const hoodSlope = new THREE.Mesh(new RoundedBoxGeometry(1.66, 0.16, 1.05, 2, 0.05), taxiYellow);
  hoodSlope.position.set(0, 0.74, 1.18);
  hoodSlope.rotation.x = 0.1;
  nycTaxiGroup.add(hoodSlope);

  // 梯形流线乘员舱与前后风挡侧窗
  const tCabin = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.56, 1.76, 3, 0.12), taxiYellow);
  tCabin.position.set(0, 1.02, -0.1);
  tCabin.castShadow = true;
  nycTaxiGroup.add(tCabin);

  const windshield = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.42, 1.84, 2, 0.05), taxiGlass);
  windshield.position.set(0, 1.01, -0.1);
  nycTaxiGroup.add(windshield);
  const sideGlass = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.38, 1.38, 2, 0.04), taxiGlass);
  sideGlass.position.set(0, 1.02, -0.1);
  nycTaxiGroup.add(sideGlass);

  // 镀铬前中网进气格栅 + 左右外后视镜 + 黑白格装饰条
  const frontGrille = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.22, 0.08, 2, 0.02), silverMetalMat);
  frontGrille.position.set(0, 0.48, 1.81);
  nycTaxiGroup.add(frontGrille);

  for (const sx of [-0.9, 0.9]) {
    const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.11, 0.1, 2, 0.02), taxiYellow);
    mirror.position.set(sx * 1.02, 0.88, 0.58);
    nycTaxiGroup.add(mirror);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 3.2), darkIronMat);
    stripe.position.set(sx, 0.54, 0);
    nycTaxiGroup.add(stripe);
  }
  for (const bz of [-1.84, 1.84]) {
    const bumper = new THREE.Mesh(new RoundedBoxGeometry(1.82, 0.16, 0.18, 2, 0.04), silverMetalMat);
    bumper.position.set(0, 0.29, bz);
    nycTaxiGroup.add(bumper);
  }

  const nycTaxiHeadlights = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fde047',
    emissiveIntensity: 1.65,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: '#fecdd3', emissive: '#ef4444', emissiveIntensity: 1.85 });
  disposables.push(nycTaxiHeadlights, tailLightMat);
  for (const hx of [-0.58, 0.58]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), nycTaxiHeadlights);
    hl.userData.noOutline = true;
    hl.position.set(hx, 0.5, 1.8);
    nycTaxiGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.06), tailLightMat);
    tl.userData.noOutline = true;
    tl.position.set(hx, 0.53, -1.8);
    nycTaxiGroup.add(tl);
  }

  const tSign = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.2, 0.26, 2, 0.04), nycTaxiHeadlights);
  tSign.userData.noOutline = true;
  tSign.position.set(0, 1.38, -0.08);
  nycTaxiGroup.add(tSign);

  for (const wx of [-0.84, 0.84]) {
    for (const wz of [-1.08, 1.08]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.22, 16), darkIronMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.29, wz);
      nycTaxiGroup.add(wheel);
      const hubcap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 12), silverMetalMat);
      hubcap.rotation.z = Math.PI / 2;
      hubcap.position.set(wx, 0.29, wz);
      nycTaxiGroup.add(hubcap);
    }
  }
  mvGroup.add(nycTaxiGroup);

  collision.addOBB({
    id: 'nyc_yellow_taxi',
    cx: mvX + 4.8,
    cz: mvZ + 2.35,
    halfW: 0.96,
    halfD: 1.86,
    minY: mvY + mvTopLocal,
    maxY: mvY + mvTopLocal + 1.42,
    yaw: taxiYaw,
    walkableTop: true,
    blocksCamera: false,
  });

  // 纽约红色铸铁消防栓 + 黄黑红绿交通信号灯
  const hydrantMat = createCelMaterial(shared, { color: '#dc2626', rimStrength: 0.42, specStrength: 0.5 });
  disposables.push(hydrantMat);
  const hydrant = new THREE.Group();
  hydrant.position.set(3.5, mvTopLocal, 4.75);
  const hyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.14, 12), darkIronMat);
  hyBase.position.y = 0.07;
  hydrant.add(hyBase);
  const hyBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.68, 12), hydrantMat);
  hyBody.position.y = 0.42;
  hydrant.add(hyBody);
  const hyCap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), hydrantMat);
  hyCap.position.y = 0.78;
  hydrant.add(hyCap);
  const hyNut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6), silverMetalMat);
  hyNut.position.y = 0.96;
  hydrant.add(hyNut);
  const hyNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 10), silverMetalMat);
  hyNozzle.rotation.z = Math.PI / 2;
  hyNozzle.position.y = 0.54;
  hydrant.add(hyNozzle);
  mvGroup.add(hydrant);
  const hydrantPos = new THREE.Vector3(mvX + 3.5, mvY + mvTopLocal + 0.88, mvZ + 4.75);

  const trafficLight = new THREE.Group();
  trafficLight.position.set(-5.8, mvTopLocal, 4.6);
  const tlPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.3, 10), darkIronMat);
  tlPole.position.y = 2.15;
  trafficLight.add(tlPole);
  const tlBox = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.94, 0.36, 2, 0.04), taxiYellow);
  tlBox.position.set(0.26, 3.88, 0);
  trafficLight.add(tlBox);
  ['#ef4444', '#facc15', '#22c55e'].forEach((hex, idx) => {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 2.0 }),
    );
    bulb.userData.noOutline = true;
    bulb.position.set(0.26, 4.15 - idx * 0.27, 0.18);
    trafficLight.add(bulb);
  });
  mvGroup.add(trafficLight);

  // 放射状翘起崩裂陨石坑岩盘 + 发光雷霆地裂纹 + 卢恩雕刻雷神之锤 Mjölnir + 美队盾牌 + 斯塔克方舟反应堆！
  const craterGlow = new THREE.Mesh(
    new THREE.CircleGeometry(2.15, 24),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#0284c7', emissiveIntensity: 1.1 }),
  );
  craterGlow.userData.noOutline = true;
  craterGlow.rotation.x = -Math.PI / 2;
  craterGlow.position.y = mvTopLocal + 0.03;
  mvGroup.add(craterGlow);

  for (let r = 0; r < 10; r++) {
    const ra = (r / 10) * Math.PI * 2;
    const shard = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.36, 0.92, 2, 0.06), r % 2 === 0 ? stoneMat : greyBrickMat);
    shard.position.set(Math.cos(ra) * 2.55, mvTopLocal + 0.18, Math.sin(ra) * 2.55);
    shard.rotation.y = -ra;
    shard.rotation.z = 0.24;
    shard.castShadow = true;
    mvGroup.add(shard);
  }

  const mjolnirGroup = new THREE.Group();
  const mjolnirBaseY = mvTopLocal + 0.56;
  mjolnirGroup.position.set(0, mjolnirBaseY, 0);
  mjolnirGroup.rotation.z = -0.22;
  const uruMat = createCelMaterial(shared, {
    map: nordicUruTex,
    emissiveMap: nordicUruTex,
    emissive: '#38bdf8',
    emissiveIntensity: 0.22,
    rimStrength: 0.48,
    specStrength: 0.88,
  });
  disposables.push(uruMat);

  const hammerHead = new THREE.Mesh(new RoundedBoxGeometry(1.32, 0.78, 0.78, 3, 0.1), uruMat);
  hammerHead.position.y = 0.38;
  hammerHead.castShadow = true;
  mjolnirGroup.add(hammerHead);
  for (const sx of [-0.68, 0.68]) {
    const bevelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 8), silverMetalMat);
    bevelCap.rotation.z = Math.PI / 2;
    bevelCap.position.set(sx, 0.38, 0);
    mjolnirGroup.add(bevelCap);
  }
  const hammerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.48, 12), darkWoodMat);
  hammerShaft.position.y = 1.34;
  mjolnirGroup.add(hammerShaft);
  for (let g = 0; g < 4; g++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.016, 6, 14), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.05 + g * 0.24;
    mjolnirGroup.add(ring);
  }
  const pommelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.14, 12), goldMat);
  pommelCap.position.y = 2.1;
  mjolnirGroup.add(pommelCap);
  const pommelStrap = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 8, 16), darkWoodMat);
  pommelStrap.position.y = 2.24;
  mjolnirGroup.add(pommelStrap);
  mvGroup.add(mjolnirGroup);

  const thorLightning = new THREE.Group();
  thorLightning.visible = false;
  const boltMat = new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 3.2 });
  disposables.push(boltMat);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.15, 5.2, 6), boltMat);
    b.userData.noOutline = true;
    b.position.set(i % 2 === 0 ? -0.32 : 0.32, 2.8 + i * 3.6, 0);
    b.rotation.z = i % 2 === 0 ? 0.24 : -0.24;
    thorLightning.add(b);
  }
  mvGroup.add(thorLightning);

  const shieldTex = createCapShieldTexture();
  disposables.push(shieldTex);
  const shieldFaceMat = createCelMaterial(shared, { map: shieldTex, rimStrength: 0.36, specStrength: 0.78 });
  disposables.push(shieldFaceMat);
  const capShieldMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.14, 32), [
    silverMetalMat,
    shieldFaceMat,
    silverMetalMat,
  ]);
  capShieldMesh.rotation.set(Math.PI * 0.42, 0.42, 0);
  capShieldMesh.position.set(2.25, mvTopLocal + 0.98, 1.35);
  capShieldMesh.castShadow = true;
  mvGroup.add(capShieldMesh);

  const arcPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.7, 1.35, 16), darkIronMat);
  arcPlinth.position.set(-2.35, mvTopLocal + 0.68, 1.25);
  mvGroup.add(arcPlinth);
  const arcTrim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 8, 20), silverMetalMat);
  arcTrim.rotation.x = Math.PI / 2;
  arcTrim.position.set(-2.35, mvTopLocal + 1.34, 1.25);
  mvGroup.add(arcTrim);
  const arcMat = new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 2.8 });
  disposables.push(arcMat);
  const arcRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 12, 28), arcMat);
  arcRing.userData.noOutline = true;
  arcRing.position.set(-2.35, mvTopLocal + 1.66, 1.25);
  mvGroup.add(arcRing);
  const arcCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.21, 1), arcMat);
  arcCore.userData.noOutline = true;
  arcCore.position.set(-2.35, mvTopLocal + 1.66, 1.25);
  mvGroup.add(arcCore);
  collision.addCylinder({
    id: 'nyc_arc_terminal',
    cx: mvX - 2.35,
    cz: mvZ + 1.25,
    radius: 0.7,
    minY: mvY + mvTopLocal,
    maxY: mvY + mvTopLocal + 1.98,
    blocksCamera: false,
  });

  const mvLight = new THREE.PointLight('#38bdf8', 2.2, 18, 1.5);
  mvLight.position.set(0, 3.0, 0.5);
  mvGroup.add(mvLight);
  pointLights.push(mvLight);

  applyAnimeOutlines(mvGroup, shared, disposables, { thickness: 0.022, color: '#1f2336' });
  scene.add(mvGroup);

  interactables.push(
    {
      id: 'nyc_taxi_horn',
      label: '按响纽约黄色出租车喇叭双闪',
      icon: '🚕',
      category: 'scene',
      x: mvX + 4.8,
      y: mvY + mvTopLocal,
      z: mvZ + 2.35,
      radius: 3.1,
    },
    {
      id: 'nyc_fire_hydrant',
      label: '拧开街头消防栓 · 冲天水柱喷泉',
      icon: '💦',
      category: 'scene',
      x: hydrantPos.x,
      y: hydrantPos.y,
      z: hydrantPos.z,
      radius: 2.5,
    },
    {
      id: 'marvel_thunder_beam',
      label: '举起雷神之锤 · 点亮斯塔克天际光束',
      icon: '⚡',
      category: 'magic',
      x: mvX,
      y: mvY + mvTopLocal,
      z: mvZ,
      radius: 3.6,
    },
  );

  return {
    konbiniDoorL,
    konbiniDoorR,
    konbiniDoorBaseLX,
    konbiniDoorBaseRX,
    konbiniWorldPos: new THREE.Vector3(doorWorld.x, doorWorld.y, doorWorld.z),
    acFanMeshes,
    npcGroup: npcBuilt.group,
    npcRightArm: npcBuilt.rightArm,
    npcUpdate: npcBuilt.updateCompanion,
    npcIsLoaded: npcBuilt.isLoaded,
    vanGoghVortex,
    monaCanvasMat,
    monaSmileTex,
    monaWinkTex,
    outriggerBoat,
    outriggerBaseY,
    nycTaxiGroup,
    nycTaxiHeadlights,
    hydrantPos,
    starkSkyBeam,
    mjolnirGroup,
    mjolnirBaseY,
    thorLightning,
    capShieldMesh,
  };
}
