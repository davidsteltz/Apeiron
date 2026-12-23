import {Compass, Gamepad2, Keyboard, Sliders, X} from 'lucide-react';
import type {FlightSettings} from './FractalCanvas';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accentHex: string;
  flightSettings: FlightSettings;
  onChangeFlightSettings: (next: FlightSettings) => void;
  flightSpeed: number;
  onChangeFlightSpeed: (speed: number) => void;
  gamepadConnected: boolean;
}

export function ShortcutsModal({
  isOpen,
  onClose,
  accentHex,
  flightSettings,
  onChangeFlightSettings,
  flightSpeed,
  onChangeFlightSpeed,
  gamepadConnected,
}: ShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      style={{
        backgroundColor: 'rgba(6, 8, 13, 0.78)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-md gallery-glass p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <span
              className="text-[11px] font-mono-tabular tracking-[0.06em]"
              style={{color: accentHex}}
            >
              Fractalfold Navigation
            </span>
            <h2
              id="shortcuts-modal-title"
              className="mt-0.5 font-editorial italic text-2xl sm:text-3xl text-[#f4f6fa] leading-tight"
            >
              Controls & Shortcuts
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog (Esc)"
            className="flex h-8 w-8 items-center justify-center rounded-sm text-[#9aa6bc] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick Flight Preferences */}
        <div className="mt-5 rounded-sm bg-white/4 border border-white/8 p-4">
          <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#a6b2c6]">
            <Sliders className="h-3.5 w-3.5" style={{color: accentHex}} aria-hidden="true" />
            <span className="tracking-[0.04em] uppercase text-[10.5px]">Live Flight Tuning</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8c97aa]">Thrust Speed</span>
              <div className="inline-flex rounded-sm border border-white/10 p-0.5 bg-black/25">
                {[0.75, 1.0, 1.35, 1.8].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onChangeFlightSpeed(s)}
                    className={`px-2.5 py-1 text-xs font-mono-tabular rounded-xs transition-colors cursor-pointer ${
                      Math.abs(flightSpeed - s) < 0.1
                        ? 'bg-white/15 text-white font-medium shadow-xs'
                        : 'text-[#8592a8] hover:text-white'
                    }`}
                  >
                    {s.toFixed(2).replace(/\.?0+$/, '')}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8c97aa]">Invert Y</span>
              <button
                type="button"
                onClick={() =>
                  onChangeFlightSettings({
                    ...flightSettings,
                    invertY: !flightSettings.invertY,
                  })
                }
                className={`px-3 py-1 text-xs font-mono-tabular rounded-sm border transition-colors cursor-pointer ${
                  flightSettings.invertY
                    ? 'border-white/25 text-white bg-white/12'
                    : 'border-white/10 text-[#8592a8] hover:text-white bg-black/25'
                }`}
              >
                {flightSettings.invertY ? 'Inverted' : 'Standard'}
              </button>
            </div>
          </div>
        </div>

        {/* Shortcuts Grid */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Flight Navigation */}
          <div>
            <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#a6b2c6] pb-2 border-b border-white/8">
              <Compass className="h-3.5 w-3.5" style={{color: accentHex}} aria-hidden="true" />
              <span className="tracking-[0.04em] uppercase text-[10.5px]">Flight & Camera</span>
            </div>

            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Fly Forward / Strafe</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  W · A · S · D
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Rise & Dive Vertically</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  Space / C · E / Q
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Boost Flight Speed</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  Shift
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Look & Orbit Pan</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  Click & Drag
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Glide Dolly In / Out</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  Scroll Wheel
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Cinema Focus Pull (Rack Bokeh)</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  Click Any Surface
                </dd>
              </div>
            </dl>
          </div>

          {/* Exhibition Hotkeys */}
          <div>
            <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#a6b2c6] pb-2 border-b border-white/8">
              <Keyboard className="h-3.5 w-3.5" style={{color: accentHex}} aria-hidden="true" />
              <span className="tracking-[0.04em] uppercase text-[10.5px]">Exhibition Hotkeys</span>
            </div>

            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Select Plates I–IV</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  1 · 2 · 3 · 4
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Cycle Orbit & Infinite Dive</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  O
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Gallery Mode (Full Bleed)</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  G
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Viewfinder Framing Grid</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  F
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Capture High-Res Postcard</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  K
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Copy Shareable Coordinates</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  L
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Toggle Control Drawer</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  H
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Reset Camera to Spawn</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  R
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Mute / Unmute Audio</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  M
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#8e9bb0]">Pause / Resume</dt>
                <dd className="font-mono-tabular text-[#f0f4fa] bg-white/6 px-1.5 py-0.5 rounded-xs">
                  P · Esc
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Gamepad Section */}
        <div className="mt-6 pt-4 border-t border-white/8 flex items-center justify-between text-xs text-[#828ea2] font-mono-tabular">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-3.5 w-3.5" style={{color: accentHex}} aria-hidden="true" />
            <span>
              {gamepadConnected
                ? 'Gamepad Active: Left Stick Fly · Right Stick Look · Triggers Rise/Sink'
                : 'Connect any Bluetooth or USB Gamepad for analog flight'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-sm bg-white/10 hover:bg-white/15 text-white transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
