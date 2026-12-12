import * as THREE from 'three';
import { WATER_Y, WORLD_SIZE, getTerrainHeight } from './terrain';

/** 4 阶柔和二次元赛璐璐渐变贴图（用于 MeshToonMaterial，呈现原神通透暖亮/冷暗阴影质感！） */
export function createAnimeToonGradient(): THREE.DataTexture {
  const data = new Uint8Array([
    108, 108, 108, 255, // 柔和冷暗阴影（绝不死黑）
    168, 168, 168, 255, // 中间过渡层
    222, 222, 222, 255, // 主受光面
    255, 255, 255, 255, // 暖金高光边缘
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 原神风三段渐变手绘苍穹 + 太阳/明月光晕 + 轻柔云带 GLSL SkyDome
 */
export function createGenshinSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: {
    uZenith: { value: THREE.Color };
    uMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uTime: { value: number };
    uStarAlpha: { value: number };
  };
} {
  const uniforms = {
    uZenith: { value: new THREE.Color('#2d74c8') },
    uMid: { value: new THREE.Color('#6db6eb') },
    uHorizon: { value: new THREE.Color('#fff0cc') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.38, -0.8).normalize() },
    uSunColor: { value: new THREE.Color('#fff7d1') },
    uTime: { value: 0 },
    uStarAlpha: { value: 0 },
  };

  const geo = new THREE.SphereGeometry(220, 36, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uStarAlpha;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // 原神标志性三段通透蓝金天穹渐变
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenith, smoothstep(0.24, 0.85, h));

        // 柔和手绘卷云层（投影到高空云平面）
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.22) * 1.45 + vec2(uTime * 0.014, uTime * 0.006);
          float c = fbm(uv);
          float cloudMask = smoothstep(0.50, 0.78, c) * smoothstep(0.03, 0.22, dir.y) * (1.0 - smoothstep(0.68, 0.96, dir.y));
          vec3 cloudCol = mix(uHorizon * 1.08, vec3(1.0, 0.985, 0.96), 0.55);
          col = mix(col, cloudCol, cloudMask * (0.62 - uStarAlpha * 0.36));
        }

        // 太阳/明月光盘与温暖米氏大气光晕
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 10.0) * 0.42 + pow(sunDot, 64.0) * 0.55;
        float disc = smoothstep(0.9965, 0.9988, sunDot);
        col += uSunColor * halo;
        col = mix(col, uSunColor * 1.35, disc);

        // 星夜星河微光
        if (uStarAlpha > 0.02 && dir.y > 0.06) {
          vec2 suv = floor(dir.xz / (dir.y + 0.1) * 95.0);
          float st = hash(suv);
          if (st > 0.994) {
            float tw = 0.55 + 0.45 * sin(uTime * 3.2 + st * 90.0);
            col += vec3(1.0, 0.96, 0.84) * tw * uStarAlpha * smoothstep(0.06, 0.25, dir.y);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * 原神蒙德风着色地形（陡坡自动露出层状暖砂岩壁 + 缓坡青翠手绘草坡 + 通往五大奇遇的暖石板小径 + 冷蓝阴影暖金阳光！）
 */
export function createGenshinTerrain(): {
  mesh: THREE.Mesh;
  uniforms: {
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uShadowColor: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uTime: { value: number };
  };
} {
  const seg = 136;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, seg, seg);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  // 额外写入石板小径权重 (aPath) 与生态权重 (aBiome: x=vanGogh, y=hogwarts, z=summit)
  const pathAttr = new Float32Array(pos.count);
  const biomeAttr = new Float32Array(pos.count * 3);

  const distSeg = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
    const abx = bx - ax;
    const abz = bz - az;
    const apx = px - ax;
    const apz = pz - az;
    const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / (abx * abx + abz * abz + 1e-6)));
    return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
  };

  // 从出生点辐射通向五大跨次元奇遇的温暖石板小径
  const paths: Array<[number, number, number, number]> = [
    [0, 10, 0, -12],       // 出生点 -> 奇异博士传送门
    [0, 2, 34, 5],         // 草甸 -> 霍格沃茨 9¾
    [0, 2, -38, -2],       // 草甸 -> 梵高星夜高地
    [0, 8, -2, 24],        // 草甸 -> 星镜湖畔渡口
    [0, -12, -23, -29],    // 传送门 -> 漫威雷神圣台
    [0, -12, 11, -30],     // 传送门 -> 云阶登山道
    [11, -30, 0, -48],     // 登山道 -> 无限宝石云顶
  ];

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    let minD = 999;
    for (const [ax, az, bx, bz] of paths) {
      const d = distSeg(x, z, ax, az, bx, bz);
      if (d < minD) minD = d;
    }
    const wiggle = Math.sin(x * 0.25 + z * 0.22) * 0.45;
    pathAttr[i] = y > 0.5 ? Math.max(0, 1 - Math.max(0, minD + wiggle - 1.35) / 1.5) : 0;

    const vg = Math.max(0, 1 - Math.hypot(x + 38, z + 2) / 24);
    const hg = Math.max(0, 1 - Math.hypot(x - 35, z - 5) / 25);
    const sm = Math.max(0, 1 - Math.hypot(x, z + 48) / 24);
    biomeAttr[i * 3] = vg;
    biomeAttr[i * 3 + 1] = hg;
    biomeAttr[i * 3 + 2] = sm;
  }

  geo.setAttribute('aPath', new THREE.BufferAttribute(pathAttr, 1));
  geo.setAttribute('aBiome', new THREE.BufferAttribute(biomeAttr, 3));
  geo.computeVertexNormals();

  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.35).normalize() },
    uSunColor: { value: new THREE.Color('#fff5d6') },
    uShadowColor: { value: new THREE.Color('#4f7cb3') },
    uFogColor: { value: new THREE.Color('#c8e8f8') },
    uFogDensity: { value: 0.0046 },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aPath;
      attribute vec3 aBiome;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vPath;
      varying vec3 vBiome;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vPath = aPath;
        vBiome = aBiome;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uShadowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vPath;
      varying vec3 vBiome;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 N = normalize(vNormal);
        float y = vWorldPos.y;
        float nLarge = noise(vWorldPos.xz * 0.09);
        float nDetail = noise(vWorldPos.xz * 0.85);
        float nMicro = noise(vWorldPos.xz * 3.2);

        // 1. 原神蒙德风通透嫩绿+暖黄阳光草甸色板（告别灰蒙蒙！）
        vec3 grassLush = mix(vec3(0.24, 0.66, 0.31), vec3(0.58, 0.85, 0.30), nLarge * 0.78 + nDetail * 0.22);
        // 风浪阳光斑驳在草地上缓缓流淌！
        float windWave = sin(vWorldPos.x * 0.16 + vWorldPos.z * 0.11 - uTime * 1.15) * 0.5 + 0.5;
        grassLush += vec3(0.08, 0.11, 0.01) * windWave * smoothstep(0.6, 2.5, y);

        // 区域生态色彩渲染（梵高钴青草 / 霍格沃茨幽翠草 / 云顶雪霜圣石）
        grassLush = mix(grassLush, vec3(0.28, 0.49, 0.64), vBiome.x * 0.52);
        grassLush = mix(grassLush, vec3(0.22, 0.56, 0.46), vBiome.y * 0.48);

        // 2. 温暖鹅卵石路径（带手绘石砖接缝感！）
        vec2 cobbleUv = vWorldPos.xz * 1.35;
        float stonePat = noise(cobbleUv * 2.2) * 0.5 + noise(cobbleUv * 5.0) * 0.5;
        vec3 cobbleCol = mix(vec3(0.76, 0.71, 0.61), vec3(0.89, 0.84, 0.74), stonePat);
        vec3 baseCol = mix(grassLush, cobbleCol, smoothstep(0.22, 0.75, vPath));

        // 3. 沙滩岸线与浅水湿沙过渡
        vec3 sandCol = mix(vec3(0.84, 0.75, 0.57), vec3(0.92, 0.85, 0.68), nDetail);
        float sandMask = 1.0 - smoothstep(0.15, 1.15, y);
        baseCol = mix(baseCol, sandCol, sandMask);

        // 4. 陡坡自动剥离出原神层状暖岩崖壁！（告别绿塑料陡坡）
        float slope = 1.0 - N.y;
        float strata = sin(y * 3.8 + nDetail * 2.5) * 0.5 + 0.5;
        vec3 cliffCol = mix(vec3(0.46, 0.43, 0.41), vec3(0.69, 0.63, 0.56), strata * 0.65 + nMicro * 0.35);
        float cliffMask = smoothstep(0.17, 0.36, slope) + smoothstep(10.5, 14.5, y) * 0.72;
        baseCol = mix(baseCol, cliffCol, clamp(cliffMask, 0.0, 1.0));

        // 5. 二次元赛璐璐柔和三阶光照（暖金受光 + 通透冷蓝阴影！）
        float ndl = dot(N, normalize(uSunDir));
        float toonLight = smoothstep(-0.12, 0.16, ndl) * 0.65 + smoothstep(0.35, 0.78, ndl) * 0.35;
        vec3 lit = baseCol * mix(uShadowColor, uSunColor * 1.12, toonLight);

        // 柔和草地边缘逆光感
        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2) * max(0.0, ndl + 0.3);
        lit += uSunColor * rim * 0.16;

        // 大气距离柔雾（与天空地平线丝滑融合！）
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        lit = mix(lit, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(lit, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return { mesh, uniforms };
}

/**
 * 原神风二次元水体着色器：
 * - 实时滚动焦散光斑与水波高光
 * - 每一处湖岸、蒙娜丽莎湖心岛与海岸自动泛起动态白色浪花白沫（Shoreline Foam）！
 * - 浅滩翡翠青 -> 深水宝石蓝渐变 + 菲涅尔天空倒影！
 */
export function createGenshinWater(): {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uShallow: { value: THREE.Color };
    uDeep: { value: THREE.Color };
    uSkyReflect: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uSunDir: { value: THREE.Vector3 };
  };
} {
  const geo = new THREE.PlaneGeometry(340, 340, 150, 150);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const depthAttr = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ty = getTerrainHeight(x, z);
    depthAttr[i] = WATER_Y - ty; // >0 为水深，接近 0 即岸线！
  }
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depthAttr, 1));

  const uniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color('#5ce0d6') },
    uDeep: { value: new THREE.Color('#1d6d9e') },
    uSkyReflect: { value: new THREE.Color('#bde4f7') },
    uFogColor: { value: new THREE.Color('#c8e8f8') },
    uFogDensity: { value: 0.0046 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.42, -0.78).normalize() },
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vDepth;
      void main() {
        vec3 p = position;
        p.y += sin(p.x * 0.45 + uTime * 1.9) * 0.045 + cos(p.z * 0.52 + uTime * 1.6) * 0.04;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vDepth = aDepth;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSkyReflect;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunDir;

      varying vec3 vWorldPos;
      varying float vDepth;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float d = max(0.0, vDepth);
        vec2 uv1 = vWorldPos.xz * 0.34 + vec2(uTime * 0.16, uTime * 0.1);
        vec2 uv2 = vWorldPos.xz * 0.52 - vec2(uTime * 0.13, -uTime * 0.14);
        float ripple = noise(uv1) * 0.55 + noise(uv2) * 0.45;

        // 浅水翡翠 -> 深水钴蓝
        vec3 col = mix(uShallow, uDeep, smoothstep(0.15, 2.8, d));

        // 焦散闪光纹
        float caustic = smoothstep(0.66, 0.86, ripple);
        col += vec3(0.28, 0.42, 0.46) * caustic * (1.0 - smoothstep(1.8, 5.0, d));

        // 菲涅尔天空柔和倒影
        vec3 N = normalize(vec3((ripple - 0.5) * 0.18, 1.0, (noise(uv2) - 0.5) * 0.18));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col = mix(col, uSkyReflect, clamp(fresnel * 0.65, 0.0, 0.72));

        // 阳光水面碎钻高光
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        col += vec3(1.0, 0.97, 0.86) * spec * 1.1;

        // 岸边动态滚动白色浪花（原神/塞尔达水面灵魂！）
        float foamBand = smoothstep(0.65, 0.02, d);
        float foamWave = sin(d * 14.0 - uTime * 3.4 + ripple * 4.5) * 0.5 + 0.5;
        float foam = smoothstep(0.45, 0.78, foamBand + foamWave * 0.38 * foamBand);
        col = mix(col, vec3(0.96, 0.99, 1.0), foam * 0.88);

        float alpha = clamp(0.76 + smoothstep(0.0, 1.2, d) * 0.18 + foam * 0.15, 0.0, 0.96);

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_Y;
  return { mesh, uniforms };
}

/**
 * 原神风起地 3,400 株风吹麦浪动态草海着色器（GPU 实时波浪摆动 + 草根暗绿到草尖暖金渐变！）
 */
export function createGenshinWindGrass(): {
  mesh: THREE.InstancedMesh;
  uniforms: {
    uTime: { value: number };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uTint: { value: THREE.Color };
  };
} {
  // 单株优雅 3 叶柔和弯曲草簇（极低顶点，千株 60fps！）
  const positions: number[] = [];
  const uvs: number[] = [];
  const blades = [
    { a: 0.0, h: 0.62, w: 0.055, ox: 0.0, oz: 0.0, bend: 0.14 },
    { a: 2.1, h: 0.5, w: 0.05, ox: 0.08, oz: 0.05, bend: 0.17 },
    { a: 4.2, h: 0.54, w: 0.05, ox: -0.07, oz: 0.05, bend: 0.16 },
  ];
  for (const b of blades) {
    const ca = Math.cos(b.a);
    const sa = Math.sin(b.a);
    const rx = -sa * b.w;
    const rz = ca * b.w;
    const mx = b.ox + ca * b.bend * 0.4;
    const mz = b.oz + sa * b.bend * 0.4;
    const tx = b.ox + ca * b.bend;
    const tz = b.oz + sa * b.bend;
    // 下段四边形 (2 三角) + 尖顶 (1 三角)
    positions.push(
      b.ox - rx, 0, b.oz - rz,
      b.ox + rx, 0, b.oz + rz,
      mx + rx * 0.55, b.h * 0.52, mz + rz * 0.55,

      b.ox - rx, 0, b.oz - rz,
      mx + rx * 0.55, b.h * 0.52, mz + rz * 0.55,
      mx - rx * 0.55, b.h * 0.52, mz - rz * 0.55,

      mx - rx * 0.55, b.h * 0.52, mz - rz * 0.55,
      mx + rx * 0.55, b.h * 0.52, mz + rz * 0.55,
      tx, b.h, tz,
    );
    uvs.push(
      0, 0, 1, 0, 1, 0.52,
      0, 0, 1, 0.52, 0, 0.52,
      0, 0.52, 1, 0.52, 0.5, 1.0,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));

  const uniforms = {
    uTime: { value: 0 },
    uFogColor: { value: new THREE.Color('#c8e8f8') },
    uFogDensity: { value: 0.0046 },
    uTint: { value: new THREE.Color('#ffffff') },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vH;
      varying vec3 vColor;
      varying vec3 vWorldPos;
      void main() {
        vH = uv.y;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.45, 0.78, 0.42);
        #endif

        vec4 instWorld = instanceMatrix * vec4(position, 1.0);
        // 蒙德风起地柔和风浪：草尖随波轻晃！
        float sway = sin(instWorld.x * 0.24 + instWorld.z * 0.17 - uTime * 2.15) * 0.22;
        float sway2 = cos(instWorld.z * 0.38 - uTime * 1.55) * 0.09;
        instWorld.x += (sway + sway2) * vH * vH;
        instWorld.z += sway * 0.45 * vH * vH;

        vec4 wp = modelMatrix * instWorld;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uTint;
      varying float vH;
      varying vec3 vColor;
      varying vec3 vWorldPos;
      void main() {
        // 草根深翡翠 -> 草尖阳光嫩黄绿渐变！
        vec3 base = vColor * 0.62;
        vec3 tip = vColor * vec3(1.22, 1.24, 0.94);
        vec3 col = mix(base, tip, smoothstep(0.0, 0.95, vH)) * uTint;

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const maxCount = 3200;
  const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let n = 0;

  for (let i = 0; i < 6500 && n < maxCount; i++) {
    const a = i * 2.3999632;
    const r = 2.6 + Math.sqrt(i / 6500) * 60;
    const gx = Math.cos(a) * r;
    const gz = Math.sin(a) * r;
    const gy = getTerrainHeight(gx, gz);
    if (gy < 1.0 || gy > 9.5) continue;
    // 避开核心石台和路径中心
    if (
      Math.hypot(gx, gz - 8) < 2.2 ||
      Math.hypot(gx, gz + 12) < 4.4 ||
      Math.hypot(gx + 2, gz - 40) < 5.0 ||
      Math.hypot(gx + 23, gz + 29) < 4.6 ||
      Math.hypot(gx + 38, gz + 2) < 5.2 ||
      Math.hypot(gx - 34, gz - 5) < 4.5
    ) {
      continue;
    }
    dummy.position.set(gx, gy - 0.05, gz);
    dummy.rotation.set(0, a * 2.3, 0);
    const sc = 0.72 + ((i * 17) % 10) * 0.065;
    dummy.scale.set(sc, sc * (0.85 + (i % 4) * 0.12), sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(n, dummy.matrix);

    const vg = Math.max(0, 1 - Math.hypot(gx + 38, gz + 2) / 22);
    if (vg > 0.35) {
      c.setHSL(0.55, 0.42, 0.56);
    } else {
      c.setHSL(0.28 + (i % 7) * 0.012, 0.52, 0.52 + (i % 4) * 0.035);
    }
    mesh.setColorAt(n, c);
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  return { mesh, uniforms };
}
