import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TreeTheme } from '../../themes';
import {
  createSoftGlowTexture,
  createStarSparkTexture,
  createTrainCoachTexture,
} from '../../utils/proceduralTextures';

/**
 * 1. 复古维多利亚圣诞蒸汽小火车（真实滚动车轮 + 驱动连杆 + 铁艺排障器 + 车头暖光光束 + 多窗复古客车厢 + 煤水车 + 柔和羽化蒸汽云）
 */
export function VictorianSteamTrain() {
  const trackRadius = 12.8;
  const locoRef = useRef<THREE.Group>(null);
  const tenderRef = useRef<THREE.Group>(null);
  const coach1Ref = useRef<THREE.Group>(null);
  const coach2Ref = useRef<THREE.Group>(null);
  const puffGroupRef = useRef<THREE.Group>(null);
  const sleepersRef = useRef<THREE.InstancedMesh>(null);
  const wheelRefs = useRef<Array<THREE.Object3D | null>>([]);
  const rodLeftRef = useRef<THREE.Mesh>(null);
  const rodRightRef = useRef<THREE.Mesh>(null);

  const sleeperCount = 72;

  const textures = useMemo(() => {
    const coachGreen = createTrainCoachTexture('#14532d', '#e8be59');
    const coachNavy = createTrainCoachTexture('#1e3a6d', '#e8be59');
    const steam = createSoftGlowTexture('rgba(245, 250, 255, 0.72)', 'rgba(235, 245, 255, 0)');
    return { coachGreen, coachNavy, steam };
  }, []);

  useEffect(() => {
    return () => {
      textures.coachGreen.dispose();
      textures.coachNavy.dispose();
      textures.steam.dispose();
    };
  }, [textures]);

  useEffect(() => {
    if (!sleepersRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < sleeperCount; i++) {
      const a = (i / sleeperCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * trackRadius, 0.04, Math.sin(a) * trackRadius);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1.38, 0.075, 0.22);
      dummy.updateMatrix();
      sleepersRef.current.setMatrixAt(i, dummy.matrix);
    }
    sleepersRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const speed = 0.24;
    // 开场让复古蒸汽列车斜向行驶在右前方空旷轨道段，不被底部控制栏遮挡
    const baseAngle = 0.62 + t * speed;

    const placeCar = (ref: React.RefObject<THREE.Group | null>, offset: number) => {
      if (!ref.current) return;
      const a = baseAngle - offset;
      ref.current.position.set(Math.cos(a) * trackRadius, 0.14, Math.sin(a) * trackRadius);
      ref.current.rotation.set(0, -a, 0);
    };

    placeCar(locoRef, 0);
    placeCar(tenderRef, 0.205);
    placeCar(coach1Ref, 0.39);
    placeCar(coach2Ref, 0.615);

    // 真实车轮滚动与蒸汽连杆往复联动
    const wheelSpin = t * 5.2;
    wheelRefs.current.forEach((w) => {
      if (w) w.rotation.x = wheelSpin;
    });
    const rodY = 0.24 + Math.sin(wheelSpin) * 0.07;
    const rodZ = 0.18 + Math.cos(wheelSpin) * 0.07;
    if (rodLeftRef.current) rodLeftRef.current.position.set(-0.58, rodY, rodZ);
    if (rodRightRef.current) rodRightRef.current.position.set(0.58, rodY, rodZ);

    // 柔和精灵羽化蒸汽云
    if (puffGroupRef.current) {
      puffGroupRef.current.children.forEach((child, idx) => {
        const cycle = (t * 0.85 + idx * 0.16) % 1;
        child.position.set(
          Math.sin(t * 2 + idx) * 0.15 * cycle,
          2.08 + cycle * 2.25,
          0.74 - cycle * 2.1
        );
        const s = 0.42 + cycle * 1.15;
        child.scale.set(s, s, 1);
        const mat = (child as THREE.Sprite).material;
        mat.opacity = Math.sin(cycle * Math.PI) * 0.48;
      });
    }
  });

  let wheelIdx = 0;
  const regWheel = (el: THREE.Object3D | null) => {
    wheelRefs.current[wheelIdx++] = el;
  };
  wheelIdx = 0;

  return (
    <group>
      {/* 两条金属铁轨 + 枕木 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]}>
        <torusGeometry args={[trackRadius - 0.38, 0.042, 8, 108]} />
        <meshStandardMaterial color="#d4b886" metalness={0.88} roughness={0.22} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]}>
        <torusGeometry args={[trackRadius + 0.38, 0.042, 8, 108]} />
        <meshStandardMaterial color="#d4b886" metalness={0.88} roughness={0.22} />
      </mesh>
      <instancedMesh ref={sleepersRef} args={[undefined, undefined, sleeperCount]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#452817" roughness={0.88} />
      </instancedMesh>

      {/* ===== 1. 维多利亚红金蒸汽机车头 ===== */}
      <group ref={locoRef}>
        {/* 黑色铸铁底盘 */}
        <mesh position={[0, 0.34, 0.05]}>
          <boxGeometry args={[1.02, 0.22, 2.55]} />
          <meshStandardMaterial color="#181c24" metalness={0.72} roughness={0.32} />
        </mesh>
        {/* 经典斜三角铁艺排障器（Cowcatcher） */}
        <mesh position={[0, 0.22, 1.48]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.52, 0.56, 3]} />
          <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* 红色前保险杠 + 双金铜缓冲柱 */}
        <mesh position={[0, 0.35, 1.32]}>
          <boxGeometry args={[1.18, 0.18, 0.12]} />
          <meshStandardMaterial color="#991b1b" metalness={0.45} roughness={0.3} />
        </mesh>
        {[-0.36, 0.36].map((bx, i) => (
          <mesh key={i} position={[bx, 0.35, 1.44]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.06, 0.2, 10]} />
            <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.22} />
          </mesh>
        ))}

        {/* 亮漆深红圆柱锅炉 + 3 道黄铜金箍 */}
        <mesh position={[0, 0.86, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.46, 0.46, 1.72, 20]} />
          <meshStandardMaterial color="#a81b1b" metalness={0.48} roughness={0.26} />
        </mesh>
        {/* 黑色前端烟箱 */}
        <mesh position={[0, 0.86, 0.96]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.475, 0.475, 0.44, 20]} />
          <meshStandardMaterial color="#141820" metalness={0.75} roughness={0.32} />
        </mesh>
        {/* 3 道黄铜锅炉箍 */}
        {[0.0, 0.42, 0.78].map((bz, i) => (
          <mesh key={i} position={[0, 0.86, bz]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.47, 0.032, 8, 24]} />
            <meshStandardMaterial color="#e8be59" metalness={0.9} roughness={0.2} />
          </mesh>
        ))}
        {/* 黄铜蒸汽圆顶 + 沙箱 + 摇铃 */}
        <mesh position={[0, 1.36, 0.14]}>
          <capsuleGeometry args={[0.17, 0.14, 8, 12]} />
          <meshStandardMaterial color="#e6ba53" metalness={0.88} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.34, 0.52]}>
          <cylinderGeometry args={[0.11, 0.13, 0.18, 12]} />
          <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.22} />
        </mesh>
        {/* 经典复古喇叭口高烟囱 */}
        <mesh position={[0, 1.56, 0.96]}>
          <cylinderGeometry args={[0.24, 0.13, 0.72, 16]} />
          <meshStandardMaterial color="#181c24" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh position={[0, 1.9, 0.96]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.24, 0.035, 8, 18]} />
          <meshStandardMaterial color="#e6ba53" metalness={0.9} roughness={0.2} />
        </mesh>

        {/* 车头圣诞小花环 */}
        <mesh position={[0, 0.84, 1.2]}>
          <torusGeometry args={[0.24, 0.06, 8, 16]} />
          <meshStandardMaterial color="#15803d" roughness={0.7} />
        </mesh>

        {/* 黄铜探照灯罩 + 温暖前灯光柱 */}
        <mesh position={[0, 1.28, 1.2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.15, 0.12, 0.24, 14]} />
          <meshStandardMaterial color="#d4af37" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.28, 1.33]}>
          <sphereGeometry args={[0.13, 12, 12]} />
          <meshBasicMaterial color="#fff7cc" toneMapped={false} />
        </mesh>
        {/* 柔和向前照射的半透明光锥 */}
        <mesh position={[0, 1.02, 3.05]} rotation={[-Math.PI / 2 + 0.14, 0, 0]}>
          <coneGeometry args={[1.05, 3.6, 18, 1, true]} />
          <meshBasicMaterial
            color="#ffe9a3"
            transparent
            opacity={0.14}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* 驾驶室（带精细窗框、暖光内饰与薄雪弧顶） */}
        <mesh position={[0, 1.12, -0.78]}>
          <boxGeometry args={[1.14, 1.24, 1.04]} />
          <meshStandardMaterial color="#8f1818" metalness={0.38} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.24, -0.78]}>
          <boxGeometry args={[1.18, 0.5, 0.62]} />
          <meshBasicMaterial color="#ffd978" toneMapped={false} />
        </mesh>
        {/* 驾驶室窗格竖框 */}
        <mesh position={[0, 1.24, -0.78]}>
          <boxGeometry args={[1.2, 0.52, 0.06]} />
          <meshStandardMaterial color="#2a160c" roughness={0.7} />
        </mesh>
        {/* 驾驶室金边弧顶 + 顶层薄积雪 */}
        <mesh position={[0, 1.76, -0.78]} rotation={[Math.PI / 2, 0, 0]} scale={[1.15, 1, 0.35]}>
          <cylinderGeometry args={[0.62, 0.62, 1.22, 16]} />
          <meshStandardMaterial color="#e6ba53" metalness={0.84} roughness={0.22} />
        </mesh>
        <mesh position={[0, 1.88, -0.78]} rotation={[Math.PI / 2, 0, 0]} scale={[1.06, 1, 0.25]}>
          <cylinderGeometry args={[0.58, 0.58, 1.14, 16]} />
          <meshStandardMaterial color="#eef6ff" roughness={0.72} />
        </mesh>

        {/* 真实红金金属驱动大车轮（每侧 3 轮） + 动态往复驱动连杆 */}
        {[-0.65, 0.05, 0.72].map((wz, i) => (
          <group key={i}>
            {[-0.52, 0.52].map((wx, side) => (
              <group key={side} ref={regWheel} position={[wx, 0.26, wz]}>
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[i === 2 ? 0.2 : 0.27, i === 2 ? 0.2 : 0.27, 0.09, 16]} />
                  <meshStandardMaterial color="#b91c1c" metalness={0.55} roughness={0.28} />
                </mesh>
                <mesh rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[i === 2 ? 0.2 : 0.27, 0.03, 6, 16]} />
                  <meshStandardMaterial color="#e6ba53" metalness={0.9} roughness={0.2} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        <mesh ref={rodLeftRef} position={[-0.58, 0.24, 0.18]}>
          <boxGeometry args={[0.04, 0.055, 1.48]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh ref={rodRightRef} position={[0.58, 0.24, 0.18]}>
          <boxGeometry args={[0.04, 0.055, 1.48]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
        </mesh>

        {/* 车尾连接挂钩 */}
        <mesh position={[0, 0.34, -1.36]}>
          <boxGeometry args={[0.16, 0.08, 0.38]} />
          <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
        </mesh>

        {/* 柔和羽化蒸汽云 */}
        <group ref={puffGroupRef}>
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <sprite key={k}>
              <spriteMaterial map={textures.steam} transparent opacity={0.4} depthWrite={false} />
            </sprite>
          ))}
        </group>
      </group>

      {/* ===== 2. 装满煤炭与礼物的复古煤水车（Tender） ===== */}
      <group ref={tenderRef}>
        <mesh position={[0, 0.32, 0]}>
          <boxGeometry args={[0.98, 0.18, 1.75]} />
          <meshStandardMaterial color="#181c24" metalness={0.72} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.72, 0]}>
          <boxGeometry args={[1.04, 0.66, 1.58]} />
          <meshStandardMaterial color="#8f1818" metalness={0.42} roughness={0.28} />
        </mesh>
        {/* 金色装饰边 */}
        <mesh position={[0, 1.06, 0]}>
          <boxGeometry args={[1.1, 0.08, 1.64]} />
          <meshStandardMaterial color="#e6ba53" metalness={0.88} roughness={0.22} />
        </mesh>
        {/* 立体碎煤堆 + 点缀小礼物 */}
        <mesh position={[0, 1.06, 0.12]} scale={[0.92, 0.45, 1.15]}>
          <dodecahedronGeometry args={[0.52, 1]} />
          <meshStandardMaterial color="#1c1917" roughness={0.92} metalness={0.15} />
        </mesh>
        <mesh position={[0.14, 1.32, -0.35]} rotation={[0.1, 0.4, 0]}>
          <boxGeometry args={[0.38, 0.38, 0.38]} />
          <meshStandardMaterial color="#2563eb" roughness={0.32} />
        </mesh>
        <mesh position={[-0.2, 1.28, -0.18]} rotation={[-0.1, -0.3, 0]}>
          <boxGeometry args={[0.34, 0.34, 0.34]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.5} roughness={0.25} />
        </mesh>
        {[-0.48, 0.48].map((wz, i) => (
          <group key={i}>
            {[-0.48, 0.48].map((wx, side) => (
              <mesh key={side} ref={regWheel} position={[wx, 0.2, wz]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.2, 0.2, 0.08, 14]} />
                <meshStandardMaterial color="#1f2937" metalness={0.82} roughness={0.28} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[0, 0.32, -0.96]}>
          <boxGeometry args={[0.14, 0.08, 0.34]} />
          <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>

      {/* ===== 3 & 4. 两节复古维多利亚暖光观光客车厢 ===== */}
      {[
        { ref: coach1Ref, tex: textures.coachGreen, roofTrim: '#14532d', isTail: false },
        { ref: coach2Ref, tex: textures.coachNavy, roofTrim: '#1e3a6d', isTail: true },
      ].map((coach, cIdx) => (
        <group key={cIdx} ref={coach.ref}>
          {/* 车底大梁与前后开放观景阳台 */}
          <mesh position={[0, 0.32, 0]}>
            <boxGeometry args={[1.04, 0.16, 2.48]} />
            <meshStandardMaterial color="#181c24" metalness={0.72} roughness={0.32} />
          </mesh>
          {/* 多拱窗复古车厢主体（使用高清程序化车窗贴图） */}
          <mesh position={[0, 0.94, 0]}>
            <boxGeometry args={[1.08, 1.08, 2.02]} />
            <meshStandardMaterial
              map={coach.tex}
              emissive="#ffbe55"
              emissiveMap={coach.tex}
              emissiveIntensity={0.62}
              metalness={0.25}
              roughness={0.34}
            />
          </mesh>
          {/* 前后观景平台细铁艺扶手 */}
          {[-1.18, 1.18].map((pz, i) => (
            <group key={i} position={[0, 0.62, pz]}>
              <mesh>
                <boxGeometry args={[1.02, 0.05, 0.05]} />
                <meshStandardMaterial color="#e6ba53" metalness={0.88} roughness={0.22} />
              </mesh>
              {[-0.48, 0.48].map((px, j) => (
                <mesh key={j} position={[px, -0.14, 0]}>
                  <cylinderGeometry args={[0.022, 0.022, 0.42, 6]} />
                  <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
                </mesh>
              ))}
            </group>
          ))}
          {/* 经典双层拱形车顶 + 顶层薄雪 */}
          <mesh position={[0, 1.54, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.15, 1, 0.32]}>
            <cylinderGeometry args={[0.56, 0.56, 2.38, 16]} />
            <meshStandardMaterial color={coach.roofTrim} metalness={0.35} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.66, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.04, 1, 0.22]}>
            <cylinderGeometry args={[0.52, 0.52, 2.28, 16]} />
            <meshStandardMaterial color="#eef6ff" roughness={0.72} />
          </mesh>
          {/* 车厢前后 4 轮转向架 */}
          {[-0.78, 0.78].map((wz, i) => (
            <group key={i}>
              {[-0.48, 0.48].map((wx, side) => (
                <mesh key={side} ref={regWheel} position={[wx, 0.2, wz]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.2, 0.2, 0.08, 14]} />
                  <meshStandardMaterial color="#1f2937" metalness={0.82} roughness={0.28} />
                </mesh>
              ))}
            </group>
          ))}
          {!coach.isTail && (
            <mesh position={[0, 0.32, -1.34]}>
              <boxGeometry args={[0.14, 0.08, 0.32]} />
              <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
            </mesh>
          )}
          {/* 尾车暖红尾灯 */}
          {coach.isTail && (
            <mesh position={[0, 0.85, -1.24]}>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshBasicMaterial color="#ff4d6d" toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/**
 * 2. 单只写实奔跑姿态驯鹿（流线躯干 + 昂扬脖颈 + 立体鹿头 + 双侧分叉树枝鹿角 + 4 条实时奔跑摆动长腿）
 */
function AnimatedReindeer({
  position,
  isRudolph,
  phaseOffset,
}: {
  position: [number, number, number];
  isRudolph?: boolean;
  phaseOffset: number;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const flRef = useRef<THREE.Group>(null);
  const frRef = useRef<THREE.Group>(null);
  const blRef = useRef<THREE.Group>(null);
  const brRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime * 7.5 + phaseOffset;
    if (rootRef.current) {
      rootRef.current.position.y = position[1] + Math.sin(t) * 0.14;
      rootRef.current.rotation.x = Math.cos(t) * 0.08;
    }
    const stride = Math.sin(t) * 0.65;
    if (flRef.current) flRef.current.rotation.x = -0.35 + stride;
    if (frRef.current) frRef.current.rotation.x = -0.35 + Math.sin(t + 0.45) * 0.65;
    if (blRef.current) blRef.current.rotation.x = 0.38 - stride;
    if (brRef.current) brRef.current.rotation.x = 0.38 - Math.sin(t + 0.45) * 0.65;
  });

  const bodyMat = (
    <meshStandardMaterial
      color="#d6a163"
      emissive="#9a6424"
      emissiveIntensity={0.45}
      metalness={0.45}
      roughness={0.34}
    />
  );

  return (
    <group ref={rootRef} position={position}>
      {/* 流线型圆润躯干 */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.2, 0.56, 8, 14]} />
        {bodyMat}
      </mesh>
      {/* 红色鎏金铃铛项圈 */}
      <mesh position={[0, 0.12, 0.34]} rotation={[0.55, 0, 0]}>
        <torusGeometry args={[0.17, 0.036, 8, 16]} />
        <meshStandardMaterial color="#dc2626" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.02, 0.48]}>
        <sphereGeometry args={[0.055, 8, 8]} />
        <meshBasicMaterial color="#ffe49e" toneMapped={false} />
      </mesh>
      {/* 昂扬弯曲脖颈 */}
      <mesh position={[0, 0.32, 0.42]} rotation={[0.42, 0, 0]}>
        <capsuleGeometry args={[0.11, 0.34, 6, 10]} />
        {bodyMat}
      </mesh>
      {/* 立体鹿头与吻部 */}
      <group position={[0, 0.56, 0.56]}>
        <mesh>
          <sphereGeometry args={[0.14, 12, 12]} />
          {bodyMat}
        </mesh>
        <mesh position={[0, -0.04, 0.16]} rotation={[Math.PI / 2 + 0.15, 0, 0]}>
          <capsuleGeometry args={[0.068, 0.14, 6, 10]} />
          {bodyMat}
        </mesh>
        {/* 领头鹿发光红鼻鲁道夫 */}
        {isRudolph && (
          <mesh position={[0, -0.04, 0.29]}>
            <sphereGeometry args={[0.052, 10, 10]} />
            <meshBasicMaterial color="#ff3b5c" toneMapped={false} />
          </mesh>
        )}
        {/* 双耳 */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.12, 0.09, -0.04]} rotation={[0.2, 0, -side * 0.7]}>
            <coneGeometry args={[0.045, 0.16, 6]} />
            {bodyMat}
          </mesh>
        ))}
        {/* 左右优雅分叉树枝鹿角 */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.07, 0.12, -0.02]} rotation={[-0.25, 0, -side * 0.42]}>
            {/* 主鹿角干 */}
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[0.016, 0.024, 0.44, 6]} />
              <meshStandardMaterial color="#f5d996" emissive="#c49438" emissiveIntensity={0.55} metalness={0.75} roughness={0.25} />
            </mesh>
            {/* 分叉 1 */}
            <mesh position={[side * 0.07, 0.24, 0.05]} rotation={[0.45, 0, -side * 0.6]}>
              <cylinderGeometry args={[0.011, 0.016, 0.22, 5]} />
              <meshStandardMaterial color="#f5d996" emissive="#c49438" emissiveIntensity={0.55} metalness={0.75} roughness={0.25} />
            </mesh>
            {/* 分叉 2 */}
            <mesh position={[side * 0.06, 0.36, -0.04]} rotation={[-0.35, 0, -side * 0.55]}>
              <cylinderGeometry args={[0.01, 0.014, 0.18, 5]} />
              <meshStandardMaterial color="#f5d996" emissive="#c49438" emissiveIntensity={0.55} metalness={0.75} roughness={0.25} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 小短尾 */}
      <mesh position={[0, 0.12, -0.45]} rotation={[-0.7, 0, 0]}>
        <coneGeometry args={[0.06, 0.18, 6]} />
        <meshStandardMaterial color="#fff7ed" roughness={0.7} />
      </mesh>

      {/* 4 条可动奔跑纤细长腿 */}
      {[
        { ref: flRef, pos: [-0.12, -0.1, 0.28] as [number, number, number] },
        { ref: frRef, pos: [0.12, -0.1, 0.28] as [number, number, number] },
        { ref: blRef, pos: [-0.12, -0.1, -0.26] as [number, number, number] },
        { ref: brRef, pos: [0.12, -0.1, -0.26] as [number, number, number] },
      ].map((leg, i) => (
        <group key={i} ref={leg.ref} position={leg.pos}>
          <mesh position={[0, -0.24, 0]}>
            <cylinderGeometry args={[0.036, 0.024, 0.5, 6]} />
            {bodyMat}
          </mesh>
          <mesh position={[0, -0.5, 0]}>
            <cylinderGeometry args={[0.028, 0.032, 0.07, 6]} />
            <meshStandardMaterial color="#292524" roughness={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * 3. 飞越极光夜空的古典雕花圣诞雪橇 + 4 只奔跑驯鹿 + 弧形金缰绳 + 柔和圆形星尘尾迹
 */
export function OrnateSantaSleigh({ theme }: { theme: TreeTheme }) {
  const sleighGroupRef = useRef<THREE.Group>(null);
  const trailGeoRef = useRef<THREE.BufferGeometry>(null);

  const trailCount = 130;
  const trailPositions = useMemo(() => new Float32Array(trailCount * 3), []);
  const sparkTex = useMemo(() => createStarSparkTexture(), []);

  // 经典天鹅颈 S 形古典雪橇雕花侧板几何体
  const sleighSideGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-1.05, 0);
    shape.lineTo(0.85, 0);
    shape.quadraticCurveTo(1.22, 0.08, 1.12, 0.45);
    shape.quadraticCurveTo(0.85, 0.25, 0.35, 0.36);
    shape.quadraticCurveTo(-0.2, 0.48, -0.68, 0.88);
    shape.quadraticCurveTo(-1.12, 1.02, -1.16, 0.62);
    shape.quadraticCurveTo(-1.12, 0.25, -1.05, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    // 让雪橇长度沿 Z 轴（朝向 +Z 飞行）
    geo.rotateY(-Math.PI / 2);
    return geo;
  }, []);

  // 优雅前翘卷头冰刀滑橇曲线
  const runnerGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.26, -1.25),
      new THREE.Vector3(0, -0.26, 0.95),
      new THREE.Vector3(0, -0.14, 1.38),
      new THREE.Vector3(0, 0.16, 1.48),
      new THREE.Vector3(0, 0.32, 1.28),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.042, 8, false);
  }, []);

  // 左右弯曲下垂的金色发光魔法缰绳
  const reinLeftGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.36, 0.62, 0.35),
      new THREE.Vector3(-0.46, 0.32, 1.5),
      new THREE.Vector3(-0.45, 0.56, 2.45),
      new THREE.Vector3(-0.44, 0.36, 3.45),
      new THREE.Vector3(-0.42, 0.6, 4.35),
    ]);
    return new THREE.TubeGeometry(curve, 28, 0.018, 6, false);
  }, []);

  const reinRightGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.36, 0.62, 0.35),
      new THREE.Vector3(0.46, 0.32, 1.5),
      new THREE.Vector3(0.45, 0.56, 2.45),
      new THREE.Vector3(0.44, 0.36, 3.45),
      new THREE.Vector3(0.42, 0.6, 4.35),
    ]);
    return new THREE.TubeGeometry(curve, 28, 0.018, 6, false);
  }, []);

  useEffect(() => {
    return () => {
      sparkTex.dispose();
      sleighSideGeo.dispose();
      runnerGeo.dispose();
      reinLeftGeo.dispose();
      reinRightGeo.dispose();
    };
  }, [sparkTex, sleighSideGeo, runnerGeo, reinLeftGeo, reinRightGeo]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const speed = 0.22;
    const radius = 21.8;

    const getSleighPos = (time: number): [number, number, number] => {
      const a = -0.72 - time * speed;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      const y = 14.0 + Math.sin(a * 2.0) * 1.9;
      return [x, y, z];
    };

    if (sleighGroupRef.current) {
      const [x, y, z] = getSleighPos(t);
      const [nx, ny, nz] = getSleighPos(t + 0.08);
      sleighGroupRef.current.position.set(x, y, z);
      sleighGroupRef.current.lookAt(nx, ny, nz);
    }

    for (let i = 0; i < trailCount; i++) {
      const ratio = i / trailCount;
      const back = 0.14 + ratio * 2.9;
      const [tx, ty, tz] = getSleighPos(t - back);
      const spread = 0.15 + ratio * 0.9;
      trailPositions[i * 3] = tx + Math.sin(i * 2.1 + t * 3.5) * spread;
      trailPositions[i * 3 + 1] = ty + Math.cos(i * 1.7 + t * 2.8) * spread * 0.55 - ratio * 0.45;
      trailPositions[i * 3 + 2] = tz + Math.sin(i * 1.5 - t * 3.0) * spread;
    }
    if (trailGeoRef.current) {
      trailGeoRef.current.attributes.position.needsUpdate = true;
    }
  });

  return (
    <group>
      <group ref={sleighGroupRef} scale={1.15}>
        {/* ===== 古典雕花红金圣诞雪橇 ===== */}
        <group position={[0, 0, -0.4]}>
          {/* 左右天鹅颈雕花侧板 */}
          <mesh geometry={sleighSideGeo} position={[-0.48, 0.04, 0]}>
            <meshStandardMaterial color="#b91c1c" emissive="#6e0e0e" emissiveIntensity={0.45} metalness={0.42} roughness={0.26} />
          </mesh>
          <mesh geometry={sleighSideGeo} position={[0.57, 0.04, 0]}>
            <meshStandardMaterial color="#b91c1c" emissive="#6e0e0e" emissiveIntensity={0.45} metalness={0.42} roughness={0.26} />
          </mesh>
          {/* 雪橇底座、前挡板与高雅靠背 */}
          <mesh position={[0, 0.14, -0.08]}>
            <boxGeometry args={[0.98, 0.24, 1.92]} />
            <meshStandardMaterial color="#991b1b" metalness={0.35} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.54, -0.96]} rotation={[-0.25, 0, 0]}>
            <boxGeometry args={[1.0, 0.72, 0.14]} />
            <meshStandardMaterial color="#991b1b" metalness={0.35} roughness={0.3} />
          </mesh>
          {/* 金色座椅靠背滚边 */}
          <mesh position={[0, 0.9, -1.04]}>
            <boxGeometry args={[1.08, 0.09, 0.16]} />
            <meshStandardMaterial color="#f6d365" emissive="#b58122" emissiveIntensity={0.45} metalness={0.9} roughness={0.18} />
          </mesh>
          {/* 两根经典前翘卷头金色滑橇 + 竖撑 */}
          <mesh geometry={runnerGeo} position={[-0.46, 0, 0]}>
            <meshStandardMaterial color="#f6d365" emissive="#c48e2a" emissiveIntensity={0.55} metalness={0.92} roughness={0.18} />
          </mesh>
          <mesh geometry={runnerGeo} position={[0.46, 0, 0]}>
            <meshStandardMaterial color="#f6d365" emissive="#c48e2a" emissiveIntensity={0.55} metalness={0.92} roughness={0.18} />
          </mesh>
          {[-0.68, 0.52].map((sz, i) => (
            <group key={i}>
              <mesh position={[-0.46, -0.1, sz]}>
                <cylinderGeometry args={[0.032, 0.032, 0.3, 6]} />
                <meshStandardMaterial color="#e6ba53" metalness={0.88} roughness={0.2} />
              </mesh>
              <mesh position={[0.46, -0.1, sz]}>
                <cylinderGeometry args={[0.032, 0.032, 0.3, 6]} />
                <meshStandardMaterial color="#e6ba53" metalness={0.88} roughness={0.2} />
              </mesh>
            </group>
          ))}
          {/* 车头温暖小提灯 */}
          <mesh position={[0, 0.5, 1.05]}>
            <sphereGeometry args={[0.1, 10, 10]} />
            <meshBasicMaterial color="#fff3b0" toneMapped={false} />
          </mesh>

          {/* 鼓鼓囊囊的圣诞礼物麻袋 + 彩色礼盒 */}
          <mesh position={[0, 0.62, -0.48]} scale={[1.1, 0.92, 0.95]}>
            <dodecahedronGeometry args={[0.44, 1]} />
            <meshStandardMaterial color="#92400e" roughness={0.85} />
          </mesh>
          <mesh position={[-0.22, 0.92, -0.44]} rotation={[0.2, 0.3, 0.2]}>
            <boxGeometry args={[0.28, 0.28, 0.28]} />
            <meshStandardMaterial color="#2563eb" roughness={0.32} />
          </mesh>
          <mesh position={[0.2, 0.9, -0.52]} rotation={[-0.1, -0.4, 0.1]}>
            <boxGeometry args={[0.26, 0.26, 0.26]} />
            <meshStandardMaterial color="#16a34a" roughness={0.32} />
          </mesh>

          {/* 立体圣诞老人（红绒大衣 + 白毛领 + 白胡子 + 绒球红帽） */}
          <group position={[0, 0.56, 0.16]}>
            <mesh>
              <capsuleGeometry args={[0.22, 0.28, 8, 12]} />
              <meshStandardMaterial color="#dc2626" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.2, 0.06, 8, 16]} />
              <meshStandardMaterial color="#ffffff" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.42, 0]}>
              <sphereGeometry args={[0.16, 12, 12]} />
              <meshStandardMaterial color="#fed7aa" roughness={0.65} />
            </mesh>
            {/* 白胡子 */}
            <mesh position={[0, 0.32, 0.13]} rotation={[0.2, 0, 0]}>
              <coneGeometry args={[0.13, 0.24, 10]} />
              <meshStandardMaterial color="#ffffff" roughness={0.85} />
            </mesh>
            {/* 圣诞帽与白绒球 */}
            <mesh position={[0, 0.62, -0.04]} rotation={[-0.35, 0, 0]}>
              <coneGeometry args={[0.16, 0.38, 12]} />
              <meshStandardMaterial color="#dc2626" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.78, -0.18]}>
              <sphereGeometry args={[0.065, 8, 8]} />
              <meshStandardMaterial color="#ffffff" roughness={0.85} />
            </mesh>
          </group>
        </group>

        {/* 金色弯曲魔法缰绳 */}
        <mesh geometry={reinLeftGeo}>
          <meshBasicMaterial color="#ffe49e" transparent opacity={0.85} toneMapped={false} />
        </mesh>
        <mesh geometry={reinRightGeo}>
          <meshBasicMaterial color="#ffe49e" transparent opacity={0.85} toneMapped={false} />
        </mesh>

        {/* 4 只奔跑姿态的立体分叉鹿角驯鹿（2×2 编队，前排左侧红鼻鲁道夫） */}
        <AnimatedReindeer position={[-0.46, 0.32, 2.05]} phaseOffset={0.0} />
        <AnimatedReindeer position={[0.46, 0.32, 2.05]} phaseOffset={0.8} />
        <AnimatedReindeer position={[-0.44, 0.38, 3.95]} phaseOffset={1.6} isRudolph />
        <AnimatedReindeer position={[0.44, 0.38, 3.95]} phaseOffset={2.4} />
      </group>

      {/* 柔和星芒圆形魔法尾迹（使用星芒贴图，彻底消灭方块像素！） */}
      <points frustumCulled={false}>
        <bufferGeometry ref={trailGeoRef}>
          <bufferAttribute attach="attributes-position" args={[trailPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={sparkTex}
          color={theme.ribbonPrimary}
          size={1.05}
          transparent
          opacity={0.92}
          alphaTest={0.02}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
    </group>
  );
}
