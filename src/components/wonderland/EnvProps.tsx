import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createLogCabinTexture,
  createSoftGlowTexture,
  createStoneBrickTexture,
  createWarmWindowTexture,
} from '../../utils/proceduralTextures';

export interface HillHeightFn {
  (x: number, z: number): number;
}

export const COTTAGE_LAYOUT = [
  { x: -23.5, z: -7.5, rotY: 0.72, scale: 1.08 },
  { x: 24.0, z: -6.5, rotY: -0.68, scale: 1.1 },
  { x: -17.5, z: -22.5, rotY: 0.35, scale: 0.98 },
  { x: 18.5, z: -21.5, rotY: -0.38, scale: 1.0 },
];

/**
 * 构建写实多层自然下垂松枝云杉几何体（含逐顶点自然树影绿 -> 枝梢霜雪渐变）
 * 彻底抛弃廉价的「3 个光锥叠罗汉」
 */
function buildDetailedSpruceFoliageGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const cShadow = new THREE.Color('#0c2824');
  const cMid = new THREE.Color('#194a3f');
  const cFrost = new THREE.Color('#dceeff');
  const tmpColor = new THREE.Color();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color
  ) => {
    vA.set(a[0], a[1], a[2]);
    vB.set(b[0], b[1], b[2]);
    vC.set(c[0], c[1], c[2]);
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    n.crossVectors(e1, e2).normalize();

    positions.push(...a, ...b, ...c);
    normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  // 7 层放射状自然下垂分叉松枝簇，越往上越收束
  const layers = 7;
  for (let layer = 0; layer < layers; layer++) {
    const t = layer / (layers - 1);
    const baseY = 1.05 + t * 4.55;
    const radius = THREE.MathUtils.lerp(2.05, 0.36, Math.pow(t, 0.92));
    const branches = Math.max(5, Math.round(THREE.MathUtils.lerp(11, 5, t)));
    const phaseOffset = layer * 1.17;
    const droop = THREE.MathUtils.lerp(0.62, 0.14, t);
    const branchHeight = THREE.MathUtils.lerp(0.75, 0.36, t);

    for (let b = 0; b < branches; b++) {
      // 确定性微扰让每根枝桠自然错落，绝不呆板对称
      const seed = Math.sin(layer * 37.3 + b * 19.7) * 0.5 + 0.5;
      const angle = (b / branches) * Math.PI * 2 + phaseOffset + (seed - 0.5) * 0.22;
      const rLen = radius * (0.86 + seed * 0.28);
      const halfSpan = (Math.PI / branches) * 1.18;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const cosL = Math.cos(angle - halfSpan);
      const sinL = Math.sin(angle - halfSpan);
      const cosR = Math.cos(angle + halfSpan);
      const sinR = Math.sin(angle + halfSpan);

      // 树枝主脊顶点（顶脊覆雪、梢尖下垂、左右两翼略收、底部阴影面）
      const apex: [number, number, number] = [0, baseY + branchHeight, 0];
      const tip: [number, number, number] = [cosA * rLen, baseY - droop, sinA * rLen];
      const left: [number, number, number] = [cosL * rLen * 0.62, baseY - droop * 0.42, sinL * rLen * 0.62];
      const right: [number, number, number] = [cosR * rLen * 0.62, baseY - droop * 0.42, sinR * rLen * 0.62];
      const under: [number, number, number] = [cosA * rLen * 0.22, baseY - droop * 0.68, sinA * rLen * 0.22];

      // 顶面自然积雪程度随高度和外梢柔和渐变
      const snowMix = 0.22 + t * 0.46 + seed * 0.16;
      const cApex = tmpColor.copy(cMid).lerp(cFrost, Math.min(0.82, snowMix + 0.15)).clone();
      const cTip = tmpColor.copy(cMid).lerp(cFrost, Math.min(0.92, snowMix + 0.25)).clone();
      const cWing = tmpColor.copy(cShadow).lerp(cMid, 0.72).lerp(cFrost, snowMix * 0.35).clone();
      const cUnder = cShadow.clone();

      // 左上覆雪枝面 & 右上覆雪枝面
      pushTri(apex, left, tip, cApex, cWing, cTip);
      pushTri(apex, tip, right, cApex, cTip, cWing);
      // 枝底深邃背阴面（增强立体体量感）
      pushTri(under, tip, left, cUnder, cWing, cUnder);
      pushTri(under, right, tip, cUnder, cUnder, cWing);
    }
  }

  // 顶部自然雪梢嫩尖
  const topY = 6.25;
  const topBase = 5.45;
  const topR = 0.28;
  const cTopSnow = cFrost.clone();
  for (let i = 0; i < 6; i++) {
    const a1 = (i / 6) * Math.PI * 2;
    const a2 = ((i + 1) / 6) * Math.PI * 2;
    pushTri(
      [0, topY, 0],
      [Math.cos(a2) * topR, topBase, Math.sin(a2) * topR],
      [Math.cos(a1) * topR, topBase, Math.sin(a1) * topR],
      cTopSnow,
      cMid,
      cMid
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/**
 * 1. 写实外围覆雪冷杉林（38 棵多层自然分叉松枝树 + 前排微光小灯点缀）
 */
export function RealisticPineForest({ getHillY }: { getHillY: HillHeightFn }) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const fairyDotsRef = useRef<THREE.InstancedMesh>(null);

  const foliageGeo = useMemo(() => buildDetailedSpruceFoliageGeometry(), []);

  useEffect(() => {
    return () => {
      foliageGeo.dispose();
    };
  }, [foliageGeo]);

  const trees = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; scale: number; rotY: number; lit: boolean }> = [];
    const total = 48;
    for (let i = 0; i < total; i++) {
      const seed = Math.sin(i * 91.7) * 0.5 + 0.5;
      const angle = (i / total) * Math.PI * 2 + (seed - 0.5) * 0.14;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      // 保留正前方宽敞观景视线通道
      if (sinA > 0.65 && Math.abs(cosA) < 0.64) continue;

      const radius = 21.5 + (i % 3) * 8.4 + seed * 6.5;
      const x = cosA * radius;
      const z = sinA * radius;

      // 严格避让 4 座小木屋
      const nearCottage = COTTAGE_LAYOUT.some((c) => Math.hypot(x - c.x, z - c.z) < 7.0);
      if (nearCottage) continue;

      const y = getHillY(x, z) - 0.12;
      const scale = 0.85 + seed * 0.85;
      list.push({ x, y, z, scale, rotY: seed * Math.PI * 2, lit: radius < 29 });
    }
    return list;
  }, [getHillY]);

  // 给靠近广场的前排冷杉缠上点点温柔暖光灯珠
  const fairyDots = useMemo(() => {
    const dots: Array<[number, number, number]> = [];
    trees.forEach((tr) => {
      if (!tr.lit) return;
      for (let k = 0; k < 8; k++) {
        const h = 1.4 + (k / 8) * 3.8;
        const r = THREE.MathUtils.lerp(1.55, 0.45, k / 8) * tr.scale;
        const a = tr.rotY + k * 1.45;
        dots.push([tr.x + Math.cos(a) * r, tr.y + h * tr.scale, tr.z + Math.sin(a) * r]);
      }
    });
    return dots;
  }, [trees]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    trees.forEach((tr, i) => {
      dummy.position.set(tr.x, tr.y + 0.95 * tr.scale, tr.z);
      dummy.rotation.set(0, tr.rotY, 0);
      dummy.scale.set(0.32 * tr.scale, 1.9 * tr.scale, 0.32 * tr.scale);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, tr.rotY, 0);
      dummy.scale.setScalar(tr.scale);
      dummy.updateMatrix();
      foliageRef.current?.setMatrixAt(i, dummy.matrix);
    });

    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (foliageRef.current) foliageRef.current.instanceMatrix.needsUpdate = true;

    fairyDots.forEach((pos, idx) => {
      dummy.position.set(pos[0], pos[1], pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.08);
      dummy.updateMatrix();
      fairyDotsRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    if (fairyDotsRef.current) fairyDotsRef.current.instanceMatrix.needsUpdate = true;
  }, [trees, fairyDots]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.45, 0.85, 1, 8]} />
        <meshStandardMaterial color="#3c2516" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={foliageRef} args={[foliageGeo, undefined, trees.length]}>
        <meshStandardMaterial vertexColors roughness={0.78} metalness={0.04} flatShading />
      </instancedMesh>
      {fairyDots.length > 0 && (
        <instancedMesh ref={fairyDotsRef} args={[undefined, undefined, fairyDots.length]}>
          <sphereGeometry args={[1, 6, 6]} />
          <meshBasicMaterial color="#ffe29a" toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
}

/**
 * 2. 阿尔卑斯童话圣诞小木屋（原木墙 + 石砌台基 + 真正双坡出檐雪顶 + 冰柱 + 屋檐彩灯 + 前廊花环木门 + 羽化炊烟）
 */
export function AlpineCottages({ getHillY }: { getHillY: HillHeightFn }) {
  const textures = useMemo(() => {
    const log = createLogCabinTexture();
    log.repeat.set(1.5, 1);
    const stone = createStoneBrickTexture();
    stone.repeat.set(1.4, 2);
    const win = createWarmWindowTexture();
    const smoke = createSoftGlowTexture('rgba(235, 245, 255, 0.55)', 'rgba(220, 235, 255, 0)');
    return { log, stone, win, smoke };
  }, []);

  // 山墙三角形立体几何体
  const gableGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-2.1, 0);
    shape.lineTo(2.1, 0);
    shape.lineTo(0, 1.85);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.3, bevelEnabled: false });
    geo.translate(0, 0, -1.65);
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      textures.log.dispose();
      textures.stone.dispose();
      textures.win.dispose();
      textures.smoke.dispose();
      gableGeo.dispose();
    };
  }, [textures, gableGeo]);

  return (
    <group>
      {COTTAGE_LAYOUT.map((c, idx) => (
        <SingleAlpineCottage
          key={idx}
          position={[c.x, getHillY(c.x, c.z) - 0.14, c.z]}
          rotationY={c.rotY}
          scale={c.scale}
          textures={textures}
          gableGeo={gableGeo}
          seed={idx * 2.1}
        />
      ))}
    </group>
  );
}

function SingleAlpineCottage({
  position,
  rotationY,
  scale,
  textures,
  gableGeo,
  seed,
}: {
  position: [number, number, number];
  rotationY: number;
  scale: number;
  textures: {
    log: THREE.CanvasTexture;
    stone: THREE.CanvasTexture;
    win: THREE.CanvasTexture;
    smoke: THREE.CanvasTexture;
  };
  gableGeo: THREE.BufferGeometry;
  seed: number;
}) {
  const smokeGroupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime + seed;
    if (!smokeGroupRef.current) return;
    smokeGroupRef.current.children.forEach((child, idx) => {
      const cycle = (t * 0.32 + idx * 0.2) % 1;
      child.position.set(
        Math.sin(t * 0.9 + idx) * 0.45 * cycle,
        cycle * 3.6,
        Math.cos(t * 0.7 + idx) * 0.3 * cycle
      );
      const s = 0.55 + cycle * 1.45;
      child.scale.set(s, s, 1);
      const mat = (child as THREE.Sprite).material;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.36;
    });
  });

  const eaveLights = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    for (let i = -4; i <= 4; i++) {
      pts.push([i * 0.56, 2.38, 2.02]);
    }
    return pts;
  }, []);

  const icicles = useMemo(() => {
    return [-2.2, -1.65, -1.05, -0.45, 0.18, 0.8, 1.4, 2.05];
  }, []);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* 石砌地基台基 */}
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[4.45, 0.64, 3.55]} />
        <meshStandardMaterial map={textures.stone} roughness={0.88} />
      </mesh>

      {/* 原木结构主体墙 */}
      <mesh position={[0, 1.56, 0]}>
        <boxGeometry args={[4.2, 1.9, 3.3]} />
        <meshStandardMaterial map={textures.log} roughness={0.82} />
      </mesh>

      {/* 四角交错凸出原木榫头立柱，打破方盒轮廓 */}
      {[
        [-2.14, -1.68],
        [2.14, -1.68],
        [-2.14, 1.68],
        [2.14, 1.68],
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx, 1.56, cz]}>
          <cylinderGeometry args={[0.14, 0.14, 1.96, 8]} />
          <meshStandardMaterial color="#4a2b17" roughness={0.85} />
        </mesh>
      ))}

      {/* 前后人字形木质山墙 */}
      <mesh geometry={gableGeo} position={[0, 2.5, 0]}>
        <meshStandardMaterial map={textures.log} roughness={0.84} />
      </mesh>

      {/* 双坡深色木质出檐大屋顶（左坡 + 右坡） */}
      <mesh position={[-1.26, 3.32, 0]} rotation={[0, 0, 0.72]}>
        <boxGeometry args={[3.35, 0.18, 4.15]} />
        <meshStandardMaterial color="#3c2214" roughness={0.78} />
      </mesh>
      <mesh position={[1.26, 3.32, 0]} rotation={[0, 0, -0.72]}>
        <boxGeometry args={[3.35, 0.18, 4.15]} />
        <meshStandardMaterial color="#3c2214" roughness={0.78} />
      </mesh>

      {/* 屋顶厚实圆润积雪层（左坡 + 右坡 + 屋脊雪棱） */}
      <mesh position={[-1.24, 3.48, 0]} rotation={[0, 0, 0.72]}>
        <boxGeometry args={[3.42, 0.24, 4.24]} />
        <meshStandardMaterial color="#eef6ff" roughness={0.74} />
      </mesh>
      <mesh position={[1.24, 3.48, 0]} rotation={[0, 0, -0.72]}>
        <boxGeometry args={[3.42, 0.24, 4.24]} />
        <meshStandardMaterial color="#eef6ff" roughness={0.74} />
      </mesh>
      <mesh position={[0, 4.54, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 4.28, 10]} />
        <meshStandardMaterial color="#f5faff" roughness={0.7} />
      </mesh>

      {/* 正面屋檐垂挂的晶莹冰柱（Icicles） */}
      {icicles.map((ix, i) => (
        <mesh key={i} position={[ix, 2.26 - (i % 2) * 0.06, 2.02]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.045, 0.28 + (i % 3) * 0.08, 6]} />
          <meshPhysicalMaterial color="#d9f4ff" roughness={0.1} metalness={0.1} transparent opacity={0.82} />
        </mesh>
      ))}

      {/* 沿着正面屋檐悬挂的一排暖黄圣诞小灯珠 */}
      {eaveLights.map(([lx, ly, lz], i) => (
        <mesh key={i} position={[lx, ly, lz]}>
          <sphereGeometry args={[0.065, 8, 8]} />
          <meshBasicMaterial color={i % 2 === 0 ? '#ffe08a' : '#ff9e7d'} toneMapped={false} />
        </mesh>
      ))}

      {/* 前廊雨棚、木柱、木台阶与挂圣诞花环的厚木门 */}
      <mesh position={[0, 0.26, 2.08]}>
        <boxGeometry args={[1.6, 0.24, 0.9]} />
        <meshStandardMaterial color="#59351e" roughness={0.85} />
      </mesh>
      <mesh position={[-0.68, 1.24, 2.38]}>
        <cylinderGeometry args={[0.075, 0.085, 1.75, 8]} />
        <meshStandardMaterial color="#4a2a16" roughness={0.85} />
      </mesh>
      <mesh position={[0.68, 1.24, 2.38]}>
        <cylinderGeometry args={[0.075, 0.085, 1.75, 8]} />
        <meshStandardMaterial color="#4a2a16" roughness={0.85} />
      </mesh>
      {/* 前廊斜顶积雪小雨棚 */}
      <mesh position={[0, 2.18, 2.1]} rotation={[0.26, 0, 0]}>
        <boxGeometry args={[1.82, 0.16, 1.15]} />
        <meshStandardMaterial color="#eef6ff" roughness={0.72} />
      </mesh>
      {/* 厚重木门与圣诞花环 */}
      <mesh position={[0, 1.18, 1.68]}>
        <boxGeometry args={[0.88, 1.56, 0.1]} />
        <meshStandardMaterial color="#3c2010" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.38, 1.75]}>
        <torusGeometry args={[0.22, 0.065, 8, 16]} />
        <meshStandardMaterial color="#166534" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.16, 1.78]}>
        <sphereGeometry args={[0.07, 8, 8]} />
        <meshStandardMaterial color="#dc2626" roughness={0.4} />
      </mesh>
      {/* 门廊暖光吊灯 */}
      <mesh position={[0, 1.94, 2.2]}>
        <sphereGeometry args={[0.11, 10, 10]} />
        <meshBasicMaterial color="#ffe49e" toneMapped={false} />
      </mesh>

      {/* 正面双扇暖光格子木窗 + 立体积雪窗台 */}
      {[-1.34, 1.34].map((wx, i) => (
        <group key={i} position={[wx, 1.46, 1.68]}>
          <mesh>
            <boxGeometry args={[0.92, 0.92, 0.08]} />
            <meshBasicMaterial map={textures.win} toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.5, 0.08]}>
            <boxGeometry args={[1.06, 0.12, 0.22]} />
            <meshStandardMaterial color="#edf5ff" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* 阁楼温暖圆窗 */}
      <mesh position={[0, 3.2, 1.68]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.36, 0.36, 0.08, 16]} />
        <meshBasicMaterial map={textures.win} toneMapped={false} />
      </mesh>

      {/* 两侧温暖木窗 */}
      {[-2.12, 2.12].map((sx, i) => (
        <group key={i} position={[sx, 1.46, 0]} rotation={[0, i === 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
          <mesh>
            <boxGeometry args={[1.02, 0.92, 0.08]} />
            <meshBasicMaterial map={textures.win} toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.5, 0.08]}>
            <boxGeometry args={[1.15, 0.12, 0.22]} />
            <meshStandardMaterial color="#edf5ff" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* 石砖侧烟囱 + 顶部积雪檐 */}
      <mesh position={[1.38, 3.42, -0.78]}>
        <boxGeometry args={[0.72, 2.65, 0.72]} />
        <meshStandardMaterial map={textures.stone} roughness={0.88} />
      </mesh>
      <mesh position={[1.38, 4.78, -0.78]}>
        <boxGeometry args={[0.88, 0.16, 0.88]} />
        <meshStandardMaterial color="#eef6ff" roughness={0.72} />
      </mesh>

      {/* 柔和羽化精灵炊烟（告别白圆球串） */}
      <group ref={smokeGroupRef} position={[1.38, 4.95, -0.78]}>
        {[0, 1, 2, 3, 4].map((k) => (
          <sprite key={k}>
            <spriteMaterial map={textures.smoke} transparent opacity={0.28} depthWrite={false} />
          </sprite>
        ))}
      </group>

      {/* 屋前温暖灯光溢光 */}
      <pointLight position={[0, 1.8, 2.8]} color="#ffbe63" intensity={8} distance={13} decay={2} />
    </group>
  );
}

/**
 * 3. 维多利亚复古铸铁街灯（雕花八角底座 + 弯臂花环 + 六角金属框玻璃灯笼 + 高斯羽化雪地暖光池）
 */
export function VictorianStreetLamps({ getHillY }: { getHillY: HillHeightFn }) {
  const glowTex = useMemo(
    () => createSoftGlowTexture('rgba(255, 224, 145, 0.68)', 'rgba(255, 200, 110, 0)'),
    []
  );

  useEffect(() => {
    return () => {
      glowTex.dispose();
    };
  }, [glowTex]);

  const lamps = useMemo(() => {
    const count = 8;
    const radius = 15.8;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      return { x, y: getHillY(x, z), z, rotY: -a };
    });
  }, [getHillY]);

  return (
    <group>
      {lamps.map((lamp, idx) => (
        <group key={idx} position={[lamp.x, lamp.y, lamp.z]} rotation={[0, lamp.rotY, 0]}>
          {/* 多层雕花八角铸铁底座 */}
          <mesh position={[0, 0.16, 0]}>
            <cylinderGeometry args={[0.24, 0.34, 0.32, 8]} />
            <meshStandardMaterial color="#18202c" metalness={0.8} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.56, 0]}>
            <cylinderGeometry args={[0.14, 0.22, 0.52, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.28} />
          </mesh>
          {/* 细长复古铸铁灯柱 + 装饰金环 */}
          <mesh position={[0, 2.2, 0]}>
            <cylinderGeometry args={[0.062, 0.11, 2.9, 10]} />
            <meshStandardMaterial color="#1b2432" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[0, 3.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.11, 0.025, 8, 16]} />
            <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.22} />
          </mesh>
          {/* 挂在灯柱上的迷你圣诞花环 */}
          <mesh position={[0.12, 2.88, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.22, 0.055, 8, 16]} />
            <meshStandardMaterial color="#15803d" roughness={0.75} />
          </mesh>
          <mesh position={[0.14, 2.66, 0]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
          {/* 顶部灯座横臂 */}
          <mesh position={[0, 3.68, 0]}>
            <boxGeometry args={[0.56, 0.06, 0.06]} />
            <meshStandardMaterial color="#1b2432" metalness={0.85} roughness={0.26} />
          </mesh>
          {/* 六角玻璃灯笼框（底盘 + 温暖玻璃芯 + 6 根黑金属棱条 + 古典尖顶帽） */}
          <mesh position={[0, 3.76, 0]}>
            <cylinderGeometry args={[0.26, 0.16, 0.12, 6]} />
            <meshStandardMaterial color="#161e2b" metalness={0.85} roughness={0.28} />
          </mesh>
          <mesh position={[0, 4.08, 0]}>
            <cylinderGeometry args={[0.24, 0.18, 0.52, 6]} />
            <meshBasicMaterial color="#ffe599" toneMapped={false} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((rib) => {
            const ra = (rib / 6) * Math.PI * 2;
            return (
              <mesh key={rib} position={[Math.cos(ra) * 0.22, 4.08, Math.sin(ra) * 0.22]}>
                <cylinderGeometry args={[0.016, 0.014, 0.56, 4]} />
                <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.3} />
              </mesh>
            );
          })}
          <mesh position={[0, 4.46, 0]}>
            <coneGeometry args={[0.36, 0.34, 6]} />
            <meshStandardMaterial color="#111827" metalness={0.85} roughness={0.28} />
          </mesh>
          <mesh position={[0, 4.72, 0]}>
            <coneGeometry args={[0.04, 0.24, 6]} />
            <meshStandardMaterial color="#d4af37" metalness={0.9} roughness={0.2} />
          </mesh>

          {/* 柔和径向高斯羽化雪地暖光池（彻底消灭生硬实心灰圆片！） */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
            <planeGeometry args={[6.4, 6.4]} />
            <meshBasicMaterial
              map={glowTex}
              transparent
              opacity={0.48}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * 4. 精致手工质感童话雪人（煤炭五官 + 微笑嘴 + 纽扣 + 飘扬条纹围巾 + 分叉树枝手臂 + 手提暖光灯笼 + 冬青礼帽）
 */
export function FestiveSnowmen({ getHillY }: { getHillY: HillHeightFn }) {
  const spots = useMemo(
    () => [
      { x: -13.9, z: 10.9, rotY: 0.52 },
      { x: 14.5, z: 10.1, rotY: -0.58 },
    ],
    []
  );

  return (
    <group>
      {spots.map((s, idx) => (
        <group key={idx} position={[s.x, getHillY(s.x, s.z) - 0.06, s.z]} rotation={[0, s.rotY, 0]}>
          {/* 脚下柔软小雪堆过渡 */}
          <mesh position={[0, 0.1, 0]} scale={[1.35, 0.35, 1.35]}>
            <sphereGeometry args={[0.92, 16, 12]} />
            <meshStandardMaterial color="#e6f0fc" roughness={0.88} />
          </mesh>
          {/* 三段自然微压扁雪球躯干 */}
          <mesh position={[0, 0.72, 0]} scale={[1.05, 0.92, 1.05]}>
            <sphereGeometry args={[0.84, 20, 18]} />
            <meshStandardMaterial color="#f2f7ff" roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.66, 0]} scale={[1.02, 0.94, 1.02]}>
            <sphereGeometry args={[0.6, 20, 18]} />
            <meshStandardMaterial color="#f6faff" roughness={0.8} />
          </mesh>
          <mesh position={[0, 2.42, 0]}>
            <sphereGeometry args={[0.42, 20, 18]} />
            <meshStandardMaterial color="#ffffff" roughness={0.78} />
          </mesh>

          {/* 胸前 3 颗乌黑煤炭纽扣 */}
          {[1.4, 1.66, 1.9].map((by, i) => (
            <mesh key={i} position={[0, by, 0.56 - Math.abs(i - 1) * 0.04]}>
              <sphereGeometry args={[0.062, 10, 10]} />
              <meshStandardMaterial color="#18181b" roughness={0.4} />
            </mesh>
          ))}

          {/* 乌黑炭眼 + 俏皮微笑炭嘴 + 立体尖胡萝卜鼻 */}
          <mesh position={[-0.14, 2.52, 0.38]}>
            <sphereGeometry args={[0.05, 10, 10]} />
            <meshStandardMaterial color="#111111" roughness={0.25} />
          </mesh>
          <mesh position={[0.14, 2.52, 0.38]}>
            <sphereGeometry args={[0.05, 10, 10]} />
            <meshStandardMaterial color="#111111" roughness={0.25} />
          </mesh>
          {[-2, -1, 0, 1, 2].map((m) => (
            <mesh key={m} position={[m * 0.062, 2.28 + m * m * 0.012, 0.39 - Math.abs(m) * 0.018]}>
              <sphereGeometry args={[0.026, 8, 8]} />
              <meshStandardMaterial color="#18181b" roughness={0.4} />
            </mesh>
          ))}
          <mesh position={[0, 2.42, 0.48]} rotation={[Math.PI / 2 + 0.08, 0, 0]}>
            <coneGeometry args={[0.068, 0.42, 10]} />
            <meshStandardMaterial color="#ea580c" roughness={0.55} />
          </mesh>

          {/* 编织感红金条纹围巾 + 自然垂落飘尾 */}
          <mesh position={[0, 2.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.41, 0.095, 10, 24]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.72} />
          </mesh>
          <mesh position={[0.26, 1.72, 0.38]} rotation={[0.15, 0.2, 0.18]}>
            <boxGeometry args={[0.16, 0.65, 0.06]} />
            <meshStandardMaterial color="#dc2626" roughness={0.72} />
          </mesh>
          <mesh position={[0.31, 1.44, 0.41]} rotation={[0.15, 0.2, 0.18]}>
            <boxGeometry args={[0.17, 0.09, 0.065]} />
            <meshStandardMaterial color="#f6d365" roughness={0.55} />
          </mesh>

          {/* 微倾绅士黑礼帽 + 金红丝带 + 冬青绿叶红果 */}
          <group position={[0.04, 2.78, 0]} rotation={[0.06, 0.1, -0.14]}>
            <mesh>
              <cylinderGeometry args={[0.48, 0.48, 0.065, 20]} />
              <meshStandardMaterial color="#1c1917" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.3, 0]}>
              <cylinderGeometry args={[0.31, 0.28, 0.56, 20]} />
              <meshStandardMaterial color="#1c1917" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.1, 0]}>
              <cylinderGeometry args={[0.295, 0.29, 0.11, 20]} />
              <meshStandardMaterial color="#b91c1c" roughness={0.45} />
            </mesh>
            {/* 帽檐冬青红果 */}
            <mesh position={[0.24, 0.14, 0.18]}>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial color="#ef4444" roughness={0.3} />
            </mesh>
            <mesh position={[0.29, 0.12, 0.11]}>
              <sphereGeometry args={[0.048, 8, 8]} />
              <meshStandardMaterial color="#15803d" roughness={0.6} />
            </mesh>
          </group>

          {/* 左右真实分叉枯枝手臂 */}
          {/* 左臂 */}
          <group position={[-0.56, 1.76, 0]} rotation={[0, 0, 0.52]}>
            <mesh position={[-0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.032, 0.048, 0.88, 6]} />
              <meshStandardMaterial color="#4a2e1a" roughness={0.9} />
            </mesh>
            <mesh position={[-0.74, 0.14, 0]} rotation={[0, 0, 0.85]}>
              <cylinderGeometry args={[0.018, 0.026, 0.32, 5]} />
              <meshStandardMaterial color="#4a2e1a" roughness={0.9} />
            </mesh>
            <mesh position={[-0.76, -0.1, 0.08]} rotation={[0.4, 0, 2.2]}>
              <cylinderGeometry args={[0.016, 0.024, 0.26, 5]} />
              <meshStandardMaterial color="#4a2e1a" roughness={0.9} />
            </mesh>
          </group>
          {/* 右臂 + 手提暖光小提灯 */}
          <group position={[0.56, 1.76, 0]} rotation={[0, -0.25, -0.35]}>
            <mesh position={[0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.032, 0.048, 0.88, 6]} />
              <meshStandardMaterial color="#4a2e1a" roughness={0.9} />
            </mesh>
            <mesh position={[0.74, 0.12, 0]} rotation={[0, 0, -0.8]}>
              <cylinderGeometry args={[0.018, 0.026, 0.3, 5]} />
              <meshStandardMaterial color="#4a2e1a" roughness={0.9} />
            </mesh>
            {/* 挂在树枝末端的迷你圣诞提灯 */}
            <group position={[0.78, -0.26, 0]} rotation={[0, 0, 0.35]}>
              <mesh position={[0, 0.18, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.2, 5]} />
                <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
              </mesh>
              <mesh>
                <cylinderGeometry args={[0.1, 0.08, 0.22, 6]} />
                <meshBasicMaterial color="#ffe49e" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.14, 0]}>
                <coneGeometry args={[0.13, 0.11, 6]} />
                <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
              </mesh>
            </group>
          </group>
        </group>
      ))}
    </group>
  );
}
