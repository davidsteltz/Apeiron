import type {FractalRealm} from '../fractal/realms';

interface TitleOverlayProps {
  realm: FractalRealm;
  gamepadConnected: boolean;
  touchMode: boolean;
  onStartExplore: () => void;
}

export function TitleOverlay({
  realm,
  gamepadConnected,
  touchMode,
  onStartExplore,
}: TitleOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      style={{
        background:
          'linear-gradient(95deg, rgba(9, 11, 16, 0.9) 0%, rgba(9, 11, 16, 0.58) 40%, rgba(9, 11, 16, 0.08) 72%, transparent 100%)',
      }}
    >
      <div className="flex-1 flex items-center px-8 sm:px-14 lg:px-20 bg-[#090b10]/55 sm:bg-transparent">
        <div className="max-w-md pointer-events-auto">
          {/* Bespoke inline SVG geometric fractal emblem */}
          <div className="mb-6 flex items-center gap-3.5">
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <polygon
                points="22,3 39,12.5 39,31.5 22,41 5,31.5 5,12.5"
                stroke="#e2a854"
                strokeWidth="1.5"
                fill="rgba(14, 17, 24, 0.72)"
              />
              <polygon
                points="22,9.5 33,15.8 33,28.2 22,34.5 11,28.2 11,15.8"
                stroke="rgba(237, 240, 245, 0.55)"
                strokeWidth="1.1"
                fill="none"
              />
              <polygon
                points="22,15.5 27.5,18.7 27.5,25.3 22,28.5 16.5,25.3 16.5,18.7"
                stroke="#e2a854"
                strokeWidth="1.2"
                fill="rgba(226, 168, 84, 0.16)"
              />
              <line x1="22" y1="3" x2="22" y2="15.5" stroke="rgba(237, 240, 245, 0.25)" strokeWidth="1" />
              <line x1="39" y1="31.5" x2="27.5" y2="25.3" stroke="rgba(237, 240, 245, 0.25)" strokeWidth="1" />
              <line x1="5" y1="31.5" x2="16.5" y2="25.3" stroke="rgba(237, 240, 245, 0.25)" strokeWidth="1" />
            </svg>
            <div className="text-xs text-[#9aa5b8] tracking-wide font-mono-tabular">
              {realm.name} · {realm.formula}
            </div>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1
              className="font-display text-5xl sm:text-6xl font-semibold tracking-tight text-[#f4f6fa] leading-[1.04]"
              style={{textWrap: 'balance'}}
            >
              Apeiron
            </h1>
            <span
              lang="grc"
              aria-label="Ancient Greek: apeiron"
              className="font-editorial italic text-3xl sm:text-[34px] font-normal text-[#e2a854]/90 leading-none tracking-[0.02em]"
            >
              ἄπειρον
            </span>
          </div>

          <figure className="mt-5 border-l border-[#e2a854]/45 pl-3.5 max-w-sm">
            <div className="text-[11px] tracking-wide text-[#95a1b6] font-mono-tabular">
              <span lang="grc" className="font-editorial italic text-[13px] text-[#cfd7e6]">
                ἀ-
              </span>{' '}
              without ·{' '}
              <span lang="grc" className="font-editorial italic text-[13px] text-[#cfd7e6]">
                πεῖρας
              </span>{' '}
              boundary
            </div>
            <blockquote className="mt-1.5 font-editorial italic text-[19px] sm:text-[21px] text-[#e6ebf5] leading-[1.35]">
              The boundless—where no outer horizon holds, and every limit unfolds into deeper form.
            </blockquote>
            <figcaption className="mt-1.5 text-[11px] text-[#8490a6] tracking-wide font-mono-tabular">
              Anaximander of Miletus · c. 550 BCE
            </figcaption>
          </figure>

          <p className="mt-5 text-sm text-[#a6b1c4] leading-relaxed max-w-sm">
            Glide through raymarched 3D fractal monuments and sculpt geometry, sunlight, shading,
            and mineral palettes in real time.
          </p>

          <div className="mt-7 flex items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStartExplore}
              className="px-6 py-3 rounded-lg bg-[#e2a854] hover:bg-[#ebb76b] active:bg-[#d19540] text-[#0c0e14] font-semibold text-sm transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a854]"
            >
              Explore World
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless control hint in bottom safe margin */}
      <footer className="px-8 sm:px-14 lg:px-20 pb-7 bg-[#090b10]/55 sm:bg-transparent pointer-events-none">
        <p className="text-xs text-[#95a0b4] tracking-wide font-mono-tabular">
          {gamepadConnected
            ? 'L-Stick Fly · R-Stick Look · LT / RT Dive & Rise · A or Start Explore'
            : touchMode
              ? 'Drag Look · Pinch Fly · Two-Finger Pan · Tap Explore'
              : 'WASD Fly · Drag / Arrows Look · Scroll Glide · Gamepad Supported · Enter Start'}
        </p>
      </footer>
    </div>
  );
}
