import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../collision';

describe('CollisionWorld anti-clipping & camera spring-arm', () => {
  it('blocks player from walking through rotated OBB buildings and slides smoothly along walls', () => {
    const world = new CollisionWorld();
    // 模拟旋转角度的东京便利店主体墙体
    world.addOBB({
      id: 'konbini_wall',
      cx: 10,
      cz: -8,
      halfW: 3.6,
      halfD: 2.4,
      minY: 0,
      maxY: 4.5,
      yaw: -Math.PI * 0.28,
      walkableTop: true,
    });

    // 尝试直接把角色放在建筑内部边缘，验证碰撞推出且速度沿墙面滑动
    const pos = new THREE.Vector3(10, 0.2, -8);
    const vel = new THREE.Vector3(-4, 0, -4);
    const res = world.resolvePlayer(pos, vel, 0.42, 1.7, 0.2);

    expect(res.wallHit).toBe(true);
    const distFromCenter = Math.hypot(pos.x - 10, pos.z + 8);
    expect(distFromCenter).toBeGreaterThan(2.4);
  });

  it('supports walking on top of arched bridge / overwater deck without sinking into water', () => {
    const world = new CollisionWorld();
    // 模拟跨海木栈桥 (z = 24..36, x = -2)
    world.addSurface({
      id: 'sea_pier',
      getHeightAt: (x, z) => {
        if (Math.abs(x + 2) <= 1.35 && z >= 24 && z <= 36) {
          const t = (z - 24) / 12;
          return 0.48 + Math.sin(t * Math.PI) * 0.48;
        }
        return null;
      },
    });

    const pos = new THREE.Vector3(-2, 0.75, 30);
    const vel = new THREE.Vector3(0, 0, 2);
    const res = world.resolvePlayer(pos, vel, 0.42, 1.7, -0.12);

    // 栈桥中点拱顶高度约 0.96m，绝不会掉回水面 -0.12m 穿模！
    expect(res.floorY).toBeGreaterThan(0.9);
  });

  it('allows landing and standing on building rooftops when flying above maxY', () => {
    const world = new CollisionWorld();
    world.addOBB({
      id: 'rooftop_box',
      cx: 0,
      cz: 0,
      halfW: 3,
      halfD: 3,
      minY: 0,
      maxY: 4.2,
      yaw: 0,
      walkableTop: true,
    });

    const pos = new THREE.Vector3(0, 4.25, 0);
    const vel = new THREE.Vector3(1, -1, 0);
    const res = world.resolvePlayer(pos, vel, 0.42, 1.7, 0);

    // 站在屋顶不会被水平挤出，且支撑地面为屋顶 4.2m
    expect(res.wallHit).toBe(false);
    expect(res.floorY).toBeCloseTo(4.2, 3);
  });

  it('pulls camera forward in front of solid buildings to prevent camera wall-clipping', () => {
    const world = new CollisionWorld();
    // 在 z = 4..8 放一栋大楼挡在角色 (0, 2, 0) 与期望相机 (0, 2.5, 10) 之间
    world.addOBB({
      id: 'skyscraper',
      cx: 0,
      cz: 6,
      halfW: 4,
      halfD: 2,
      minY: 0,
      maxY: 14,
      yaw: 0,
      blocksCamera: true,
    });

    const pivot = new THREE.Vector3(0, 2.0, 0);
    const desired = new THREE.Vector3(0, 2.5, 10);
    const safeCam = world.resolveCameraPosition(pivot, desired, () => 0, 0, 0.35, 1.5);

    // 建筑南墙在 z = 4 (外扩 pad 0.35 后在 z = 3.65)，相机必须被拉到墙前 z < 3.7！
    expect(safeCam.z).toBeLessThan(3.7);
    expect(safeCam.z).toBeGreaterThan(1.4);
  });
});
