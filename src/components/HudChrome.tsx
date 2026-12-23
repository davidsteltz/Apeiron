import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Frame,
  Gamepad2,
  HelpCircle,
  Link2,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {formatCoord} from '../fractal/math';
import type {CinemaFocusState} from '../fractal/progressive';
import type {FractalRealm} from '../fractal/realms';
import type {CameraTelemetry, GamepadConnectionInfo} from './FractalCanvas';

interface HudChromeProps {
  realm: FractalRealm;
  accentHex: string;
  telemetry: CameraTelemetry;
  gamepad: GamepadConnectionInfo;
  cinemaFocus: CinemaFocusState;
  linkCopied: boolean;
  muted: boolean;
  hudVisible: boolean;
  galleryMode: boolean;
  frameVisible: boolean;
  autoQuiet: boolean;
  paused: boolean;
  onClearFocus: () => void;
  onCopyShareLink: () => void;
  onCapturePostcard: () => void;
  onToggleFrame: () => void;
  onToggleGalleryMode: () => void;
  onToggleMute: () => void;
  onResetCamera: () => void;
  onOpenShortcuts: () => void;
  onTogglePause: () => void;
  onReturnToTitle: () => void;
}

export function HudChrome({
  realm,
  accentHex,
  telemetry,
  gamepad,
  cinemaFocus,
  linkCopied,
  muted,
  hudVisible,
  galleryMode,
  frameVisible,
  autoQuiet,
  paused,
  onClearFocus,
  onCopyShareLink,
  onCapturePostcard,
  onToggleFrame,
  onToggleGalleryMode,
  onToggleMute,
  onResetCamera,
  onOpenShortcuts,
  onTogglePause,
  onReturnToTitle,
}: HudChromeProps) {
  const showTopChrome = hudVisible && !paused;
  const chromeOpacityClass = galleryMode
    ? 'opacity-0 pointer-events-none'
    : autoQuiet
      ? 'opacity-28 hover:opacity-100 focus-within:opacity-100'
      : 'opacity-100';

  return (
    <>
      {/* Whisper-soft top edge vignette for effortless borderless text contrast */}
      {showTopChrome && !galleryMode && (
        <div
          aria-hidden="true"
          className={`fixed inset-x-0 top-0 z-15 h-28 pointer-events-none transition-opacity duration-500 ${
            autoQuiet ? 'opacity-35' : 'opacity-100'
          }`}
          style={{
            background:
              'linear-gradient(180deg, rgba(7, 9, 14, 0.56) 0%, rgba(7, 9, 14, 0.22) 56%, transparent 100%)',
            backdropFilter: 'blur(7px)',
            WebkitBackdropFilter: 'blur(7px)',
            maskImage:
              'linear-gradient(180deg, black 0%, rgba(0, 0, 0, 0.65) 45%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, black 0%, rgba(0, 0, 0, 0.65) 45%, transparent 100%)',
          }}
        />
      )}

      {/* Borderless Perimeter HUD */}
      {showTopChrome && (
        <div
          className={`fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-6 sm:px-9 pt-6 sm:pt-7 pointer-events-none transition-opacity duration-500 ${chromeOpacityClass}`}
        >
          {/* Top-Left Borderless Editorial Readout */}
          <div className="pointer-events-auto min-w-0 hud-text-shadow">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span
                className="font-editorial italic text-sm sm:text-[15px] tracking-[0.04em] shrink-0 transition-colors duration-700"
                style={{color: accentHex}}
              >
                {realm.plate}
              </span>
              <span className="font-editorial text-xl sm:text-[24px] font-medium text-[#f4f6fa] tracking-[-0.008em] leading-none truncate">
                {realm.name}
              </span>
              <span className="hidden md:inline text-[11px] font-mono-tabular text-[#a2aec3] tracking-[0.015em] whitespace-nowrap shrink-0">
                {realm.formula}
              </span>
              {gamepad.connected && (
                <span
                  data-testid="hud-gamepad-indicator"
                  title={`Controller connected: ${gamepad.name}`}
                  aria-label={`Controller connected: ${gamepad.name}`}
                  className="inline-flex items-center gap-1 text-[11px] font-mono-tabular shrink-0"
                  style={{color: accentHex}}
                >
                  <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">Controller</span>
                </span>
              )}
            </div>

            <div className="mt-1.5 hidden sm:flex items-center gap-2 text-[11px] font-mono-tabular tracking-[0.02em] text-[#b4bfd2]">
              <span>
                {formatCoord(telemetry.x)}
                <span aria-hidden="true" className="mx-1.5 text-white/25">
                  ·
                </span>
                {formatCoord(telemetry.y)}
                <span aria-hidden="true" className="mx-1.5 text-white/25">
                  ·
                </span>
                {formatCoord(telemetry.z)}
              </span>

              {cinemaFocus.locked && (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    /
                  </span>
                  <button
                    type="button"
                    data-testid="hud-focus-lock"
                    onClick={onClearFocus}
                    title="Release cinema focus back to auto"
                    className="inline-flex items-center gap-1 hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap"
                    style={{color: accentHex}}
                  >
                    <span>
                      f/{cinemaFocus.fStop.toFixed(1)} · {cinemaFocus.focusDist.toFixed(2)}m
                    </span>
                    <span aria-hidden="true" className="text-white/60 ml-0.5">
                      ×
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Top-Right Single Borderless Utility Strip */}
          <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-share-link-btn"
              aria-label={
                linkCopied ? 'Coordinate link copied' : 'Copy shareable coordinate link (L)'
              }
              title={linkCopied ? 'Link copied' : 'Copy coordinate link (L)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onCopyShareLink();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-sm text-[#dce3ef]/85 hover:text-white hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
              style={linkCopied ? {color: accentHex} : undefined}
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
              className="flex h-9 w-9 items-center justify-center rounded-sm hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
              style={{color: accentHex}}
            >
              <Camera className="h-4 w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-frame-toggle"
              aria-pressed={frameVisible}
              aria-label={frameVisible ? 'Hide viewfinder frame (F)' : 'Show viewfinder frame (F)'}
              title={frameVisible ? 'Hide viewfinder frame (F)' : 'Viewfinder frame (F)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFrame();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-sm text-[#dce3ef]/80 hover:text-white hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
              style={frameVisible ? {color: accentHex} : undefined}
            >
              <Frame className="h-4 w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-gallery-toggle"
              aria-pressed={galleryMode}
              aria-label="Enter Gallery Mode (G)"
              title="Gallery Mode — hide all UI (G)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleGalleryMode();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-sm text-[#dce3ef]/80 hover:text-white hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
            >
              <EyeOff className="h-4 w-4" />
            </button>

            <span aria-hidden="true" className="mx-1 h-3.5 w-px bg-white/15" />

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              title={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-sm text-[#dce3ef]/85 hover:text-white hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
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
              className="flex h-9 w-9 items-center justify-center rounded-sm text-[#dce3ef]/85 hover:text-white hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Controls & shortcuts (?)"
              title="Controls & shortcuts (?)"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenShortcuts();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-sm text-[#dce3ef]/85 hover:text-white hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
            >
              <HelpCircle className="h-4 w-4" />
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
              className="flex h-9 w-9 items-center justify-center rounded-sm text-[#dce3ef]/85 hover:text-white hover:bg-white/8 hover:backdrop-blur-md transition-all duration-150 cursor-pointer hud-text-shadow"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Subtle hover-reveal exit pill strictly in Gallery Mode */}
      {showTopChrome && galleryMode && (
        <div className="fixed bottom-4 inset-x-0 mx-auto w-fit z-30 opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300">
          <button
            type="button"
            data-testid="exit-gallery-btn"
            onClick={onToggleGalleryMode}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm text-xs font-mono-tabular tracking-[0.04em] text-[#e7ecf6] gallery-glass cursor-pointer whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5" style={{color: accentHex}} aria-hidden="true" />
            <span>Exit Gallery Mode (G)</span>
          </button>
        </div>
      )}

      {/* Archival Museum Catalog Pause Plate */}
      {paused && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{
            backgroundColor: 'rgba(6, 8, 13, 0.72)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
          }}
        >
          <div className="w-full max-w-md rounded-md gallery-glass p-7 sm:p-8">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <div
                  className="text-[11.5px] font-mono-tabular tracking-[0.06em]"
                  style={{color: accentHex}}
                >
                  Plate {realm.plate} · {realm.name}
                </div>
                <h2
                  id="pause-modal-title"
                  className="mt-1.5 font-editorial italic text-4xl font-normal text-[#f4f6fa] leading-none"
                >
                  Paused
                </h2>
              </div>
              <span className="font-mono-tabular text-[11px] text-[#8d99ae]">
                {realm.formula}
              </span>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-y-3.5 gap-x-6 border-y border-white/10 py-4 text-xs">
              <div>
                <dt className="text-[10.5px] font-mono-tabular text-[#8490a6] tracking-[0.06em]">
                  Coordinates
                </dt>
                <dd className="mt-1 font-mono-tabular text-[#e2e8f2]">
                  {formatCoord(telemetry.x)} · {formatCoord(telemetry.y)} ·{' '}
                  {formatCoord(telemetry.z)}
                </dd>
              </div>
              <div>
                <dt className="text-[10.5px] font-mono-tabular text-[#8490a6] tracking-[0.06em]">
                  Optical Focus
                </dt>
                <dd className="mt-1 font-mono-tabular text-[#e2e8f2]">
                  {cinemaFocus.locked
                    ? `f/${cinemaFocus.fStop.toFixed(1)} · ${cinemaFocus.focusDist.toFixed(2)}m`
                    : 'Auto Focus'}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="flex-1 px-4 py-2.5 rounded-sm font-medium text-sm text-[#0b0e14] transition-opacity duration-150 hover:opacity-92 whitespace-nowrap cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-2"
                style={{backgroundColor: accentHex, outlineColor: accentHex}}
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetCamera();
                  onTogglePause();
                }}
                className="px-4 py-2.5 rounded-sm bg-white/5 hover:bg-white/10 backdrop-blur-md text-[#edf0f5] border border-white/12 font-medium text-sm transition-all duration-150 whitespace-nowrap cursor-pointer"
              >
                Reset View
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="px-4 py-2.5 rounded-sm bg-transparent hover:bg-white/6 hover:backdrop-blur-md text-[#b8c1d1] hover:text-white border border-white/10 font-medium text-sm transition-all duration-150 whitespace-nowrap cursor-pointer"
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
