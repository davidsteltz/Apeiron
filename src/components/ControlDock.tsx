import {Gamepad2, RotateCcw, X} from 'lucide-react';
import type {MotionMode} from '../fractal/dive';
import {
  ATMOSPHERE_PRESETS,
  COLOR_PALETTES,
  SURFACE_MATERIALS,
  applyAtmospherePreset,
  applyPalettePreset,
  getRealmNativeMaterialLabel,
  type EnvironmentSettings,
  type PalettePresetId,
} from '../fractal/environment';
import type {CinemaFocusState} from '../fractal/progressive';
import {
  FRACTAL_REALMS,
  type FractalParams,
  type FractalRealm,
  type RealmId,
} from '../fractal/realms';
import {getVistasForRealm, type CuratedVista} from '../fractal/vistas';
import type {FlightSettings, GamepadConnectionInfo} from './FractalCanvas';

export type DockTab = 'realms' | 'shape' | 'environment' | 'controls';

interface SculptPreset {
  id: string;
  name: string;
  power: number;
  scale: number;
}

function getSculptPresetsForRealm(realmId: RealmId): readonly SculptPreset[] {
  switch (realmId) {
    case 'mandelbulb':
      return [
        {id: 'chamber', name: 'Chambered', power: 6.2, scale: 1.0},
        {id: 'classic', name: 'Balanced', power: 8.0, scale: 1.0},
        {id: 'filigree', name: 'Filigree', power: 10.5, scale: 1.0},
        {id: 'coral', name: 'Deep Coral', power: 13.0, scale: 1.0},
      ];
    case 'menger':
      return [
        {id: 'monolith', name: 'Monolith', power: 1.0, scale: 2.7},
        {id: 'vault', name: 'Vaulted', power: 1.0, scale: 3.0},
        {id: 'lattice', name: 'Lattice', power: 1.0, scale: 3.25},
        {id: 'porous', name: 'Honeycomb', power: 1.0, scale: 3.5},
      ];
    case 'apollonian':
      return [
        {id: 'pure', name: 'Spheres', power: 1.0, scale: 1.0},
        {id: 'sponge', name: 'Foam', power: 1.15, scale: 1.0},
        {id: 'bubble', name: 'Veil', power: 1.35, scale: 1.0},
        {id: 'quantum', name: 'Quantum', power: 1.5, scale: 1.0},
      ];
    case 'kleinian':
    default:
      return [
        {id: 'tessellated', name: 'Tessellated', power: 0.8, scale: 0.9},
        {id: 'vaulted', name: 'Gothic Vault', power: 1.0, scale: 1.0},
        {id: 'arabesque', name: 'Arabesque', power: 1.3, scale: 1.15},
        {id: 'hyperbolic', name: 'Hyperbolic', power: 1.6, scale: 1.35},
      ];
  }
}

const DOCK_TABS: readonly {id: DockTab; label: string}[] = [
  {id: 'realms', label: 'Realms'},
  {id: 'shape', label: 'Shape'},
  {id: 'environment', label: 'Atmosphere'},
  {id: 'controls', label: 'Flight'},
];

interface ControlDockProps {
  activeTab: DockTab;
  onSelectTab: (tab: DockTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  galleryMode: boolean;
  autoQuiet: boolean;
  showFocusWhisper: boolean;
  accentHex: string;
  realm: FractalRealm;
  activeVistaId: string | null;
  onSelectRealm: (id: RealmId) => void;
  onSelectVista: (vista: CuratedVista) => void;
  params: FractalParams;
  onChangeParams: (next: FractalParams) => void;
  onResetParams: () => void;
  environment: EnvironmentSettings;
  onChangeEnvironment: (next: EnvironmentSettings) => void;
  onResetEnvironment: () => void;
  cinemaFocus: CinemaFocusState;
  onChangeCinemaFocus: (next: CinemaFocusState) => void;
  flightSettings: FlightSettings;
  onChangeFlightSettings: (next: FlightSettings) => void;
  onResetFlightSettings: () => void;
  gamepad: GamepadConnectionInfo;
  touchPadEnabled: boolean;
  onToggleTouchPad: () => void;
  frameVisible: boolean;
  onToggleFrame: () => void;
  motionMode: MotionMode;
  onChangeMotionMode: (mode: MotionMode) => void;
  livingDrift: boolean;
  onToggleLivingDrift: () => void;
}

export function ControlDock({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapsed,
  galleryMode,
  autoQuiet,
  showFocusWhisper,
  accentHex,
  realm,
  activeVistaId,
  onSelectRealm,
  onSelectVista,
  params,
  onChangeParams,
  onResetParams,
  environment,
  onChangeEnvironment,
  onResetEnvironment,
  cinemaFocus,
  onChangeCinemaFocus,
  flightSettings,
  onChangeFlightSettings,
  onResetFlightSettings,
  gamepad,
  touchPadEnabled,
  onToggleTouchPad,
  frameVisible,
  onToggleFrame,
  motionMode,
  onChangeMotionMode,
  livingDrift,
  onToggleLivingDrift,
}: ControlDockProps) {
  const handleSelectPalette = (presetId: PalettePresetId) => {
    onChangeEnvironment(applyPalettePreset(environment, presetId));
  };

  const handleColorChange = (
    key: 'colorShadow' | 'colorMid' | 'colorHighlight' | 'colorSky',
    hex: string,
  ) => {
    onChangeEnvironment({
      ...environment,
      paletteId: 'custom',
      [key]: hex,
    });
  };

  const handleTabClick = (tabId: DockTab) => {
    if (!collapsed && activeTab === tabId) {
      onToggleCollapsed();
    } else {
      onSelectTab(tabId);
      if (collapsed) {
        onToggleCollapsed();
      }
    }
  };

  const chromeOpacityClass = galleryMode
    ? 'opacity-0 pointer-events-none'
    : collapsed && autoQuiet
      ? 'opacity-55 hover:opacity-100 focus-within:opacity-100'
      : 'opacity-100';

  return (
    <>
      {/* Whisper-soft bottom gradient scrim when drawer is closed so floating text stays crisp over bright surfaces */}
      {!galleryMode && collapsed && (
        <div
          aria-hidden="true"
          className={`fixed inset-x-0 bottom-0 z-15 h-28 pointer-events-none transition-opacity duration-500 ${
            autoQuiet ? 'opacity-35' : 'opacity-100'
          }`}
          style={{
            background:
              'linear-gradient(0deg, rgba(7, 9, 14, 0.68) 0%, rgba(7, 9, 14, 0.28) 52%, transparent 100%)',
            backdropFilter: 'blur(7px)',
            WebkitBackdropFilter: 'blur(7px)',
            maskImage:
              'linear-gradient(0deg, black 0%, rgba(0, 0, 0, 0.65) 48%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(0deg, black 0%, rgba(0, 0, 0, 0.65) 48%, transparent 100%)',
          }}
        />
      )}

      <div
        className={`fixed bottom-5 sm:bottom-7 inset-x-0 mx-auto z-30 w-[min(820px,calc(100vw-32px))] pointer-events-none ${
          collapsed ? `transition-opacity duration-500 ${chromeOpacityClass}` : chromeOpacityClass
        }`}
        data-testid="control-dock"
      >
        <div className="flex flex-col items-center">
          {/* Ephemeral one-time cinema focus whisper */}
          {collapsed && showFocusWhisper && !galleryMode && (
            <div className="mb-2.5 text-[11px] font-mono-tabular tracking-[0.03em] text-[#cfd7e6] hud-text-shadow pointer-events-none">
              Click any surface to rack cinema focus · Press G for Gallery Mode
            </div>
          )}

          {/* Summoned Smoked-Glass Drawer (zero obstruction until opened) */}
          {!collapsed && !galleryMode && (
            <section
              aria-label="Fractal world controls"
              className="pointer-events-auto mb-3 w-full rounded-md gallery-glass px-5 py-4 sm:px-6 sm:py-5"
            >
              <div className="drawer-rise">
              {/* Quiet Drawer Sub-Header */}
              <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
                <span className="font-editorial italic text-[19px] text-[#f4f6fa] leading-none shrink-0">
                  {activeTab === 'realms'
                    ? 'Exhibition Plates'
                    : activeTab === 'shape'
                      ? 'Geometry & Motion'
                      : activeTab === 'environment'
                        ? 'Light, Mineral & Lens'
                        : 'Flight & Viewfinder'}
                </span>

                <div className="flex items-center gap-3 min-w-0">
                  <span className="hidden md:inline text-[11px] font-mono-tabular text-[#8995ab] truncate">
                    {gamepad.connected
                      ? 'L-Stick Fly · R-Stick Look · LB/RB Plate'
                      : 'WASD Fly · Drag Look · Scroll Glide · Space/C Rise & Dive'}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleCollapsed}
                    aria-label="Close control drawer (H)"
                    title="Close drawer (H)"
                    className="flex h-7 w-7 items-center justify-center rounded-sm text-[#9aa6bc] hover:text-white hover:bg-white/8 hover:backdrop-blur-sm transition-all duration-150 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Tab 1: Realms & Curated Vistas */}
              {activeTab === 'realms' && (
                <div className="mt-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">
                    {FRACTAL_REALMS.map((item) => {
                      const selected = item.id === realm.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectRealm(item.id)}
                          aria-pressed={selected}
                          className={`group relative flex flex-col items-start text-left py-2 px-1 transition-colors duration-150 cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-2 ${
                            selected ? 'text-[#f4f6fa]' : 'text-[#a5b0c4] hover:text-[#edf1f9]'
                          }`}
                          style={{outlineColor: accentHex}}
                        >
                          <span
                            className="font-editorial italic text-xs tracking-[0.06em]"
                            style={{color: selected ? accentHex : '#7d89a0'}}
                          >
                            Plate {item.plate}
                          </span>
                          <span className="mt-0.5 font-editorial text-[19px] leading-tight truncate w-full">
                            {item.name}
                          </span>
                          <span className="mt-1 text-[10.5px] text-[#7f8ba1] font-mono-tabular truncate w-full">
                            {item.formula}
                          </span>
                          <span
                            aria-hidden="true"
                            className="mt-2.5 h-px transition-all duration-300"
                            style={{
                              width: selected ? '100%' : '20px',
                              backgroundColor: selected ? accentHex : 'rgba(255,255,255,0.18)',
                              opacity: selected ? 0.95 : 0.6,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {/* Curated Vistas Row */}
                  <div className="mt-3.5 pt-3 border-t border-white/8 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <span className="text-[11px] font-mono-tabular text-[#7d899f]">Vistas</span>
                      {getVistasForRealm(realm.id).map((vista) => {
                        const active = activeVistaId === vista.id;
                        const moodLabel = vista.atmospherePreset
                          ? vista.atmospherePreset === 'golden-hour'
                            ? 'Sunset'
                            : vista.atmospherePreset === 'abyssal-mist'
                              ? 'Mist'
                              : vista.atmospherePreset === 'zenith-stark'
                                ? 'Zenith'
                                : vista.atmospherePreset === 'twilight-dusk'
                                  ? 'Dusk'
                                  : 'Studio'
                          : null;
                        return (
                          <button
                            key={vista.id}
                            type="button"
                            onClick={() => onSelectVista(vista)}
                            aria-pressed={active}
                            className={`relative py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                              active ? 'text-[#f4f6fa] font-medium' : 'text-[#aeb8ca] hover:text-white'
                            }`}
                          >
                            <span>{vista.name}</span>
                            {moodLabel && (
                              <span
                                className="ml-1 text-[10px] font-mono-tabular opacity-60"
                                style={{color: active ? accentHex : undefined}}
                              >
                                · {moodLabel}
                              </span>
                            )}
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-px transition-opacity duration-200"
                              style={{
                                backgroundColor: accentHex,
                                opacity: active ? 0.95 : 0,
                              }}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <span className="hidden md:inline text-[11px] font-mono-tabular text-[#7d899f]">
                      Click any surface to focus
                    </span>
                  </div>
                </div>
              )}

              {/* Tab 2: Real-Time Mathematical Shape & Living Motion */}
              {activeTab === 'shape' && (
                <div className="mt-4">
                  {/* Architectural Sculpting Form Presets */}
                  <div className="mb-4 pb-3 border-b border-white/8 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <span className="text-[11px] font-mono-tabular text-[#8e9ab0] mr-1">Sculpt Form</span>
                      {getSculptPresetsForRealm(realm.id).map((preset) => {
                        const active =
                          Math.abs(params.power - preset.power) < 0.18 &&
                          Math.abs(params.scale - preset.scale) < 0.1;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onChangeParams({
                                ...params,
                                power: preset.power,
                                scale: preset.scale,
                              })
                            }
                            className={`py-1 px-2.5 text-xs rounded-sm font-mono-tabular transition-colors duration-150 cursor-pointer ${
                              active
                                ? 'bg-white/14 text-[#f4f6fa] font-medium'
                                : 'text-[#9aa6bc] hover:text-white hover:bg-white/6'
                            }`}
                          >
                            <span>{preset.name}</span>
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[10.5px] font-mono-tabular text-[#7d899f] hidden sm:inline">
                      Morph geometry
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <label className="flex flex-col gap-1.5">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span className="truncate">{realm.paramLabels.power}</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {params.power.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={realm.paramLabels.powerMin}
                        max={realm.paramLabels.powerMax}
                        step={0.05}
                        value={params.power}
                        onChange={(e) =>
                          onChangeParams({...params, power: Number(e.target.value)})
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span className="truncate">{realm.paramLabels.scale}</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {params.scale.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={realm.paramLabels.scaleMin}
                        max={realm.paramLabels.scaleMax}
                        step={0.02}
                        value={params.scale}
                        onChange={(e) =>
                          onChangeParams({...params, scale: Number(e.target.value)})
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Atmospheric Fog</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {params.fog.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0.04}
                        max={0.55}
                        step={0.01}
                        value={params.fog}
                        onChange={(e) =>
                          onChangeParams({...params, fog: Number(e.target.value)})
                        }
                      />
                    </label>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/8">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <div
                        className="flex flex-wrap items-center gap-3 text-xs"
                        role="group"
                        aria-label="Camera motion mode"
                      >
                        <span className="text-[#8e9ab0]">Motion</span>
                        {(['off', 'orbit', 'dive'] as const).map((item) => {
                          const active = motionMode === item;
                          const label =
                            item === 'off' ? 'Off' : item === 'orbit' ? 'Orbit' : 'Infinite Dive';
                          return (
                            <button
                              key={item}
                              type="button"
                              aria-pressed={active}
                              data-testid={`motion-mode-${item}`}
                              onClick={() => onChangeMotionMode(item)}
                              title={
                                item === 'dive'
                                  ? 'Endless forward zoom as fractal geometry unfolds (O)'
                                  : item === 'orbit'
                                    ? 'Gentle exterior showcase orbit (O)'
                                    : 'Free manual flight (O)'
                              }
                              className={`relative py-1 transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                                active ? 'text-[#f4f6fa] font-medium' : 'text-[#9aa6bc] hover:text-white'
                              }`}
                            >
                              <span>{label}</span>
                              <span
                                aria-hidden="true"
                                className="absolute inset-x-0 bottom-0 h-px transition-opacity duration-200"
                                style={{backgroundColor: accentHex, opacity: active ? 0.95 : 0}}
                              />
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        role="switch"
                        data-testid="living-drift-toggle"
                        aria-checked={livingDrift}
                        onClick={onToggleLivingDrift}
                        title="Slow golden-hour sun sweep and gentle fractal breathing"
                        className="relative py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer"
                        style={{color: livingDrift ? '#f4f6fa' : '#9aa6bc'}}
                      >
                        Living Drift ·{' '}
                        <span style={{color: livingDrift ? accentHex : '#748096'}}>
                          {livingDrift ? 'On' : 'Off'}
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onResetParams}
                      className="flex items-center gap-1.5 py-1 text-xs text-[#9aa6bc] hover:text-white transition-colors duration-150 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset Shape</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 3: Lighting, Mineral Material, Cinema Lens & Color Palettes */}
              {activeTab === 'environment' && (
                <div className="mt-4 space-y-4 max-h-[52vh] overflow-y-auto pr-0.5">
                  {/* Atmospheric Light Presets */}
                  <div className="pb-3 border-b border-white/8 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="text-[11px] font-mono-tabular text-[#8e9ab0]">Atmosphere</span>
                      {ATMOSPHERE_PRESETS.map((atm) => {
                        const active = environment.atmospherePresetId === atm.id;
                        return (
                          <button
                            key={atm.id}
                            type="button"
                            title={atm.subtitle}
                            aria-pressed={active}
                            onClick={() =>
                              onChangeEnvironment(applyAtmospherePreset(environment, atm.id))
                            }
                            className={`relative py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                              active ? 'text-[#f4f6fa] font-medium' : 'text-[#9aa6bc] hover:text-white'
                            }`}
                          >
                            <span>{atm.name}</span>
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-px transition-opacity duration-200"
                              style={{backgroundColor: accentHex, opacity: active ? 0.95 : 0}}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3">
                    <label className="flex flex-col gap-1">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Sun Azimuth</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {Math.round(environment.sunAzimuth)}°
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={-180}
                        max={180}
                        step={2}
                        value={environment.sunAzimuth}
                        onChange={(e) =>
                          onChangeEnvironment({
                            ...environment,
                            sunAzimuth: Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Sun Elevation</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {Math.round(environment.sunElevation)}°
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={5}
                        max={85}
                        step={1}
                        value={environment.sunElevation}
                        onChange={(e) =>
                          onChangeEnvironment({
                            ...environment,
                            sunElevation: Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Sun Intensity</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {environment.keyIntensity.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0.3}
                        max={2.4}
                        step={0.05}
                        value={environment.keyIntensity}
                        onChange={(e) =>
                          onChangeEnvironment({
                            ...environment,
                            keyIntensity: Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Crevice AO</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {environment.ambientOcclusion.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0}
                        max={1}
                        step={0.02}
                        value={environment.ambientOcclusion}
                        onChange={(e) =>
                          onChangeEnvironment({
                            ...environment,
                            ambientOcclusion: Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Surface Gloss</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {environment.specular.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0}
                        max={1.2}
                        step={0.02}
                        value={environment.specular}
                        onChange={(e) =>
                          onChangeEnvironment({
                            ...environment,
                            specular: Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Exposure</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {environment.exposure.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0.6}
                        max={1.8}
                        step={0.02}
                        value={environment.exposure}
                        onChange={(e) =>
                          onChangeEnvironment({
                            ...environment,
                            exposure: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>

                  {/* Surface Mineral & Cinema Lens Aperture */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-white/8">
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                      {SURFACE_MATERIALS.map((mat) => {
                        const active = environment.materialId === mat.id;
                        const label =
                          mat.id === 'native'
                            ? `Native (${getRealmNativeMaterialLabel(realm.id)})`
                            : mat.name;
                        return (
                          <button
                            key={mat.id}
                            type="button"
                            title={mat.description}
                            onClick={() =>
                              onChangeEnvironment({
                                ...environment,
                                materialId: mat.id,
                              })
                            }
                            aria-pressed={active}
                            className={`relative py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                              active ? 'text-[#f4f6fa] font-medium' : 'text-[#9aa6bc] hover:text-white'
                            }`}
                          >
                            <span>{label}</span>
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-px transition-opacity duration-200"
                              style={{backgroundColor: accentHex, opacity: active ? 0.95 : 0}}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 shrink-0">
                      <label className="flex flex-col gap-1 sm:w-32 shrink-0">
                        <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                          <span>Relief</span>
                          <span className="font-mono-tabular" style={{color: accentHex}}>
                            {Math.round(environment.textureStrength * 100)}%
                          </span>
                        </span>
                        <input
                          type="range"
                          className="fractal-slider w-full"
                          min={0}
                          max={1}
                          step={0.02}
                          value={environment.textureStrength}
                          onChange={(e) =>
                            onChangeEnvironment({
                              ...environment,
                              textureStrength: Number(e.target.value),
                            })
                          }
                        />
                      </label>

                      <label
                        className="flex flex-col gap-1 sm:w-32 shrink-0"
                        title="Cinema lens aperture for tap-to-focus depth of field"
                      >
                        <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                          <span>Aperture</span>
                          <span className="font-mono-tabular" style={{color: accentHex}}>
                            f/{cinemaFocus.fStop.toFixed(1)}
                          </span>
                        </span>
                        <input
                          type="range"
                          data-testid="cinema-aperture-slider"
                          className="fractal-slider w-full"
                          min={1.4}
                          max={16}
                          step={0.2}
                          value={cinemaFocus.fStop}
                          onChange={(e) =>
                            onChangeCinemaFocus({
                              ...cinemaFocus,
                              fStop: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>

                  {/* Surface Patina & Geological Aging */}
                  <div className="pt-3 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <label className="flex flex-col gap-1 sm:w-48 shrink-0">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Surface Patina</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {Math.round((environment.patina ?? 0) * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0}
                        max={1}
                        step={0.02}
                        value={environment.patina ?? 0}
                        onChange={(e) =>
                          onChangeEnvironment({
                            ...environment,
                            patina: Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono-tabular text-[#8e9ab0]">Aging Speed</span>
                      <div className="inline-flex rounded-sm border border-white/10 p-0.5 bg-black/25">
                        {[
                          {speed: 0, label: 'Static'},
                          {speed: 1, label: '1×'},
                          {speed: 5, label: '5×'},
                          {speed: 20, label: '20×'},
                        ].map((rate) => {
                          const active = (environment.patinaTimelapseSpeed ?? 0) === rate.speed;
                          return (
                            <button
                              key={rate.speed}
                              type="button"
                              onClick={() =>
                                onChangeEnvironment({
                                  ...environment,
                                  patinaTimelapseSpeed: rate.speed,
                                })
                              }
                              className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded-xs transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white/15 text-white font-medium shadow-xs'
                                  : 'text-[#8592a8] hover:text-white'
                              }`}
                            >
                              {rate.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Mineral Palettes & Custom Swatches */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/8">
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                      {COLOR_PALETTES.map((preset) => {
                        const active = environment.paletteId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectPalette(preset.id)}
                            aria-pressed={active}
                            className={`relative flex items-center gap-1.5 py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                              active ? 'text-[#f4f6fa] font-medium' : 'text-[#9aa6bc] hover:text-white'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full border border-white/25 shrink-0"
                              style={{backgroundColor: preset.colorHighlight}}
                            />
                            <span>{preset.name}</span>
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-px transition-opacity duration-200"
                              style={{backgroundColor: accentHex, opacity: active ? 0.95 : 0}}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {(
                        [
                          ['colorShadow', 'Shadow'],
                          ['colorMid', 'Mid'],
                          ['colorHighlight', 'Crest'],
                          ['colorSky', 'Sky'],
                        ] as const
                      ).map(([field, label]) => (
                        <label
                          key={field}
                          className="flex items-center gap-1.5 text-[11px] text-[#9aa6bc] hover:text-white cursor-pointer"
                        >
                          <input
                            type="color"
                            aria-label={`${label} color`}
                            value={environment[field]}
                            onChange={(e) => handleColorChange(field, e.target.value)}
                            className="h-5 w-5 rounded-xs border border-white/15 bg-transparent cursor-pointer"
                          />
                          <span>{label}</span>
                        </label>
                      ))}

                      <button
                        type="button"
                        onClick={onResetEnvironment}
                        className="flex items-center gap-1.5 py-1 text-xs text-[#9aa6bc] hover:text-white transition-colors duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Flight Physics, Viewfinder & Gamepad */}
              {activeTab === 'controls' && (
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <label className="flex flex-col gap-1.5">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Flight Speed</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {params.speed.toFixed(2)}×
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0.4}
                        max={2.4}
                        step={0.05}
                        value={params.speed}
                        onChange={(e) =>
                          onChangeParams({...params, speed: Number(e.target.value)})
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Look Sensitivity</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {flightSettings.lookSensitivity.toFixed(2)}×
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0.4}
                        max={2.0}
                        step={0.05}
                        value={flightSettings.lookSensitivity}
                        onChange={(e) =>
                          onChangeFlightSettings({
                            ...flightSettings,
                            lookSensitivity: Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                        <span>Flight Glide</span>
                        <span className="font-mono-tabular" style={{color: accentHex}}>
                          {Math.round(flightSettings.smoothness * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        className="fractal-slider w-full"
                        min={0}
                        max={1}
                        step={0.02}
                        value={flightSettings.smoothness}
                        onChange={(e) =>
                          onChangeFlightSettings({
                            ...flightSettings,
                            smoothness: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>

                  {/* Minimal Hairline Toggles & Controller Status */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/8">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <div
                        className="flex flex-wrap items-center gap-2.5 text-xs"
                        role="group"
                        aria-label="Flight motion mode"
                      >
                        <span className="text-[#8e9ab0]">Motion</span>
                        {(['off', 'orbit', 'dive'] as const).map((item) => {
                          const active = motionMode === item;
                          const label =
                            item === 'off' ? 'Off' : item === 'orbit' ? 'Orbit' : 'Infinite Dive';
                          return (
                            <button
                              key={item}
                              type="button"
                              aria-pressed={active}
                              onClick={() => onChangeMotionMode(item)}
                              className={`relative py-1 transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                                active ? 'text-[#f4f6fa] font-medium' : 'text-[#9aa6bc] hover:text-white'
                              }`}
                            >
                              <span>{label}</span>
                              <span
                                aria-hidden="true"
                                className="absolute inset-x-0 bottom-0 h-px transition-opacity duration-200"
                                style={{backgroundColor: accentHex, opacity: active ? 0.95 : 0}}
                              />
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={flightSettings.invertY}
                        onClick={() =>
                          onChangeFlightSettings({
                            ...flightSettings,
                            invertY: !flightSettings.invertY,
                          })
                        }
                        className="py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer"
                        style={{color: flightSettings.invertY ? '#f4f6fa' : '#9aa6bc'}}
                      >
                        Invert Y ·{' '}
                        <span style={{color: flightSettings.invertY ? accentHex : '#748096'}}>
                          {flightSettings.invertY ? 'On' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={frameVisible}
                        onClick={onToggleFrame}
                        className="py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer"
                        style={{color: frameVisible ? '#f4f6fa' : '#9aa6bc'}}
                      >
                        Viewfinder ·{' '}
                        <span style={{color: frameVisible ? accentHex : '#748096'}}>
                          {frameVisible ? 'On' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={touchPadEnabled}
                        onClick={onToggleTouchPad}
                        className="py-1 text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer"
                        style={{color: touchPadEnabled ? '#f4f6fa' : '#9aa6bc'}}
                      >
                        Touch Pad ·{' '}
                        <span style={{color: touchPadEnabled ? accentHex : '#748096'}}>
                          {touchPadEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3.5">
                      <div
                        data-testid="gamepad-status"
                        className={`flex items-center gap-1.5 text-xs ${
                          gamepad.connected ? 'text-[#f4f6fa]' : 'text-[#8490a6]'
                        }`}
                      >
                        <Gamepad2
                          className="h-3.5 w-3.5 shrink-0"
                          style={{color: gamepad.connected ? accentHex : '#6c778b'}}
                          aria-hidden="true"
                        />
                        <span className="truncate max-w-[200px]">
                          {gamepad.connected ? gamepad.name : 'Controller ready'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={onResetFlightSettings}
                        className="flex items-center gap-1.5 py-1 text-xs text-[#9aa6bc] hover:text-white transition-colors duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    </div>
                  </div>

                  {/* Subtle Keyboard & Gamepad Reference Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 border-t border-white/8 pt-3 text-[11px] font-mono-tabular text-[#8e9ab0]">
                    <div className="truncate">
                      <span style={{color: accentHex}}>1–4 / O</span> Plate &amp; Motion
                    </div>
                    <div className="truncate">
                      <span style={{color: accentHex}}>G / F</span> Gallery &amp; Frame
                    </div>
                    <div className="truncate">
                      <span style={{color: accentHex}}>K / L</span> Postcard &amp; Link
                    </div>
                    <div className="truncate">
                      <span style={{color: accentHex}}>H / R</span> Drawer &amp; Reset
                    </div>
                  </div>
                </div>
              )}
              </div>
            </section>
          )}

          {/* Compact Frosted Smoked-Glass Whisper Navigation Bar */}
          {!galleryMode && (
            <nav
              role="tablist"
              aria-label="Control categories"
              className="pointer-events-auto flex items-center gap-5 sm:gap-7 rounded-md gallery-glass-bar px-5 sm:px-6 py-1.5"
            >
              {DOCK_TABS.map((tab) => {
                const active = !collapsed && activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleTabClick(tab.id)}
                    className={`relative py-1.5 text-[12.5px] sm:text-[13px] font-medium tracking-[0.035em] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-4 ${
                      active
                        ? 'text-white'
                        : 'text-[#e2e8f4]/90 hover:text-white'
                    }`}
                    style={{outlineColor: accentHex}}
                  >
                    <span>{tab.label}</span>
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[1.5px] transition-all duration-200"
                      style={{
                        backgroundColor: accentHex,
                        opacity: active ? 1 : 0,
                        transform: active ? 'scaleX(1)' : 'scaleX(0.3)',
                      }}
                    />
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
