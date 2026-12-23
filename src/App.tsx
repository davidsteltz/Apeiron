import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ControlDock, type DockTab} from './components/ControlDock';
import {ExhibitionFrame} from './components/ExhibitionFrame';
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
import {RealmCurtain, type RealmCurtainState} from './components/RealmCurtain';
import {TitleOverlay} from './components/TitleOverlay';
import {TouchFlightOverlay} from './components/TouchFlightOverlay';
import {ShortcutsModal} from './components/ShortcutsModal';
import {cycleMotionMode, type MotionMode} from './fractal/dive';
import {
  COLOR_PALETTES,
  applyAtmospherePreset,
  applyEnvOverrides,
  applyPalettePreset,
  getDefaultEnvironmentForRealm,
  resolveAdaptiveAccentHex,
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
  const [titleExiting, setTitleExiting] = useState(false);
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
  const [realmCurtain, setRealmCurtain] = useState<RealmCurtainState | null>(null);
  const focusReticleTimerRef = useRef<number>(0);
  const realmCurtainTimerRef = useRef<number>(0);
  const titleExitTimerRef = useRef<number>(0);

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

  const [motionMode, setMotionMode] = useState<MotionMode>('off');
  const [livingDrift, setLivingDrift] = useState(false);
  const [activeVistaId, setActiveVistaId] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>('realms');
  // Collapsed by default so visitors arrive in an open, distractionless 100% canvas
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(true);
  const [galleryMode, setGalleryMode] = useState<boolean>(false);
  const [frameVisible, setFrameVisible] = useState<boolean>(true);
  const [isFlying, setIsFlying] = useState<boolean>(false);
  const [idleQuiet, setIdleQuiet] = useState<boolean>(false);
  const [showFocusWhisper, setShowFocusWhisper] = useState<boolean>(true);
  const [hudVisible, setHudVisible] = useState(true);
  const [muted, setMuted] = useState(true);
  const [linkCopied, setLinkCopied] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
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

  const accentHex = useMemo(
    () => resolveAdaptiveAccentHex(environment, realm.accentHex),
    [environment, realm.accentHex],
  );

  // Sync adaptive mineral accent to root CSS variable for smooth chromatic harmony
  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accentHex);
  }, [accentHex]);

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

  // One-time ephemeral whisper on arrival that quietly vanishes after 5.5 seconds
  useEffect(() => {
    if (mode !== 'playing' || !showFocusWhisper) return;
    const id = window.setTimeout(() => setShowFocusWhisper(false), 5500);
    return () => window.clearTimeout(id);
  }, [mode, showFocusWhisper]);

  // Auto-quiet HUD after 4.8s of stillness when drawer is closed; wakes on pointer move
  useEffect(() => {
    if (mode !== 'playing' || !dockCollapsed || galleryMode || capturedPostcard) {
      setIdleQuiet(false);
      return;
    }
    let timer = window.setTimeout(() => setIdleQuiet(true), 4800);
    const wake = () => {
      setIdleQuiet(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdleQuiet(true), 4800);
    };
    window.addEventListener('pointermove', wake, {passive: true});
    window.addEventListener('pointerdown', wake, {passive: true});
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [mode, dockCollapsed, galleryMode, capturedPostcard]);

  useEffect(() => {
    return () => {
      if (focusReticleTimerRef.current) window.clearTimeout(focusReticleTimerRef.current);
      if (realmCurtainTimerRef.current) window.clearTimeout(realmCurtainTimerRef.current);
      if (titleExitTimerRef.current) window.clearTimeout(titleExitTimerRef.current);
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

  const handleSelectRealm = useCallback(
    (nextId: RealmId) => {
      const nextRealm = getRealmById(nextId);
      const nextEnv = getInitialEnvironment(nextId);
      const nextAccent = resolveAdaptiveAccentHex(nextEnv, nextRealm.accentHex);

      // Sweep theatrical editorial curtain when switching realms during live exploration
      if (mode === 'playing' && nextId !== stateRef.current.realmId) {
        if (realmCurtainTimerRef.current) {
          window.clearTimeout(realmCurtainTimerRef.current);
        }
        setRealmCurtain({
          id: Date.now() + Math.random(),
          realm: nextRealm,
          accentHex: nextAccent,
        });
        realmCurtainTimerRef.current = window.setTimeout(() => {
          setRealmCurtain(null);
        }, 780);
      }

      setRealmId(nextId);
      setActiveVistaId(null);
      setParams((prev) => ({...nextRealm.defaults, speed: prev.speed}));
      setEnvironment(nextEnv);
      setCinemaFocus((prev) => ({...prev, locked: false}));
      setFocusReticle(null);
      fractalAudio.playChime(1 + nextRealm.shaderIndex * 0.14);
    },
    [mode],
  );

  const handleSelectVista = useCallback((vista: CuratedVista) => {
    setActiveVistaId(vista.id);
    setMotionMode('off');
    setCinemaFocus((prev) => ({...prev, locked: false}));
    setFocusReticle(null);
    if (vista.atmospherePreset) {
      setEnvironment((prev) => {
        const withAtm = applyAtmospherePreset(prev, vista.atmospherePreset!);
        return vista.paletteId ? applyPalettePreset(withAtm, vista.paletteId) : withAtm;
      });
    } else if (vista.paletteId) {
      setEnvironment((prev) => applyPalettePreset(prev, vista.paletteId!));
    }
    canvasRef.current?.glideToPose(
      {pos: vista.pos, yaw: vista.yaw, pitch: vista.pitch},
      false,
    );
    fractalAudio.playChime(1.18);
  }, []);

  const handleCancelMotion = useCallback(() => {
    setMotionMode('off');
  }, []);

  const handleFocusPull = useCallback((event: FocusPullEvent) => {
    setShowFocusWhisper(false);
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
    if (titleExiting) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setDockCollapsed(true);
    setGalleryMode(false);
    setTitleExiting(true);
    // Smoothly glide camera out of title orbit into the opening sculptural composition
    canvasRef.current?.resetCamera(false);
    fractalAudio.playChime(1.0);
    if (titleExitTimerRef.current) {
      window.clearTimeout(titleExitTimerRef.current);
    }
    titleExitTimerRef.current = window.setTimeout(() => {
      document.body.dataset.state = 'playing';
      setMode('playing');
      setTitleExiting(false);
    }, 520);
  }, [titleExiting]);

  const handleReturnToTitle = useCallback(() => {
    setGalleryMode(false);
    setDockCollapsed(true);
    setTitleExiting(false);
    setMode('title');
  }, []);

  const handleTelemetry = useCallback((next: CameraTelemetry) => {
    setTelemetry(next);
    fractalAudio.updateFlightTone(next.speed, next.surfaceDistance);
  }, []);

  const handleFlightActivityChange = useCallback((active: boolean) => {
    setIsFlying(active);
    if (active) {
      setShowFocusWhisper(false);
    }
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
        plate: realm.plate,
        realmName: realm.name,
        formula: realm.formula,
        x: t.x,
        y: t.y,
        z: t.z,
        accentHex,
      },
    });
  }, [realm.id, realm.plate, realm.name, realm.formula, accentHex]);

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
        setMotionMode((prev) => cycleMotionMode(prev));
      }
      if (actions.toggleDock) {
        setDockCollapsed((prev) => !prev);
      }
      if (actions.resetCamera) {
        setActiveVistaId(null);
        setMotionMode('off');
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

      if (e.code === 'Escape') {
        e.preventDefault();
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (galleryMode) {
          setGalleryMode(false);
          return;
        }
        if (!dockCollapsed && mode === 'playing') {
          setDockCollapsed(true);
          return;
        }
        setMode((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        return;
      }

      if (!e.repeat && (e.key === '?' || (e.shiftKey && e.code === 'Slash'))) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (e.code === 'KeyP') {
        e.preventDefault();
        setMode((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        return;
      }

      if (mode !== 'playing') return;

      // Collapse summoned drawer gently when user starts flying with WASD
      if (
        !dockCollapsed &&
        (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD')
      ) {
        setDockCollapsed(true);
      }

      if (!e.repeat && e.code === 'KeyG') {
        e.preventDefault();
        setGalleryMode((prev) => !prev);
        return;
      }

      if (!e.repeat && e.code === 'KeyF') {
        e.preventDefault();
        setFrameVisible((prev) => !prev);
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

      if (!e.repeat && e.code === 'KeyH') {
        e.preventDefault();
        setGalleryMode(false);
        setDockCollapsed((prev) => !prev);
        return;
      }

      if (!e.repeat && e.code === 'KeyM') {
        e.preventDefault();
        setMuted((prev) => !prev);
        return;
      }

      if (!e.repeat && e.code === 'KeyO') {
        e.preventDefault();
        setMotionMode((prev) => cycleMotionMode(prev));
        fractalAudio.playChime(1.12);
        return;
      }

      if (!e.repeat && e.code === 'KeyR') {
        e.preventDefault();
        setActiveVistaId(null);
        setMotionMode('off');
        setCinemaFocus((prev) => ({...prev, locked: false}));
        canvasRef.current?.resetCamera(false);
        return;
      }

      // Direct plate selection via keys 1-4
      if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const plateIdx =
          e.code === 'Digit1'
            ? 0
            : e.code === 'Digit2'
              ? 1
              : e.code === 'Digit3'
                ? 2
                : e.code === 'Digit4'
                  ? 3
                  : -1;
        if (plateIdx >= 0 && FRACTAL_REALMS[plateIdx]) {
          e.preventDefault();
          handleSelectRealm(FRACTAL_REALMS[plateIdx].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    mode,
    galleryMode,
    dockCollapsed,
    capturedPostcard,
    handleStartExplore,
    handleCapturePostcard,
    handleCopyShareLink,
    handleSelectRealm,
  ]);

  const autoQuiet = (isFlying || idleQuiet) && dockCollapsed && !galleryMode;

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
        mode={capturedPostcard ? 'paused' : mode === 'title' && titleExiting ? 'playing' : mode}
        motionMode={motionMode}
        livingDrift={livingDrift}
        onCancelMotion={handleCancelMotion}
        onTelemetry={handleTelemetry}
        onFocusPull={handleFocusPull}
        onFocusAutoRelease={handleClearFocus}
        onPoseSettled={syncShareHash}
        onGamepadStatus={setGamepad}
        onGamepadAction={handleGamepadAction}
        onTouchDetected={handleTouchDetected}
        onFlightActivityChange={handleFlightActivityChange}
      />

      {/* Exhibition Passe-Partout / Optical Viewfinder Frame */}
      {mode !== 'title' && !capturedPostcard && (
        <ExhibitionFrame visible={frameVisible && !galleryMode} accentHex={accentHex} />
      )}

      {/* Transient Optical Cinema Focus Reticle */}
      {mode === 'playing' && !capturedPostcard && (
        <FocusReticle pulse={focusReticle} accentHex={accentHex} />
      )}

      {/* Atmospheric Editorial Curtain on Realm Switch */}
      {mode === 'playing' && !capturedPostcard && <RealmCurtain curtain={realmCurtain} />}

      {/* Subtle camera shutter flash on postcard capture */}
      {shutterFlash && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none bg-white/25 backdrop-blur-xs transition-opacity duration-150"
        />
      )}

      {/* Exhibition Title Plate */}
      {mode === 'title' && (
        <TitleOverlay
          realm={realm}
          accentHex={accentHex}
          exiting={titleExiting}
          gamepadConnected={gamepad.connected}
          touchMode={touchMode}
          onSelectRealm={handleSelectRealm}
          onStartExplore={handleStartExplore}
        />
      )}

      {/* Borderless Perimeter HUD, Touch Flight Pad & Whisper Control Dock */}
      {mode !== 'title' && (
        <>
          <HudChrome
            realm={realm}
            accentHex={accentHex}
            telemetry={telemetry}
            gamepad={gamepad}
            cinemaFocus={cinemaFocus}
            linkCopied={linkCopied}
            muted={muted}
            hudVisible={hudVisible && !capturedPostcard}
            galleryMode={galleryMode}
            frameVisible={frameVisible}
            autoQuiet={autoQuiet}
            paused={mode === 'paused'}
            onClearFocus={handleClearFocus}
            onCopyShareLink={handleCopyShareLink}
            onCapturePostcard={handleCapturePostcard}
            onToggleFrame={() => setFrameVisible((prev) => !prev)}
            onToggleGalleryMode={() => setGalleryMode((prev) => !prev)}
            onToggleMute={() => setMuted((prev) => !prev)}
            onResetCamera={() => {
              setActiveVistaId(null);
              setMotionMode('off');
              setCinemaFocus((prev) => ({...prev, locked: false}));
              canvasRef.current?.resetCamera(false);
            }}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onTogglePause={() =>
              setMode((prev) => (prev === 'paused' ? 'playing' : 'paused'))
            }
            onReturnToTitle={handleReturnToTitle}
          />

          <TouchFlightOverlay
            visible={
              mode === 'playing' &&
              !capturedPostcard &&
              !galleryMode &&
              touchPadEnabled &&
              dockCollapsed
            }
            onChangeFlight={handleTouchFlight}
          />

          {mode === 'playing' && !capturedPostcard && (
            <ControlDock
              activeTab={dockTab}
              onSelectTab={(tab) => {
                setDockTab(tab);
                setHudVisible(true);
                setShowFocusWhisper(false);
              }}
              collapsed={dockCollapsed}
              onToggleCollapsed={() => {
                setDockCollapsed((prev) => !prev);
                setShowFocusWhisper(false);
              }}
              galleryMode={galleryMode}
              autoQuiet={autoQuiet}
              showFocusWhisper={showFocusWhisper}
              accentHex={accentHex}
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
              frameVisible={frameVisible}
              onToggleFrame={() => setFrameVisible((prev) => !prev)}
              motionMode={motionMode}
              onChangeMotionMode={setMotionMode}
              livingDrift={livingDrift}
              onToggleLivingDrift={() => setLivingDrift((prev) => !prev)}
            />
          )}

          {capturedPostcard && (
            <PostcardModal
              sourceCanvas={capturedPostcard.canvas}
              metadata={capturedPostcard.metadata}
              accentHex={accentHex}
              linkCopied={linkCopied}
              onCopyShareLink={handleCopyShareLink}
              onClose={() => setCapturedPostcard(null)}
            />
          )}

          <ShortcutsModal
            isOpen={shortcutsOpen && !capturedPostcard}
            onClose={() => setShortcutsOpen(false)}
            accentHex={accentHex}
            flightSettings={flightSettings}
            onChangeFlightSettings={setFlightSettings}
            flightSpeed={params.speed}
            onChangeFlightSpeed={(speed) => setParams((prev) => ({...prev, speed}))}
            gamepadConnected={gamepad.connected}
          />
        </>
      )}
    </main>
  );
}
