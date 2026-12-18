import {useCallback, useEffect, useRef, useState} from 'react';
import {ControlDock, type DockTab} from './components/ControlDock';
import {
  FractalCanvas,
  type CameraTelemetry,
  type FractalCanvasHandle,
} from './components/FractalCanvas';
import {HudChrome} from './components/HudChrome';
import {TitleOverlay} from './components/TitleOverlay';
import {
  applyEnvOverrides,
  getDefaultEnvironmentForRealm,
  type EnvironmentSettings,
} from './fractal/environment';
import {getRealmById, type FractalParams, type RealmId} from './fractal/realms';
import {fractalAudio} from './lib/audioEngine';

type AppMode = 'title' | 'playing' | 'paused';

function readInitialAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialEnvironment(realmId: RealmId): EnvironmentSettings {
  const envVars = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return applyEnvOverrides(getDefaultEnvironmentForRealm(realmId), envVars);
}

export default function App() {
  const [mode, setMode] = useState<AppMode>(() =>
    readInitialAutostart() ? 'playing' : 'title',
  );
  const [realmId, setRealmId] = useState<RealmId>('mandelbulb');
  const realm = getRealmById(realmId);

  const [params, setParams] = useState<FractalParams>(() => ({...realm.defaults}));
  const [environment, setEnvironment] = useState<EnvironmentSettings>(() =>
    getInitialEnvironment('mandelbulb'),
  );
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>('realms');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [muted, setMuted] = useState(true);

  const [telemetry, setTelemetry] = useState<CameraTelemetry>({
    x: realm.spawnPos.x,
    y: realm.spawnPos.y,
    z: realm.spawnPos.z,
    surfaceDistance: 1.4,
    speed: 0,
  });

  const canvasRef = useRef<FractalCanvasHandle | null>(null);

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  // Keep procedural audio synchronized with mode and mute state
  useEffect(() => {
    fractalAudio.setMuted(muted);
    fractalAudio.setActive(mode === 'playing');
  }, [muted, mode]);

  const handleSelectRealm = useCallback((nextId: RealmId) => {
    const nextRealm = getRealmById(nextId);
    setRealmId(nextId);
    setParams({...nextRealm.defaults});
    setEnvironment(getInitialEnvironment(nextId));
    fractalAudio.playChime(1 + nextRealm.shaderIndex * 0.14);
  }, []);

  const handleStartExplore = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    canvasRef.current?.resetCamera();
    document.body.dataset.state = 'playing';
    setMode('playing');
    fractalAudio.playChime(1.0);
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setMode('title');
  }, []);

  const handleTelemetry = useCallback((next: CameraTelemetry) => {
    setTelemetry(next);
    fractalAudio.updateFlightTone(next.speed, next.surfaceDistance);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;

      if (mode === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartExplore();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setMode((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        return;
      }

      if (mode !== 'playing') return;

      if (e.code === 'KeyH') {
        e.preventDefault();
        setDockCollapsed((prev) => !prev);
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        setMuted((prev) => !prev);
        return;
      }

      if (!e.repeat && e.code === 'KeyR') {
        e.preventDefault();
        canvasRef.current?.resetCamera();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mode, handleStartExplore]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#090b10] select-none">
      {/* Persistent isolated WebGL2 raymarched 3D fractal viewport */}
      <FractalCanvas
        ref={canvasRef}
        realmId={realmId}
        params={params}
        environment={environment}
        mode={mode}
        autoOrbit={autoOrbit}
        onTelemetry={handleTelemetry}
      />

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleOverlay realm={realm} onStartExplore={handleStartExplore} />
      )}

      {/* Active HUD & Unified Collapsible Control Dock */}
      {mode !== 'title' && (
        <>
          <HudChrome
            realm={realm}
            telemetry={telemetry}
            muted={muted}
            hudVisible={hudVisible}
            paused={mode === 'paused'}
            onToggleMute={() => setMuted((prev) => !prev)}
            onResetCamera={() => canvasRef.current?.resetCamera()}
            onTogglePause={() =>
              setMode((prev) => (prev === 'paused' ? 'playing' : 'paused'))
            }
            onReturnToTitle={handleReturnToTitle}
          />

          {mode === 'playing' && (
            <ControlDock
              activeTab={dockTab}
              onSelectTab={(tab) => {
                setDockTab(tab);
                setHudVisible(true);
              }}
              collapsed={dockCollapsed}
              onToggleCollapsed={() => setDockCollapsed((prev) => !prev)}
              realm={realm}
              onSelectRealm={handleSelectRealm}
              params={params}
              onChangeParams={setParams}
              onResetParams={() => setParams({...realm.defaults})}
              environment={environment}
              onChangeEnvironment={setEnvironment}
              onResetEnvironment={() => setEnvironment(getInitialEnvironment(realmId))}
              autoOrbit={autoOrbit}
              onToggleAutoOrbit={() => setAutoOrbit((prev) => !prev)}
            />
          )}
        </>
      )}
    </main>
  );
}
