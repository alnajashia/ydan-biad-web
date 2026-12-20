import { useEffect, useRef } from 'react';

// Reusable Lottie player (Ahmed 2026-12-20): original flat brand
// animations (#F05A1A / #0D9488) from src/assets/lottie/.
// - The light SVG build is imported lazily, so lottie-web lands in its
//   own chunk and never weighs down pages that show no animation.
// - prefers-reduced-motion: no playback, the final frame is shown as a
//   still illustration instead.
// - The animation instance is destroyed on unmount.
export default function LottieAnimation({
  animationData,
  loop = true,
  autoplay = true,
  className = '',
  style,
  label,
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    let animation = null;
    let cancelled = false;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    import('lottie-web/build/player/esm/lottie_light.min.js')
      .then(({ default: lottie }) => {
        if (cancelled || !containerRef.current) return;
        animation = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: reducedMotion ? false : loop,
          autoplay: reducedMotion ? false : autoplay,
          // Clone: lottie-web annotates the data object it is given, and
          // the imported JSON module is shared between mounts.
          animationData: JSON.parse(JSON.stringify(animationData)),
        });
        if (reducedMotion) {
          const showFinalFrame = () => {
            animation?.goToAndStop(Math.max(animation.totalFrames - 1, 0), true);
          };
          animation.addEventListener('DOMLoaded', showFinalFrame);
        }
      })
      .catch(() => {
        // Decorative only: if the player chunk fails to load, the page
        // simply shows no animation.
      });

    return () => {
      cancelled = true;
      animation?.destroy();
      animation = null;
    };
  }, [animationData, loop, autoplay]);

  return (
    <div
      ref={containerRef}
      className={`lottie-anim ${className}`.trim()}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
