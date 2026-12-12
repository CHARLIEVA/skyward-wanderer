import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/**
 * 奇异博士至尊法师金色法阵符文贴图（512×512 高精火焰金几何法阵！）
 */
export function createStrangeRuneTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // 外圈烈焰金环发光层
  const g = ctx.createRadialGradient(cx, cy, 150, cx, cy, 248);
  g.addColorStop(0, 'rgba(251, 146, 60, 0)');
  g.addColorStop(0.55, 'rgba(249, 115, 22, 0.35)');
  g.addColorStop(0.76, 'rgba(254, 240, 138, 0.92)');
  g.addColorStop(0.88, 'rgba(234, 88, 12, 0.55)');
  g.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 4;
  [218, 192, 156].forEach((r) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 内接旋转双正方神圣几何法阵
  ctx.strokeStyle = 'rgba(254, 215, 170, 0.88)';
  ctx.lineWidth = 3.2;
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((k * Math.PI) / 4);
    ctx.strokeRect(-110, -110, 220, 220);
    ctx.restore();
  }

  // 24 枚密教发光符文刻度
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 205, cy + Math.sin(a) * 205);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(0, 7);
    ctx.lineTo(6, -6);
    if (i % 2 === 0) {
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 飞散火星弧线
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2;
    const r = 196 + (i % 5) * 9;
    ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#fb923c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a + 0.14) * (r + 14), cy + Math.sin(a + 0.14) * (r + 14));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 旅人斗篷华丽金丝绣边贴图（《风之旅人 / 原神》风格渐变织锦金纹下摆！）
 */
export function createTravelerCapeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#c84b3e');    // 绯红旅人肩部
  grad.addColorStop(0.45, '#df6b42'); // 夕阳橘红主体
  grad.addColorStop(0.84, '#f2a44c'); // 暖金过渡
  grad.addColorStop(1, '#fbe29c');    // 流金下摆
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 细腻布料暗纹
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.12)';
  ctx.lineWidth = 2;
  for (let y = 24; y < 420; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // 下摆华丽几何星芒金边刺绣
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(0, 444, 512, 10);
  ctx.fillRect(0, 488, 512, 8);

  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 32) {
    ctx.moveTo(x, 484);
    ctx.lineTo(x + 16, 458);
    ctx.lineTo(x + 32, 484);
  }
  ctx.stroke();

  // 中线竖向金色旅人符文饰带
  ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
  ctx.fillRect(244, 0, 24, 444);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 高精 768×576 梵高《星夜 The Starry Night》厚涂油画笔触 Canvas
 */
export function createVanGoghStarryTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(768, 576);
  const sky = ctx.createLinearGradient(0, 0, 0, 576);
  sky.addColorStop(0, '#0b1e4d');
  sky.addColorStop(0.45, '#194589');
  sky.addColorStop(0.78, '#3d79b3');
  sky.addColorStop(1, '#10203a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 768, 576);

  ctx.lineCap = 'round';
  for (let row = 0; row < 38; row++) {
    const y0 = 14 + row * 12;
    for (let col = 0; col < 48; col++) {
      const x0 = col * 16 + (row % 2) * 8;
      const wave = Math.sin(x0 * 0.02 + row * 0.38) * 22;
      ctx.strokeStyle =
        (row + col) % 4 === 0
          ? 'rgba(147, 197, 253, 0.62)'
          : (row + col) % 6 === 0
            ? 'rgba(254, 240, 138, 0.36)'
            : 'rgba(29, 78, 216, 0.48)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + wave);
      ctx.lineTo(x0 + 15, y0 + wave + Math.cos(x0 * 0.025) * 6);
      ctx.stroke();
    }
  }

  const drawSwirl = (cx: number, cy: number, maxR: number, c1: string, c2: string) => {
    for (let i = 0; i < 95; i++) {
      const a = i * 0.31;
      const r = 7 + (i / 95) * maxR;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.72;
      ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.sin(a) * 14, y + Math.cos(a) * 10);
      ctx.stroke();
    }
  };
  drawSwirl(345, 224, 118, '#93c5fd', '#fef08a');
  drawSwirl(515, 280, 72, '#dbeafe', '#60a5fa');

  const stars = [
    [138, 108, 30],
    [252, 86, 24],
    [392, 76, 26],
    [486, 152, 24],
    [206, 212, 32],
    [442, 336, 22],
  ];
  for (const [sx, sy, sr] of stars) {
    const g = ctx.createRadialGradient(sx, sy, 3, sx, sy, sr * 2.1);
    g.addColorStop(0, '#fffbeb');
    g.addColorStop(0.45, 'rgba(250, 204, 21, 0.9)');
    g.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.setLineDash([9, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 右上金橙弯月
  const mg = ctx.createRadialGradient(648, 108, 8, 648, 108, 84);
  mg.addColorStop(0, '#fef08a');
  mg.addColorStop(0.55, 'rgba(251, 146, 60, 0.9)');
  mg.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(648, 108, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(648, 108, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#194589';
  ctx.beginPath();
  ctx.arc(630, 99, 26, 0, Math.PI * 2);
  ctx.fill();

  // 远山与圣雷米小城
  ctx.fillStyle = '#172554';
  ctx.beginPath();
  ctx.moveTo(0, 576);
  ctx.lineTo(0, 425);
  ctx.quadraticCurveTo(240, 376, 465, 428);
  ctx.quadraticCurveTo(630, 386, 768, 412);
  ctx.lineTo(768, 576);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(402, 380, 20, 140);
  ctx.beginPath();
  ctx.moveTo(398, 382);
  ctx.lineTo(412, 304);
  ctx.lineTo(426, 382);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
    ctx.fillRect(210 + i * 32, 488 + (i % 3) * 18, 12, 12);
  }

  // 左侧深墨火焰丝柏
  ctx.fillStyle = '#07111a';
  ctx.beginPath();
  ctx.moveTo(46, 576);
  ctx.bezierCurveTo(32, 390, 86, 250, 122, 102);
  ctx.bezierCurveTo(160, 210, 192, 355, 178, 576);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 枫丹×文艺复兴手绘厚涂风《蒙娜丽莎》高精肖像（512×680，柔和达芬奇渐隐光影 + 自然颈肩锁骨薄纱 + 神秘微笑 / 俏皮眨眼）
 */
export function createMonaLisaTexture(winking: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 680);

  // 达芬奇空气透视远景天空与群山河谷
  const bg = ctx.createLinearGradient(0, 0, 0, 680);
  bg.addColorStop(0, '#7c9ea0');
  bg.addColorStop(0.28, '#a9b592');
  bg.addColorStop(0.55, '#68593f');
  bg.addColorStop(1, '#1d140e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 680);

  // 远山层叠与蜿蜒河道石拱桥
  ctx.fillStyle = '#536e64';
  ctx.beginPath();
  ctx.moveTo(0, 316);
  ctx.quadraticCurveTo(95, 226, 200, 294);
  ctx.quadraticCurveTo(360, 212, 512, 298);
  ctx.lineTo(512, 470);
  ctx.lineTo(0, 470);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(182, 198, 172, 0.45)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(58, 332);
  ctx.bezierCurveTo(132, 355, 82, 392, 148, 424);
  ctx.moveTo(436, 318);
  ctx.bezierCurveTo(382, 348, 442, 386, 378, 426);
  ctx.stroke();

  // 后层柔焦栗褐长发与透明头纱轮廓
  ctx.fillStyle = '#1d130c';
  ctx.beginPath();
  ctx.moveTo(148, 398);
  ctx.bezierCurveTo(136, 250, 162, 108, 256, 106);
  ctx.bezierCurveTo(350, 108, 378, 250, 366, 398);
  ctx.closePath();
  ctx.fill();

  // 优雅流线颈肩与锁骨（彻底消除生硬方块脖子！）
  const skinChest = ctx.createLinearGradient(256, 296, 256, 438);
  skinChest.addColorStop(0, '#ca966b');
  skinChest.addColorStop(0.35, '#eecba5');
  skinChest.addColorStop(1, '#d5a376');
  ctx.fillStyle = skinChest;
  ctx.beginPath();
  ctx.moveTo(222, 298);
  ctx.quadraticCurveTo(220, 352, 148, 388);
  ctx.lineTo(148, 448);
  ctx.lineTo(364, 448);
  ctx.lineTo(364, 388);
  ctx.quadraticCurveTo(292, 352, 290, 298);
  ctx.closePath();
  ctx.fill();

  // 锁骨微光柔影
  ctx.strokeStyle = 'rgba(166, 108, 68, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(196, 382);
  ctx.quadraticCurveTo(234, 392, 250, 388);
  ctx.moveTo(316, 382);
  ctx.quadraticCurveTo(278, 392, 262, 388);
  ctx.stroke();

  // 佛罗伦萨墨绿丝绒长裙 + 赭红披肩袖 + 金丝刺绣领口
  const dress = ctx.createLinearGradient(96, 382, 416, 680);
  dress.addColorStop(0, '#33291b');
  dress.addColorStop(0.45, '#211b12');
  dress.addColorStop(1, '#110d08');
  ctx.fillStyle = dress;
  ctx.beginPath();
  ctx.moveTo(54, 680);
  ctx.bezierCurveTo(72, 472, 118, 396, 168, 382);
  ctx.quadraticCurveTo(256, 444, 344, 382);
  ctx.bezierCurveTo(396, 396, 440, 472, 458, 680);
  ctx.closePath();
  ctx.fill();

  // 赭红丝绸衣袖褶皱
  ctx.fillStyle = '#4e271c';
  ctx.beginPath();
  ctx.ellipse(116, 528, 46, 98, 0.24, 0, Math.PI * 2);
  ctx.ellipse(396, 528, 46, 98, -0.24, 0, Math.PI * 2);
  ctx.fill();

  // 金丝滚边领线
  ctx.strokeStyle = '#d8a654';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(168, 383);
  ctx.quadraticCurveTo(256, 444, 344, 383);
  ctx.stroke();

  // 精致鹅蛋脸庞与柔和立体的下颌柔光
  const face = ctx.createRadialGradient(244, 224, 14, 256, 234, 96);
  face.addColorStop(0, '#fae0c2');
  face.addColorStop(0.64, '#e3b386');
  face.addColorStop(1, '#b98357');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.moveTo(188, 212);
  ctx.bezierCurveTo(186, 140, 326, 140, 324, 212);
  ctx.bezierCurveTo(324, 274, 288, 320, 256, 322);
  ctx.bezierCurveTo(224, 320, 188, 274, 188, 212);
  ctx.closePath();
  ctx.fill();

  // 脸颊暖杏腮红
  for (const bx of [214, 298]) {
    const blush = ctx.createRadialGradient(bx, 258, 4, bx, 258, 28);
    blush.addColorStop(0, 'rgba(218, 108, 92, 0.28)');
    blush.addColorStop(1, 'rgba(218, 108, 92, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(bx, 258, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // 中分丝滑波浪长发垂落双肩 + 轻纱额线
  ctx.fillStyle = '#26170e';
  ctx.beginPath();
  ctx.moveTo(256, 134);
  ctx.quadraticCurveTo(192, 144, 184, 218);
  ctx.quadraticCurveTo(176, 304, 162, 392);
  ctx.lineTo(196, 376);
  ctx.quadraticCurveTo(196, 276, 200, 206);
  ctx.quadraticCurveTo(222, 164, 256, 156);
  ctx.quadraticCurveTo(290, 164, 312, 206);
  ctx.quadraticCurveTo(316, 276, 316, 376);
  ctx.lineTo(350, 392);
  ctx.quadraticCurveTo(336, 304, 328, 218);
  ctx.quadraticCurveTo(320, 144, 256, 134);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(216, 166, 84, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 214, 68, Math.PI * 1.16, Math.PI * 1.84);
  ctx.stroke();

  // 温婉灵动琥珀褐双眸（兼具古典油画神韵与原神通透眼神光）
  const drawPortraitEye = (ex: number, ey: number) => {
    ctx.fillStyle = '#f8efe4';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const iris = ctx.createLinearGradient(ex, ey - 8, ex, ey + 8);
    iris.addColorStop(0, '#2a160c');
    iris.addColorStop(0.55, '#6e3f1d');
    iris.addColorStop(1, '#c28546');
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(ex + 1, ey, 7.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#160b06';
    ctx.beginPath();
    ctx.arc(ex + 1, ey, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2.5, ey - 2.5, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#24130b';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 16, ey + 1);
    ctx.quadraticCurveTo(ex, ey - 10, ex + 16, ey + 1);
    ctx.stroke();
  };

  // 柔和眉弓暗影
  ctx.strokeStyle = 'rgba(92, 54, 32, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(206, 206);
  ctx.quadraticCurveTo(225, 199, 242, 206);
  ctx.moveTo(270, 206);
  ctx.quadraticCurveTo(287, 199, 306, 206);
  ctx.stroke();

  drawPortraitEye(225, 222);

  if (winking) {
    ctx.strokeStyle = '#24130b';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(271, 223);
    ctx.quadraticCurveTo(287, 212, 303, 223);
    ctx.stroke();
    // 俏皮金色四角星芒
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(324, 198);
    ctx.lineTo(328, 210);
    ctx.lineTo(340, 214);
    ctx.lineTo(328, 218);
    ctx.lineTo(324, 230);
    ctx.lineTo(320, 218);
    ctx.lineTo(308, 214);
    ctx.lineTo(320, 210);
    ctx.closePath();
    ctx.fill();
  } else {
    drawPortraitEye(287, 222);
  }

  // 立体鼻梁柔影
  ctx.strokeStyle = 'rgba(138, 86, 52, 0.5)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(255, 222);
  ctx.lineTo(252, 258);
  ctx.quadraticCurveTo(256, 263, 262, 259);
  ctx.stroke();

  // 招牌达芬奇神秘微笑唇瓣
  ctx.fillStyle = 'rgba(186, 96, 78, 0.52)';
  ctx.beginPath();
  ctx.ellipse(256, 283, 22, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6e3222';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (winking) {
    ctx.moveTo(228, 281);
    ctx.quadraticCurveTo(256, 298, 286, 279);
  } else {
    ctx.moveTo(232, 283);
    ctx.quadraticCurveTo(256, 292, 280, 282);
  }
  ctx.stroke();

  // 优雅交叠于木扶手上的纤纤双手
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(72, 608, 368, 34);
  const handGrad = ctx.createLinearGradient(180, 565, 330, 616);
  handGrad.addColorStop(0, '#eecaa5');
  handGrad.addColorStop(1, '#c48f63');
  ctx.fillStyle = handGrad;
  ctx.beginPath();
  ctx.ellipse(246, 594, 58, 20, 0.12, 0, Math.PI * 2);
  ctx.ellipse(274, 580, 54, 19, -0.16, 0, Math.PI * 2);
  ctx.fill();

  const vig = ctx.createRadialGradient(256, 280, 120, 256, 340, 415);
  vig.addColorStop(0, 'rgba(255, 242, 210, 0.05)');
  vig.addColorStop(1, 'rgba(16, 9, 4, 0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 680);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 美国队长拉丝金属振金盾牌贴图
 */
export function createCapShieldTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;

  const rings: Array<[number, string]> = [
    [252, '#b91c1c'],
    [198, '#f1f5f9'],
    [146, '#b91c1c'],
    [94, '#1d4ed8'],
  ];
  for (const [r, col] of rings) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 拉丝同心圆金属细纹
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  for (let r = 24; r < 248; r += 9) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 78 : 30;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 哈利波特「9¾ 站台」复古英伦锻铁铭牌贴图
 */
export function createPlatform934Texture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(256, 256, 218, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#d4a34a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 196, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#18181b';
  ctx.font = 'bold 232px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('9', 188, 268);

  ctx.font = 'bold 108px Georgia, serif';
  ctx.fillText('3', 348, 196);
  ctx.fillRect(306, 250, 86, 12);
  ctx.fillText('4', 348, 326);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 柔和接触阴影圆斑贴图 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(18, 36, 56, 0.45)');
  g.addColorStop(0.6, 'rgba(18, 36, 56, 0.16)');
  g.addColorStop(1, 'rgba(18, 36, 56, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** 手绘砖石 / 石柱表面微纹理（消除纯色光滑感！） */
export function createSculptedBrickTexture(baseHex: string, mortarHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = ((r * 7 + col * 13) % 5) * 0.04;
      ctx.fillStyle = baseHex;
      ctx.fillRect(col * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
      ctx.fillStyle = `rgba(255, 245, 225, ${0.06 + shade})`;
      ctx.fillRect(col * cw + off + 3, r * rh + 3, cw - 6, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 东京 24H 便利店发光落地橱窗 + 暖光货架室内纵深贴图（新海诚 / 原神二次元动画质感！） */
export function createKonbiniShopfrontTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  // 温暖奶油色室内背景
  const bg = ctx.createLinearGradient(0, 0, 0, 320);
  bg.addColorStop(0, '#fff7dc');
  bg.addColorStop(0.55, '#fdecc2');
  bg.addColorStop(1, '#d6c1a2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 320);

  // 顶棚明亮荧光灯管
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(36, 16, 190, 14);
  ctx.fillRect(280, 16, 190, 14);

  // 左侧自动玻璃门框
  ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
  ctx.fillRect(28, 44, 142, 268);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(28, 44, 142, 268);
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(46, 162, 106, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('24H OPEN', 99, 181);

  // 右侧满载饮料与饭团零食的发光货架！
  const shelfColors = ['#ef4444', '#f59e0b', '#38bdf8', '#22c55e', '#f472b6', '#facc15'];
  for (let row = 0; row < 4; row++) {
    const sy = 92 + row * 52;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(194, sy + 32, 292, 8);
    for (let item = 0; item < 13; item++) {
      ctx.fillStyle = shelfColors[(row * 5 + item) % shelfColors.length];
      ctx.fillRect(202 + item * 21, sy + 6, 15, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(204 + item * 21, sy + 9, 4, 18);
    }
  }

  // 玻璃斜向动漫高光反光条
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.moveTo(220, 0);
  ctx.lineTo(285, 0);
  ctx.lineTo(180, 320);
  ctx.lineTo(125, 320);
  ctx.closePath();
  ctx.fill();

  // 窗框分割线
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 7;
  ctx.strokeRect(184, 44, 304, 240);
  ctx.beginPath();
  ctx.moveTo(336, 44);
  ctx.lineTo(336, 284);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 东京便利店标志性三色招牌横幅（绿白橙经典日系便利店灯箱！） */
export function createKonbiniFasciaTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 102, 512, 26);
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 22, 512, 10);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 38px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('微光便利店  24H  コンビニ', 256, 68);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 东京街头发光自动贩卖机贴图 */
export function createVendingMachineTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 320);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 192, 320);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 192, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DRINK 24H', 96, 30);

  // 发光饮料展示窗
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(14, 56, 164, 152);
  const cols = ['#38bdf8', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#fb7185'];
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = cols[(r * 3 + k) % cols.length];
      ctx.fillRect(22 + k * 25, 68 + r * 46, 17, 28);
      ctx.fillStyle = r === 2 ? '#ef4444' : '#0284c7';
      ctx.fillRect(22 + k * 25, 99 + r * 46, 17, 6);
    }
  }
  // 取货口
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(20, 232, 152, 54);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 纽约红砖摩天楼 + 暖光玻璃窗格立面贴图 */
export function createNycBuildingTexture(brickHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = brickHex;
  ctx.fillRect(0, 0, 256, 512);
  // 石质水平装饰腰线
  ctx.fillStyle = 'rgba(235, 224, 204, 0.32)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 256, 7);
  }
  // 温暖发光纽约公寓/写字楼窗格
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 58;
      const wy = 22 + row * 68;
      const lit = (row * 5 + col * 3) % 3 !== 0;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx - 3, wy - 3, 42, 46);
      ctx.fillStyle = lit ? ((row + col) % 2 === 0 ? '#fef08a' : '#fed7aa') : '#334155';
      ctx.fillRect(wx, wy, 36, 40);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx + 17, wy, 2, 40);
      ctx.fillRect(wx, wy + 19, 36, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 纽约时代广场 / 上海外滩霓虹灯牌贴图 */
export function createCityNeonTexture(title: string, sub: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 192);
  const g = ctx.createLinearGradient(0, 0, 512, 192);
  g.addColorStop(0, bgHex);
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = '#fffbeb';
  ctx.font = '900 50px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 76);

  ctx.fillStyle = borderHex;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(sub, 256, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 原神三渲二角色面部五官贴图（512×512 高清二次元灵动双眸 + 渐变瞳色 + 双高光 + 腮红 + 微笑！）
 * UV 对应朝向 +Z 的正面半球/曲面贴片
 */
export function createAnimeFaceTexture(variant: 'traveler' | 'companion' = 'traveler'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // 清透暖蜜桃二次元肤色底（与 3D 头部受光肤色精准融合且绝不过曝！）
  ctx.fillStyle = '#f6cdb4';
  ctx.fillRect(0, 0, 512, 512);

  // 两颊柔和二次元珊瑚粉腮红
  for (const bx of [136, 376]) {
    const bg = ctx.createRadialGradient(bx, 316, 6, bx, 316, 54);
    bg.addColorStop(0, 'rgba(244, 63, 94, 0.46)');
    bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, 316, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(225, 29, 72, 0.42)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(bx - 12, 320);
    ctx.lineTo(bx - 4, 308);
    ctx.moveTo(bx + 2, 322);
    ctx.lineTo(bx + 10, 310);
    ctx.stroke();
  }

  // 绘制左右高对比度原神大眼（深琥珀金 / 靛蓝渐变虹膜，任何光线下都清澈有神！）
  const topIris = variant === 'traveler' ? '#5c2408' : '#172554';
  const midIris = variant === 'traveler' ? '#d97706' : '#0284c7';
  const lowIris = variant === 'traveler' ? '#fde047' : '#7dd3fc';

  const drawAnimeEye = (cx: number, cy: number, isLeft: boolean) => {
    const dir = isLeft ? -1 : 1;

    // 清晰灵动眉毛
    ctx.strokeStyle = variant === 'traveler' ? '#6b421b' : '#1e1b4b';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 42 * dir, cy - 60);
    ctx.quadraticCurveTo(cx, cy - 74, cx + 40 * dir, cy - 56);
    ctx.stroke();

    // 眼白
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 44, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // 虹膜多层二次元通透渐变
    const ig = ctx.createLinearGradient(cx, cy - 34, cx, cy + 34);
    ig.addColorStop(0, topIris);
    ig.addColorStop(0.54, midIris);
    ig.addColorStop(1, lowIris);
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 31, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // 虹膜深色外环勾边
    ctx.strokeStyle = '#1f120d';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // 深邃瞳孔与底部月牙亮环
    ctx.fillStyle = '#1c0f0a';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, 13, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 20, 0.22, Math.PI - 0.22);
    ctx.stroke();

    // 双颗清透白高光点（动漫灵魂眼神光！）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 13, cy - 12, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 13, cy + 13, 5.2, 0, Math.PI * 2);
    ctx.fill();

    // 浓郁深棕黑色上眼睑睫毛弧线
    ctx.strokeStyle = '#1e1014';
    ctx.lineWidth = 10.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 47, cy + 5);
    ctx.quadraticCurveTo(cx, cy - 44, cx + 47, cy + 6);
    ctx.stroke();

    // 眼尾飞翘睫毛尖
    ctx.beginPath();
    ctx.moveTo(cx + 42 * dir, cy - 4);
    ctx.lineTo(cx + 55 * dir, cy - 16);
    ctx.stroke();
  };

  drawAnimeEye(164, 256, true);
  drawAnimeEye(348, 256, false);

  // 精致二次元小鼻尖点影
  ctx.fillStyle = 'rgba(154, 88, 64, 0.75)';
  ctx.beginPath();
  ctx.moveTo(256, 302);
  ctx.lineTo(248, 320);
  ctx.lineTo(260, 322);
  ctx.closePath();
  ctx.fill();

  // 治愈温柔微笑唇线
  ctx.strokeStyle = '#883428';
  ctx.lineWidth = 5.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(224, 358);
  ctx.quadraticCurveTo(256, 380, 288, 358);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 原神旅行者服饰金纹星芒刺绣贴图（象牙白底 + 午夜蓝菱格 + 星芒鎏金滚边）
 */
export function createTravelerGarmentTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#fcfaf5');
  bg.addColorStop(0.7, '#f2ece1');
  bg.addColorStop(1, '#1e2942');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // 中轴深蓝不对称前襟与鎏金滚边
  ctx.fillStyle = '#212d4a';
  ctx.fillRect(210, 0, 92, 410);
  ctx.strokeStyle = '#eab348';
  ctx.lineWidth = 7;
  ctx.strokeRect(210, 0, 92, 410);

  // 裙摆鎏金四角星芒图腾循环
  ctx.fillStyle = '#eab348';
  ctx.fillRect(0, 396, 512, 12);
  ctx.fillRect(0, 486, 512, 14);
  for (let x = 32; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 420);
    ctx.lineTo(x + 12, 444);
    ctx.lineTo(x + 28, 450);
    ctx.lineTo(x + 12, 456);
    ctx.lineTo(x, 480);
    ctx.lineTo(x - 12, 456);
    ctx.lineTo(x - 28, 450);
    ctx.lineTo(x - 12, 444);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 二次元手绘琉璃瓦 / 石板瓦片纹理（用于日系屋檐、石库门、古堡尖顶与凉亭穹顶！）
 */
export function createAnimeRoofTileTexture(baseHex: string, ridgeHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = ridgeHex;
  ctx.lineWidth = 4;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    for (let x = (y / 32) % 2 === 0 ? 0 : 16; x < 256; x += 32) {
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 14, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 原神天空岛 / 秘境圣坛鎏金三叶结星盘地砖贴图（512×512 象牙白大理石嵌金纹！）
 */
export function createCelestiaAltarTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;

  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, 256);
  bg.addColorStop(0, '#fcf8ee');
  bg.addColorStop(0.68, '#f0e7d4');
  bg.addColorStop(1, '#dfd2ba');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // 同心鎏金星轨圆环
  ctx.strokeStyle = '#d4a13e';
  for (const [r, lw] of [
    [238, 8],
    [214, 3],
    [164, 5],
    [98, 4],
    [42, 4],
  ]) {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 12 芒星罗盘放射金线
  ctx.strokeStyle = 'rgba(212, 161, 62, 0.65)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 234, cy + Math.sin(a) * 234);
    ctx.stroke();
  }

  // 原神经典三叶圣结（Triquetra）交织金环
  ctx.strokeStyle = '#eab348';
  ctx.lineWidth = 7;
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58, 76, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 中心八芒星圣徽
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 36 : 14;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 原神须弥风「三相弹弹菇」发光孢子环纹伞盖贴图（256×256）
 */
export function createMushroomCapTexture(baseHex: string, glowHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, glowHex);
  bg.addColorStop(0.32, baseHex);
  bg.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // 发光孢子波浪环带与星斑
  ctx.strokeStyle = 'rgba(255, 252, 230, 0.72)';
  ctx.lineWidth = 7;
  for (const y of [74, 146, 206]) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4) * 7;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 255, 240, 0.85)';
  for (let i = 0; i < 14; i++) {
    const sx = ((i * 53 + 19) % 224) + 16;
    const sy = ((i * 37 + 30) % 150) + 32;
    const sr = 5 + (i % 3) * 3.5;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 雷神之锤乌鲁神钢北欧卢恩雷纹雕刻贴图（256×256）
 */
export function createNordicHammerTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#cbd5e1');
  g.addColorStop(0.5, '#94a3b8');
  g.addColorStop(1, '#64748b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 232, 232);

  // 发光阿斯加德雷霆三叶结纹
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(28, 28, 200, 200);
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * 32, 128 + Math.sin(a) * 32, 42, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
