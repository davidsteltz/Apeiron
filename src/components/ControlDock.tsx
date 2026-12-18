import {ChevronDown, ChevronUp, Gamepad2, RotateCcw, Sun} from 'lucide-react';
import {
  COLOR_PALETTES,
  SURFACE_MATERIALS,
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

interface ControlDockProps {
  activeTab: DockTab;
  onSelectTab: (tab: DockTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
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
  autoOrbit: boolean;
  onToggleAutoOrbit: () => void;
  livingDrift: boolean;
  onToggleLivingDrift: () => void;
}

export function ControlDock({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapsed,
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
  autoOrbit,
  onToggleAutoOrbit,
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

  return (
    <div
      className="fixed bottom-4 sm:bottom-5 left-1/2 z-30 w-[min(860px,calc(100vw-24px))] -translate-x-1/2 pointer-events-none"
      data-testid="control-dock"
    >
      <div className="flex flex-col items-center">
        {/* Attached Collapse / Expand Toggle */}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          className="pointer-events-auto mb-2 flex items-center gap-1.5 rounded-lg border border-white/12 px-3.5 py-1.5 text-xs font-medium text-[#cfd7e6] hover:text-white transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a854]"
          style={{
            backgroundColor: 'rgba(11, 14, 21, 0.88)',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.32)',
          }}
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {/* Main Consolidated Bottom Dock */}
        {!collapsed && (
          <section
            aria-label="Fractal world controls"
            className="pointer-events-auto w-full rounded-xl border border-white/12 p-3.5 sm:p-4"
            style={{
              backgroundColor: 'rgba(11, 14, 21, 0.92)',
              boxShadow: '0 18px 48px rgba(0, 0, 0, 0.5)',
            }}
          >
            {/* Segmented Tab Bar & Flight Hint */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
              <div
                role="tablist"
                aria-label="Control categories"
                className="flex items-center gap-1 rounded-lg bg-[#090c12] p-1 border border-white/8 max-w-full overflow-x-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'realms'}
                  onClick={() => onSelectTab('realms')}
                  className={`px-2.5 sm:px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'realms'
                      ? 'bg-[#e2a854] text-[#0c0e14] font-semibold'
                      : 'text-[#b5bfd1] hover:text-white'
                  }`}
                >
                  Realms
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'shape'}
                  onClick={() => onSelectTab('shape')}
                  className={`px-2.5 sm:px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'shape'
                      ? 'bg-[#e2a854] text-[#0c0e14] font-semibold'
                      : 'text-[#b5bfd1] hover:text-white'
                  }`}
                >
                  Shape
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'environment'}
                  onClick={() => onSelectTab('environment')}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'environment'
                      ? 'bg-[#e2a854] text-[#0c0e14] font-semibold'
                      : 'text-[#b5bfd1] hover:text-white'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Environment</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'controls'}
                  onClick={() => onSelectTab('controls')}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'controls'
                      ? 'bg-[#e2a854] text-[#0c0e14] font-semibold'
                      : 'text-[#b5bfd1] hover:text-white'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Controls</span>
                </button>
              </div>

              <div className="hidden lg:block text-[11px] text-[#8f9bb0] font-mono-tabular whitespace-nowrap">
                {gamepad.connected
                  ? 'L-Stick Fly · R-Stick Look · LT/RT Dive & Rise · LB/RB Realm'
                  : 'WASD Fly · Drag Look · Scroll Glide · Space/C Rise & Dive'}
              </div>
            </div>

            {/* Tab 1: Fractal Realms & Hand-Scouted Curated Vistas */}
            {activeTab === 'realms' && (
              <div className="mt-3.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {FRACTAL_REALMS.map((item) => {
                    const selected = item.id === realm.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectRealm(item.id)}
                        aria-pressed={selected}
                        className={`group flex flex-col items-start text-left rounded-lg px-3.5 py-2.5 border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a854] ${
                          selected
                            ? 'bg-[#19202e] border-[#e2a854]/60 text-white'
                            : 'bg-[#0d1119] border-white/8 text-[#c3ccdc] hover:bg-[#141a26] hover:text-white'
                        }`}
                      >
                        <span className="font-display text-xs sm:text-[13.5px] leading-tight tracking-[-0.012em] truncate w-full">
                          {item.name}
                        </span>
                        <span className="mt-1 text-[11px] text-[#8a96ab] font-mono-tabular tracking-[0.01em] truncate w-full">
                          {item.formula}
                        </span>
                        <span
                          aria-hidden="true"
                          className="mt-2 h-0.5 rounded-full transition-opacity duration-150"
                          style={{
                            width: selected ? '100%' : '24px',
                            backgroundColor: item.accentHex,
                            opacity: selected ? 1 : 0.45,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Quiet Curated Vistas bar for the active realm */}
                <div className="mt-3 pt-2.5 border-t border-white/8 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-mono-tabular text-[#7d899f] mr-1">
                      Vistas
                    </span>
                    {getVistasForRealm(realm.id).map((vista) => {
                      const active = activeVistaId === vista.id;
                      return (
                        <button
                          key={vista.id}
                          type="button"
                          onClick={() => onSelectVista(vista)}
                          aria-pressed={active}
                          className={`px-2.5 py-1 rounded-md text-xs border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#1c2536] border-[#e2a854]/60 text-[#f4f6fa] font-medium'
                              : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white hover:bg-[#141a26]'
                          }`}
                        >
                          {vista.name}
                        </button>
                      );
                    })}
                  </div>
                  <span className="hidden md:inline text-[11px] font-mono-tabular text-[#7d899f]">
                    Click any surface to rack cinema focus
                  </span>
                </div>
              </div>
            )}

            {/* Tab 2: Real-Time Mathematical Shape Controls */}
            {activeTab === 'shape' && (
              <div className="mt-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                      <span className="truncate">{realm.paramLabels.power}</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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
                      <span className="font-mono-tabular text-[#e2a854]">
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
                      <span className="font-mono-tabular text-[#e2a854]">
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

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/8">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoOrbit}
                      onClick={onToggleAutoOrbit}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        autoOrbit
                          ? 'bg-[#1c2536] border-[#e2a854]/60 text-[#f4f6fa]'
                          : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white'
                      }`}
                    >
                      Auto-Orbit: {autoOrbit ? 'On' : 'Off'}
                    </button>

                    <button
                      type="button"
                      role="switch"
                      data-testid="living-drift-toggle"
                      aria-checked={livingDrift}
                      onClick={onToggleLivingDrift}
                      title="Slow golden-hour sun sweep and gentle fractal breathing"
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        livingDrift
                          ? 'bg-[#1c2536] border-[#e2a854]/60 text-[#f4f6fa]'
                          : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white'
                      }`}
                    >
                      Living Drift: {livingDrift ? 'On' : 'Off'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onResetParams}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-[#b5bfd1] hover:text-white bg-[#0d1119] hover:bg-[#171e2b] border border-white/10 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset Shape</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 3: Lighting, Surface Texture & Color Environment Variables */}
            {activeTab === 'environment' && (
              <div className="mt-3 space-y-3 max-h-[54vh] overflow-y-auto pr-0.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                      <span>Sun Azimuth</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                      <span>Sun Elevation</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                      <span>Sun Intensity</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                      <span>Crevice AO</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                      <span>Surface Gloss</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df]">
                      <span>Exposure</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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

                {/* Procedural Surface Material & Relief Depth */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-white/8">
                  <div className="flex flex-wrap items-center gap-1.5">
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
                          className={`px-2.5 py-1.5 rounded-md text-xs border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#1c2536] border-[#e2a854]/60 text-white font-medium'
                              : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                    <label className="flex flex-col gap-1 sm:w-36 shrink-0">
                      <span className="flex items-center justify-between text-xs text-[#c7d0df] tracking-[0.008em]">
                        <span>Surface Relief</span>
                        <span className="font-mono-tabular text-[#e2a854]">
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
                      className="flex flex-col gap-1 sm:w-36 shrink-0"
                      title="Cinema lens aperture for tap-to-focus depth of field (lower f-stop = deeper bokeh)"
                    >
                      <span className="flex items-center justify-between text-xs text-[#c7d0df] tracking-[0.008em]">
                        <span>Lens Aperture</span>
                        <span className="font-mono-tabular text-[#e2a854]">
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

                {/* Curated Palettes & Custom Color Swatches */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/8">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {COLOR_PALETTES.map((preset) => {
                      const active = environment.paletteId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPalette(preset.id)}
                          aria-pressed={active}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#1c2536] border-[#e2a854]/60 text-white font-medium'
                              : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-xs border border-white/20 shrink-0"
                            style={{backgroundColor: preset.colorHighlight}}
                          />
                          <span>{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#b5bfd1] cursor-pointer">
                      <input
                        type="color"
                        aria-label="Shadow color"
                        value={environment.colorShadow}
                        onChange={(e) => handleColorChange('colorShadow', e.target.value)}
                        className="h-6 w-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                      <span>Shadow</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#b5bfd1] cursor-pointer">
                      <input
                        type="color"
                        aria-label="Midtone color"
                        value={environment.colorMid}
                        onChange={(e) => handleColorChange('colorMid', e.target.value)}
                        className="h-6 w-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                      <span>Mid</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#b5bfd1] cursor-pointer">
                      <input
                        type="color"
                        aria-label="Crest highlight color"
                        value={environment.colorHighlight}
                        onChange={(e) => handleColorChange('colorHighlight', e.target.value)}
                        className="h-6 w-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                      <span>Crest</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#b5bfd1] cursor-pointer">
                      <input
                        type="color"
                        aria-label="Sky horizon color"
                        value={environment.colorSky}
                        onChange={(e) => handleColorChange('colorSky', e.target.value)}
                        className="h-6 w-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                      <span>Sky</span>
                    </label>

                    <button
                      type="button"
                      onClick={onResetEnvironment}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#b5bfd1] hover:text-white bg-[#0d1119] hover:bg-[#171e2b] border border-white/10 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Smooth Flight Tuning & Game Controller Support */}
            {activeTab === 'controls' && (
              <div className="mt-3.5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#c7d0df] tracking-[0.008em]">
                      <span>Flight Speed</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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
                    <span className="flex items-center justify-between text-xs text-[#c7d0df] tracking-[0.008em]">
                      <span>Look Sensitivity</span>
                      <span className="font-mono-tabular text-[#e2a854]">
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
                      <span className="font-mono-tabular text-[#e2a854]">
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

                {/* Flight Toggles & Gamepad Connection Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-white/8">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoOrbit}
                      onClick={onToggleAutoOrbit}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        autoOrbit
                          ? 'bg-[#1c2536] border-[#e2a854]/60 text-[#f4f6fa]'
                          : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white'
                      }`}
                    >
                      Auto-Orbit: {autoOrbit ? 'On' : 'Off'}
                    </button>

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
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        flightSettings.invertY
                          ? 'bg-[#1c2536] border-[#e2a854]/60 text-[#f4f6fa]'
                          : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white'
                      }`}
                    >
                      Invert Y: {flightSettings.invertY ? 'On' : 'Off'}
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={touchPadEnabled}
                      onClick={onToggleTouchPad}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        touchPadEnabled
                          ? 'bg-[#1c2536] border-[#e2a854]/60 text-[#f4f6fa]'
                          : 'bg-[#0d1119] border-white/10 text-[#b5bfd1] hover:text-white'
                      }`}
                    >
                      Touch Pad: {touchPadEnabled ? 'On' : 'Off'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div
                      data-testid="gamepad-status"
                      className={`flex items-center gap-1.5 text-xs ${
                        gamepad.connected ? 'text-[#f4f6fa]' : 'text-[#8a96ab]'
                      }`}
                    >
                      <Gamepad2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          gamepad.connected ? 'text-[#e2a854]' : 'text-[#6c778b]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate max-w-[240px]">
                        {gamepad.connected ? gamepad.name : 'Press any controller button'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={onResetFlightSettings}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#b5bfd1] hover:text-white bg-[#0d1119] hover:bg-[#171e2b] border border-white/10 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Compact Gamepad Mapping Reference */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 rounded-lg bg-[#090c12] border border-white/6 px-3 py-2 text-[11px] font-mono-tabular text-[#9aa5b8]">
                  <div className="truncate">
                    <span className="text-[#e2a854]">L-Stick</span> Fly &amp; Strafe
                  </div>
                  <div className="truncate">
                    <span className="text-[#e2a854]">R-Stick</span> Smooth Look
                  </div>
                  <div className="truncate">
                    <span className="text-[#e2a854]">RT / LT</span> Rise &amp; Dive
                  </div>
                  <div className="truncate">
                    <span className="text-[#e2a854]">A / L3</span> Boost
                  </div>
                  <div className="truncate">
                    <span className="text-[#e2a854]">LB / RB</span> Switch Realm
                  </div>
                  <div className="truncate">
                    <span className="text-[#e2a854]">Y / X</span> Orbit &amp; Dock
                  </div>
                  <div className="truncate">
                    <span className="text-[#e2a854]">D-Pad</span> Speed &amp; Palette
                  </div>
                  <div className="truncate">
                    <span className="text-[#e2a854]">View/Menu</span> Reset &amp; Pause
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
