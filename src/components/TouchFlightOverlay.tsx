import {ChevronDown, ChevronUp} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {
  computeThumbStickAxes,
  EMPTY_TOUCH_FLIGHT,
  type TouchFlightInput,
} from '../fractal/touch';

interface TouchFlightOverlayProps {
  visible: boolean;
  onChangeFlight: (input: TouchFlightInput) => void;
}

const STICK_MAX_RADIUS = 38;

export function TouchFlightOverlay({
  visible,
  onChangeFlight,
}: TouchFlightOverlayProps) {
  const stickZoneRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef<{x: number; y: number}>({x: 0, y: 0});
  const flightRef = useRef<TouchFlightInput>({...EMPTY_TOUCH_FLIGHT});

  const [stickActive, setStickActive] = useState(false);
  const [rising, setRising] = useState(false);
  const [diving, setDiving] = useState(false);

  const emitFlight = (patch: Partial<TouchFlightInput>) => {
    const next: TouchFlightInput = {
      ...flightRef.current,
      ...patch,
    };
    flightRef.current = next;
    onChangeFlight(next);
  };

  // Clear active touch inputs cleanly if overlay hides or unmounts
  useEffect(() => {
    if (!visible) {
      stickPointerIdRef.current = null;
      setStickActive(false);
      setRising(false);
      setDiving(false);
      if (knobRef.current) {
        knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      flightRef.current = {...EMPTY_TOUCH_FLIGHT};
      onChangeFlight({...EMPTY_TOUCH_FLIGHT});
    }
  }, [visible, onChangeFlight]);

  useEffect(() => {
    return () => {
      onChangeFlight({...EMPTY_TOUCH_FLIGHT});
    };
  }, [onChangeFlight]);

  if (!visible) return null;

  const updateStickFromEvent = (clientX: number, clientY: number) => {
    const dx = clientX - stickCenterRef.current.x;
    const dy = clientY - stickCenterRef.current.y;
    const axes = computeThumbStickAxes(dx, dy, STICK_MAX_RADIUS);
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${axes.knobX.toFixed(1)}px, ${axes.knobY.toFixed(1)}px, 0px)`;
    }
    emitFlight({
      forward: axes.forward,
      right: axes.right,
      boost: axes.boost,
    });
  };

  const resetStick = () => {
    stickPointerIdRef.current = null;
    setStickActive(false);
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    emitFlight({forward: 0, right: 0, boost: 0});
  };

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = stickZoneRef.current;
    if (!el || stickPointerIdRef.current !== null) return;
    const rect = el.getBoundingClientRect();
    stickCenterRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };
    stickPointerIdRef.current = e.pointerId;
    setStickActive(true);
    el.setPointerCapture?.(e.pointerId);
    updateStickFromEvent(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromEvent(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    stickZoneRef.current?.releasePointerCapture?.(e.pointerId);
    resetStick();
  };

  const handleAltitudeDown =
    (dir: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      if (dir > 0) {
        setRising(true);
        setDiving(false);
      } else {
        setDiving(true);
        setRising(false);
      }
      emitFlight({up: dir});
    };

  const handleAltitudeUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setRising(false);
    setDiving(false);
    emitFlight({up: 0});
  };

  return (
    <div
      data-testid="touch-flight-overlay"
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none select-none"
    >
      {/* Left Floating Analog Flight Stick */}
      <div className="fixed left-4 sm:left-6 bottom-5 sm:bottom-6 pointer-events-auto">
        <div
          ref={stickZoneRef}
          data-testid="touch-thumbstick"
          role="application"
          aria-label="Touch flight joystick — drag to fly and strafe"
          onPointerDown={handleStickPointerDown}
          onPointerMove={handleStickPointerMove}
          onPointerUp={handleStickPointerUp}
          onPointerCancel={handleStickPointerUp}
          className={`relative flex h-24 w-24 items-center justify-center rounded-full border backdrop-blur-md touch-none transition-colors duration-150 ${
            stickActive
              ? 'border-[#e2a854]/65 bg-[#090b10]/65'
              : 'border-white/14 bg-[#090b10]/45'
          }`}
          style={{boxShadow: '0 8px 28px rgba(0, 0, 0, 0.35)'}}
        >
          {/* Subtle cardinal crosshairs */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-white/18"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 text-[9px] font-mono-tabular text-white/35"
          >
            ▲
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2.5 text-[9px] font-mono-tabular text-white/35"
          >
            ▼
          </span>

          {/* Responsive Thumb Puck */}
          <div
            ref={knobRef}
            className={`pointer-events-none h-10 w-10 rounded-full border backdrop-blur-sm transition-colors duration-150 ${
              stickActive
                ? 'border-[#e2a854] bg-[#e2a854]/30'
                : 'border-white/28 bg-white/12'
            }`}
            style={{
              willChange: 'transform',
              boxShadow: stickActive
                ? '0 0 18px rgba(226, 168, 84, 0.32)'
                : '0 4px 12px rgba(0, 0, 0, 0.35)',
            }}
          />
        </div>
      </div>

      {/* Right Floating Altitude Rocker (Rise / Dive) */}
      <div className="fixed right-4 sm:right-6 bottom-5 sm:bottom-6 flex flex-col gap-2 pointer-events-auto">
        <button
          type="button"
          data-testid="touch-rise-btn"
          aria-label="Hold to ascend"
          onPointerDown={handleAltitudeDown(1)}
          onPointerUp={handleAltitudeUp}
          onPointerCancel={handleAltitudeUp}
          className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md touch-none transition-colors duration-150 cursor-pointer ${
            rising
              ? 'border-[#e2a854] bg-[#e2a854]/28 text-[#f4f6fa]'
              : 'border-white/14 bg-[#090b10]/50 text-[#cfd7e6]'
          }`}
          style={{boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)'}}
        >
          <ChevronUp className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="touch-dive-btn"
          aria-label="Hold to dive"
          onPointerDown={handleAltitudeDown(-1)}
          onPointerUp={handleAltitudeUp}
          onPointerCancel={handleAltitudeUp}
          className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md touch-none transition-colors duration-150 cursor-pointer ${
            diving
              ? 'border-[#e2a854] bg-[#e2a854]/28 text-[#f4f6fa]'
              : 'border-white/14 bg-[#090b10]/50 text-[#cfd7e6]'
          }`}
          style={{boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)'}}
        >
          <ChevronDown className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
