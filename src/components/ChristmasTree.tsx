import { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TreeTheme } from '../themes';

interface ChristmasTreeProps {
  theme: TreeTheme;
  isFormed: boolean;
  isMobile?: boolean;
}

export const TREE_HEIGHT = 23.8;
export const TREE_BASE_RADIUS = 9.0;
export const TREE_GROUP_Y = 0.2;
// 树底雪地基准 Y 坐标（供整个奇境地面、木屋、小火车对齐！）
export const GROUND_Y = TREE_GROUP_Y - TREE_HEIGHT / 2 - 1.3;

/**
 * 9 层自然云杉圣诞树轮廓（饱满垂坠感 + 星形分枝波浪）
 */
function getTieredRadius(normY: number, theta: number): number {
  const taper = Math.pow(Math.max(0, 1 - normY), 0.92);
  const layers = 9.0;
  const layerPhase = (normY * layers) % 1;
  const tierFlare = 0.72 + 0.38 * Math.pow(1 - layerPhase, 1.32);
  const branchFlute = 1.0 + 0.12 * Math.cos(theta * 5 + normY * 8.5);
  return TREE_BASE_RADIUS * taper * tierFlare * branchFlute;
}

/**
 * 倾斜 24° 的 3D 旋臂星河散开坐标
 */
function sampleGalaxyPoint(radiusScale = 1): [number, number, number] {
  const arm = Math.floor(Math.random() * 3);
  const dist = (3.8 + Math.pow(Math.random(), 0.72) * 26) * radiusScale;
  const angle = (arm * Math.PI * 2) / 3 + dist * 0.21 + (Math.random() - 0.5) * 0.95;
  const x0 = Math.cos(angle) * dist;
  const z0 = Math.sin(angle) * dist;
  const isHalo = Math.random() < 0.26;
  const y0 = isHalo
    ? (Math.random() - 0.5) * 20.0 * radiusScale
    : (Math.random() - 0.5) * (10.5 / (1 + dist * 0.055)) * radiusScale;

  const tiltX = 0.42;
  const tiltZ = 0.14;
  const y1 = y0 * Math.cos(tiltX) - z0 * Math.sin(tiltX);
  const z1 = y0 * Math.sin(tiltX) + z0 * Math.cos(tiltX);
  const x2 = x0 * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
  const y2 = x0 * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
  return [x2, y2 + 0.6, z1];
}

/**
 * 程序化生成红白条纹拐杖糖纹理
 */
function createCandyCaneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff9f5';
  ctx.fillRect(0, 0, 128, 128);

  // 斜向经典红白糖果条纹 + 极细金丝边
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 22;
  for (let i = -128; i < 256; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }

  ctx.strokeStyle = '#f8d568';
  ctx.lineWidth = 2.5;
  for (let i = -128; i < 256; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i + 12, 0);
    ctx.lineTo(i + 140, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const foliageVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;

  attribute vec3 aTreePos;
  attribute float aShell;
  attribute float aRandom;
  attribute float aSize;

  varying float vShell;
  varying float vRandom;
  varying float vTwinkle;
  varying float vProgress;
  varying float vHeightNorm;

  float cubicInOut(float t) {
    if (t < 0.5) return 4.0 * t * t * t;
    float f = 2.0 - 2.0 * t;
    return 1.0 - 0.5 * f * f * f;
  }

  void main() {
    float p = cubicInOut(clamp(uProgress, 0.0, 1.0));
    vec3 mixed = mix(position, aTreePos, p);

    float swirl = sin(p * 3.14159265) * (1.35 + aRandom * 1.15);
    float cs = cos(swirl);
    float sn = sin(swirl);
    mixed.xz = mat2(cs, -sn, sn, cs) * mixed.xz;

    float sway = (0.06 + aShell * 0.13) * p;
    mixed.x += sin(uTime * 1.2 + aTreePos.y * 0.42 + aRandom * 6.28) * sway;
    mixed.z += cos(uTime * 1.05 + aTreePos.y * 0.38 + aRandom * 6.28) * sway;
    mixed.y += sin(uTime * 0.85 + aRandom * 10.0) * (0.18 * (1.0 - p) + 0.03);

    vec4 mvPos = modelViewMatrix * vec4(mixed, 1.0);
    float twinkle = 0.72 + 0.28 * sin(uTime * (1.5 + aRandom * 2.6) + aRandom * 40.0);

    float basePt = aSize * uPixelRatio * (112.0 / max(-mvPos.z, 1.0));
    gl_PointSize = clamp(basePt * mix(1.08, 0.98, p), 1.6, 10.0);
    gl_Position = projectionMatrix * mvPos;

    vShell = aShell;
    vRandom = aRandom;
    vTwinkle = twinkle;
    vProgress = p;
    vHeightNorm = clamp((aTreePos.y + 11.9) / 23.8, 0.0, 1.0);
  }
`;

const foliageFragmentShader = /* glsl */ `
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;
  uniform vec3 uColorTip;

  varying float vShell;
  varying float vRandom;
  varying float vTwinkle;
  varying float vProgress;
  varying float vHeightNorm;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.48) discard;

    float disc = smoothstep(0.48, 0.14, d);
    float core = exp(-d * d * 24.0) * 0.55;

    vec3 foliageCol = mix(uColorInner * 0.8, uColorOuter * 1.1, smoothstep(0.15, 0.88, vShell));
    foliageCol *= mix(0.78, 1.14, vHeightNorm);

    // 树枝外梢轻覆霜雪金粉
    float isFrostTip = smoothstep(0.83, 0.99, vShell) * smoothstep(0.66, 0.96, vRandom);
    vec3 col = mix(foliageCol, uColorTip * 1.25, isFrostTip);

    vec3 galaxyCol = mix(uColorOuter * 1.18, uColorTip * 1.32, smoothstep(0.45, 0.95, vRandom));
    col = mix(galaxyCol, col, vProgress);
    col *= (0.86 + 0.24 * vTwinkle + core * 0.35);

    col = min(col, vec3(1.15));
    gl_FragColor = vec4(col, disc * mix(0.84, 0.95, vProgress));
  }
`;

const ribbonVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;

  attribute vec3 aTreePos;
  attribute float aT;
  attribute float aSize;

  varying float vT;
  varying float vPulse;

  float cubicInOut(float t) {
    if (t < 0.5) return 4.0 * t * t * t;
    float f = 2.0 - 2.0 * t;
    return 1.0 - 0.5 * f * f * f;
  }

  void main() {
    float p = cubicInOut(clamp(uProgress, 0.0, 1.0));
    vec3 mixed = mix(position, aTreePos, p);

    float swirl = sin(p * 3.14159265) * 1.9;
    float cs = cos(swirl);
    float sn = sin(swirl);
    mixed.xz = mat2(cs, -sn, sn, cs) * mixed.xz;

    float wave = sin(aT * 32.0 - uTime * 2.8) * 0.5 + 0.5;
    vPulse = 0.45 + 0.55 * pow(max(wave, 0.0001), 2.4);
    vT = aT;

    vec4 mvPos = modelViewMatrix * vec4(mixed, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (96.0 / max(-mvPos.z, 1.0)) * (0.75 + 0.42 * vPulse), 1.6, 11.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ribbonFragmentShader = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;

  varying float vT;
  varying float vPulse;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.35;
    vec3 col = mix(uPrimary, uSecondary, fract(vT * 3.0 + 0.2)) * (0.88 + 0.58 * vPulse);
    float alpha = (core * 0.56 + halo * 0.32) * (0.55 + 0.45 * vPulse);
    gl_FragColor = vec4(col, alpha);
  }
`;

const orbitalVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  attribute float aAngle;
  attribute float aRadius;
  attribute float aHeight;
  attribute float aSpeed;
  attribute float aSize;
  varying float vGlow;

  void main() {
    float ang = aAngle + uTime * aSpeed;
    float r = aRadius * mix(1.85, 1.0, uProgress);
    vec3 pos = vec3(
      cos(ang) * r,
      aHeight + sin(ang * 2.0 + uTime * 1.1) * 0.9,
      sin(ang) * r
    );
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vGlow = 0.55 + 0.45 * sin(uTime * 3.0 + aAngle * 4.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (110.0 / max(-mvPos.z, 1.0)), 1.5, 10.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const orbitalFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0);
    float soft = smoothstep(0.5, 0.0, d) * 0.4;
    gl_FragColor = vec4(uColor * (1.1 + 0.4 * vGlow), (core + soft) * 0.65 * vGlow);
  }
`;

export function ChristmasTree({ theme, isFormed, isMobile = false }: ChristmasTreeProps) {
  const progressRef = useRef(isFormed ? 1 : 0);

  const foliageMatRef = useRef<THREE.ShaderMaterial>(null);
  const ribbonMatRef = useRef<THREE.ShaderMaterial>(null);
  const orbitalMatRef = useRef<THREE.ShaderMaterial>(null);

  const baubleRef = useRef<THREE.InstancedMesh>(null);
  const crystalRef = useRef<THREE.InstancedMesh>(null);
  const fairyRef = useRef<THREE.InstancedMesh>(null);
  const miniStarRef = useRef<THREE.InstancedMesh>(null);
  const candyRef = useRef<THREE.InstancedMesh>(null);
  const giftBoxRef = useRef<THREE.InstancedMesh>(null);
  const giftRibbonARef = useRef<THREE.InstancedMesh>(null);
  const giftRibbonBRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.Mesh>(null);

  const starGroupRef = useRef<THREE.Group>(null);
  const starHaloRef = useRef<THREE.Mesh>(null);
  const starInnerHaloRef = useRef<THREE.Mesh>(null);
  const starMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const starLightRef = useRef<THREE.PointLight>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const targetColors = useMemo(
    () => ({
      inner: new THREE.Color(),
      outer: new THREE.Color(),
      tip: new THREE.Color(),
      ribA: new THREE.Color(),
      ribB: new THREE.Color(),
      starCol: new THREE.Color(),
      starEm: new THREE.Color(),
    }),
    []
  );

  // 1. 多层松枝粒子（桌面端 42,000 颗；移动端精选 22,000 颗略饱满微粒，帧率翻倍且不失华丽）
  const foliageGeometry = useMemo(() => {
    const count = isMobile ? 22000 : 42000;
    const sizeBoost = isMobile ? 1.24 : 1.0;
    const galaxyPos = new Float32Array(count * 3);
    const treePos = new Float32Array(count * 3);
    const shells = new Float32Array(count);
    const randoms = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const [gx, gy, gz] = sampleGalaxyPoint(1.0);
      galaxyPos[i * 3] = gx;
      galaxyPos[i * 3 + 1] = gy;
      galaxyPos[i * 3 + 2] = gz;

      const normY = 1 - Math.pow(Math.random(), 0.64);
      const y = normY * TREE_HEIGHT - TREE_HEIGHT / 2;
      const theta = Math.random() * Math.PI * 2;
      const maxR = getTieredRadius(normY, theta);

      const shell = Math.pow(Math.random(), 0.45);
      const r = maxR * shell;
      const droop = -shell * 0.65 * (1 - normY);

      treePos[i * 3] = Math.cos(theta) * r;
      treePos[i * 3 + 1] = y + droop;
      treePos[i * 3 + 2] = Math.sin(theta) * r;

      shells[i] = shell;
      randoms[i] = Math.random();
      sizes[i] = (0.75 + Math.pow(Math.random(), 2.0) * 1.5) * sizeBoost;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(galaxyPos, 3));
    geo.setAttribute('aTreePos', new THREE.BufferAttribute(treePos, 3));
    geo.setAttribute('aShell', new THREE.BufferAttribute(shells, 1));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return geo;
  }, [isMobile]);

  // 2. 三螺旋流光丝带
  const ribbonGeometry = useMemo(() => {
    const count = isMobile ? 2500 : 4200;
    const sizeBoost = isMobile ? 1.18 : 1.0;
    const galaxyPos = new Float32Array(count * 3);
    const treePos = new Float32Array(count * 3);
    const ts = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const [gx, gy, gz] = sampleGalaxyPoint(0.92);
      galaxyPos[i * 3] = gx;
      galaxyPos[i * 3 + 1] = gy;
      galaxyPos[i * 3 + 2] = gz;

      const strand = i % 3;
      const t = Math.random();
      const turns = 5.4;
      const theta = t * Math.PI * 2 * turns + (strand * Math.PI * 2) / 3;
      const y = t * (TREE_HEIGHT - 1.0) - TREE_HEIGHT / 2 + 0.3;
      const baseR = getTieredRadius(t, theta) + 0.38;
      const jitterR = (Math.random() - 0.5) * 0.36;
      const jitterY = (Math.random() - 0.5) * 0.28;

      treePos[i * 3] = Math.cos(theta) * (baseR + jitterR);
      treePos[i * 3 + 1] = y + jitterY;
      treePos[i * 3 + 2] = Math.sin(theta) * (baseR + jitterR);

      ts[i] = t;
      sizes[i] = (0.88 + Math.random() * 1.4) * sizeBoost;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(galaxyPos, 3));
    geo.setAttribute('aTreePos', new THREE.BufferAttribute(treePos, 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(ts, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return geo;
  }, [isMobile]);

  // 2.5 环绕树身的梦幻星尘轨道光环 (750 颗缓旋魔法金尘)
  const orbitalGeometry = useMemo(() => {
    const count = 750;
    const positions = new Float32Array(count * 3);
    const angles = new Float32Array(count);
    const radii = new Float32Array(count);
    const heights = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const band = i % 2;
      angles[i] = Math.random() * Math.PI * 2;
      radii[i] = band === 0 ? 10.6 + (Math.random() - 0.5) * 1.6 : 7.6 + (Math.random() - 0.5) * 1.4;
      heights[i] = band === 0 ? -4.2 + (Math.random() - 0.5) * 2.2 : 3.2 + (Math.random() - 0.5) * 2.4;
      speeds[i] = (band === 0 ? 0.22 : -0.28) * (0.85 + Math.random() * 0.3);
      sizes[i] = 0.8 + Math.random() * 1.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return geo;
  }, []);

  // 3. 高定烤漆与金属圣诞球 (240 颗)
  const baubleData = useMemo(() => {
    const count = 240;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: count }, (_, i) => {
      const frac = (i + 0.5) / count;
      const normY = 0.05 + (1 - Math.pow(1 - frac, 0.74)) * 0.89;
      const theta = i * goldenAngle * 2.2 + (Math.random() - 0.5) * 0.22;
      const r = getTieredRadius(normY, theta) * (0.96 + Math.random() * 0.08);
      const y = normY * TREE_HEIGHT - TREE_HEIGHT / 2 - 0.28 * (1 - normY);
      const [gx, gy, gz] = sampleGalaxyPoint(1.02);
      return {
        treePos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        chaosPos: new THREE.Vector3(gx, gy, gz),
        scale: 0.26 + Math.random() * 0.26,
        paletteIdx: i % 5,
        phase: Math.random() * Math.PI * 2,
      };
    });
  }, []);

  // 4. 晶莹水晶棱镜吊坠 (130 颗)
  const crystalData = useMemo(() => {
    const count = 130;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: count }, (_, i) => {
      const frac = (i + 0.5) / count;
      const normY = 0.08 + (1 - Math.pow(1 - frac, 0.78)) * 0.87;
      const theta = i * goldenAngle * 3.1 + 1.4;
      const r = getTieredRadius(normY, theta) * (1.03 + Math.random() * 0.06);
      const y = normY * TREE_HEIGHT - TREE_HEIGHT / 2;
      const [gx, gy, gz] = sampleGalaxyPoint(1.06);
      return {
        treePos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        chaosPos: new THREE.Vector3(gx, gy, gz),
        scale: 0.19 + Math.random() * 0.17,
        paletteIdx: i % 3,
        phase: Math.random() * Math.PI * 2,
      };
    });
  }, []);

  // 4.5 树身挂饰：48 颗立体鎏金小五角星
  const miniStarData = useMemo(() => {
    const count = 48;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: count }, (_, i) => {
      const frac = (i + 0.5) / count;
      const normY = 0.1 + (1 - Math.pow(1 - frac, 0.8)) * 0.82;
      const theta = i * goldenAngle * 2.7 + 0.7;
      const r = getTieredRadius(normY, theta) * 1.05;
      const y = normY * TREE_HEIGHT - TREE_HEIGHT / 2;
      const [gx, gy, gz] = sampleGalaxyPoint(1.04);
      return {
        treePos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        chaosPos: new THREE.Vector3(gx, gy, gz),
        scale: 0.24 + Math.random() * 0.12,
        rotY: -theta + Math.PI / 2,
        phase: Math.random() * Math.PI * 2,
      };
    });
  }, []);

  // 4.6 树身挂饰：44 根经典 3D 红白条纹拐杖糖 (Candy Canes)
  const candyCaneGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.68, 0),
      new THREE.Vector3(0, 0.22, 0),
      new THREE.Vector3(0.06, 0.48, 0),
      new THREE.Vector3(0.26, 0.58, 0),
      new THREE.Vector3(0.42, 0.45, 0),
      new THREE.Vector3(0.43, 0.24, 0),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.085, 10, false);
  }, []);

  const candyCaneTexture = useMemo(() => createCandyCaneTexture(), []);

  useEffect(() => {
    return () => {
      candyCaneTexture.dispose();
    };
  }, [candyCaneTexture]);

  const candyData = useMemo(() => {
    const count = 44;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: count }, (_, i) => {
      const frac = (i + 0.5) / count;
      const normY = 0.08 + (1 - Math.pow(1 - frac, 0.78)) * 0.8;
      const theta = i * goldenAngle * 2.5 + 2.1;
      const r = getTieredRadius(normY, theta) * 1.03;
      const y = normY * TREE_HEIGHT - TREE_HEIGHT / 2 - 0.15;
      const [gx, gy, gz] = sampleGalaxyPoint(1.04);
      return {
        treePos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        chaosPos: new THREE.Vector3(gx, gy, gz),
        scale: 0.95 + Math.random() * 0.32,
        rotY: -theta + Math.PI / 2 + (Math.random() - 0.5) * 0.4,
        tiltZ: (Math.random() - 0.5) * 0.45,
        phase: Math.random() * Math.PI * 2,
      };
    });
  }, []);

  // 5. 呼吸暖光彩灯串 (640 颗)
  const fairyData = useMemo(() => {
    const count = 640;
    return Array.from({ length: count }, (_, i) => {
      const t = i / count;
      const normY = 0.03 + Math.pow(t, 0.86) * 0.94;
      const theta = t * Math.PI * 2 * 16 + (Math.random() - 0.5) * 0.35;
      const r = getTieredRadius(normY, theta) * (0.99 + Math.random() * 0.08);
      const y = normY * TREE_HEIGHT - TREE_HEIGHT / 2 + (Math.random() - 0.5) * 0.28;
      const [gx, gy, gz] = sampleGalaxyPoint(1.1);
      return {
        treePos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        chaosPos: new THREE.Vector3(gx, gy, gz),
        baseScale: 0.085 + Math.random() * 0.058,
        paletteIdx: i % 4,
        speed: 1.4 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
      };
    });
  }, []);

  // 6. 圣诞礼盒大集合：46 个树底豪华礼盒堆 + 58 个挂在圣诞树枝干上的迷你系带小礼物！（共 104 个）
  const giftData = useMemo(() => {
    const items: Array<{
      treePos: THREE.Vector3;
      chaosPos: THREE.Vector3;
      scale: THREE.Vector3;
      rotX: number;
      rotY: number;
      rotZ: number;
      paletteIdx: number;
      phase: number;
      hanging: boolean;
    }> = [];

    const floorYLocal = -TREE_HEIGHT / 2 - 1.3;

    // 6A. 树底两圈豪华大中小礼盒堆（46 个，部分双层叠放）
    for (let i = 0; i < 46; i++) {
      const isSecondStack = i >= 36;
      const ring = i < 20 ? 0 : 1;
      const angle = isSecondStack
        ? ((i - 36) / 10) * Math.PI * 2 + 0.35
        : (i / (ring === 0 ? 20 : 16)) * Math.PI * 2 + (ring === 1 ? 0.19 : 0) + (Math.random() - 0.5) * 0.14;
      const radius = isSecondStack
        ? 5.0 + Math.random() * 2.8
        : ring === 0
          ? 4.2 + Math.random() * 3.8
          : 8.0 + Math.random() * 2.8;
      const sx = isSecondStack ? 0.68 + Math.random() * 0.42 : 0.85 + Math.random() * 0.85;
      const sy = isSecondStack ? 0.58 + Math.random() * 0.38 : 0.68 + Math.random() * 0.78;
      const sz = isSecondStack ? 0.68 + Math.random() * 0.42 : 0.85 + Math.random() * 0.85;
      const baseHeight = isSecondStack ? floorYLocal + 1.05 + sy * 0.5 : floorYLocal + sy * 0.5;
      const [gx, gy, gz] = sampleGalaxyPoint(0.95);
      items.push({
        treePos: new THREE.Vector3(Math.cos(angle) * radius, baseHeight, Math.sin(angle) * radius),
        chaosPos: new THREE.Vector3(gx, gy - 1.5, gz),
        scale: new THREE.Vector3(sx, sy, sz),
        rotX: 0,
        rotY: Math.random() * Math.PI * 2,
        rotZ: 0,
        paletteIdx: i % 4,
        phase: Math.random() * Math.PI * 2,
        hanging: false,
      });
    }

    // 6B. 挂在圣诞树枝叶上的 58 个迷你系带小礼物盒！
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < 58; i++) {
      const frac = (i + 0.5) / 58;
      const normY = 0.07 + (1 - Math.pow(1 - frac, 0.76)) * 0.82;
      const theta = i * goldenAngle * 2.4 + 0.9;
      const r = getTieredRadius(normY, theta) * (1.02 + Math.random() * 0.06);
      const y = normY * TREE_HEIGHT - TREE_HEIGHT / 2 - 0.12;
      const size = 0.42 + Math.random() * 0.24;
      const [gx, gy, gz] = sampleGalaxyPoint(1.03);
      items.push({
        treePos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        chaosPos: new THREE.Vector3(gx, gy, gz),
        scale: new THREE.Vector3(size, size * (0.85 + Math.random() * 0.32), size),
        rotX: (Math.random() - 0.5) * 0.32,
        rotY: -theta + (Math.random() - 0.5) * 0.6,
        rotZ: (Math.random() - 0.5) * 0.32,
        paletteIdx: (i + 1) % 4,
        phase: Math.random() * Math.PI * 2,
        hanging: true,
      });
    }

    return items;
  }, []);

  // 7. 立体切面五角星几何体（主星 & 树身小星星共用）
  const starGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    const spikes = 5;
    const outerR = 1.62;
    const innerR = 0.62;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes + Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.12,
      bevelSegments: 3,
    });
    geo.center();
    return geo;
  }, []);

  const foliageUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: isFormed ? 1 : 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uColorInner: { value: new THREE.Color(theme.foliageInner) },
      uColorOuter: { value: new THREE.Color(theme.foliageOuter) },
      uColorTip: { value: new THREE.Color(theme.foliageTip) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const ribbonUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: isFormed ? 1 : 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uPrimary: { value: new THREE.Color(theme.ribbonPrimary) },
      uSecondary: { value: new THREE.Color(theme.ribbonSecondary) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const orbitalUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: isFormed ? 1 : 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uColor: { value: new THREE.Color(theme.ribbonPrimary) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    if (baubleRef.current) {
      baubleData.forEach((item, i) => {
        tmpColor.set(theme.baublePalette[item.paletteIdx % theme.baublePalette.length]);
        baubleRef.current!.setColorAt(i, tmpColor);
      });
      if (baubleRef.current.instanceColor) baubleRef.current.instanceColor.needsUpdate = true;
    }

    if (crystalRef.current) {
      crystalData.forEach((item, i) => {
        tmpColor.set(theme.crystalPalette[item.paletteIdx % theme.crystalPalette.length]);
        crystalRef.current!.setColorAt(i, tmpColor);
      });
      if (crystalRef.current.instanceColor) crystalRef.current.instanceColor.needsUpdate = true;
    }

    if (fairyRef.current) {
      fairyData.forEach((item, i) => {
        tmpColor.set(theme.fairyLights[item.paletteIdx % theme.fairyLights.length]);
        tmpColor.multiplyScalar(1.68);
        fairyRef.current!.setColorAt(i, tmpColor);
      });
      if (fairyRef.current.instanceColor) fairyRef.current.instanceColor.needsUpdate = true;
    }

    if (giftBoxRef.current) {
      giftData.forEach((item, i) => {
        tmpColor.set(theme.giftPalette[item.paletteIdx % theme.giftPalette.length]);
        giftBoxRef.current!.setColorAt(i, tmpColor);
      });
      if (giftBoxRef.current.instanceColor) giftBoxRef.current.instanceColor.needsUpdate = true;
    }
  }, [theme, baubleData, crystalData, fairyData, giftData, tmpColor]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const targetP = isFormed ? 1 : 0;
    progressRef.current = THREE.MathUtils.damp(progressRef.current, targetP, 2.2, delta);
    const p = progressRef.current;
    const smoothP = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const swirlAngle = Math.sin(smoothP * Math.PI) * 1.35;
    const cosS = Math.cos(swirlAngle);
    const sinS = Math.sin(swirlAngle);

    const lerpRate = Math.min(delta * 3.0, 1);

    if (foliageMatRef.current) {
      foliageMatRef.current.uniforms.uTime.value = t;
      foliageMatRef.current.uniforms.uProgress.value = p;
      targetColors.inner.set(theme.foliageInner);
      targetColors.outer.set(theme.foliageOuter);
      targetColors.tip.set(theme.foliageTip);
      foliageMatRef.current.uniforms.uColorInner.value.lerp(targetColors.inner, lerpRate);
      foliageMatRef.current.uniforms.uColorOuter.value.lerp(targetColors.outer, lerpRate);
      foliageMatRef.current.uniforms.uColorTip.value.lerp(targetColors.tip, lerpRate);
    }

    if (ribbonMatRef.current) {
      ribbonMatRef.current.uniforms.uTime.value = t;
      ribbonMatRef.current.uniforms.uProgress.value = p;
      targetColors.ribA.set(theme.ribbonPrimary);
      targetColors.ribB.set(theme.ribbonSecondary);
      ribbonMatRef.current.uniforms.uPrimary.value.lerp(targetColors.ribA, lerpRate);
      ribbonMatRef.current.uniforms.uSecondary.value.lerp(targetColors.ribB, lerpRate);
    }

    if (orbitalMatRef.current) {
      orbitalMatRef.current.uniforms.uTime.value = t;
      orbitalMatRef.current.uniforms.uProgress.value = smoothP;
      targetColors.ribA.set(theme.ribbonPrimary);
      orbitalMatRef.current.uniforms.uColor.value.lerp(targetColors.ribA, lerpRate);
    }

    if (trunkRef.current) {
      trunkRef.current.scale.setScalar(Math.max(0.001, smoothP));
      trunkRef.current.visible = smoothP > 0.05;
    }

    if (baubleRef.current) {
      for (let i = 0; i < baubleData.length; i++) {
        const d = baubleData[i];
        const mx = THREE.MathUtils.lerp(d.chaosPos.x, d.treePos.x, smoothP);
        const my = THREE.MathUtils.lerp(d.chaosPos.y, d.treePos.y, smoothP) + Math.sin(t * 1.3 + d.phase) * (0.05 + (1 - smoothP) * 0.22);
        const mz = THREE.MathUtils.lerp(d.chaosPos.z, d.treePos.z, smoothP);
        dummy.position.set(mx * cosS - mz * sinS, my, mx * sinS + mz * cosS);
        dummy.rotation.set(t * 0.25 + d.phase, t * 0.35 + d.phase, 0);
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        baubleRef.current.setMatrixAt(i, dummy.matrix);
      }
      baubleRef.current.instanceMatrix.needsUpdate = true;
    }

    if (crystalRef.current) {
      for (let i = 0; i < crystalData.length; i++) {
        const d = crystalData[i];
        const mx = THREE.MathUtils.lerp(d.chaosPos.x, d.treePos.x, smoothP);
        const my = THREE.MathUtils.lerp(d.chaosPos.y, d.treePos.y, smoothP) + Math.cos(t * 1.5 + d.phase) * 0.06;
        const mz = THREE.MathUtils.lerp(d.chaosPos.z, d.treePos.z, smoothP);
        dummy.position.set(mx * cosS - mz * sinS, my, mx * sinS + mz * cosS);
        dummy.rotation.set(d.phase * 0.25 * (1 - smoothP), t * 1.1 + d.phase, 0);
        dummy.scale.set(d.scale * 0.72, d.scale * 1.65, d.scale * 0.72);
        dummy.updateMatrix();
        crystalRef.current.setMatrixAt(i, dummy.matrix);
      }
      crystalRef.current.instanceMatrix.needsUpdate = true;
    }

    if (miniStarRef.current) {
      for (let i = 0; i < miniStarData.length; i++) {
        const d = miniStarData[i];
        const mx = THREE.MathUtils.lerp(d.chaosPos.x, d.treePos.x, smoothP);
        const my = THREE.MathUtils.lerp(d.chaosPos.y, d.treePos.y, smoothP) + Math.sin(t * 1.8 + d.phase) * 0.07;
        const mz = THREE.MathUtils.lerp(d.chaosPos.z, d.treePos.z, smoothP);
        dummy.position.set(mx * cosS - mz * sinS, my, mx * sinS + mz * cosS);
        dummy.rotation.set(Math.sin(t + d.phase) * 0.15, d.rotY + t * 0.8, Math.cos(t + d.phase) * 0.12);
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        miniStarRef.current.setMatrixAt(i, dummy.matrix);
      }
      miniStarRef.current.instanceMatrix.needsUpdate = true;
    }

    if (candyRef.current) {
      for (let i = 0; i < candyData.length; i++) {
        const d = candyData[i];
        const mx = THREE.MathUtils.lerp(d.chaosPos.x, d.treePos.x, smoothP);
        const my = THREE.MathUtils.lerp(d.chaosPos.y, d.treePos.y, smoothP) + Math.sin(t * 1.4 + d.phase) * 0.05;
        const mz = THREE.MathUtils.lerp(d.chaosPos.z, d.treePos.z, smoothP);
        dummy.position.set(mx * cosS - mz * sinS, my, mx * sinS + mz * cosS);
        dummy.rotation.set(
          (1 - smoothP) * (t * 0.5 + d.phase),
          d.rotY + (1 - smoothP) * t * 0.6,
          d.tiltZ + Math.sin(t * 1.6 + d.phase) * 0.08
        );
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        candyRef.current.setMatrixAt(i, dummy.matrix);
      }
      candyRef.current.instanceMatrix.needsUpdate = true;
    }

    if (fairyRef.current) {
      for (let i = 0; i < fairyData.length; i++) {
        const d = fairyData[i];
        const mx = THREE.MathUtils.lerp(d.chaosPos.x, d.treePos.x, smoothP);
        const my = THREE.MathUtils.lerp(d.chaosPos.y, d.treePos.y, smoothP);
        const mz = THREE.MathUtils.lerp(d.chaosPos.z, d.treePos.z, smoothP);
        const pulse = 0.68 + 0.48 * (0.5 + 0.5 * Math.sin(t * d.speed + d.phase));
        dummy.position.set(mx * cosS - mz * sinS, my, mx * sinS + mz * cosS);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(d.baseScale * pulse);
        dummy.updateMatrix();
        fairyRef.current.setMatrixAt(i, dummy.matrix);
      }
      fairyRef.current.instanceMatrix.needsUpdate = true;
    }

    if (giftBoxRef.current && giftRibbonARef.current && giftRibbonBRef.current) {
      for (let i = 0; i < giftData.length; i++) {
        const d = giftData[i];
        const mx = THREE.MathUtils.lerp(d.chaosPos.x, d.treePos.x, smoothP);
        const swayY = d.hanging ? Math.sin(t * 1.5 + d.phase) * 0.07 : 0;
        const my = THREE.MathUtils.lerp(d.chaosPos.y, d.treePos.y, smoothP) + swayY + (1 - smoothP) * Math.sin(t + d.phase) * 0.45;
        const mz = THREE.MathUtils.lerp(d.chaosPos.z, d.treePos.z, smoothP);

        const rx = d.rotX * smoothP + (1 - smoothP) * (t * 0.35 + d.phase);
        const ry = d.rotY + (d.hanging ? Math.sin(t * 0.9 + d.phase) * 0.25 : 0) + (1 - smoothP) * t * 0.45;
        const rz = d.rotZ * smoothP + (1 - smoothP) * Math.sin(t * 0.5 + d.phase);

        dummy.position.set(mx * cosS - mz * sinS, my, mx * sinS + mz * cosS);
        dummy.rotation.set(rx, ry, rz);

        dummy.scale.copy(d.scale);
        dummy.updateMatrix();
        giftBoxRef.current.setMatrixAt(i, dummy.matrix);

        dummy.scale.set(d.scale.x * 1.04, d.scale.y * 1.04, d.scale.z * 0.18);
        dummy.updateMatrix();
        giftRibbonARef.current.setMatrixAt(i, dummy.matrix);

        dummy.scale.set(d.scale.x * 0.18, d.scale.y * 1.04, d.scale.z * 1.04);
        dummy.updateMatrix();
        giftRibbonBRef.current.setMatrixAt(i, dummy.matrix);
      }
      giftBoxRef.current.instanceMatrix.needsUpdate = true;
      giftRibbonARef.current.instanceMatrix.needsUpdate = true;
      giftRibbonBRef.current.instanceMatrix.needsUpdate = true;
    }

    if (starGroupRef.current) {
      starGroupRef.current.position.y = THREE.MathUtils.lerp(0.8, TREE_HEIGHT / 2 + 1.15, smoothP) + Math.sin(t * 1.7) * 0.12;
      starGroupRef.current.rotation.y = t * 0.6;
      const starScale = THREE.MathUtils.lerp(1.22, 1.02, smoothP) * (1 + 0.04 * Math.sin(t * 2.6));
      starGroupRef.current.scale.setScalar(starScale);
    }
    if (starHaloRef.current) {
      starHaloRef.current.rotation.z = -t * 0.5;
      starHaloRef.current.rotation.x = Math.sin(t * 0.6) * 0.25;
    }
    if (starInnerHaloRef.current) {
      starInnerHaloRef.current.rotation.z = t * 0.72;
      starInnerHaloRef.current.rotation.y = t * 0.42;
    }
    if (starMatRef.current) {
      targetColors.starCol.set(theme.starColor);
      targetColors.starEm.set(theme.starEmissive);
      starMatRef.current.color.lerp(targetColors.starCol, lerpRate);
      starMatRef.current.emissive.lerp(targetColors.starEm, lerpRate);
    }
    if (starLightRef.current) {
      targetColors.starEm.set(theme.starEmissive);
      starLightRef.current.color.lerp(targetColors.starEm, lerpRate);
    }
  });

  return (
    <group position={[0, TREE_GROUP_Y, 0]}>
      {/* 精致沉稳的暗棕色树干基座 */}
      <mesh ref={trunkRef} position={[0, -TREE_HEIGHT / 2 - 0.1, 0]}>
        <cylinderGeometry args={[1.05, 1.45, 2.8, 16]} />
        <meshStandardMaterial color="#3b2314" roughness={0.85} metalness={0.08} />
      </mesh>

      {/* 1. 42,000 颗多层松枝粒子 */}
      <points geometry={foliageGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={foliageMatRef}
          vertexShader={foliageVertexShader}
          fragmentShader={foliageFragmentShader}
          uniforms={foliageUniforms}
          transparent
          depthWrite
          blending={THREE.NormalBlending}
        />
      </points>

      {/* 2. 三螺旋流光丝带 */}
      <points geometry={ribbonGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={ribbonMatRef}
          vertexShader={ribbonVertexShader}
          fragmentShader={ribbonFragmentShader}
          uniforms={ribbonUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* 2.5 环绕树身的星尘星轨 */}
      <points geometry={orbitalGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={orbitalMatRef}
          vertexShader={orbitalVertexShader}
          fragmentShader={orbitalFragmentShader}
          uniforms={orbitalUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* 3. 高定烤漆与金属圣诞球 */}
      <instancedMesh ref={baubleRef} args={[undefined, undefined, baubleData.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshPhysicalMaterial
          metalness={0.62}
          roughness={0.18}
          clearcoat={1.0}
          clearcoatRoughness={0.08}
          envMapIntensity={1.5}
        />
      </instancedMesh>

      {/* 4. 水晶菱形宝石挂坠 */}
      <instancedMesh ref={crystalRef} args={[undefined, undefined, crystalData.length]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshPhysicalMaterial
          metalness={0.38}
          roughness={0.08}
          clearcoat={1.0}
          emissive={theme.accentHex}
          emissiveIntensity={0.44}
          envMapIntensity={1.65}
        />
      </instancedMesh>

      {/* 4.5 树身鎏金迷你五角星挂饰 */}
      <instancedMesh ref={miniStarRef} args={[starGeometry, undefined, miniStarData.length]} frustumCulled={false}>
        <meshStandardMaterial
          color={theme.starColor}
          emissive={theme.starEmissive}
          emissiveIntensity={0.95}
          metalness={0.82}
          roughness={0.18}
        />
      </instancedMesh>

      {/* 4.6 树身 3D 红白条纹拐杖糖 */}
      <instancedMesh ref={candyRef} args={[candyCaneGeometry, undefined, candyData.length]} frustumCulled={false}>
        <meshStandardMaterial
          map={candyCaneTexture}
          roughness={0.28}
          metalness={0.1}
          emissive="#4a0e0e"
          emissiveIntensity={0.22}
        />
      </instancedMesh>

      {/* 5. 640 颗暖光呼吸灯串 */}
      <instancedMesh ref={fairyRef} args={[undefined, undefined, fairyData.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* 6. 树底豪华礼盒堆 + 树身悬挂迷你小礼物盒（共 104 个） */}
      <instancedMesh ref={giftBoxRef} args={[undefined, undefined, giftData.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial metalness={0.25} roughness={0.34} envMapIntensity={1.25} />
      </instancedMesh>
      <instancedMesh ref={giftRibbonARef} args={[undefined, undefined, giftData.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={theme.giftRibbon} metalness={0.85} roughness={0.18} envMapIntensity={1.5} />
      </instancedMesh>
      <instancedMesh ref={giftRibbonBRef} args={[undefined, undefined, giftData.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={theme.giftRibbon} metalness={0.85} roughness={0.18} envMapIntensity={1.5} />
      </instancedMesh>

      {/* 7. 树顶璀璨双环星辰主星 */}
      <group ref={starGroupRef} position={[0, TREE_HEIGHT / 2 + 1.15, 0]}>
        <mesh geometry={starGeometry}>
          <meshStandardMaterial
            ref={starMatRef}
            color={theme.starColor}
            emissive={theme.starEmissive}
            emissiveIntensity={2.05}
            metalness={0.68}
            roughness={0.16}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={starHaloRef} scale={1.55}>
          <torusGeometry args={[1.22, 0.032, 12, 64]} />
          <meshBasicMaterial color={theme.starColor} transparent opacity={0.68} toneMapped={false} />
        </mesh>
        <mesh ref={starInnerHaloRef} scale={1.2} rotation={[Math.PI / 3, 0, 0]}>
          <torusGeometry args={[1.22, 0.022, 12, 64]} />
          <meshBasicMaterial color={theme.starEmissive} transparent opacity={0.5} toneMapped={false} />
        </mesh>
        <pointLight ref={starLightRef} color={theme.starEmissive} intensity={28} distance={26} decay={1.6} />
      </group>
    </group>
  );
}
