import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TreeTheme } from '../themes';
import { GROUND_Y } from './ChristmasTree';

interface AuroraSkyProps {
  theme: TreeTheme;
  isFormed: boolean;
  isMobile?: boolean;
}

const skyVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = normalize(worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const skyFragmentShader = /* glsl */ `
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uAuroraA;
  uniform float uTime;
  varying vec3 vWorldPos;

  void main() {
    float h = clamp(vWorldPos.y * 0.5 + 0.5, 0.0, 1.0);
    float horizonBand = pow(max(1.0 - abs(vWorldPos.y), 0.0001), 3.2);
    vec3 col = mix(uSkyHorizon, uSkyTop, smoothstep(0.32, 0.92, h));
    col += uAuroraA * horizonBand * 0.14 * (0.85 + 0.15 * sin(uTime * 0.35 + vWorldPos.x * 3.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const auroraVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 pos = position;
    float wave = sin(uv.x * 8.0 + uTime * 0.45) * 2.4 + cos(uv.x * 14.0 - uTime * 0.3) * 1.1;
    pos.z += wave;
    pos.y += sin(uv.x * 5.0 + uTime * 0.28) * 1.8;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const auroraFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float x = vUv.x * 7.0;
    float curtain1 = noise(vec2(x + uTime * 0.16, uTime * 0.08));
    float curtain2 = noise(vec2(x * 2.2 - uTime * 0.22, vUv.y * 1.5 + uTime * 0.05));
    float rays = pow(max(curtain1 * 0.65 + curtain2 * 0.35, 0.0001), 1.7);

    float verticalFade = smoothstep(0.0, 0.28, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 1.65);
    float edgeFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);

    vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.85, vUv.y + curtain2 * 0.25));
    float alpha = rays * verticalFade * edgeFade * 0.72;
    gl_FragColor = vec4(col * 1.65, alpha);
  }
`;

const starVertexShader = /* glsl */ `
  uniform float uTime;
  attribute float aSize;
  attribute float aPhase;
  varying float vTwinkle;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vTwinkle = 0.55 + 0.45 * sin(uTime * (1.2 + aPhase * 2.5) + aPhase * 30.0);
    gl_PointSize = aSize * vTwinkle * (220.0 / max(-mvPos.z, 1.0));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const starFragmentShader = /* glsl */ `
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.45;
    vec3 color = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.96, 0.88), vTwinkle);
    gl_FragColor = vec4(color * (core + halo) * 1.35, (core + halo) * vTwinkle);
  }
`;

const floorVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const floorFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uFormed;
  uniform vec3 uFloorGlow;
  uniform vec3 uAccent;
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    if (dist > 1.0) discard;

    float baseGlow = exp(-dist * dist * 3.8);
    float d1 = (dist - 0.36) * 28.0;
    float d2 = (dist - 0.56) * 20.0;
    float ring1 = exp(-d1 * d1) * 0.45;
    float ring2 = exp(-d2 * d2) * 0.25;
    float shimmer = 0.88 + 0.12 * sin(dist * 24.0 - uTime * 1.8);

    vec3 col = uFloorGlow * baseGlow * 0.85 + uAccent * (ring1 + ring2) * shimmer;
    float alpha = (baseGlow * 0.62 + (ring1 + ring2) * 0.55) * smoothstep(1.0, 0.45, dist) * mix(0.28, 1.0, uFormed);
    gl_FragColor = vec4(col, alpha);
  }
`;

const snowVertexShader = /* glsl */ `
  uniform float uTime;
  attribute float aSpeed;
  attribute float aDrift;
  attribute float aSize;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float spanY = 58.0;
    pos.y = mod(pos.y - uTime * aSpeed + 26.0, spanY) - 18.0;
    pos.x += sin(uTime * 0.55 + aDrift) * 1.8;
    pos.z += cos(uTime * 0.48 + aDrift * 1.3) * 1.8;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(aSize * (160.0 / max(-mvPos.z, 1.0)), 1.5, 14.0);
    vAlpha = smoothstep(-18.0, -10.0, pos.y) * smoothstep(40.0, 30.0, pos.y);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const snowFragmentShader = /* glsl */ `
  uniform vec3 uSnowTint;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float soft = pow(max(1.0 - d * 2.0, 0.0001), 1.8);
    gl_FragColor = vec4(uSnowTint, soft * vAlpha * 0.72);
  }
`;

export function AuroraSky({ theme, isFormed, isMobile = false }: AuroraSkyProps) {
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);
  const auroraMat1Ref = useRef<THREE.ShaderMaterial>(null);
  const auroraMat2Ref = useRef<THREE.ShaderMaterial>(null);
  const starMatRef = useRef<THREE.ShaderMaterial>(null);
  const floorMatRef = useRef<THREE.ShaderMaterial>(null);
  const snowMatRef = useRef<THREE.ShaderMaterial>(null);

  const targetColors = useMemo(
    () => ({
      skyTop: new THREE.Color(),
      skyHorizon: new THREE.Color(),
      auroraA: new THREE.Color(),
      auroraB: new THREE.Color(),
      floorGlow: new THREE.Color(),
      accent: new THREE.Color(),
      snowTint: new THREE.Color(),
    }),
    []
  );

  const skyUniforms = useMemo(
    () => ({
      uSkyTop: { value: new THREE.Color(theme.skyTop) },
      uSkyHorizon: { value: new THREE.Color(theme.skyHorizon) },
      uAuroraA: { value: new THREE.Color(theme.auroraA) },
      uTime: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const auroraUniforms1 = useMemo(
    () => ({
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(theme.auroraA) },
      uColorB: { value: new THREE.Color(theme.auroraB) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const auroraUniforms2 = useMemo(
    () => ({
      uTime: { value: 12 },
      uColorA: { value: new THREE.Color(theme.auroraB) },
      uColorB: { value: new THREE.Color(theme.auroraA) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const floorUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFormed: { value: 1 },
      uFloorGlow: { value: new THREE.Color(theme.floorGlow) },
      uAccent: { value: new THREE.Color(theme.accentHex) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const starUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

  const snowUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSnowTint: { value: new THREE.Color(theme.snowTint) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const starGeometry = useMemo(() => {
    const count = isMobile ? 1600 : 3200;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r = 72 + Math.random() * 68;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) - 12;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      sizes[i] = 0.7 + Math.pow(Math.random(), 2.2) * 3.4;
      phases[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    return geo;
  }, [isMobile]);

  const snowGeometry = useMemo(() => {
    const count = isMobile ? 1100 : 2000;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const drifts = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const spread = 66;
      positions[i * 3] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = Math.random() * 58 - 18;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
      speeds[i] = 1.1 + Math.random() * 2.3;
      drifts[i] = Math.random() * Math.PI * 2;
      sizes[i] = 0.9 + Math.random() * 2.2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aDrift', new THREE.BufferAttribute(drifts, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return geo;
  }, [isMobile]);

  const auroraGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(115, 28, 72, 16);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const angle = (x / 115) * Math.PI * 0.95;
      const radius = 58;
      pos.setX(i, Math.sin(angle) * radius);
      pos.setZ(i, -Math.cos(angle) * radius + 14);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const lerpRate = Math.min(delta * 2.8, 1);

    targetColors.skyTop.set(theme.skyTop);
    targetColors.skyHorizon.set(theme.skyHorizon);
    targetColors.auroraA.set(theme.auroraA);
    targetColors.auroraB.set(theme.auroraB);
    targetColors.floorGlow.set(theme.floorGlow);
    targetColors.accent.set(theme.accentHex);
    targetColors.snowTint.set(theme.snowTint);

    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uTime.value = t;
      skyMatRef.current.uniforms.uSkyTop.value.lerp(targetColors.skyTop, lerpRate);
      skyMatRef.current.uniforms.uSkyHorizon.value.lerp(targetColors.skyHorizon, lerpRate);
      skyMatRef.current.uniforms.uAuroraA.value.lerp(targetColors.auroraA, lerpRate);
    }
    if (auroraMat1Ref.current) {
      auroraMat1Ref.current.uniforms.uTime.value = t;
      auroraMat1Ref.current.uniforms.uColorA.value.lerp(targetColors.auroraA, lerpRate);
      auroraMat1Ref.current.uniforms.uColorB.value.lerp(targetColors.auroraB, lerpRate);
    }
    if (auroraMat2Ref.current) {
      auroraMat2Ref.current.uniforms.uTime.value = t * 0.8 + 7.5;
      auroraMat2Ref.current.uniforms.uColorA.value.lerp(targetColors.auroraB, lerpRate);
      auroraMat2Ref.current.uniforms.uColorB.value.lerp(targetColors.auroraA, lerpRate);
    }
    if (starMatRef.current) {
      starMatRef.current.uniforms.uTime.value = t;
    }
    if (floorMatRef.current) {
      floorMatRef.current.uniforms.uTime.value = t;
      floorMatRef.current.uniforms.uFormed.value = THREE.MathUtils.damp(
        floorMatRef.current.uniforms.uFormed.value,
        isFormed ? 1 : 0,
        2.2,
        delta
      );
      floorMatRef.current.uniforms.uFloorGlow.value.lerp(targetColors.floorGlow, lerpRate);
      floorMatRef.current.uniforms.uAccent.value.lerp(targetColors.accent, lerpRate);
    }
    if (snowMatRef.current) {
      snowMatRef.current.uniforms.uTime.value = t;
      snowMatRef.current.uniforms.uSnowTint.value.lerp(targetColors.snowTint, lerpRate);
    }
  });

  return (
    <group>
      {/* 渐变夜空穹顶 */}
      <mesh scale={165}>
        <sphereGeometry args={[1, 32, 24]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={skyVertexShader}
          fragmentShader={skyFragmentShader}
          uniforms={skyUniforms}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* 双层动态极光幕帘 */}
      <mesh geometry={auroraGeometry} position={[0, 17, -8]}>
        <shaderMaterial
          ref={auroraMat1Ref}
          vertexShader={auroraVertexShader}
          fragmentShader={auroraFragmentShader}
          uniforms={auroraUniforms1}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      <mesh geometry={auroraGeometry} position={[4, 21, -18]} rotation={[0.08, 0.25, 0]}>
        <shaderMaterial
          ref={auroraMat2Ref}
          vertexShader={auroraVertexShader}
          fragmentShader={auroraFragmentShader}
          uniforms={auroraUniforms2}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* 闪烁远景星海 */}
      <points geometry={starGeometry}>
        <shaderMaterial
          ref={starMatRef}
          vertexShader={starVertexShader}
          fragmentShader={starFragmentShader}
          uniforms={starUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* 树底冰霜星光圆盘（贴合雪地广场中央） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y + 0.04, 0]}>
        <planeGeometry args={[42, 42]} />
        <shaderMaterial
          ref={floorMatRef}
          vertexShader={floorVertexShader}
          fragmentShader={floorFragmentShader}
          uniforms={floorUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* 不时划过夜空的浪漫流星 */}
      <ShootingStars accentHex={theme.accentHex} />

      {/* 漫天飘雪 */}
      <points geometry={snowGeometry}>
        <shaderMaterial
          ref={snowMatRef}
          vertexShader={snowVertexShader}
          fragmentShader={snowFragmentShader}
          uniforms={snowUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

/**
 * 划过极光高空的浪漫流星雨（3 颗交错周期的长尾流星）
 */
function ShootingStars({ accentHex }: { accentHex: string }) {
  const groupRef = useRef<THREE.Group>(null);

  const meteors = useMemo(
    () => [
      { start: [-36, 30, -34], dir: [1.15, -0.42, 0.25], period: 7.5, offset: 0.8, speed: 32 },
      { start: [38, 34, -38], dir: [-1.1, -0.38, 0.2], period: 9.2, offset: 3.9, speed: 35 },
      { start: [-22, 36, -42], dir: [1.25, -0.35, 0.15], period: 11.4, offset: 7.2, speed: 30 },
    ],
    []
  );

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const m = meteors[idx];
      const localT = (t + m.offset) % m.period;
      const activeDur = 1.65;
      if (localT < activeDur) {
        child.visible = true;
        const dist = localT * m.speed;
        child.position.set(
          m.start[0] + m.dir[0] * dist,
          m.start[1] + m.dir[1] * dist,
          m.start[2] + m.dir[2] * dist
        );
        const fade = Math.sin((localT / activeDur) * Math.PI);
        child.scale.set(fade * 1.15, fade * 1.15, fade * 1.15);
      } else {
        child.visible = false;
      }
    });
  });

  return (
    <group ref={groupRef}>
      {meteors.map((m, idx) => {
        const angleZ = Math.atan2(m.dir[1], m.dir[0]);
        return (
          <group key={idx} rotation={[0, 0, angleZ]}>
            <mesh>
              <sphereGeometry args={[0.24, 8, 8]} />
              <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </mesh>
            <mesh position={[-3.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <coneGeometry args={[0.16, 6.4, 8]} />
              <meshBasicMaterial
                color={accentHex}
                transparent
                opacity={0.72}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
