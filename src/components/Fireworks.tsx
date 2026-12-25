import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TreeTheme } from '../themes';

interface FireworksProps {
  triggerCount: number;
  theme: TreeTheme;
}

interface Burst {
  origin: THREE.Vector3;
  age: number;
  duration: number;
  velocities: Float32Array;
  color: THREE.Color;
  secondary: THREE.Color;
}

const MAX_BURSTS = 6;
const PARTICLES_PER_BURST = 150;
const TOTAL_PARTICLES = MAX_BURSTS * PARTICLES_PER_BURST;

const fireworkVertexShader = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aSize;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (220.0 / max(-mvPos.z, 1.0)), 0.0, 26.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const fireworkFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = exp(-d * d * 22.0);
    float glow = smoothstep(0.5, 0.0, d) * 0.6;
    gl_FragColor = vec4(vColor * 2.2, (core + glow) * vAlpha);
  }
`;

export function Fireworks({ triggerCount, theme }: FireworksProps) {
  const burstsRef = useRef<Burst[]>([]);
  const geoRef = useRef<THREE.BufferGeometry>(null);

  const buffers = useMemo(() => {
    const positions = new Float32Array(TOTAL_PARTICLES * 3);
    const colors = new Float32Array(TOTAL_PARTICLES * 3);
    const alphas = new Float32Array(TOTAL_PARTICLES);
    const sizes = new Float32Array(TOTAL_PARTICLES);
    return { positions, colors, alphas, sizes };
  }, []);

  const spawnBurst = (delay = 0) => {
    const palette = theme.fireworkPalette;
    const c1 = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
    const c2 = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);

    // 在圣诞树左右两侧的高空极光夜空中绽放，确保不被树身遮挡
    const side = Math.random() < 0.5 ? -1 : 1;
    const origin = new THREE.Vector3(
      side * (10.5 + Math.random() * 9.5),
      6.0 + Math.random() * 8.5,
      -9.0 + Math.random() * 10.0
    );

    const velocities = new Float32Array(PARTICLES_PER_BURST * 3);
    const isRing = Math.random() < 0.3;

    for (let i = 0; i < PARTICLES_PER_BURST; i++) {
      let vx = 0;
      let vy = 0;
      let vz = 0;

      if (isRing) {
        const theta = (i / PARTICLES_PER_BURST) * Math.PI * 2;
        const speed = 7.5 + (Math.random() - 0.5) * 1.4;
        vx = Math.cos(theta) * speed;
        vy = (Math.random() - 0.5) * 2.0;
        vz = Math.sin(theta) * speed;
      } else {
        const u = Math.random();
        const v = Math.random();
        const theta = 2 * Math.PI * u;
        const phi = Math.acos(2 * v - 1);
        const speed = 4.2 + Math.random() * 6.8;
        vx = Math.sin(phi) * Math.cos(theta) * speed;
        vy = Math.cos(phi) * speed;
        vz = Math.sin(phi) * Math.sin(theta) * speed;
      }

      velocities[i * 3] = vx;
      velocities[i * 3 + 1] = vy;
      velocities[i * 3 + 2] = vz;
    }

    burstsRef.current.push({
      origin,
      age: -delay,
      duration: 2.3 + Math.random() * 0.6,
      velocities,
      color: c1,
      secondary: c2,
    });

    if (burstsRef.current.length > MAX_BURSTS) {
      burstsRef.current.shift();
    }
  };

  useEffect(() => {
    if (triggerCount === 0) return;
    spawnBurst(0);
    spawnBurst(0.24);
    spawnBurst(0.48);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerCount]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const active: Burst[] = [];

    for (const b of burstsRef.current) {
      b.age += dt;
      if (b.age < b.duration) {
        active.push(b);
      }
    }
    burstsRef.current = active;

    const { positions, colors, alphas, sizes } = buffers;
    alphas.fill(0);

    for (let bIdx = 0; bIdx < active.length; bIdx++) {
      const b = active[bIdx];
      if (b.age < 0) continue;

      const t = b.age;
      const life = t / b.duration;
      // 空气阻力下的位置积分 + 轻柔重力垂坠
      const dragFactor = (1 - Math.exp(-1.55 * t)) / 1.55;
      const gravityDrop = 0.5 * 3.1 * t * t;
      const fade = Math.pow(Math.max(0, 1 - life), 1.65);

      for (let i = 0; i < PARTICLES_PER_BURST; i++) {
        const idx = bIdx * PARTICLES_PER_BURST + i;
        const vx = b.velocities[i * 3];
        const vy = b.velocities[i * 3 + 1];
        const vz = b.velocities[i * 3 + 2];

        positions[idx * 3] = b.origin.x + vx * dragFactor;
        positions[idx * 3 + 1] = b.origin.y + vy * dragFactor - gravityDrop;
        positions[idx * 3 + 2] = b.origin.z + vz * dragFactor;

        const mixAmt = i % 3 === 0 ? 0.8 : life * 0.6;
        colors[idx * 3] = THREE.MathUtils.lerp(b.color.r, b.secondary.r, mixAmt);
        colors[idx * 3 + 1] = THREE.MathUtils.lerp(b.color.g, b.secondary.g, mixAmt);
        colors[idx * 3 + 2] = THREE.MathUtils.lerp(b.color.b, b.secondary.b, mixAmt);

        const flicker = 0.72 + 0.28 * Math.sin(t * 24 + i * 3.1);
        alphas[idx] = fade * flicker;
        sizes[idx] = (1.6 + (i % 5) * 0.35) * (0.65 + 0.35 * fade);
      }
    }

    if (geoRef.current) {
      geoRef.current.attributes.position.needsUpdate = true;
      geoRef.current.attributes.aColor.needsUpdate = true;
      geoRef.current.attributes.aAlpha.needsUpdate = true;
      geoRef.current.attributes.aSize.needsUpdate = true;
    }
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry ref={geoRef}>
        <bufferAttribute attach="attributes-position" args={[buffers.positions, 3]} />
        <bufferAttribute attach="attributes-aColor" args={[buffers.colors, 3]} />
        <bufferAttribute attach="attributes-aAlpha" args={[buffers.alphas, 1]} />
        <bufferAttribute attach="attributes-aSize" args={[buffers.sizes, 1]} />
      </bufferGeometry>
      <shaderMaterial
        vertexShader={fireworkVertexShader}
        fragmentShader={fireworkFragmentShader}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
}
