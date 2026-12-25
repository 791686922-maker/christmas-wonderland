import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { THEMES, THEME_ORDER, type ThemeKey } from './themes';
import { SceneExperience } from './components/SceneExperience';
import type { GestureCommand } from './components/GestureController';
import { musicBox } from './utils/musicBox';
import { detectMobileDevice } from './utils/device';

// 仅在用户点击「隔空手势」时才按需下载 MediaPipe 手势识别库，极大加快首屏打开速度
const GestureController = lazy(() =>
  import('./components/GestureController').then((m) => ({ default: m.GestureController }))
);

function SparkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z" />
    </svg>
  );
}

function TreeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l5 7h-3l4 6h-4l3 4H7l3-4H6l4-6H7l5-7z" />
    </svg>
  );
}

function FireworkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />
    </svg>
  );
}

function HandIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 11V6a2 2 0 0 0-4 0v4" />
      <path d="M14 10V4a2 2 0 0 0-4 0v6" />
      <path d="M10 10.5V5a2 2 0 0 0-4 0v9" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-6.9-3.9L3.5 14a2 2 0 0 1 3.3-2.2L8 13" />
    </svg>
  );
}

function MusicIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function App() {
  const isMobile = useMemo(() => detectMobileDevice(), []);

  const [isFormed, setIsFormed] = useState(true);
  const [themeKey, setThemeKey] = useState<ThemeKey>('emerald');
  const [fireworkTrigger, setFireworkTrigger] = useState(0);
  const [gestureEnabled, setGestureEnabled] = useState(false);
  const [showGesturePanel, setShowGesturePanel] = useState(true);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [immersive, setImmersive] = useState(false);

  const [toast, setToast] = useState<{ text: string; visible: boolean }>({
    text: '',
    visible: false,
  });
  const toastTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const pointerDownPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handMotionRef = useRef({ yaw: 0, pitch: 0, active: false });
  const theme = THEMES[themeKey];

  const showToast = useCallback((text: string) => {
    setToast({ text, visible: true });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 2200);
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeKey((prev) => {
      const idx = THEME_ORDER.indexOf(prev);
      const nextKey = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      showToast(`主题 · ${THEMES[nextKey].name}`);
      return nextKey;
    });
  }, [showToast]);

  const triggerFireworks = useCallback(() => {
    setFireworkTrigger((c) => c + 1);
    musicBox.playFireworkSfx();
  }, []);

  const handleGestureCommand = useCallback(
    (cmd: GestureCommand, label: string) => {
      if (cmd === 'FORM') {
        setIsFormed(true);
        musicBox.playMagicChime(true);
        showToast(label);
      } else if (cmd === 'DISPERSE') {
        setIsFormed(false);
        musicBox.playMagicChime(false);
        showToast(label);
      } else if (cmd === 'FIREWORKS') {
        setFireworkTrigger((c) => c + 1);
        musicBox.playFireworkSfx();
        showToast(label);
      } else if (cmd === 'NEXT_THEME') {
        cycleTheme();
      }
    },
    [cycleTheme, showToast]
  );

  const toggleMusic = useCallback(async () => {
    if (musicBox.isPlaying()) {
      musicBox.stop(true);
      showToast('音乐已静音');
      return;
    }
    const ok = await musicBox.start(true);
    if (ok) {
      showToast('圣诞音乐已开启');
    }
  }, [showToast]);

  const toggleGesture = useCallback(() => {
    setGestureEnabled((prev) => {
      if (!prev) {
        setShowGesturePanel(true);
        return true;
      }
      if (!showGesturePanel) {
        setShowGesturePanel(true);
        return true;
      }
      showToast('已关闭隔空手势');
      return false;
    });
  }, [showGesturePanel, showToast]);

  // 订阅音频真实状态 + 桌面/iOS/微信交互自动解锁
  useEffect(() => {
    const unsub = musicBox.subscribe((playing) => {
      setMusicPlaying(playing);
    });

    void musicBox.start(false);

    const handleFirstInteraction = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-music-toggle="true"]')) return;
      void musicBox.unlockOnInteraction();
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('touchend', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });

    return () => {
      unsub();
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('touchend', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      musicBox.stop(false);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && immersive) {
        setImmersive(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsFormed((v) => {
          const next = !v;
          musicBox.playMagicChime(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [immersive]);

  // 兼容手机端与桌面端的画布双击放烟花（不干扰拖拽旋转和双指缩放）
  const handleCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleCanvasPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!e.isPrimary) return;
      const moveDist = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y
      );
      if (moveDist > 16) return;

      const now = performance.now();
      const prev = lastTapRef.current;
      const tapDist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
      if (now - prev.time < 340 && tapDist < 36) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        triggerFireworks();
        showToast('圣诞烟花绽放');
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    },
    [triggerFireworks, showToast]
  );

  return (
    <div
      className="app-root"
      style={
        {
          '--accent-primary': theme.accentHex,
          '--accent-secondary': theme.accentSecondary,
          '--accent-border': theme.accentBorder,
        } as React.CSSProperties
      }
    >
      {/* 3D 全屏画布（单指拖拽旋转、双指捏合缩放、双击放烟花） */}
      <div
        className="canvas-layer"
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
      >
        <Canvas
          dpr={isMobile ? [1, 1.5] : [1, 2]}
          gl={{
            antialias: !isMobile,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.06,
          }}
        >
          <SceneExperience
            theme={theme}
            isFormed={isFormed}
            isMobile={isMobile}
            fireworkTrigger={fireworkTrigger}
            handMotionRef={handMotionRef}
          />
        </Canvas>
      </div>

      {/* 顶部克制优雅的节日标题 */}
      <header className={`hero-header ${immersive ? 'hidden' : ''}`}>
        <h1 className="hero-title">MERRY CHRISTMAS</h1>
        <div className="hero-divider" />
      </header>

      {/* 动态手势/交互反馈提示 */}
      <div className={`gesture-toast ${toast.visible ? '' : 'hidden'}`}>{toast.text}</div>

      {/* AI 隔空手势控制器（点击开启时才按需加载，不拖慢首屏） */}
      {gestureEnabled && (
        <Suspense fallback={null}>
          <GestureController
            enabled={gestureEnabled}
            showPanel={showGesturePanel && !immersive}
            isMobile={isMobile}
            onHidePanel={() => {
              setShowGesturePanel(false);
              showToast('手势仍在后台生效');
            }}
            onCommand={handleGestureCommand}
            handMotionRef={handMotionRef}
          />
        </Suspense>
      )}

      {/* 底部磨砂玻璃控制栏（桌面端单排胶囊，手机端自动变为不裁切的 2×3 精致面板） */}
      <nav className={`control-dock ${immersive ? 'hidden' : ''}`} aria-label="圣诞树控制栏">
        <button
          type="button"
          className="dock-btn primary"
          onClick={() => {
            setIsFormed((v) => {
              const next = !v;
              musicBox.playMagicChime(next);
              showToast(next ? '万星归树' : '星云绽放');
              return next;
            });
          }}
        >
          {isFormed ? <SparkIcon /> : <TreeIcon />}
          <span>{isFormed ? '星云绽放' : '聚合成树'}</span>
        </button>

        <div className="dock-sep" />

        <button type="button" className="dock-btn" onClick={cycleTheme}>
          <span className="theme-dot" style={{ background: theme.accentHex, color: theme.accentHex }} />
          <span>{theme.name}</span>
        </button>

        <button
          type="button"
          className="dock-btn"
          onClick={() => {
            triggerFireworks();
            showToast('圣诞烟花绽放');
          }}
        >
          <FireworkIcon />
          <span>烟花</span>
        </button>

        <button
          type="button"
          className={`dock-btn ${gestureEnabled ? 'active' : ''}`}
          onClick={toggleGesture}
        >
          <HandIcon />
          <span>{gestureEnabled ? (showGesturePanel ? '关闭手势' : '显示手势') : '隔空手势'}</span>
        </button>

        <button
          type="button"
          data-music-toggle="true"
          className={`dock-btn ${musicPlaying ? 'active' : ''}`}
          onClick={() => {
            void toggleMusic();
          }}
        >
          <MusicIcon />
          <span>{musicPlaying ? '静音' : '音乐'}</span>
        </button>

        <div className="dock-sep" />

        <button type="button" className="dock-btn" onClick={() => setImmersive(true)}>
          <EyeOffIcon />
          <span>纯净观景</span>
        </button>
      </nav>

      {/* 纯净模式恢复按钮 */}
      {immersive && (
        <button type="button" className="wake-btn" onClick={() => setImmersive(false)}>
          显示菜单
        </button>
      )}
    </div>
  );
}
