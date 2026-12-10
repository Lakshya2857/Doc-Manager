import { useEffect, useState } from 'react';

export default function LoadingScreen({ onDone }) {
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const duration = 1250;
    const start = performance.now();
    let frameId;
    let timerId;

    const tick = (now) => {
      const elapsed = now - start;
      const ratio = Math.min(elapsed / duration, 1);
      // Smooth ease-out from 0 to 100
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      const next = Math.round(eased * 100);
      setProgress(next);

      if (ratio < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setProgress(100);
        timerId = setTimeout(() => {
          setFadeOut(true);
          setTimeout(onDone, 360);
        }, 160);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
    };
  }, [onDone]);

  return (
    <div className={`loading-screen ${fadeOut ? 'fade-out' : ''}`}>
      <div className="loading-center">
        <h1 className="loading-title">Doc Manager</h1>
        <div className="loading-percent">{progress}%</div>
        <div className="loading-bar-track">
          <div className="loading-bar-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  );
}
