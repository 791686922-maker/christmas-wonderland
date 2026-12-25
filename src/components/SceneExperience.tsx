import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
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
  isMobile: boolean;
  fireworkTrigger: number;
  handMotionRef: React.MutableRefObject<{ yaw: number; pitch: number; active: boolean }>;
}

export function SceneExperience({
  theme,
  isFormed,
  isMobile,
  fireworkTrigger,
  handMotionRef,
}: SceneExperienceProps) {
  const { size, camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const tmpKeyColor = useRef(new THREE.Color());
  const tmpRimColor = useRef(new THREE.Color());
  const lastPortraitRef = useRef<boolean | null>(null);

  const aspect = size.width / Math.max(size.height, 1);
  const isPortrait = aspect < 0.92;

  // 横竖屏切换或首次加载时，自动将相机调整到最适合当前比例的黄金构图机位
  useEffect(() => {
    if (lastPortraitRef.current === isPortrait) return;
    lastPortraitRef.current = isPortrait;

    const persp = camera as THREE.PerspectiveCamera;
    if (isPortrait) {
      // 手机竖屏：略微增大视场角并后撤机位，让整棵大树、礼盒山、小火车、雪人与驯鹿雪橇完整入画
      const narrowBoost = THREE.MathUtils.clamp((0.62 - aspect) * 28, 0, 10);
      persp.fov = 51;
      persp.position.set(0, 7.2, 62 + narrowBoost);
      persp.updateProjectionMatrix();
      if (controlsRef.current) {
        controlsRef.current.target.set(0, -0.4, 0);
        controlsRef.current.update();
      }
    } else {
      persp.fov = 43;
      persp.position.set(0, 5.4, 49.5);
      persp.updateProjectionMatrix();
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 1.35, 0);
        controlsRef.current.update();
      }
    }
  }, [isPortrait, aspect, camera]);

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
      <PerspectiveCamera
        makeDefault
        position={isPortrait ? [0, 7.2, 66] : [0, 5.4, 49.5]}
        fov={isPortrait ? 51 : 43}
        near={0.5}
        far={360}
      />

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        rotateSpeed={isMobile ? 0.78 : 0.95}
        zoomSpeed={isMobile ? 0.85 : 1.0}
        minDistance={isPortrait ? 22 : 18}
        maxDistance={isPortrait ? 96 : 76}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.54}
        autoRotate
        autoRotateSpeed={isFormed ? 0.42 : 0.32}
        target={isPortrait ? [0, -0.4, 0] : [0, 1.35, 0]}
      />

      {/* 柔和远景空气雾 */}
      <fog attach="fog" args={[theme.skyTop, isPortrait ? 78 : 62, isPortrait ? 175 : 148]} />

      {/* 柔和棚拍级本地环境贴图 */}
      <Environment resolution={isMobile ? 128 : 256} frames={1}>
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
      <AuroraSky theme={theme} isFormed={isFormed} isMobile={isMobile} />

      {/* 冬夜奇境 */}
      <WinterWonderland theme={theme} isFormed={isFormed} />

      {/* 宏伟高定 3D 圣诞树 */}
      <ChristmasTree theme={theme} isFormed={isFormed} isMobile={isMobile} />

      {/* 3D 高空烟花 */}
      <Fireworks triggerCount={fireworkTrigger} theme={theme} />

      {/* 移动端关闭离屏 4x MSAA，极大提升 iOS / 安卓流畅度并防止显存溢出 */}
      <EffectComposer multisampling={isMobile ? 0 : 4}>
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
