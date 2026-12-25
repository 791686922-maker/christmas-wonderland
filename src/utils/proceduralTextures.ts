import * as THREE from 'three';

/**
 * 程序化生成高清写实材质贴图（全本地 Canvas 绘制，零外链依赖）
 */

/**
 * 1. 柔和径向高斯光晕贴图（用于路灯雪地光池、蒸汽烟雾、柔和星尘颗粒，彻底告别生硬圆片和方块）
 */
export function createSoftGlowTexture(innerColor = '#ffffff', outerColor = 'rgba(255,255,255,0)'): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.28, innerColor);
  g.addColorStop(0.62, 'rgba(255, 240, 210, 0.28)');
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 2. 柔和星芒圆点贴图（用于雪橇魔法星尘尾迹，彻底消灭方形像素点）
 */
export function createStarSparkTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,245,215,0.92)');
  g.addColorStop(0.55, 'rgba(255,220,140,0.32)');
  g.addColorStop(1, 'rgba(255,200,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 叠加纤细柔和十字星芒
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 2; i++) {
    ctx.rotate((i * Math.PI) / 2);
    const sg = ctx.createLinearGradient(-half, 0, half, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-half * 0.85, -2.5, half * 1.7, 5);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3. 阿尔卑斯原木木屋墙面贴图（横向圆木接缝 + 木纹肌理 + 阴影层次）
 */
export function createLogCabinTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const logs = 8;
  const logH = h / logs;

  for (let i = 0; i < logs; i++) {
    const y = i * logH;
    const grad = ctx.createLinearGradient(0, y, 0, y + logH);
    grad.addColorStop(0, '#3a2012');
    grad.addColorStop(0.18, '#6f4226');
    grad.addColorStop(0.48, '#8a5533');
    grad.addColorStop(0.8, '#5b341c');
    grad.addColorStop(1, '#2a160b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, w, logH);

    // 细腻木纹纤维
    ctx.strokeStyle = 'rgba(35, 16, 6, 0.26)';
    ctx.lineWidth = 1;
    for (let s = 0; s < 5; s++) {
      const sy = y + 5 + s * ((logH - 10) / 5);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(w * 0.33, sy + (Math.random() - 0.5) * 3, w * 0.66, sy + (Math.random() - 0.5) * 3, w, sy);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 4. 温暖壁炉光格子木窗贴图（带窗格木条、窗内暖光渐变与柔和窗帘剪影）
 */
export function createWarmWindowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // 温暖壁炉光背景
  const g = ctx.createRadialGradient(size * 0.5, size * 0.62, 6, size * 0.5, size * 0.5, size * 0.62);
  g.addColorStop(0, '#fff7cf');
  g.addColorStop(0.45, '#ffd074');
  g.addColorStop(0.85, '#e89038');
  g.addColorStop(1, '#b85c1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 柔和窗帘微影
  ctx.fillStyle = 'rgba(130, 50, 20, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.26, 0);
  ctx.quadraticCurveTo(size * 0.14, size * 0.5, 0, size * 0.8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(size * 0.74, 0);
  ctx.quadraticCurveTo(size * 0.86, size * 0.5, size, size * 0.8);
  ctx.closePath();
  ctx.fill();

  // 深木色外窗框 + 十字细木窗棂
  ctx.strokeStyle = '#3b2112';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(size / 2, 6);
  ctx.lineTo(size / 2, size - 6);
  ctx.moveTo(6, size / 2);
  ctx.lineTo(size - 6, size / 2);
  ctx.stroke();

  // 底部窗沿浅积雪点缀
  ctx.fillStyle = '#e8f3ff';
  ctx.fillRect(6, size - 11, size - 12, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 5. 石砌地基 / 砖石烟囱贴图
 */
export function createStoneBrickTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#474340';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;
  const tones = ['#7c4d3e', '#6d4438', '#865747', '#634138', '#754c3d'];

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = tones[(r * 7 + c * 3 + 10) % tones.length];
      ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 6. 复古圣诞观光车厢侧壁贴图（4 扇拱形暖光车窗 + 金色装饰腰线 + 细木饰板）
 */
export function createTrainCoachTexture(bodyHex: string, trimHex = '#eab64d'): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 烤漆车身底色 + 上下光影微渐变
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, bodyHex);
  bg.addColorStop(0.55, bodyHex);
  bg.addColorStop(1, '#140c0a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 上下鎏金腰线
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 18, w, 9);
  ctx.fillRect(0, 166, w, 10);
  ctx.fillRect(0, 224, w, 8);

  // 4 扇圆拱暖光观光车窗
  const winCount = 4;
  const padX = 34;
  const gap = 24;
  const winW = (w - padX * 2 - gap * (winCount - 1)) / winCount;
  const winH = 98;
  const winY = 48;

  for (let i = 0; i < winCount; i++) {
    const wx = padX + i * (winW + gap);
    // 金色外框
    ctx.fillStyle = trimHex;
    ctx.beginPath();
    ctx.roundRect(wx - 4, winY - 4, winW + 8, winH + 8, [18, 18, 4, 4]);
    ctx.fill();

    // 温暖透光车窗内部
    const wg = ctx.createLinearGradient(wx, winY, wx, winY + winH);
    wg.addColorStop(0, '#fff7cc');
    wg.addColorStop(0.65, '#ffcf6b');
    wg.addColorStop(1, '#e69535');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(wx, winY, winW, winH, [14, 14, 2, 2]);
    ctx.fill();

    // 精致窗棂分隔条
    ctx.fillStyle = '#3c2414';
    ctx.fillRect(wx + winW / 2 - 2.5, winY, 5, winH);
    ctx.fillRect(wx, winY + winH * 0.52, winW, 4);
  }

  // 下方嵌板线条
  ctx.strokeStyle = 'rgba(234, 182, 77, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < winCount; i++) {
    const wx = padX + i * (winW + gap);
    ctx.strokeRect(wx + 4, 184, winW - 8, 30);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 7. 细腻雪地凹凸纹理（用于积雪山谷 bumpMap，消除塑料平滑感）
 */
export function createSnowBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const wave =
        Math.sin(x * 0.09) * Math.cos(y * 0.08) * 32 +
        Math.sin((x + y) * 0.19) * 18 +
        (Math.random() - 0.5) * 34;
      const val = Math.max(0, Math.min(255, Math.floor(128 + wave)));
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}
