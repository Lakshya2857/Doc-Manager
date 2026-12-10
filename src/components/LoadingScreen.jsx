import { useEffect, useState } from 'react';

const TITLE_LETTERS = 'Doc Manager'.split('');

export default function LoadingScreen({ onDone }) {
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const duration = 1550;
    const start = performance.now();
    let frameId;
    let timerId;

    const tick = (now) => {
      const elapsed = now - start;
      const ratio = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - ratio, 2.4);
      const next = Math.round(eased * 100);
      setProgress(next);

      if (ratio < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setProgress(100);
        timerId = setTimeout(() => {
          setFadeOut(true);
          setTimeout(onDone, 520);
        }, 180);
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
      <div className="loading-rings" aria-hidden="true">
        <span className="loading-ring ring-1" />
        <span className="loading-ring ring-2" />
        <span className="loading-ring ring-3" />
      </div>

      <div className="loading-center">
        <h1 className="loading-title" aria-label="Doc Manager">
          {TITLE_LETTERS.map((ch, idx) => (
            <span
              key={idx}
              className="loading-char"
              style={{ animationDelay: `${idx * 35}ms` }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </h1>
        <div className="loading-percent">{progress}%</div>
        <div className="loading-bar-track">
          <div className="loading-bar-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  );
}
