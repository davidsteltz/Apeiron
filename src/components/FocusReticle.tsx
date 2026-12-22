export interface FocusReticlePulse {
  id: number;
  x: number;
  y: number;
  locked: boolean;
  focusDist: number;
  fStop: number;
}

interface FocusReticleProps {
  pulse: FocusReticlePulse | null;
  accentHex: string;
}

/**
 * Transient Leica-inspired optical corner-bracket focus reticle that blooms at the exact
 * tap/click point, confirms focal distance and aperture, and fades cleanly away.
 */
export function FocusReticle({pulse, accentHex}: FocusReticleProps) {
  if (!pulse) return null;

  const stroke = pulse.locked ? accentHex : 'rgba(207, 215, 230, 0.78)';

  return (
    <div
      key={pulse.id}
      data-testid="cinema-focus-reticle"
      aria-live="polite"
      className="fixed z-30 pointer-events-none select-none focus-reticle-pulse"
      style={{
        left: `${pulse.x}px`,
        top: `${pulse.y}px`,
      }}
    >
      <div className="relative -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
        <svg
          width="52"
          height="52"
          viewBox="0 0 52 52"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Four hairline viewfinder corner brackets */}
          <path d="M12 4H4V12" stroke={stroke} strokeWidth="1.2" strokeLinecap="square" />
          <path d="M40 4H48V12" stroke={stroke} strokeWidth="1.2" strokeLinecap="square" />
          <path d="M12 48H4V40" stroke={stroke} strokeWidth="1.2" strokeLinecap="square" />
          <path d="M40 48H48V40" stroke={stroke} strokeWidth="1.2" strokeLinecap="square" />
          {/* Precision center optical tick */}
          <line x1="26" y1="22" x2="26" y2="30" stroke={stroke} strokeWidth="1" opacity="0.85" />
          <line x1="22" y1="26" x2="30" y2="26" stroke={stroke} strokeWidth="1" opacity="0.85" />
        </svg>

        <div
          className="mt-1.5 whitespace-nowrap font-mono-tabular text-[10.5px] tracking-[0.03em] hud-text-shadow"
          style={{
            color: pulse.locked ? '#f4f6fa' : '#cfd7e6',
          }}
        >
          {pulse.locked ? (
            <>
              <span>{pulse.focusDist.toFixed(2)}m</span>
              <span aria-hidden="true" className="mx-1.5 text-white/35">
                ·
              </span>
              <span style={{color: accentHex}}>f/{pulse.fStop.toFixed(1)}</span>
            </>
          ) : (
            <span>Auto Focus</span>
          )}
        </div>
      </div>
    </div>
  );
}
