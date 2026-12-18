import {Camera, Check, Gamepad2, Link2, Pause, RotateCcw, Volume2, VolumeX} from 'lucide-react';
import {formatCoord} from '../fractal/math';
import type {CinemaFocusState} from '../fractal/progressive';
import type {FractalRealm} from '../fractal/realms';
import type {CameraTelemetry, GamepadConnectionInfo} from './FractalCanvas';

interface HudChromeProps {
  realm: FractalRealm;
  telemetry: CameraTelemetry;
  gamepad: GamepadConnectionInfo;
  cinemaFocus: CinemaFocusState;
  linkCopied: boolean;
  muted: boolean;
  hudVisible: boolean;
  paused: boolean;
  onClearFocus: () => void;
  onCopyShareLink: () => void;
  onCapturePostcard: () => void;
  onToggleMute: () => void;
  onResetCamera: () => void;
  onTogglePause: () => void;
  onReturnToTitle: () => void;
}

export function HudChrome({
  realm,
  telemetry,
  gamepad,
  cinemaFocus,
  linkCopied,
  muted,
  hudVisible,
  paused,
  onClearFocus,
  onCopyShareLink,
  onCapturePostcard,
  onToggleMute,
  onResetCamera,
  onTogglePause,
  onReturnToTitle,
}: HudChromeProps) {
  return (
    <>
      {/* Top Perimeter Clusters — pointer-events-none wrapper with interactive buttons only */}
      {hudVisible && !paused && (
        <div className="fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-5 pointer-events-none">
          {/* Top-Left Realm Readout */}
          <div
            className="pointer-events-auto min-w-0 rounded-lg px-3.5 sm:px-4 py-2 sm:py-2.5 border border-white/11"
            style={{
              backgroundColor: 'rgba(11, 14, 21, 0.84)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
            }}
          >
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span className="font-display text-sm sm:text-[15.5px] text-[#f4f6fa] tracking-[-0.015em] leading-tight truncate">
                {realm.name}
              </span>
              <span className="hidden sm:inline text-[11.5px] font-mono-tabular text-[#8f9bb0] tracking-[0.01em] whitespace-nowrap shrink-0">
                {realm.formula}
              </span>
              {gamepad.connected && (
                <span
                  data-testid="hud-gamepad-indicator"
                  title={`Controller connected: ${gamepad.name}`}
                  aria-label={`Controller connected: ${gamepad.name}`}
                  className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#e2a854] shrink-0"
                >
                  <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Controller</span>
                </span>
              )}
            </div>
            <div className="mt-1 hidden sm:flex items-center gap-1.5 text-[11px] font-mono-tabular tracking-[0.01em]">
              <span>
                <span className="text-[#79859c]">X </span>
                <span className="text-[#c8d1e1]">{formatCoord(telemetry.x)}</span>
              </span>
              <span aria-hidden="true" className="text-white/22">
                ·
              </span>
              <span>
                <span className="text-[#79859c]">Y </span>
                <span className="text-[#c8d1e1]">{formatCoord(telemetry.y)}</span>
              </span>
              <span aria-hidden="true" className="text-white/22">
                ·
              </span>
              <span>
                <span className="text-[#79859c]">Z </span>
                <span className="text-[#c8d1e1]">{formatCoord(telemetry.z)}</span>
              </span>
              <span aria-hidden="true" className="text-white/22">
                ·
              </span>
              <span>
                <span className="text-[#79859c]">Clearance </span>
                <span className="text-[#c8d1e1]">{telemetry.surfaceDistance.toFixed(2)}</span>
              </span>
              {cinemaFocus.locked && (
                <>
                  <span aria-hidden="true" className="text-white/22">
                    ·
                  </span>
                  <button
                    type="button"
                    data-testid="hud-focus-lock"
                    onClick={onClearFocus}
                    title="Click to release cinema focus back to auto"
                    className="text-[#e2a854] hover:text-[#f4d08c] transition-colors duration-150 cursor-pointer"
                  >
                    Focus {cinemaFocus.focusDist.toFixed(2)}m f/{cinemaFocus.fStop.toFixed(1)} ×
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Top-Right Compact Utility Buttons */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-share-link-btn"
              aria-label={linkCopied ? 'Coordinate link copied' : 'Copy shareable coordinate link (L)'}
              title={linkCopied ? 'Link copied' : 'Copy coordinate link (L)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onCopyShareLink();
              }}
              className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/11 transition-colors duration-150 cursor-pointer ${
                linkCopied
                  ? 'text-[#e2a854] border-[#e2a854]/45'
                  : 'text-[#dce3ef] hover:text-white hover:bg-[#19202e]'
              }`}
              style={{backgroundColor: 'rgba(11, 14, 21, 0.84)'}}
            >
              {linkCopied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Capture postcard (K)"
              title="Capture postcard (K)"
              onClick={(e) => {
                e.currentTarget.blur();
                onCapturePostcard();
              }}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/11 text-[#e2a854] hover:text-[#f4f6fa] hover:bg-[#19202e] transition-colors duration-150 cursor-pointer"
              style={{backgroundColor: 'rgba(11, 14, 21, 0.84)'}}
            >
              <Camera className="h-4 w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              title={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/11 text-[#dce3ef] hover:text-white hover:bg-[#19202e] transition-colors duration-150 cursor-pointer"
              style={{backgroundColor: 'rgba(11, 14, 21, 0.84)'}}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Reset camera position (R)"
              title="Reset camera position (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onResetCamera();
              }}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/11 text-[#dce3ef] hover:text-white hover:bg-[#19202e] transition-colors duration-150 cursor-pointer"
              style={{backgroundColor: 'rgba(11, 14, 21, 0.84)'}}
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause (Esc)"
              title="Pause (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/11 text-[#dce3ef] hover:text-white hover:bg-[#19202e] transition-colors duration-150 cursor-pointer"
              style={{backgroundColor: 'rgba(11, 14, 21, 0.84)'}}
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Single Focused Pause Modal */}
      {paused && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{backgroundColor: 'rgba(7, 9, 14, 0.78)'}}
        >
          <div
            className="w-full max-w-md rounded-xl border border-white/12 p-6 sm:p-7"
            style={{
              backgroundColor: '#10141e',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
            }}
          >
            <h2
              id="pause-modal-title"
              className="font-display text-2xl font-semibold text-[#f4f6fa]"
            >
              Paused
            </h2>
            <p className="mt-1.5 text-sm text-[#9aa5b8]">
              Flight controls are suspended while paused.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-3 border-y border-white/10 py-4">
              <div>
                <div className="text-[11px] text-[#8692a6]">Realm</div>
                <div className="mt-1 text-sm font-medium text-[#edf0f5] truncate">
                  {realm.name}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8692a6]">Clearance</div>
                <div className="mt-1 text-sm font-medium text-[#edf0f5] font-mono-tabular">
                  {telemetry.surfaceDistance.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8692a6]">Renderer</div>
                <div className="mt-1 text-sm font-medium text-[#edf0f5]">
                  WebGL 3D
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="flex-1 px-4 py-2.5 rounded-lg bg-[#e2a854] hover:bg-[#ebb76b] text-[#0c0e14] font-semibold text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a854]"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetCamera();
                  onTogglePause();
                }}
                className="px-4 py-2.5 rounded-lg bg-[#181e2c] hover:bg-[#222a3d] text-[#edf0f5] border border-white/12 font-medium text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                Reset View
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="px-4 py-2.5 rounded-lg bg-transparent hover:bg-white/8 text-[#b8c1d1] hover:text-white border border-white/10 font-medium text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
