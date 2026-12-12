import * as THREE from 'three';

/**
 * 绕 Y 轴旋转的 3D 有向盒碰撞体（支持任意朝向建筑、车体、墙体、屋顶落脚与门洞顶梁）
 */
export interface OBBCollider {
  kind: 'obb';
  id: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  minY: number;
  maxY: number;
  yaw: number; // 对应 Three.js Group.rotation.y
  walkableTop?: boolean;
  blocksCamera?: boolean;
  enabled?: boolean;
}

/**
 * 3D 圆柱碰撞体（支持树干、石柱、东方明珠塔柱、雕塑基座、岩石）
 */
export interface CylinderCollider {
  kind: 'cylinder';
  id: string;
  cx: number;
  cz: number;
  radius: number;
  minY: number;
  maxY: number;
  walkableTop?: boolean;
  blocksCamera?: boolean;
  enabled?: boolean;
}

export type SolidCollider = OBBCollider | CylinderCollider;

/**
 * 可行走立体甲板/拱桥/阶梯/地台表面（解决木栈桥涉水穿模、建筑台阶下陷问题）
 */
export interface WalkableSurface {
  id: string;
  getHeightAt: (x: number, z: number) => number | null;
}

export interface PlayerResolveResult {
  floorY: number;
  ceilingHit: boolean;
  wallHit: boolean;
}

const STEP_UP_HEIGHT = 0.52;

/**
 * 将世界 XZ 坐标转换到绕 Y 轴旋转 `yaw`（Three.js 右手系 `rotation.y`）后的局部坐标：
 * Three.js 中 `local (lx, lz)` 经 `rotation.y = yaw` 变为：
 *   `wx = cx + lx * cos(yaw) + lz * sin(yaw)`
 *   `wz = cz - lx * sin(yaw) + lz * cos(yaw)`
 * 逆变换（World -> Local）：
 *   `lx =  dx * cos(yaw) - dz * sin(yaw)`
 *   `lz =  dx * sin(yaw) + dz * cos(yaw)`
 */
export function worldToLocalXZ(wx: number, wz: number, cx: number, cz: number, yaw: number): [number, number] {
  const dx = wx - cx;
  const dz = wz - cz;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}

export function localToWorldDeltaXZ(lx: number, lz: number, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [lx * c + lz * s, -lx * s + lz * c];
}

/**
 * 大世界全场景防穿模物理与相机弹簧臂碰撞系统
 */
export class CollisionWorld {
  public readonly colliders: SolidCollider[] = [];
  public readonly surfaces: WalkableSurface[] = [];

  public addOBB(obb: Omit<OBBCollider, 'kind'>): OBBCollider {
    const item: OBBCollider = {
      kind: 'obb',
      walkableTop: true,
      blocksCamera: true,
      enabled: true,
      ...obb,
    };
    this.colliders.push(item);
    return item;
  }

  /**
   * 快捷注册属于某个旋转父级 Group 局部坐标系下的子盒碰撞体
   */
  public addLocalOBB(
    id: string,
    groupX: number,
    groupY: number,
    groupZ: number,
    groupYaw: number,
    localX: number,
    localBottomY: number,
    localZ: number,
    width: number,
    height: number,
    depth: number,
    localYaw = 0,
    opts?: { walkableTop?: boolean; blocksCamera?: boolean },
  ): OBBCollider {
    const [wxOff, wzOff] = localToWorldDeltaXZ(localX, localZ, groupYaw);
    return this.addOBB({
      id,
      cx: groupX + wxOff,
      cz: groupZ + wzOff,
      halfW: width * 0.5,
      halfD: depth * 0.5,
      minY: groupY + localBottomY,
      maxY: groupY + localBottomY + height,
      yaw: groupYaw + localYaw,
      walkableTop: opts?.walkableTop ?? true,
      blocksCamera: opts?.blocksCamera ?? true,
    });
  }

  public addCylinder(cyl: Omit<CylinderCollider, 'kind'>): CylinderCollider {
    const item: CylinderCollider = {
      kind: 'cylinder',
      walkableTop: false,
      blocksCamera: true,
      enabled: true,
      ...cyl,
    };
    this.colliders.push(item);
    return item;
  }

  public addLocalCylinder(
    id: string,
    groupX: number,
    groupY: number,
    groupZ: number,
    groupYaw: number,
    localX: number,
    localBottomY: number,
    localZ: number,
    radius: number,
    height: number,
    opts?: { walkableTop?: boolean; blocksCamera?: boolean },
  ): CylinderCollider {
    const [wxOff, wzOff] = localToWorldDeltaXZ(localX, localZ, groupYaw);
    return this.addCylinder({
      id,
      cx: groupX + wxOff,
      cz: groupZ + wzOff,
      radius,
      minY: groupY + localBottomY,
      maxY: groupY + localBottomY + height,
      walkableTop: opts?.walkableTop ?? false,
      blocksCamera: opts?.blocksCamera ?? true,
    });
  }

  public addWalkableRect(
    id: string,
    cx: number,
    cz: number,
    width: number,
    depth: number,
    yaw: number,
    topY: number,
  ): void {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    this.surfaces.push({
      id,
      getHeightAt: (x, z) => {
        const [lx, lz] = worldToLocalXZ(x, z, cx, cz, yaw);
        if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) {
          return topY;
        }
        return null;
      },
    });
  }

  public addWalkableCircle(id: string, cx: number, cz: number, radius: number, topY: number): void {
    this.surfaces.push({
      id,
      getHeightAt: (x, z) => (Math.hypot(x - cx, z - cz) <= radius ? topY : null),
    });
  }

  public addSurface(surface: WalkableSurface): void {
    this.surfaces.push(surface);
  }

  public setColliderEnabled(id: string, enabled: boolean): void {
    for (const c of this.colliders) {
      if (c.id === id) c.enabled = enabled;
    }
  }

  /**
   * 计算角色在 `(x, z)` 处可踩踏的最高有效地面（地形 / 水面 / 拱桥栈道 / 广场台阶 / 建筑屋顶）
   */
  public getSupportFloorY(
    x: number,
    z: number,
    currentFeetY: number,
    playerRadius: number,
    baseFloorY: number,
  ): number {
    let bestY = baseFloorY;

    for (const s of this.surfaces) {
      const sy = s.getHeightAt(x, z);
      if (sy !== null && sy <= currentFeetY + STEP_UP_HEIGHT && sy > bestY) {
        bestY = sy;
      }
    }

    for (const c of this.colliders) {
      if (c.enabled === false || !c.walkableTop) continue;
      if (c.maxY > currentFeetY + STEP_UP_HEIGHT || c.maxY <= bestY) continue;

      if (c.kind === 'cylinder') {
        if (Math.hypot(x - c.cx, z - c.cz) <= c.radius + playerRadius * 0.55) {
          bestY = c.maxY;
        }
      } else {
        const [lx, lz] = worldToLocalXZ(x, z, c.cx, c.cz, c.yaw);
        if (Math.abs(lx) <= c.halfW + playerRadius * 0.45 && Math.abs(lz) <= c.halfD + playerRadius * 0.45) {
          bestY = c.maxY;
        }
      }
    }

    return bestY;
  }

  /**
   * 解算角色胶囊/圆柱体 `(pos, vel)` 与所有 3D 实体建筑、门廊顶梁、柱子、车辆的防穿模碰撞
   * - 支持贴墙丝滑滑动（消除卡死与穿墙）
   * - 支持屋顶着陆与拱桥顶梁撞头保护
   */
  public resolvePlayer(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    playerRadius: number,
    playerHeight: number,
    baseFloorY: number,
  ): PlayerResolveResult {
    let wallHit = false;
    let ceilingHit = false;

    // 两轮迭代确保墙角夹角处也绝不挤入墙内
    for (let iter = 0; iter < 2; iter++) {
      const feetY = pos.y;
      const headY = pos.y + playerHeight;

      for (const c of this.colliders) {
        if (c.enabled === false) continue;

        // 若完全在障碍物顶面之上（允许站在屋顶/台座上）或完全在悬空横梁之下，则不触发水平推挤
        if (c.walkableTop && feetY >= c.maxY - STEP_UP_HEIGHT * 0.65) {
          continue;
        }
        if (headY <= c.minY + 0.05 || feetY >= c.maxY - 0.05) {
          continue;
        }

        if (c.kind === 'cylinder') {
          const dx = pos.x - c.cx;
          const dz = pos.z - c.cz;
          const minDist = c.radius + playerRadius;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            // 检查是否是从下方顶到悬空横梁底部
            if (vel.y > 0 && headY - vel.y * 0.05 <= c.minY + 0.25 && feetY < c.minY) {
              pos.y = c.minY - playerHeight - 0.02;
              vel.y = Math.min(0, vel.y);
              ceilingHit = true;
              continue;
            }
            const dist = Math.sqrt(distSq);
            const nx = dist > 1e-5 ? dx / dist : 0;
            const nz = dist > 1e-5 ? dz / dist : 1;
            const push = minDist - dist;
            pos.x += nx * push;
            pos.z += nz * push;
            const vn = vel.x * nx + vel.z * nz;
            if (vn < 0) {
              vel.x -= vn * nx;
              vel.z -= vn * nz;
            }
            wallHit = true;
          }
        } else {
          const [lx, lz] = worldToLocalXZ(pos.x, pos.z, c.cx, c.cz, c.yaw);
          const clampedX = Math.max(-c.halfW, Math.min(c.halfW, lx));
          const clampedZ = Math.max(-c.halfD, Math.min(c.halfD, lz));
          const dlx = lx - clampedX;
          const dlz = lz - clampedZ;
          const distSq = dlx * dlx + dlz * dlz;

          if (distSq < playerRadius * playerRadius) {
            // 悬空门楣/拱顶撞头判定
            if (vel.y > 0 && feetY < c.minY && headY > c.minY && headY < c.minY + 0.48) {
              pos.y = c.minY - playerHeight - 0.02;
              vel.y = 0;
              ceilingHit = true;
              continue;
            }

            let pushLX = 0;
            let pushLZ = 0;
            if (distSq > 1e-7) {
              // 圆心在矩形外侧圆角区
              const dist = Math.sqrt(distSq);
              const pen = playerRadius - dist;
              pushLX = (dlx / dist) * pen;
              pushLZ = (dlz / dist) * pen;
            } else {
              // 圆心已深入矩形内部：沿最近面推出
              const penX = c.halfW + playerRadius - Math.abs(lx);
              const penZ = c.halfD + playerRadius - Math.abs(lz);
              if (penX < penZ) {
                pushLX = (lx >= 0 ? 1 : -1) * penX;
              } else {
                pushLZ = (lz >= 0 ? 1 : -1) * penZ;
              }
            }

            const [wxPush, wzPush] = localToWorldDeltaXZ(pushLX, pushLZ, c.yaw);
            pos.x += wxPush;
            pos.z += wzPush;

            const pLen = Math.hypot(wxPush, wzPush);
            if (pLen > 1e-5) {
              const nx = wxPush / pLen;
              const nz = wzPush / pLen;
              const vn = vel.x * nx + vel.z * nz;
              if (vn < 0) {
                vel.x -= vn * nx;
                vel.z -= vn * nz;
              }
            }
            wallHit = true;
          }
        }
      }
    }

    const floorY = this.getSupportFloorY(pos.x, pos.z, pos.y, playerRadius, baseFloorY);
    return { floorY, ceilingHit, wallHit };
  }

  /**
   * 相机弹簧臂射线防穿墙检测：
   * 从角色观察锚点 `pivot` 射向期望相机位置 `desired`，若中途穿过任何建筑/石台/山坡，自动平滑前拉相机！
   */
  public resolveCameraPosition(
    pivot: THREE.Vector3,
    desired: THREE.Vector3,
    getTerrainH: (x: number, z: number) => number,
    waterY: number,
    camPadding = 0.36,
    minDist = 1.65,
  ): THREE.Vector3 {
    const dir = new THREE.Vector3().subVectors(desired, pivot);
    const totalDist = dir.length();
    if (totalDist < 1e-4) return desired.clone();

    let minT = 1.0;

    for (const c of this.colliders) {
      if (c.enabled === false || c.blocksCamera === false) continue;
      const t =
        c.kind === 'obb'
          ? intersectSegmentExpandedOBB(pivot, desired, c, camPadding)
          : intersectSegmentExpandedCylinder(pivot, desired, c, camPadding);
      if (t !== null && t < minT) {
        minT = t;
      }
    }

    const safeT = Math.max(minDist / totalDist, minT - 0.03);
    const out = new THREE.Vector3().copy(pivot).addScaledVector(dir, Math.min(1, safeT));

    // 多采样点山脊地形防穿地检测：确保镜头与角色连线中段也不会埋入陡坡
    for (const frac of [0.45, 0.72, 1.0]) {
      const sx = pivot.x + (out.x - pivot.x) * frac;
      const sz = pivot.z + (out.z - pivot.z) * frac;
      const sy = pivot.y + (out.y - pivot.y) * frac;
      const minGround = Math.max(waterY + 0.48, getTerrainH(sx, sz) + 0.62);
      if (sy < minGround) {
        out.y += (minGround - sy) / frac;
      }
    }

    return out;
  }
}

function intersectSegmentExpandedOBB(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  obb: OBBCollider,
  pad: number,
): number | null {
  const [x0, z0] = worldToLocalXZ(p0.x, p0.z, obb.cx, obb.cz, obb.yaw);
  const [x1, z1] = worldToLocalXZ(p1.x, p1.z, obb.cx, obb.cz, obb.yaw);
  const y0 = p0.y;
  const y1 = p1.y;

  const minX = -(obb.halfW + pad);
  const maxX = obb.halfW + pad;
  const minY = obb.minY - pad * 0.5;
  const maxY = obb.maxY + pad;
  const minZ = -(obb.halfD + pad);
  const maxZ = obb.halfD + pad;

  // 若观察锚点本身已在扩展包围盒内（如角色紧贴墙根），不锁死相机到 0，只阻挡穿入原始盒体
  if (x0 > minX && x0 < maxX && y0 > minY && y0 < maxY && z0 > minZ && z0 < maxZ) {
    return intersectSlab3D(x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, -obb.halfW, obb.halfW, obb.minY, obb.maxY, -obb.halfD, obb.halfD);
  }

  return intersectSlab3D(x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, minX, maxX, minY, maxY, minZ, maxZ);
}

function intersectSlab3D(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): number | null {
  let tmin = 0;
  let tmax = 1;

  const axes: Array<[number, number, number, number]> = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];

  for (const [o, d, mn, mx] of axes) {
    if (Math.abs(d) < 1e-7) {
      if (o < mn || o > mx) return null;
    } else {
      let t1 = (mn - o) / d;
      let t2 = (mx - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }

  return tmin > 0 && tmin <= 1 ? tmin : null;
}

function intersectSegmentExpandedCylinder(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  cyl: CylinderCollider,
  pad: number,
): number | null {
  if (cyl.radius < 0.45) return null; // 细小栏杆/路灯杆不触发相机剧烈抽动

  const r = cyl.radius + pad;
  const ox = p0.x - cyl.cx;
  const oz = p0.z - cyl.cz;
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;

  const a = dx * dx + dz * dz;
  if (a < 1e-7) return null;
  const b = 2 * (ox * dx + oz * dz);
  const c = ox * ox + oz * oz - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t <= 0 || t > 1) return null;

  const hitY = p0.y + (p1.y - p0.y) * t;
  if (hitY < cyl.minY - pad || hitY > cyl.maxY + pad) return null;
  return t;
}
