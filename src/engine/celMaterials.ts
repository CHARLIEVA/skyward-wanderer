import * as THREE from 'three';

/**
 * 全局共享三渲二（NPR Cel-Shading）动态光影参数：
 * 随晨曦 / 晚霞 / 星夜实时同步冷紫/暖玫动漫阴影色与菲涅尔逆光边缘色！
 */
export interface SharedCelUniforms {
  uRimColor: { value: THREE.Color };
  uShadowTint: { value: THREE.Color };
  uOutlineFogColor: { value: THREE.Color };
  uOutlineFogDensity: { value: number };
}

export function createSharedCelUniforms(): SharedCelUniforms {
  return {
    uRimColor: { value: new THREE.Color('#fff4cc') },
    uShadowTint: { value: new THREE.Color('#8098d4') },
    uOutlineFogColor: { value: new THREE.Color('#c8e8f8') },
    uOutlineFogDensity: { value: 0.0046 },
  };
}

let cachedObjRamp: THREE.DataTexture | null = null;
let cachedSkinRamp: THREE.DataTexture | null = null;

/**
 * 原神风干净二阶+柔边赛璐璐色阶贴图（彻底告别四圈灰脏条带，色块交界干净通透！）
 */
export function getGenshinCelRamp(isSkin = false): THREE.DataTexture {
  if (isSkin) {
    if (cachedSkinRamp) return cachedSkinRamp;
    // 二次元肤色专用柔粉暖调二阶（面部阴影清透红润绝不发黑！）
    const data = new Uint8Array([
      214, 180, 176, 255,
      224, 194, 188, 255,
      252, 246, 242, 255,
      255, 252, 248, 255,
    ]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    cachedSkinRamp = tex;
    return tex;
  }

  if (cachedObjRamp) return cachedObjRamp;
  const data = new Uint8Array([
    138, 144, 168, 255, // 动漫冷调暗部色块
    158, 162, 180, 255, // 干脆利落的赛璐璐明暗交界线
    248, 248, 250, 255, // 明亮干净的主受光色块
    255, 255, 255, 255, // 高光受光极值
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedObjRamp = tex;
  return tex;
}

export interface CelMaterialOptions {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture | null;
  vertexColors?: boolean;
  emissive?: THREE.ColorRepresentation;
  emissiveMap?: THREE.Texture | null;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  rimStrength?: number;
  specStrength?: number;
  isSkin?: boolean;
}

/**
 * 创建真正三渲二（NPR Cel-Shaded）材质：
 * - 完整保留 Three.js PCFSoftShadowMap 实时阴影、贴图、顶点色与指数雾
 * - 注入二次元冷暖对比阴影染色 + 菲涅尔边缘逆光（Rim Light）+ 硬边高光色块
 */
export function createCelMaterial(shared: SharedCelUniforms, opts: CelMaterialOptions = {}): THREE.MeshToonMaterial {
  const rimStrength = opts.rimStrength ?? 0.36;
  const specStrength = opts.specStrength ?? 0.0;
  const isSkin = opts.isSkin ?? false;

  const mat = new THREE.MeshToonMaterial({
    color: opts.color ?? (opts.vertexColors ? '#ffffff' : '#ffffff'),
    map: opts.map ?? null,
    vertexColors: opts.vertexColors ?? false,
    gradientMap: getGenshinCelRamp(isSkin),
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveMap: opts.emissiveMap ?? null,
    emissiveIntensity: opts.emissiveIntensity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
  });

  mat.customProgramCacheKey = () => `genshin_cel_v2_${isSkin ? 'skin' : 'obj'}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = shared.uRimColor;
    shader.uniforms.uShadowTint = shared.uShadowTint;
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uSpecStrength = { value: specStrength };

    shader.fragmentShader =
      /* glsl */ `
      uniform vec3 uRimColor;
      uniform vec3 uShadowTint;
      uniform float uRimStrength;
      uniform float uSpecStrength;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      /* glsl */ `
      #include <lights_fragment_end>
      // 1. 三渲二冷紫/暖霞通透阴影补色（暗面呈现二次元空气色彩而非灰黑！）
      reflectedLight.indirectDiffuse *= mix(vec3(1.0), uShadowTint * 1.28, ${isSkin ? '0.28' : '0.62'});

      // 2. 二次元菲涅尔逆光描亮金边（Rim Light）
      vec3 viewDirNPR = normalize(vViewPosition);
      float ndvNPR = clamp(dot(normalize(normal), viewDirNPR), 0.0, 1.0);
      float rimNPR = smoothstep(0.58, 0.86, 1.0 - ndvNPR) * uRimStrength;
      reflectedLight.directDiffuse += diffuseColor.rgb * uRimColor * rimNPR * 0.52;

      // 3. 头发/金属/釉面硬边赛璐璐高光块
      if (uSpecStrength > 0.001) {
        float specBand = smoothstep(0.84, 0.90, ndvNPR) * uSpecStrength;
        reflectedLight.directDiffuse += uRimColor * specBand * 0.34;
      }
      `,
    );
  };

  return mat;
}

/**
 * 计算按顶点空间位置合并平滑后的外扩法线（彻底消除立方体/圆柱硬边外扩描边裂口！）
 */
function buildSmoothedOutlineGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const norm = geo.attributes.normal as THREE.BufferAttribute;

  const accum = new Map<string, [number, number, number]>();
  const keys = new Array<string>(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const qx = Math.round(pos.getX(i) * 2000);
    const qy = Math.round(pos.getY(i) * 2000);
    const qz = Math.round(pos.getZ(i) * 2000);
    const k = `${qx}_${qy}_${qz}`;
    keys[i] = k;
    const prev = accum.get(k);
    if (prev) {
      prev[0] += norm.getX(i);
      prev[1] += norm.getY(i);
      prev[2] += norm.getZ(i);
    } else {
      accum.set(k, [norm.getX(i), norm.getY(i), norm.getZ(i)]);
    }
  }

  const smoothArr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = accum.get(keys[i])!;
    const len = Math.hypot(v[0], v[1], v[2]);
    if (len > 1e-5) {
      smoothArr[i * 3] = v[0] / len;
      smoothArr[i * 3 + 1] = v[1] / len;
      smoothArr[i * 3 + 2] = v[2] / len;
    } else {
      smoothArr[i * 3] = norm.getX(i);
      smoothArr[i * 3 + 1] = norm.getY(i);
      smoothArr[i * 3 + 2] = norm.getZ(i);
    }
  }

  geo.setAttribute('aSmoothNormal', new THREE.BufferAttribute(smoothArr, 3));
  return geo;
}

/**
 * 创建三渲二自适应距离背面法线外扩手绘墨线描边材质（Inverted-Hull Ink Outline）
 */
export function createAnimeOutlineMaterial(
  shared: SharedCelUniforms,
  colorHex = '#2a1f2d',
  thickness = 0.022,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uThickness: { value: thickness },
      uFogColor: shared.uOutlineFogColor,
      uFogDensity: shared.uOutlineFogDensity,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSmoothNormal;
      uniform float uThickness;
      varying vec3 vWorldPos;
      void main() {
        vec4 wpBase = modelMatrix * vec4(position, 1.0);
        float dist = length(cameraPosition - wpBase.xyz);
        // 近处纤细精致，中远处略增防止断线，极远处自然收细不糊成黑团
        float distScale = clamp(dist * 0.075, 0.72, 2.05);
        vec3 extruded = position + normalize(aSmoothNormal) * (uThickness * distScale);
        vec4 wp = modelMatrix * vec4(extruded, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      void main() {
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        vec3 col = mix(uColor, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * 为任意 3D 角色 / 建筑 / 载具 / 道具 Group 一键挂载完整闭合的三渲二动漫手绘描边！
 * - 自动跳过 `userData.noOutline === true` 的发光体、玻璃面片或薄平面贴花
 */
export function applyAnimeOutlines(
  root: THREE.Object3D,
  shared: SharedCelUniforms,
  disposables: Array<{ dispose: () => void }>,
  opts?: { thickness?: number; color?: string },
): void {
  const thickness = opts?.thickness ?? 0.024;
  const color = opts?.color ?? '#2a1f2d';
  const outlineMat = createAnimeOutlineMaterial(shared, color, thickness);
  disposables.push(outlineMat);

  const targets: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.noOutline || obj.userData.isOutline) return;
    // 跳过双面薄片（如旗帜、画芯贴纸、光束）避免背面翻转遮挡正面
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat || mat.transparent || mat.side === THREE.DoubleSide) return;
    if (obj.geometry instanceof THREE.PlaneGeometry || obj.geometry instanceof THREE.CircleGeometry) return;
    targets.push(obj);
  });

  const geoCache = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();

  for (const mesh of targets) {
    let outlineGeo = geoCache.get(mesh.geometry);
    if (!outlineGeo) {
      outlineGeo = buildSmoothedOutlineGeometry(mesh.geometry);
      geoCache.set(mesh.geometry, outlineGeo);
      disposables.push(outlineGeo);
    }
    const outlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
    outlineMesh.userData.isOutline = true;
    outlineMesh.castShadow = false;
    outlineMesh.receiveShadow = false;
    // 作为原 Mesh 的直接子节点继承一切位移、旋转、缩放与动画摆动！
    mesh.add(outlineMesh);
  }
}
