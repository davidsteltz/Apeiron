import {useCallback, useEffect, useRef, useState} from 'react';
import {ControlDock, type DockTab} from './components/ControlDock';
import {FocusReticle, type FocusReticlePulse} from './components/FocusReticle';
import {
  DEFAULT_FLIGHT_SETTINGS,
  FractalCanvas,
  type CameraPose,
  type CameraTelemetry,
  type FlightSettings,
  type FocusPullEvent,
  type FractalCanvasHandle,
  type GamepadConnectionInfo,
} from './components/FractalCanvas';
import {HudChrome} from './components/HudChrome';
import {PostcardModal} from './components/PostcardModal';
import {TitleOverlay} from './components/TitleOverlay';
import {TouchFlightOverlay} from './components/TouchFlightOverlay';
import {
  COLOR_PALETTES,
  applyEnvOverrides,
  applyPalettePreset,
  getDefaultEnvironmentForRealm,
  type EnvironmentSettings,
} from './fractal/environment';
import type {GamepadButtonActions} from './fractal/gamepad';
import {clamp} from './fractal/math';
import {decodeShareHash, encodeShareHash, type ShareableSceneState} from './fractal/permalink';
import type {PostcardMetadata} from './fractal/postcard';
import {DEFAULT_CINEMA_FOCUS, type CinemaFocusState} from './fractal/progressive';
import {FRACTAL_REALMS, getRealmById, type FractalParams, type RealmId} from './fractal/realms';
import {detectCoarseTouchDevice, type TouchFlightInput} from './fractal/touch';
import type {CuratedVista} from './fractal/vistas';
import {fractalAudio} from './lib/audioEngine';

type AppMode = 'title' | 'playing' | 'paused';

function readInitialAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function readInitialShareState(): ShareableSceneState | null {
  if (typeof window === 'undefined') return null;
  return decodeShareHash(window.location.hash);
}

function getInitialEnvironment(realmId: RealmId): EnvironmentSettings {
  const envVars = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return applyEnvOverrides(getDefaultEnvironmentForRealm(realmId), envVars);
}

export default function App() {
  const initialSharedRef = useRef<ShareableSceneState | null | undefined>(undefined);
  if (initialSharedRef.current === undefined) {
    initialSharedRef.current = readInitialShareState();
  }
  const initialShared = initialSharedRef.current;

  const [mode, setMode] = useState<AppMode>(() =>
    initialShared || readInitialAutostart() ? 'playing' : 'title',
  );
  const [realmId, setRealmId] = useState<RealmId>(() => initialShared?.realmId ?? 'mandelbulb');
  const realm = getRealmById(realmId);

  const [params, setParams] = useState<FractalParams>(() =>
    initialShared ? {...initialShared.params} : {...realm.defaults},
  );
  const [environment, setEnvironment] = useState<EnvironmentSettings>(() =>
    initialShared ? {...initialShared.environment} : getInitialEnvironment('mandelbulb'),
  );
  const [cinemaFocus, setCinemaFocus] = useState<CinemaFocusState>(() =>
    initialShared?.cinemaFocus ? {...initialShared.cinemaFocus} : {...DEFAULT_CINEMA_FOCUS},
  );
  const [focusReticle, setFocusReticle] = useState<FocusReticlePulse | null>(null);
  const focusReticleTimerRef = useRef<number>(0);

  const [flightSettings, setFlightSettings] = useState<FlightSettings>(() => ({
    ...DEFAULT_FLIGHT_SETTINGS,
  }));
  const [gamepad, setGamepad] = useState<GamepadConnectionInfo>({
    connected: false,
    name: '',
  });
  const [touchMode, setTouchMode] = useState<boolean>(() => detectCoarseTouchDevice());
  const [touchPadEnabled, setTouchPadEnabled] = useState<boolean>(() => detectCoarseTouchDevice());
  const touchPadOverrideRef = useRef(false);

  const [autoOrbit, setAutoOrbit] = useState(false);
  const [livingDrift, setLivingDrift] = useState(false);
  const [activeVistaId, setActiveVistaId] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>('realms');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(
    () => detectCoarseTouchDevice() && typeof window !== 'undefined' && window.innerWidth < 768,
  );
  const [hudVisible, setHudVisible] = useState(true);
  const [muted, setMuted] = useState(true);
  const [linkCopied, setLinkCopied] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [capturedPostcard, setCapturedPostcard] = useState<{
    canvas: HTMLCanvasElement;
    metadata: PostcardMetadata;
  } | null>(null);

  const [telemetry, setTelemetry] = useState<CameraTelemetry>({
    x: initialShared?.pos.x ?? realm.spawnPos.x,
    y: initialShared?.pos.y ?? realm.spawnPos.y,
    z: initialShared?.pos.z ?? realm.spawnPos.z,
    surfaceDistance: 1.4,
    speed: 0,
  });

  const canvasRef = useRef<FractalCanvasHandle | null>(null);
  const telemetryRef = useRef<CameraTelemetry>(telemetry);
  telemetryRef.current = telemetry;

  const stateRef = useRef({realmId, params, environment, cinemaFocus});
  stateRef.current = {realmId, params, environment, cinemaFocus};

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  // Keep procedural audio synchronized with mode, realm, and mute state
  useEffect(() => {
    fractalAudio.setRealm(realmId);
    fractalAudio.setMuted(muted);
    fractalAudio.setActive(mode === 'playing');
  }, [realmId, muted, mode]);

  useEffect(() => {
    return () => {
      if (focusReticleTimerRef.current) {
        window.clearTimeout(focusReticleTimerRef.current);
      }
    };
  }, []);

  const syncShareHash = useCallback((pose: CameraPose) => {
    if (typeof window === 'undefined') return;
    const s = stateRef.current;
    const hash = encodeShareHash({
      realmId: s.realmId,
      pos: pose.pos,
      yaw: pose.yaw,
      pitch: pose.pitch,
      params: s.params,
      environment: s.environment,
      cinemaFocus: s.cinemaFocus,
    });
    if (window.location.hash !== hash) {
      try {
        window.history.replaceState(null, '', hash);
      } catch {
        // Ignore history restrictions in sandboxed embeds
      }
    }
    return hash;
  }, []);

  const handleCopyShareLink = useCallback(() => {
    const pose = canvasRef.current?.getCameraPose();
    if (!pose) return;
    const hash = syncShareHash(pose);
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}${window.location.search}${hash ?? ''}`
        : '';
    if (fullUrl && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(fullUrl).catch(() => {
        // Ignore clipboard permission denials in restricted embeds
      });
    }
    setLinkCopied(true);
    fractalAudio.playChime(1.24);
    window.setTimeout(() => setLinkCopied(false), 1800);
  }, [syncShareHash]);

  const handleTouchDetected = useCallback(() => {
    setTouchMode(true);
    if (!touchPadOverrideRef.current) {
      setTouchPadEnabled(true);
    }
  }, []);

  const handleToggleTouchPad = useCallback(() => {
    touchPadOverrideRef.current = true;
    setTouchPadEnabled((prev) => !prev);
  }, []);

  const handleTouchFlight = useCallback((input: TouchFlightInput) => {
    canvasRef.current?.setTouchFlightInput(input);
  }, []);

  const handleSelectRealm = useCallback((nextId: RealmId) => {
    const nextRealm = getRealmById(nextId);
    setRealmId(nextId);
    setActiveVistaId(null);
    setParams((prev) => ({...nextRealm.defaults, speed: prev.speed}));
    setEnvironment(getInitialEnvironment(nextId));
    setCinemaFocus((prev) => ({...prev, locked: false}));
    setFocusReticle(null);
    fractalAudio.playChime(1 + nextRealm.shaderIndex * 0.14);
  }, []);

  const handleSelectVista = useCallback((vista: CuratedVista) => {
    setActiveVistaId(vista.id);
    setAutoOrbit(false);
    canvasRef.current?.glideToPose(
      {pos: vista.pos, yaw: vista.yaw, pitch: vista.pitch},
      false,
    );
    if (vista.focusDist !== undefined) {
      setCinemaFocus((prev) => ({
        ...prev,
        locked: true,
        focusDist: vista.focusDist!,
      }));
    } else {
      setCinemaFocus((prev) => ({...prev, locked: false}));
    }
    fractalAudio.playChime(1.18);
  }, []);

  const handleFocusPull = useCallback((event: FocusPullEvent) => {
    setCinemaFocus((prev) => {
      const next: CinemaFocusState = event.hit
        ? {
            ...prev,
            locked: true,
            focusDist: clamp(event.focusDist, 0.18, 10.5),
          }
        : {
            ...prev,
            locked: false,
          };

      if (focusReticleTimerRef.current) {
        window.clearTimeout(focusReticleTimerRef.current);
      }
      setFocusReticle({
        id: Date.now() + Math.random(),
        x: event.screenX,
        y: event.screenY,
        locked: next.locked,
        focusDist: next.focusDist,
        fStop: next.fStop,
      });
      focusReticleTimerRef.current = window.setTimeout(() => {
        setFocusReticle(null);
      }, 1700);
      return next;
    });
    fractalAudio.playChime(event.hit ? 1.48 : 0.92);
  }, []);

  const handleClearFocus = useCallback(() => {
    setCinemaFocus((prev) => ({...prev, locked: false}));
    setFocusReticle(null);
  }, []);

  const handleStepRealm = useCallback(
    (delta: number) => {
      const idx = FRACTAL_REALMS.findIndex((r) => r.id === realmId);
      const nextIdx = (idx + delta + FRACTAL_REALMS.length) % FRACTAL_REALMS.length;
      handleSelectRealm(FRACTAL_REALMS[nextIdx].id);
    },
    [realmId, handleSelectRealm],
  );

  const handleStepPalette = useCallback((delta: number) => {
    setEnvironment((prev) => {
      const idx = COLOR_PALETTES.findIndex((p) => p.id === prev.paletteId);
      const startIdx = idx === -1 ? 0 : idx;
      const nextIdx = (startIdx + delta + COLOR_PALETTES.length) % COLOR_PALETTES.length;
      return applyPalettePreset(prev, COLOR_PALETTES[nextIdx].id);
    });
  }, []);

  const handleStartExplore = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (touchMode && typeof window !== 'undefined' && window.innerWidth < 768) {
      setDockCollapsed(true);
    }
    canvasRef.current?.resetCamera(true);
    document.body.dataset.state = 'playing';
    setMode('playing');
    fractalAudio.playChime(1.0);
  }, [touchMode]);

  const handleReturnToTitle = useCallback(() => {
    setMode('title');
  }, []);

  const handleTelemetry = useCallback((next: CameraTelemetry) => {
    setTelemetry(next);
    fractalAudio.updateFlightTone(next.speed, next.surfaceDistance);
  }, []);

  const handleCapturePostcard = useCallback(() => {
    const snap = canvasRef.current?.captureFrame();
    if (!snap) return;
    fractalAudio.playChime(1.36);
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 180);
    const t = telemetryRef.current;
    setCapturedPostcard({
      canvas: snap,
      metadata: {
        realmId: realm.id,
        realmName: realm.name,
        formula: realm.formula,
        x: t.x,
        y: t.y,
        z: t.z,
      },
    });
  }, [realm.id, realm.name, realm.formula]);

  const handleGamepadAction = useCallback(
    (actions: GamepadButtonActions) => {
      if (mode === 'title') {
        if (actions.startOrPause || actions.confirm) {
          handleStartExplore();
        }
        return;
      }

      if (mode === 'paused') {
        if (actions.startOrPause || actions.confirm || actions.back) {
          setMode('playing');
        }
        return;
      }

      if (actions.startOrPause) {
        setMode('paused');
        return;
      }
      if (actions.nextRealm) {
        handleStepRealm(1);
      } else if (actions.prevRealm) {
        handleStepRealm(-1);
      }
      if (actions.toggleOrbit) {
        setAutoOrbit((prev) => !prev);
      }
      if (actions.toggleDock) {
        setDockCollapsed((prev) => !prev);
      }
      if (actions.resetCamera) {
        setActiveVistaId(null);
        setCinemaFocus((prev) => ({...prev, locked: false}));
        canvasRef.current?.resetCamera(false);
      }
      if (actions.speedUp) {
        setParams((prev) => ({...prev, speed: clamp(prev.speed + 0.15, 0.4, 2.4)}));
      } else if (actions.speedDown) {
        setParams((prev) => ({...prev, speed: clamp(prev.speed - 0.15, 0.4, 2.4)}));
      }
      if (actions.nextPalette) {
        handleStepPalette(1);
      } else if (actions.prevPalette) {
        handleStepPalette(-1);
      }
    },
    [mode, handleStartExplore, handleStepRealm, handleStepPalette],
  );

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

      if (capturedPostcard) {
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setMode((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        return;
      }

      if (mode !== 'playing') return;

      if (!e.repeat && e.code === 'KeyS' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        return;
      }

      if (!e.repeat && e.code === 'KeyK') {
        e.preventDefault();
        handleCapturePostcard();
        return;
      }

      if (!e.repeat && e.code === 'KeyL') {
        e.preventDefault();
        handleCopyShareLink();
        return;
      }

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
        setActiveVistaId(null);
        setCinemaFocus((prev) => ({...prev, locked: false}));
        canvasRef.current?.resetCamera(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mode, capturedPostcard, handleStartExplore, handleCapturePostcard, handleCopyShareLink]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#090b10] select-none">
      {/* Persistent isolated WebGL2 raymarched 3D fractal viewport */}
      <FractalCanvas
        ref={canvasRef}
        realmId={realmId}
        initialPose={
          initialShared
            ? {pos: initialShared.pos, yaw: initialShared.yaw, pitch: initialShared.pitch}
            : undefined
        }
        params={params}
        environment={environment}
        cinemaFocus={cinemaFocus}
        flightSettings={flightSettings}
        mode={capturedPostcard ? 'paused' : mode}
        autoOrbit={autoOrbit}
        livingDrift={livingDrift}
        onTelemetry={handleTelemetry}
        onFocusPull={handleFocusPull}
        onPoseSettled={syncShareHash}
        onGamepadStatus={setGamepad}
        onGamepadAction={handleGamepadAction}
        onTouchDetected={handleTouchDetected}
      />

      {/* Transient Optical Cinema Focus Reticle */}
      {mode === 'playing' && !capturedPostcard && <FocusReticle pulse={focusReticle} />}

      {/* Subtle camera shutter flash on postcard capture */}
      {shutterFlash && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none bg-white/25 transition-opacity duration-150"
        />
      )}

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleOverlay
          realm={realm}
          gamepadConnected={gamepad.connected}
          touchMode={touchMode}
          onStartExplore={handleStartExplore}
        />
      )}

      {/* Active HUD, Touch Flight Pad & Unified Collapsible Control Dock */}
      {mode !== 'title' && (
        <>
          <HudChrome
            realm={realm}
            telemetry={telemetry}
            gamepad={gamepad}
            cinemaFocus={cinemaFocus}
            linkCopied={linkCopied}
            muted={muted}
            hudVisible={hudVisible && !capturedPostcard}
            paused={mode === 'paused'}
            onClearFocus={handleClearFocus}
            onCopyShareLink={handleCopyShareLink}
            onCapturePostcard={handleCapturePostcard}
            onToggleMute={() => setMuted((prev) => !prev)}
            onResetCamera={() => {
              setActiveVistaId(null);
              setCinemaFocus((prev) => ({...prev, locked: false}));
              canvasRef.current?.resetCamera(false);
            }}
            onTogglePause={() =>
              setMode((prev) => (prev === 'paused' ? 'playing' : 'paused'))
            }
            onReturnToTitle={handleReturnToTitle}
          />

          <TouchFlightOverlay
            visible={mode === 'playing' && !capturedPostcard && touchPadEnabled && dockCollapsed}
            onChangeFlight={handleTouchFlight}
          />

          {mode === 'playing' && !capturedPostcard && (
            <ControlDock
              activeTab={dockTab}
              onSelectTab={(tab) => {
                setDockTab(tab);
                setHudVisible(true);
              }}
              collapsed={dockCollapsed}
              onToggleCollapsed={() => setDockCollapsed((prev) => !prev)}
              realm={realm}
              activeVistaId={activeVistaId}
              onSelectRealm={handleSelectRealm}
              onSelectVista={handleSelectVista}
              params={params}
              onChangeParams={setParams}
              onResetParams={() =>
                setParams((prev) => ({...realm.defaults, speed: prev.speed}))
              }
              environment={environment}
              onChangeEnvironment={setEnvironment}
              onResetEnvironment={() => setEnvironment(getInitialEnvironment(realmId))}
              cinemaFocus={cinemaFocus}
              onChangeCinemaFocus={setCinemaFocus}
              flightSettings={flightSettings}
              onChangeFlightSettings={setFlightSettings}
              onResetFlightSettings={() => {
                setFlightSettings({...DEFAULT_FLIGHT_SETTINGS});
                setParams((prev) => ({...prev, speed: realm.defaults.speed}));
              }}
              gamepad={gamepad}
              touchPadEnabled={touchPadEnabled}
              onToggleTouchPad={handleToggleTouchPad}
              autoOrbit={autoOrbit}
              onToggleAutoOrbit={() => setAutoOrbit((prev) => !prev)}
              livingDrift={livingDrift}
              onToggleLivingDrift={() => setLivingDrift((prev) => !prev)}
            />
          )}

          {capturedPostcard && (
            <PostcardModal
              sourceCanvas={capturedPostcard.canvas}
              metadata={capturedPostcard.metadata}
              linkCopied={linkCopied}
              onCopyShareLink={handleCopyShareLink}
              onClose={() => setCapturedPostcard(null)}
            />
          )}
        </>
      )}
    </main>
  );
}
