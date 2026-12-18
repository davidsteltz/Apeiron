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
          'linear-gradient(95deg, rgba(9, 11, 16, 0.92) 0%, rgba(9, 11, 16, 0.62) 42%, rgba(9, 11, 16, 0.10) 74%, transparent 100%)',
      }}
    >
      <div className="flex-1 flex items-center px-8 sm:px-14 lg:px-20 bg-[#090b10]/55 sm:bg-transparent">
        <div className="max-w-lg pointer-events-auto">
          {/* Bespoke geometric fractal emblem + current realm formula */}
          <div className="mb-7 flex items-center gap-3.5">
            <svg
              width="42"
              height="42"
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
            <div className="flex items-baseline gap-2 text-xs text-[#9aa5b8] font-mono-tabular tracking-[0.015em]">
              <span className="text-[#cfd7e6]">{realm.name}</span>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span>{realm.formula}</span>
            </div>
          </div>

          {/* Dedicated breathing variable wordmark line — zero layout shift on neighbors */}
          <h1
            data-testid="apeiron-wordmark"
            className="apeiron-breathing-title optical-hang-a text-[3.4rem] sm:text-[4.35rem] text-[#f4f6fa] leading-[0.98] select-text"
          >
            <span className="kern-ap">A</span>pei<span className="kern-ro">r</span>on
          </h1>

          {/* Polytonic Greek companion + morphological etymology locked to left spine */}
          <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <span
              lang="grc"
              aria-label="Ancient Greek: apeiron"
              className="font-editorial italic text-[28px] sm:text-[32px] font-normal text-[#e2a854]/95 leading-none tracking-[0.015em]"
            >
              ἄπειρον
            </span>
            <span aria-hidden="true" className="text-white/20 text-sm select-none">
              /
            </span>
            <span className="text-[11.5px] text-[#95a1b6] font-mono-tabular tracking-[0.015em]">
              <span lang="grc" className="font-editorial italic text-[14px] text-[#d5ddeb] mr-1">
                ἀ-
              </span>
              without
              <span aria-hidden="true" className="mx-1.5 text-white/25">
                ·
              </span>
              <span lang="grc" className="font-editorial italic text-[14px] text-[#d5ddeb] mr-1">
                πεῖρας
              </span>
              boundary
            </span>
          </div>

          {/* Philosophical definition separated by a quiet top hairline rather than a heavy side bar */}
          <figure className="mt-5 border-t border-white/10 pt-4 max-w-sm">
            <blockquote
              className="font-editorial italic text-[19.5px] sm:text-[21.5px] text-[#e7ecf6] leading-[1.36] tracking-[0.005em]"
              style={{textWrap: 'pretty'}}
            >
              The boundless—where no outer horizon holds, and every limit unfolds into deeper form.
            </blockquote>
            <figcaption className="mt-2 text-[11px] text-[#8490a6] font-mono-tabular tracking-[0.02em]">
              Anaximander of Miletus
              <span aria-hidden="true" className="mx-1.5 text-white/25">
                ·
              </span>
              c. 550 <span className="font-small-caps">bce</span>
            </figcaption>
          </figure>

          <p
            className="mt-5 text-[14px] text-[#a7b2c6] leading-[1.6] tracking-[0.008em] max-w-sm"
            style={{textWrap: 'pretty'}}
          >
            Glide through raymarched 3D fractal monuments and sculpt geometry, sunlight, shading,
            and mineral palettes in real time.
          </p>

          <div className="mt-7 flex items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStartExplore}
              className="px-6 py-3 rounded-lg bg-[#e2a854] hover:bg-[#ebb76b] active:bg-[#d19540] text-[#0c0e14] font-semibold text-sm tracking-[0.008em] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a854]"
            >
              Explore World
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless control hint in bottom safe margin */}
      <footer className="px-8 sm:px-14 lg:px-20 pb-7 bg-[#090b10]/55 sm:bg-transparent pointer-events-none">
        <p className="text-[11.5px] text-[#95a0b4] tracking-[0.015em] font-mono-tabular">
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
