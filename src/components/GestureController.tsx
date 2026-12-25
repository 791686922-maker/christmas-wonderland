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

const MODEL_CACHE_NAME = 'christmas-gesture-model-v1';
const MODEL_URL = '/models/gesture_recognizer.task';

/**
 * 带浏览器持久化缓存与实时进度回调的模型下载器：
 * 首次下载后存入 Cache Storage，第二次点开手势直接本地秒开零等待
 */
async function loadModelBufferWithProgress(
  onProgress: (pct: number) => void,
  signal: AbortSignal
): Promise<Uint8Array> {
  // 1. 优先读浏览器本地持久化缓存
  if ('caches' in window) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(MODEL_URL);
      if (cached && cached.ok) {
        onProgress(100);
        return new Uint8Array(await cached.arrayBuffer());
      }
    } catch {
      // 隐私模式或受限容器可能禁用了 Cache API，继续走网络拉取
    }
  }

  const response = await fetch(MODEL_URL, { signal, cache: 'force-cache' });
  if (!response.ok) {
    throw new Error(`模型下载失败 (${response.status})`);
  }

  const headerBytes = Number(response.headers.get('content-length') || 0);
  // 浏览器 fetch 流会自动解压 gzip，已知模型解压后精确为 8,373,440 字节，避免进度条提前卡在 99%
  const expectedBytes = Math.max(headerBytes, 8_373_440);
  const reader = response.body?.getReader();

  let buffer: Uint8Array;
  if (!reader) {
    buffer = new Uint8Array(await response.arrayBuffer());
    onProgress(100);
  } else {
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        onProgress(Math.min(99, Math.round((received / expectedBytes) * 100)));
      }
    }
    buffer = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }
    onProgress(100);
  }

  // 写入持久化缓存供下次秒开
  if ('caches' in window) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const copy = new Uint8Array(buffer.byteLength);
      copy.set(buffer);
      await cache.put(
        MODEL_URL,
        new Response(copy.buffer, {
          headers: { 'content-type': 'application/octet-stream' },
        })
      );
    } catch {
      // 忽略缓存写入配额失败
    }
  }

  return buffer;
}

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
  const [statusText, setStatusText] = useState('开启摄像头...');

  useEffect(() => {
    if (!enabled) {
      handMotionRef.current = { yaw: 0, pitch: 0, active: false };
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let recognizer: GestureRecognizer | null = null;
    const abortCtrl = new AbortController();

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
      setStatusText('开启摄像头...');

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('当前浏览器不支持摄像头，请改用 Safari / Chrome');
        }

        let cameraReady = false;
        let latestPct = 0;

        // 1. 立即并行启动：在用户点击手势有效期内立刻申请摄像头 + 并行拉取 WASM 与模型
        const cameraPromise = navigator.mediaDevices.getUserMedia({
          video: isMobile
            ? { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' }
            : { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: false,
        });

        const wasmPromise = FilesetResolver.forVisionTasks('/wasm');
        const modelPromise = loadModelBufferWithProgress((pct) => {
          latestPct = pct;
          if (!cancelled && cameraReady) {
            setStatusText(pct >= 100 ? '初始化手势引擎...' : `下载手势模型 ${pct}%`);
          }
        }, abortCtrl.signal);

        // 先等摄像头连上并立即显示实时画面，消除干等焦虑
        stream = await cameraPromise;
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        cameraReady = true;
        setStatusText(latestPct >= 100 ? '初始化手势引擎...' : `下载手势模型 ${latestPct}%`);

        // 2. 等待 WASM 运行时和模型二进制并行加载完毕（不重复下载）
        const [vision, modelBuffer] = await Promise.all([wasmPromise, modelPromise]);
        if (cancelled) return;

        setStatusText('初始化手势引擎...');

        // 3. 手机端直接使用稳定的 CPU(WASM) 推理，避免与 Three.js 争夺 WebGL 上下文导致 iOS 卡死
        const createRecognizer = async (delegate: 'GPU' | 'CPU') => {
          const bufCopy = new Uint8Array(modelBuffer.byteLength);
          bufCopy.set(modelBuffer);
          return GestureRecognizer.createFromOptions(vision, {
            baseOptions: {
              modelAssetBuffer: bufCopy,
              delegate,
            },
            runningMode: 'VIDEO',
            numHands: 1,
          });
        };

        if (isMobile) {
          recognizer = await createRecognizer('CPU');
        } else {
          try {
            recognizer = await createRecognizer('GPU');
          } catch {
            recognizer = await createRecognizer('CPU');
          }
        }

        if (cancelled) {
          recognizer.close();
          return;
        }

        setStatus('ready');
        setStatusText('已就绪 · 请向镜头展示手势');

        let lastVideoTime = -1;
        let lastInferAt = 0;
        const inferIntervalMs = isMobile ? 65 : 0;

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

            if (results.landmarks?.length) {
              const palm = results.landmarks[0][9];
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
        if (cancelled || abortCtrl.signal.aborted) return;
        const msg = err instanceof Error ? err.message : '无法开启摄像头';
        setStatus('error');
        if (msg.includes('Permission') || msg.includes('NotAllowed')) {
          setStatusText('未获得摄像头权限');
        } else if (msg.includes('NotFound')) {
          setStatusText('未检测到可用摄像头');
        } else {
          setStatusText(msg.length > 26 ? '加载超时，请重试' : msg);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      abortCtrl.abort();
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
