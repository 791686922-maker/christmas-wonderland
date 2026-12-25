import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { TreeTheme } from '../themes';
import { AuroraSky } from './AuroraSky';
import { ChristmasTree } from './ChristmasTree';
import { WinterWonderland } from './WinterWonderland';
import { Fireworks } from './Fireworks';

interface SceneExperienceProps {
  theme: TreeTheme;
  isFormed: boolean;
  fireworkTrigger: number;
  handMotionRef: React.MutableRefObject<{ yaw: number; pitch: number; active: boolean }>;
}

export function SceneExperience({
  theme,
  isFormed,
  fireworkTrigger,
  handMotionRef,
}: SceneExperienceProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const tmpKeyColor = useRef(new THREE.Color());
  const tmpRimColor = useRef(new THREE.Color());

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerpRate = Math.min(dt * 3, 1);

    if (keyLightRef.current) {
      tmpKeyColor.current.set(theme.keyLight);
      keyLightRef.current.color.lerp(tmpKeyColor.current, lerpRate);
    }
    if (rimLightRef.current) {
      tmpRimColor.current.set(theme.rimLight);
      rimLightRef.current.color.lerp(tmpRimColor.current, lerpRate);
    }

    if (controlsRef.current) {
      const motion = handMotionRef.current;
      controlsRef.current.autoRotate = !motion.active;
      if (motion.active) {
        const currentAzimuth = controlsRef.current.getAzimuthalAngle();
        controlsRef.current.setAzimuthalAngle(currentAzimuth + motion.yaw * dt * 2.2);

        const currentPolar = controlsRef.current.getPolarAngle();
        const nextPolar = THREE.MathUtils.clamp(
          currentPolar + motion.pitch * dt * 1.15,
          Math.PI * 0.24,
          Math.PI * 0.56
        );
        controlsRef.current.setPolarAngle(nextPolar);
      }
      controlsRef.current.update();
    }
  });

  return (
    <>
      {/* 宏伟电影级黄金构图：顶部与标题完美留白，圣诞树雄伟居中，前方完整露出蒸汽小火车、暖灯木屋与雪人 */}
      <PerspectiveCamera makeDefault position={[0, 5.4, 49.5]} fov={43} near={0.5} far={340} />

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.055}
        minDistance={18}
        maxDistance={76}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.54}
        autoRotate
        autoRotateSpeed={isFormed ? 0.42 : 0.32}
        target={[0, 1.35, 0]}
      />

      {/* 柔和远景空气雾，让远方雪丘与极光夜空无缝融为一体 */}
      <fog attach="fog" args={[theme.skyTop, 62, 148]} />

      {/* 柔和棚拍级本地环境贴图 */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="ring"
          intensity={1.55}
          color="#fff4db"
          scale={28}
          position={[0, 18, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.85}
          color="#ffebc2"
          scale={[24, 16, 1]}
          position={[18, 6, 16]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          color="#9be3ff"
          scale={[24, 16, 1]}
          position={[-18, 8, 12]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.25}
          color="#dbeafe"
          scale={[30, 14, 1]}
          position={[0, 2, -20]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={0.95}
          color="#ffe9c7"
          scale={22}
          position={[0, -14, 4]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      {/* 层次丰富的冬夜布光 */}
      <ambientLight intensity={0.62} color="#cbdcf7" />
      <directionalLight ref={keyLightRef} position={[18, 26, 22]} intensity={2.45} color={theme.keyLight} />
      <directionalLight position={[-16, 12, 16]} intensity={1.15} color="#dcebff" />
      <pointLight ref={rimLightRef} position={[-20, 16, -16]} intensity={40} distance={75} decay={1.6} color={theme.rimLight} />
      <pointLight position={[0, -6, 18]} intensity={20} distance={54} decay={1.7} color="#fff2d6" />

      {/* 极光夜空、星海、流星雨、冰雪光环与飘雪 */}
      <AuroraSky theme={theme} isFormed={isFormed} />

      {/* 围绕主树的冬夜奇境（起伏雪丘、松林、暖灯木屋、绕树小火车、雪人、路灯、驯鹿雪橇） */}
      <WinterWonderland theme={theme} isFormed={isFormed} />

      {/* 更宏伟的高定 3D 圣诞树（树身小礼盒 + 3D 拐杖糖 + 小星星 + 金属球 + 星轨） */}
      <ChristmasTree theme={theme} isFormed={isFormed} />

      {/* 3D 高空烟花 */}
      <Fireworks triggerCount={fireworkTrigger} theme={theme} />

      {/* 克制精致的电影级辉光与柔和暗角 */}
      <EffectComposer multisampling={4}>
        <Bloom
          luminanceThreshold={0.94}
          luminanceSmoothing={0.28}
          intensity={0.76}
          radius={0.54}
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.24} darkness={0.56} />
      </EffectComposer>
    </>
  );
}
