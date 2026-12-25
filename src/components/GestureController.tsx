import { useEffect, useRef, useState } from 'react';
import { DrawingUtils, FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

export type GestureCommand = 'FORM' | 'DISPERSE' | 'FIREWORKS' | 'NEXT_THEME';

interface GestureControllerProps {
  enabled: boolean;
  showPanel: boolean;
  isMobile?: boolean;
  onHidePanel: () => void;
  onCommand: (cmd: GestureCommand, label: string) => void;
  handMotionRef: React.MutableRefObject<{ yaw: number; pitch: number; active: boolean }>;
}

const GESTURE_LABELS: Record<string, string> = {
  Closed_Fist: '✊ 万星归树',
  Open_Palm: '🖐️ 星云绽放',
  Victory: '✌️ 烟花绽放',
  Thumb_Up: '👍 切换主题',
};

export function GestureController({
  enabled,
  showPanel,
  isMobile = false,
  onHidePanel,
  onCommand,
  handMotionRef,
}: GestureControllerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [statusText, setStatusText] = useState('正在唤醒手势识别...');

  useEffect(() => {
    if (!enabled) {
      handMotionRef.current = { yaw: 0, pitch: 0, active: false };
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let recognizer: GestureRecognizer | null = null;

    // 帧稳定投票与冷却防抖
    let candidateName = '';
    let candidateStreak = 0;
    let lastTreeState: 'FORM' | 'DISPERSE' | null = null;
    let lastFireworkAt = 0;
    let lastThemeAt = 0;
    let smoothYaw = 0;
    let smoothPitch = 0;

    const init = async () => {
      setStatus('loading');
      setStatusText('加载手势引擎...');

      try {
        let vision;
        try {
          vision = await FilesetResolver.forVisionTasks('/wasm');
        } catch {
          vision = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
          );
        }

        if (cancelled) return;

        const createWithModel = async (modelAssetPath: string, delegate: 'GPU' | 'CPU') =>
          GestureRecognizer.createFromOptions(vision, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO',
            numHands: 1,
          });

        try {
          recognizer = await createWithModel('/models/gesture_recognizer.task', 'GPU');
        } catch {
          try {
            recognizer = await createWithModel('/models/gesture_recognizer.task', 'CPU');
          } catch {
            recognizer = await createWithModel(
              'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
              'GPU'
            );
          }
        }

        if (cancelled) {
          recognizer.close();
          return;
        }

        setStatusText('请求摄像头权限...');
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('当前环境不支持摄像头');
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: isMobile
            ? { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' }
            : { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        setStatus('ready');
        setStatusText('已就绪 · 请向镜头展示手势');

        let lastVideoTime = -1;
        let lastInferAt = 0;
        const inferIntervalMs = isMobile ? 55 : 0;

        const loop = () => {
          if (cancelled || !recognizer || !videoRef.current) return;
          const v = videoRef.current;
          const now = performance.now();

          if (
            v.readyState >= 2 &&
            v.videoWidth > 0 &&
            v.currentTime !== lastVideoTime &&
            now - lastInferAt >= inferIntervalMs
          ) {
            lastVideoTime = v.currentTime;
            lastInferAt = now;
            const results = recognizer.recognizeForVideo(v, now);

            // 绘制摄像头小窗骨架预览
            const canvas = canvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext('2d');
              if (ctx) {
                if (canvas.width !== v.videoWidth || canvas.height !== v.videoHeight) {
                  canvas.width = v.videoWidth;
                  canvas.height = v.videoHeight;
                }
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                if (results.landmarks?.length) {
                  const drawer = new DrawingUtils(ctx);
                  for (const lm of results.landmarks) {
                    drawer.drawConnectors(lm, GestureRecognizer.HAND_CONNECTIONS, {
                      color: '#f6d365',
                      lineWidth: 2.5,
                    });
                    drawer.drawLandmarks(lm, {
                      color: '#ffffff',
                      radius: 3,
                    });
                  }
                }
              }
            }

            // 手掌空间位移驱动 3D 视角旋转与俯仰
            if (results.landmarks?.length) {
              const palm = results.landmarks[0][9]; // 中指掌指关节（手心中心）
              const rawYaw = (0.5 - palm.x) * 2.4;
              const rawPitch = (palm.y - 0.5) * 1.4;
              const deadYaw = Math.abs(rawYaw) > 0.16 ? rawYaw : 0;
              const deadPitch = Math.abs(rawPitch) > 0.14 ? rawPitch : 0;
              smoothYaw += (deadYaw - smoothYaw) * 0.18;
              smoothPitch += (deadPitch - smoothPitch) * 0.18;
              handMotionRef.current = {
                yaw: smoothYaw,
                pitch: smoothPitch,
                active: true,
              };
            } else {
              smoothYaw *= 0.85;
              smoothPitch *= 0.85;
              handMotionRef.current = {
                yaw: smoothYaw,
                pitch: smoothPitch,
                active: Math.abs(smoothYaw) > 0.02 || Math.abs(smoothPitch) > 0.02,
              };
            }

            // 手势识别与防抖触发
            const topGesture = results.gestures?.[0]?.[0];
            if (topGesture && topGesture.score > 0.52 && GESTURE_LABELS[topGesture.categoryName]) {
              const name = topGesture.categoryName;
              if (name === candidateName) {
                candidateStreak += 1;
              } else {
                candidateName = name;
                candidateStreak = 1;
              }

              if (candidateStreak >= 4) {
                setStatusText(`识别中 · ${GESTURE_LABELS[name]}`);

                if (name === 'Closed_Fist' && lastTreeState !== 'FORM') {
                  lastTreeState = 'FORM';
                  onCommandRef.current('FORM', '✊ 万星归树');
                } else if (name === 'Open_Palm' && lastTreeState !== 'DISPERSE') {
                  lastTreeState = 'DISPERSE';
                  onCommandRef.current('DISPERSE', '🖐️ 星云绽放');
                } else if (name === 'Victory' && now - lastFireworkAt > 2000) {
                  lastFireworkAt = now;
                  onCommandRef.current('FIREWORKS', '✌️ 圣诞烟花绽放');
                } else if (name === 'Thumb_Up' && now - lastThemeAt > 2400) {
                  lastThemeAt = now;
                  onCommandRef.current('NEXT_THEME', '👍 切换主题配色');
                }
              }
            } else {
              candidateName = '';
              candidateStreak = 0;
              if (results.landmarks?.length) {
                setStatusText('👋 移动手掌旋转视角');
              } else {
                setStatusText('已就绪 · 请向镜头展示手势');
              }
            }
          }

          rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '无法开启摄像头';
        setStatus('error');
        setStatusText(msg.includes('Permission') || msg.includes('NotAllowed') ? '未获得摄像头权限' : '手势启动失败，请检查摄像头');
      }
    };

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      handMotionRef.current = { yaw: 0, pitch: 0, active: false };
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (recognizer) {
        recognizer.close();
      }
    };
  }, [enabled, handMotionRef, isMobile]);

  if (!enabled) return null;

  return (
    <div
      className="gesture-card"
      style={
        showPanel
          ? undefined
          : {
              opacity: 0,
              pointerEvents: 'none',
              transform: 'translateX(-50%) translateY(16px)',
            }
      }
    >
      <div className="gesture-preview-wrap">
        <video ref={videoRef} className="gesture-video" playsInline muted autoPlay />
        <canvas ref={canvasRef} className="gesture-canvas" />
      </div>

      <div className="gesture-guide">
        <div className="gesture-guide-header">
          <div className="gesture-status-pill">
            <span className={`status-dot ${status}`} />
            <span>{statusText}</span>
          </div>
          <button
            type="button"
            className="gesture-close"
            onClick={onHidePanel}
            title="收起手势窗口（手势仍在后台生效）"
          >
            ×
          </button>
        </div>

        <div className="gesture-grid">
          <div className="gesture-item">✊ 握拳 · 聚合成树</div>
          <div className="gesture-item">🖐️ 张掌 · 星云绽放</div>
          <div className="gesture-item">👋 移掌 · 旋转视角</div>
          <div className="gesture-item">✌️ 比耶 · 绽放烟花</div>
          <div className="gesture-item">👍 点赞 · 切换主题</div>
        </div>
      </div>
    </div>
  );
}
