import {ArrowRight} from 'lucide-react';
import {FRACTAL_REALMS, type FractalRealm, type RealmId} from '../fractal/realms';

interface TitleOverlayProps {
  realm: FractalRealm;
  accentHex: string;
  exiting: boolean;
  gamepadConnected: boolean;
  touchMode: boolean;
  onSelectRealm: (id: RealmId) => void;
  onStartExplore: () => void;
}

export function TitleOverlay({
  realm,
  accentHex,
  exiting,
  gamepadConnected,
  touchMode,
  onSelectRealm,
  onStartExplore,
}: TitleOverlayProps) {
  return (
    <div
      className={`fixed inset-0 z-20 flex flex-col justify-between pointer-events-none transition-all duration-700 ease-out ${
        exiting ? 'opacity-0 -translate-y-2.5' : 'opacity-100 translate-y-0'
      }`}
    >
      {/* Translucent atmospheric left scrim with feathered progressive optical blur */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'linear-gradient(96deg, rgba(8, 10, 15, 0.78) 0%, rgba(8, 10, 15, 0.44) 36%, rgba(8, 10, 15, 0.08) 64%, transparent 100%)',
          backdropFilter: 'blur(9px)',
          WebkitBackdropFilter: 'blur(9px)',
          maskImage:
            'linear-gradient(96deg, black 0%, rgba(0, 0, 0, 0.78) 28%, rgba(0, 0, 0, 0.22) 48%, transparent 66%)',
          WebkitMaskImage:
            'linear-gradient(96deg, black 0%, rgba(0, 0, 0, 0.78) 28%, rgba(0, 0, 0, 0.22) 48%, transparent 66%)',
        }}
      />
      {/* Quiet Top Exhibition Plate Bar */}
      <header className="flex items-center justify-between gap-6 px-7 sm:px-14 lg:px-20 pt-7 sm:pt-9">
        <div className="flex items-center gap-3 min-w-0 hud-text-shadow">
          <svg
            width="28"
            height="28"
            viewBox="0 0 44 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <polygon
              points="22,3 39,12.5 39,31.5 22,41 5,31.5 5,12.5"
              stroke={accentHex}
              strokeWidth="1.4"
              fill="rgba(10, 13, 20, 0.45)"
            />
            <polygon
              points="22,10.5 32.5,16.4 32.5,27.6 22,33.5 11.5,27.6 11.5,16.4"
              stroke="rgba(237, 240, 245, 0.45)"
              strokeWidth="1.0"
              fill="none"
            />
            <polygon
              points="22,16.5 27,19.3 27,24.7 22,27.5 17,24.7 17,19.3"
              stroke={accentHex}
              strokeWidth="1.15"
              fill="none"
            />
          </svg>
          <div className="flex items-baseline gap-2 text-xs font-mono-tabular text-[#b5bfd1] tracking-[0.02em] truncate">
            <span className="font-editorial italic text-[15px] text-[#e7ecf6] shrink-0">
              Plate {realm.plate}
            </span>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="text-[#dce3ef] truncate">{realm.name}</span>
            <span aria-hidden="true" className="hidden sm:inline text-white/25">
              ·
            </span>
            <span className="hidden sm:inline text-[#95a1b6]">{realm.formula}</span>
          </div>
        </div>

        {/* Roman Numeral Realm Preview Switcher */}
        <nav
          aria-label="Preview fractal realms"
          className="pointer-events-auto flex items-center gap-1 sm:gap-2 shrink-0"
        >
          {FRACTAL_REALMS.map((item) => {
            const active = item.id === realm.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={exiting}
                aria-pressed={active}
                aria-label={`Preview Plate ${item.plate}: ${item.name}`}
                title={`${item.name} — ${item.formula}`}
                onClick={() => onSelectRealm(item.id)}
                className={`relative px-2.5 py-2 text-sm font-editorial italic tracking-[0.06em] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 hud-text-shadow focus-visible:outline-1 focus-visible:outline-offset-2 ${
                  active ? 'text-[#f4f6fa]' : 'text-[#8c97ac] hover:text-[#dce3ef]'
                }`}
                style={{outlineColor: accentHex}}
              >
                <span>{item.plate}</span>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-1 h-px transition-all duration-300"
                  style={{
                    backgroundColor: accentHex,
                    opacity: active ? 0.95 : 0,
                    transform: active ? 'scaleX(1)' : 'scaleX(0.25)',
                  }}
                />
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Monumental Exhibition Title Plate */}
      <div className="flex-1 flex items-center px-7 sm:px-14 lg:px-20">
        <div className="max-w-lg pointer-events-auto">
          {/* Dedicated breathing variable wordmark line — zero layout shift on neighbors */}
          <h1
            data-testid="apeiron-wordmark"
            className="apeiron-breathing-title optical-hang-a text-[3.6rem] sm:text-[4.85rem] text-[#f4f6fa] leading-[0.96] select-text hud-text-shadow"
          >
            <span className="kern-ap">A</span>pei<span className="kern-ro">r</span>on
          </h1>

          {/* Polytonic Greek companion + morphological etymology locked to left spine */}
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3.5 gap-y-1 hud-text-shadow">
            <span
              lang="grc"
              aria-label="Ancient Greek: apeiron"
              className="font-editorial italic text-[30px] sm:text-[34px] font-normal leading-none tracking-[0.015em] transition-colors duration-700"
              style={{color: accentHex}}
            >
              ἄπειρον
            </span>
            <span aria-hidden="true" className="text-white/25 text-sm select-none">
              /
            </span>
            <span className="text-[11.5px] text-[#aeb9cc] font-mono-tabular tracking-[0.018em]">
              <span lang="grc" className="font-editorial italic text-[14.5px] text-[#e2e8f2] mr-1">
                ἀ-
              </span>
              without
              <span aria-hidden="true" className="mx-1.5 text-white/28">
                ·
              </span>
              <span lang="grc" className="font-editorial italic text-[14.5px] text-[#e2e8f2] mr-1">
                πεῖρας
              </span>
              boundary
            </span>
          </div>

          {/* Philosophical definition separated by a quiet hairline */}
          <figure className="mt-7 border-t border-white/14 pt-5 max-w-sm hud-text-shadow">
            <blockquote
              className="font-editorial italic text-[21px] sm:text-[23.5px] text-[#edf1f9] leading-[1.35] tracking-[0.005em]"
              style={{textWrap: 'pretty'}}
            >
              The boundless—where no outer horizon holds, and every limit unfolds into deeper form.
            </blockquote>
            <figcaption className="mt-2.5 text-[11px] text-[#9aa6bc] font-mono-tabular tracking-[0.02em]">
              Anaximander of Miletus
              <span aria-hidden="true" className="mx-1.5 text-white/25">
                ·
              </span>
              c. 550 <span className="font-small-caps">bce</span>
            </figcaption>
          </figure>

          {/* Quiet Gallery Hairline Glass CTA */}
          <div className="mt-9 flex items-center gap-5">
            <button
              type="button"
              data-start="true"
              disabled={exiting}
              onClick={onStartExplore}
              className="group relative inline-flex items-center gap-3 px-6 py-3 rounded-sm text-sm font-medium tracking-[0.03em] text-[#f4f6fa] transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-3"
              style={{
                backgroundColor: 'rgba(10, 13, 20, 0.56)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: `1px solid color-mix(in srgb, ${accentHex} 58%, rgba(255,255,255,0.14))`,
                outlineColor: accentHex,
              }}
            >
              <span>Explore Boundlessly</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                style={{color: accentHex}}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>

      {/* Single quiet borderless control whisper + anthology imprint in bottom safe margin */}
      <footer className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5 px-7 sm:px-14 lg:px-20 pb-7 pointer-events-none hud-text-shadow">
        <p className="text-[11px] text-[#9aa6bc] tracking-[0.02em] font-mono-tabular truncate">
          {gamepadConnected
            ? 'L-Stick Fly · R-Stick Look · LT / RT Dive & Rise · A or Start Explore'
            : touchMode
              ? 'Drag Look · Pinch Fly · Two-Finger Pan · Tap Explore'
              : 'WASD Fly · Drag Look · Scroll Glide · Click Surface Focus · Enter Start'}
        </p>
        <span className="pointer-events-auto text-[11px] text-[#9aa6bc]/85 tracking-[0.04em] font-mono-tabular shrink-0">
          fractalfold.art by{' '}
          <a
            href="https://steltzdesign.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#b8c3d6] underline decoration-white/25 underline-offset-3 hover:text-[#f4f6fa] hover:decoration-white/60 transition-colors duration-150 focus-visible:outline-1 focus-visible:outline-offset-3"
            style={{outlineColor: accentHex}}
          >
            Steltz Design
          </a>
        </span>
      </footer>
    </div>
  );
}
