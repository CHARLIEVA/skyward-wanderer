import {
  BiomeId,
  EncounterDef,
  MushroomPadDef,
  UpdraftDef,
  WingedLightDef,
} from '../types/world';

export const WORLD_SIZE = 184;
export const WORLD_RADIUS = 82;
export const WATER_Y = 0.0;

function gauss(x: number, z: number, cx: number, cz: number, rx: number, rz: number): number {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.exp(-(dx * dx + dz * dz));
}

/**
 * 184m × 184m 无缝解析开放大世界地形：
 * 融合《光遇》云海浮岛美学 + 梵高星夜高地 + 霍格沃茨萤火密林 + 漫威雷神圣台 + 蒙娜丽莎星镜湖 + 无限宝石云顶圣峰
 */
export function getTerrainHeight(x: number, z: number): number {
  let h =
    2.15 +
    Math.sin(x * 0.055) * Math.cos(z * 0.055) * 1.15 +
    Math.sin(x * 0.13 + z * 0.09) * 0.34;

  // 出生谷（晨曦草甸 0, 8）平整舒缓，直望前方奇异博士传送门与云顶圣峰
  const spawnFlat = gauss(x, z, 0, 5, 15, 16);
  h = h * (1 - spawnFlat * 0.58) + 2.35 * (spawnFlat * 0.58);

  // 北方主峰：云顶六宝石圣殿 (0, -48) 拔高至 ~16.5m
  h += gauss(x, z, 0, -48, 22, 20) * 14.2;
  h += gauss(x, z, 11, -30, 12, 13) * 4.6;
  // 西北脊：漫威雷神圣台 (-23, -29) 平缓石台
  h += gauss(x, z, -23, -29, 13, 13) * 6.2;

  // 西方高地：梵高《星夜》漩涡高地 (-38, -2)
  h += gauss(x, z, -38, -2, 17, 17) * 6.0;

  // 东方谷地：霍格沃茨魔法萤火林 (35, 5)
  h += gauss(x, z, 35, 5, 18, 18) * 2.2;
  h += gauss(x, z, 46, -15, 14, 14) * 3.8;

  // 南方：蒙娜丽莎星镜湖盆 (-2, 38)
  h -= gauss(x, z, -2, 38, 22, 16) * 4.4;
  // 湖心卢浮画廊小岛 (-2, 40)
  h += gauss(x, z, -2, 40, 6.8, 6.8) * 3.4;

  // 岛屿海岸边界柔缓没入海平面
  const r = Math.hypot(x, z);
  if (r > 58) {
    const t = Math.min(1, (r - 58) / 26);
    h -= t * t * 6.5;
  }

  return h;
}

export function getBiomeAt(x: number, z: number): { id: BiomeId; name: string } {
  if (Math.hypot(x, z + 48) < 22) return { id: 'summit', name: '天空岛 · 无限宝石云顶' };
  if (Math.hypot(x + 23, z + 29) < 18) return { id: 'monoliths', name: '纽约街头 · 复仇者广场' };
  if (Math.hypot(x + 38, z + 2) < 22) return { id: 'monoliths', name: '上海外滩 · 梵高星夜廊' };
  if (Math.hypot(x - 34, z - 5) < 22) return { id: 'grove', name: '霍格沃茨 9¾ 魔法林' };
  if (Math.hypot(x + 2, z - 38) < 25) return { id: 'lake', name: '东南亚翡翠海岛 · 蒙娜丽莎' };
  if (Math.hypot(x - 11, z + 6) < 13) return { id: 'meadow', name: '东京街头 · 24H 微光便利店' };
  return { id: 'meadow', name: '风起草甸 · 东京街角' };
}

/**
 * 6 大跨次元缝合奇遇（原神画风 × 东京便利店 × 纽约漫威 × 上海外滩梵高 × 东南亚海岛蒙娜丽莎 × 霍格沃茨！）
 */
export const ENCOUNTERS: readonly EncounterDef[] = [
  {
    id: 'strange_portal',
    index: 1,
    name: '东京 24H 便利店 × 奇异博士法阵门',
    biome: 'meadow',
    biomeLabel: '东京街头 · 微光便利店',
    x: 0,
    z: -12,
    triggerRadius: 8.0,
    requiresCall: false,
    poemTitle: '第一遇 · 东京街角的至尊法阵',
    poemLine: '便利店暖光与自贩机旁，奇异博士金色符文法阵轰然旋转！穿门瞬间空降云海俯瞰整座世界。',
    hint: '前方东京 24H 便利店旁的金色法阵门——走近穿门开启高空滑翔！',
  },
  {
    id: 'hogwarts_grove',
    index: 2,
    name: '霍格沃茨 9¾ 拱廊 · 金色飞贼与分院帽',
    biome: 'grove',
    biomeLabel: '霍格沃茨魔法林',
    x: 34,
    z: 5,
    triggerRadius: 9.5,
    requiresCall: true,
    poemTitle: '第二遇 · 呼神护卫！分院帽的祝福',
    poemLine: '红砖 9¾ 拱门下 14 根蜡烛齐齐浮空，金色飞贼绕着光轮扫帚欢呼，银蓝守护神为你充满光翼！',
    hint: '东方红砖 9¾ 拱桥与浮空蜡烛处，轻点或按 F 喊出「呼神护卫」',
  },
  {
    id: 'vangogh_starry',
    index: 3,
    name: '上海外滩东方明珠 × 梵高《星夜》画廊',
    biome: 'monoliths',
    biomeLabel: '上海外滩 · 梵高星夜',
    x: -38,
    z: -2,
    triggerRadius: 11.0,
    requiresCall: true,
    poemTitle: '第三遇 · 外滩石库门里的旋转星夜',
    poemLine: '东方明珠霓虹与石库门砖拱映照着巨幅《星夜》，画中金星冲出画框化作璀璨星涡！',
    hint: '西方上海外滩东方明珠与巨型《星夜》画框前轻点或按 F 呼唤',
  },
  {
    id: 'mona_lisa_lake',
    index: 4,
    name: '东南亚翡翠海岛 × 蒙娜丽莎水上画廊',
    biome: 'lake',
    biomeLabel: '东南亚海岛 · 蒙娜丽莎',
    x: -2,
    z: 40,
    triggerRadius: 9.0,
    requiresCall: true,
    poemTitle: '第四遇 · 椰风白浪中蒙娜丽莎眨了眼',
    poemLine: '跨过东南亚椰林木栈桥与水上茅草屋，穹顶亭里的蒙娜丽莎向你俏皮眨眼，海面降下金色流星雨！',
    hint: '沿南方木栈桥步入东南亚海岛穹顶亭，在蒙娜丽莎前轻点或按 F',
  },
  {
    id: 'marvel_mjolnir',
    index: 5,
    name: '纽约时代广场 × 雷神之锤与美队盾牌',
    biome: 'monoliths',
    biomeLabel: '纽约街头 · 复仇者广场',
    x: -23,
    z: -29,
    triggerRadius: 9.5,
    requiresCall: true,
    poemTitle: '第五遇 · 纽约街头的天选之子（Worthy）',
    poemLine: '纽约红砖大楼与黄色出租车旁，蓝白雷霆轰然劈落！雷神之锤悬浮旋转，美队盾牌与方舟反应堆共振！',
    hint: '西北纽约摩天楼与黄色出租车旁的陨石坑处轻点或按 F 举起雷神之锤',
  },
  {
    id: 'summit_infinity',
    index: 6,
    name: '天空岛六色无限宝石 · 跨次元天灯加冕',
    biome: 'summit',
    biomeLabel: '天空岛 · 无限云顶',
    x: 0,
    z: -48,
    triggerRadius: 9.5,
    requiresCall: false,
    poemTitle: '终极奇遇 · 云海之上的多元宇宙',
    poemLine: '六枚无限宝石星仪齐射穹顶，暖金天灯从东京、纽约、上海与海岛齐升——你是这片天空的微光行者！',
    hint: '飞跃北方云阶主峰，点亮天空岛六色无限宝石星仪圣殿',
  },
] as const;

/**
 * 7 枚散落大世界的失落光翼（每收集 1 枚，斗篷背部增加 1 颗发光金星 + 振翅上限 +1）
 */
export const WINGED_LIGHTS: readonly WingedLightDef[] = [
  { id: 'wl_meadow_portal', label: '火花门畔光翼', x: -9, z: -7, yOffset: 1.1 },
  { id: 'wl_hogwarts', label: '九又四分之三光翼', x: 40, z: -2, yOffset: 1.2 },
  { id: 'wl_vangogh', label: '星夜丝柏光翼', x: -43, z: -8, yOffset: 1.2 },
  { id: 'wl_monalisa', label: '星镜湖心光翼', x: 1.5, z: 42, yOffset: 1.1 },
  { id: 'wl_marvel', label: '雷神陨坑光翼', x: -27, z: -34, yOffset: 1.2 },
  { id: 'wl_ridge', label: '云阶山脊光翼', x: 11, z: -31, yOffset: 1.2 },
  { id: 'wl_summit', label: '无限圣峰光翼', x: 0, z: -53, yOffset: 1.35 },
] as const;

/**
 * 5 朵魔法弹力巨菇（踩上去弹飞冲天，配合滑翔飞遍整个大世界！）
 */
export const MUSHROOM_PADS: readonly MushroomPadDef[] = [
  { id: 'm1', x: 23, z: 3, radius: 1.9, height: 1.15, boostY: 15.0, color: '#38bdf8' },
  { id: 'm2', x: 29, z: -10, radius: 2.1, height: 1.35, boostY: 16.5, color: '#5eead4' },
  { id: 'm3', x: 15, z: -24, radius: 2.0, height: 1.25, boostY: 16.5, color: '#a78bfa' },
  { id: 'm4', x: -22, z: -10, radius: 1.9, height: 1.2, boostY: 15.5, color: '#38bdf8' },
  { id: 'm5', x: -8, z: -34, radius: 2.2, height: 1.35, boostY: 18.0, color: '#f472b6' },
] as const;

/**
 * 4 处巨型发光上升风柱（展开斗篷一秒扶摇直上！）
 */
export const UPDRAFTS: readonly UpdraftDef[] = [
  { id: 'u_meadow', x: 0, z: -18, radius: 4.8, height: 18, lift: 18.5 },
  { id: 'u_vangogh', x: -38, z: -2, radius: 6.2, height: 22, lift: 20.0 },
  { id: 'u_marvel', x: -23, z: -29, radius: 5.5, height: 24, lift: 21.0 },
  { id: 'u_lake', x: 13, z: 22, radius: 5.0, height: 16, lift: 17.5 },
] as const;

/** 奇异博士双向传送门坐标（穿入草甸金门 → 瞬移空降高空观景台俯瞰全图！） */
export const STRANGE_PORTAL_ENTRY = { x: 0, z: -12 };
export const STRANGE_PORTAL_EXIT = { x: 11, y: 15.5, z: -28 };
