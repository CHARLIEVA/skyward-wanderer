import { describe, expect, it } from 'vitest';
import { ENCOUNTERS, WATER_Y, WINGED_LIGHTS, getBiomeAt, getTerrainHeight } from '../terrain';

describe('skyward-wanderer open world terrain & crossover encounters', () => {
  it('defines 6 crossover encounters and 7 winged lights above water', () => {
    expect(ENCOUNTERS).toHaveLength(6);
    expect(WINGED_LIGHTS).toHaveLength(7);

    for (const enc of ENCOUNTERS) {
      const y = getTerrainHeight(enc.x, enc.z);
      expect(y).toBeGreaterThan(WATER_Y);
    }
    for (const wl of WINGED_LIGHTS) {
      const y = getTerrainHeight(wl.x, wl.z);
      expect(y).toBeGreaterThan(WATER_Y);
    }
  });

  it('places summit mountain significantly higher than spawn valley and lake below water', () => {
    const spawnY = getTerrainHeight(0, 8);
    const summitY = getTerrainHeight(0, -48);
    const lakeWaterY = getTerrainHeight(-2, 30);

    expect(summitY).toBeGreaterThan(spawnY + 10);
    expect(lakeWaterY).toBeLessThan(WATER_Y);
  });

  it('classifies all signature crossover & city biomes accurately', () => {
    expect(getBiomeAt(0, 8).name).toBe('风起草甸 · 东京街角');
    expect(getBiomeAt(11, -7).name).toBe('东京街头 · 24H 微光便利店');
    expect(getBiomeAt(34, 5).name).toBe('霍格沃茨 9¾ 魔法林');
    expect(getBiomeAt(-38, -2).name).toBe('上海外滩 · 梵高星夜廊');
    expect(getBiomeAt(-2, 40).name).toBe('东南亚翡翠海岛 · 蒙娜丽莎');
    expect(getBiomeAt(-23, -29).name).toBe('纽约街头 · 复仇者广场');
    expect(getBiomeAt(0, -48).name).toBe('天空岛 · 无限宝石云顶');
  });
});
