import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TreeTheme } from '../themes';
import { GROUND_Y } from './ChristmasTree';
import { createSnowBumpTexture, createSoftGlowTexture } from '../utils/proceduralTextures';
import {
  AlpineCottages,
  FestiveSnowmen,
  RealisticPineForest,
  VictorianStreetLamps,
} from './wonderland/EnvProps';
import { OrnateSantaSleigh, VictorianSteamTrain } from './wonderland/MovingWonders';

interface WinterWonderlandProps {
  theme: TreeTheme;
  isFormed: boolean;
}

/**
 * 统一的圆形雪谷高度函数：
 * 中央 r < 15.5 平整作为圣诞广场与小火车铁轨；
 * 中环起伏形成柔和冬日雪丘；最外缘优雅收缓并无缝隐入夜空雾气（绝无方形断崖）
 */
function getSnowHillOffset(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const flatMask = THREE.MathUtils.smoothstep(r, 15.2, 26.5);
  const edgeFade = 1 - THREE.MathUtils.smoothstep(r, 64.0, 92.0);
  const wave1 = Math.sin(x * 0.082 + 0.5) * Math.cos(z * 0.082 - 0.3) * 2.2;
  const wave2 = Math.sin((x + z) * 0.052) * 1.35;
  const ridge = THREE.MathUtils.smoothstep(r, 24.0, 56.0) * 3.4;
  return flatMask * edgeFade * (wave1 + wave2 + ridge);
}

/**
 * 极坐标圆形雪谷地形（彻底消除 PlaneGeometry 俯视露出的方形直角边！）
 */
function CircularSnowValley({ theme }: { theme: TreeTheme }) {
  const bumpTex = useMemo(() => createSnowBumpTexture(), []);
  const sparkleTex = useMemo(
    () => createSoftGlowTexture('rgba(255, 255, 255, 0.95)', 'rgba(220, 240, 255, 0)'),
    []
  );

  useEffect(() => {
    return () => {
      bumpTex.dispose();
      sparkleTex.dispose();
    };
  }, [bumpTex, sparkleTex]);

  const { geometry, colorAttr } = useMemo(() => {
    const rings = 48;
    const segments = 96;
    const maxRadius = 92;

    const vertCount = 1 + rings * segments;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const colors = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    // 中心顶点
    positions[0] = 0;
    positions[1] = 0;
    positions[2] = 0;
    uvs[0] = 0.5;
    uvs[1] = 0.5;

    for (let rIdx = 1; rIdx <= rings; rIdx++) {
      const frac = rIdx / rings;
      const radius = Math.pow(frac, 1.15) * maxRadius;
      for (let sIdx = 0; sIdx < segments; sIdx++) {
        const theta = (sIdx / segments) * Math.PI * 2;
        const x = Math.cos(theta) * radius;
        const z = Math.sin(theta) * radius;
        const y = getSnowHillOffset(x, z);

        const v = 1 + (rIdx - 1) * segments + sIdx;
        positions[v * 3] = x;
        positions[v * 3 + 1] = y;
        positions[v * 3 + 2] = z;

        uvs[v * 2] = 0.5 + x / (maxRadius * 2);
        uvs[v * 2 + 1] = 0.5 + z / (maxRadius * 2);
      }
    }

    // 中心扇面
    for (let sIdx = 0; sIdx < segments; sIdx++) {
      const next = (sIdx + 1) % segments;
      indices.push(0, 1 + next, 1 + sIdx);
    }

    // 外围环带
    for (let rIdx = 1; rIdx < rings; rIdx++) {
      const innerStart = 1 + (rIdx - 1) * segments;
      const outerStart = 1 + rIdx * segments;
      for (let sIdx = 0; sIdx < segments; sIdx++) {
        const next = (sIdx + 1) % segments;
        const a = innerStart + sIdx;
        const b = innerStart + next;
        const c = outerStart + sIdx;
        const d = outerStart + next;
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const attr = new THREE.BufferAttribute(colors, 3);
    geo.setAttribute('color', attr);
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return { geometry: geo, colorAttr: attr };
  }, []);

  useEffect(() => {
    const pos = geometry.attributes.position;
    const cCenter = new THREE.Color(theme.floorGlow).lerp(new THREE.Color('#dceeff'), 0.58);
    const cMid = new THREE.Color(theme.skyHorizon).lerp(new THREE.Color('#86a9d4'), 0.42);
    const cEdge = new THREE.Color(theme.skyTop);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      if (r < 25) {
        tmp.copy(cCenter).lerp(cMid, r / 25);
      } else {
        tmp.copy(cMid).lerp(cEdge, Math.min(1, (r - 25) / 52));
      }
      colorAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colorAttr.needsUpdate = true;
  }, [theme, geometry, colorAttr]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // 柔和圆形雪地微闪雪晶
  const sparkleGeo = useMemo(() => {
    const count = 1100;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 10 + Math.sqrt(Math.random()) * 42;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      positions[i * 3] = x;
      positions[i * 3 + 1] = getSnowHillOffset(x, z) + 0.14;
      positions[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      sparkleGeo.dispose();
    };
  }, [sparkleGeo]);

  return (
    <group>
      <mesh geometry={geometry} position={[0, -0.06, 0]}>
        <meshStandardMaterial
          vertexColors
          bumpMap={bumpTex}
          bumpScale={0.22}
          roughness={0.82}
          metalness={0.06}
        />
      </mesh>
      <points geometry={sparkleGeo}>
        <pointsMaterial
          map={sparkleTex}
          color="#edf6ff"
          size={0.45}
          transparent
          opacity={0.55}
          alphaTest={0.02}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}

/**
 * 汇总精品级冬夜圣诞奇境
 */
export function WinterWonderland({ theme, isFormed }: WinterWonderlandProps) {
  const groundWorldRef = useRef<THREE.Group>(null);
  const visibilityRef = useRef(isFormed ? 1 : 0);

  useFrame((_, delta) => {
    visibilityRef.current = THREE.MathUtils.damp(visibilityRef.current, isFormed ? 1 : 0, 2.4, delta);
    const v = visibilityRef.current;
    if (groundWorldRef.current) {
      groundWorldRef.current.position.y = GROUND_Y - (1 - v) * 14.0;
      groundWorldRef.current.scale.setScalar(0.65 + 0.35 * v);
      groundWorldRef.current.visible = v > 0.04;
    }
  });

  return (
    <group>
      {/* 空中飞翔的古典雕花圣诞雪橇 + 4 只奔跑鹿角驯鹿 + 柔和星芒尾迹 */}
      <OrnateSantaSleigh theme={theme} />

      {/* 无边界圆形冬夜雪谷奇境 */}
      <group ref={groundWorldRef} position={[0, GROUND_Y, 0]}>
        <CircularSnowValley theme={theme} />
        <RealisticPineForest getHillY={getSnowHillOffset} />
        <AlpineCottages getHillY={getSnowHillOffset} />
        <VictorianStreetLamps getHillY={getSnowHillOffset} />
        <FestiveSnowmen getHillY={getSnowHillOffset} />
        <VictorianSteamTrain />
      </group>
    </group>
  );
}
