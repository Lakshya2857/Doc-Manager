import { useEffect, useState } from 'react';

const TITLE_LETTERS = 'Doc Manager'.split('');

export default function LoadingScreen({ onDone }) {
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const duration = 900;
    const start = performance.now();
    let frameId;
    let timerId;

    const tick = (now) => {
      const elapsed = now - start;
      const ratio = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - ratio, 2.3);
      const next = Math.round(eased * 100);
      setProgress(next);

      if (ratio < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setProgress(100);
        timerId = setTimeout(() => {
          setFadeOut(true);
          setTimeout(onDone, 340);
        }, 120);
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
      <div className="loading-aura" aria-hidden="true" />

      <div className="loading-rings" aria-hidden="true">
        <span className="loading-orbit orbit-1" />
        <span className="loading-orbit orbit-2" />
        <span className="loading-ring ring-1" />
        <span className="loading-ring ring-2" />
      </div>

      <div className="loading-center">
        <div className="loading-logo-mark" aria-hidden="true">
          <span className="loading-logo-core" />
        </div>

        <h1 className="loading-title" aria-label="Doc Manager">
          {TITLE_LETTERS.map((ch, idx) => (
            <span
              key={idx}
              className="loading-char"
              style={{ animationDelay: `${idx * 24}ms` }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </h1>

        <div className="loading-percent">
          <span>{progress}</span>
          <span className="loading-percent-unit">%</span>
        </div>

        <div className="loading-bar-track">
          <div className="loading-bar-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  );
}
