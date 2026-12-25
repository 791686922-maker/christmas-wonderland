/**
 * 移动端设备与视口能力检测
 */
export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isTouchUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|MicroMessenger/i.test(ua);
  const isSmallScreen = Math.min(window.innerWidth, window.innerHeight) <= 820 && 'ontouchstart' in window;
  return isTouchUA || isSmallScreen;
}
