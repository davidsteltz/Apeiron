import type {FractalRealm} from '../fractal/realms';

export interface RealmCurtainState {
  id: number;
  realm: FractalRealm;
  accentHex: string;
}

interface RealmCurtainProps {
  curtain: RealmCurtainState | null;
}

/**
 * Brief atmospheric editorial curtain when transitioning between realms—
 * turning realm jumps into a gallery reveal while masking shader compilation.
 */
export function RealmCurtain({curtain}: RealmCurtainProps) {
  if (!curtain) return null;

  return (
    <div
      key={curtain.id}
      aria-live="polite"
      data-testid="realm-curtain"
      className="fixed inset-0 z-35 pointer-events-none flex items-center justify-center realm-curtain-sweep"
      style={{
        background:
          'radial-gradient(circle at 50% 48%, rgba(11, 14, 22, 0.78) 0%, rgba(7, 9, 14, 0.92) 100%)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      }}
    >
      <div className="flex flex-col items-center text-center px-6 realm-curtain-text">
        <span
          className="font-mono-tabular text-[11.5px] tracking-[0.12em]"
          style={{color: curtain.accentHex}}
        >
          Plate {curtain.realm.plate}
        </span>
        <span className="mt-2 font-editorial italic text-4xl sm:text-5xl text-[#f4f6fa] tracking-[-0.01em] leading-none">
          {curtain.realm.name}
        </span>
        <span
          aria-hidden="true"
          className="mt-4 h-px w-12"
          style={{backgroundColor: curtain.accentHex, opacity: 0.55}}
        />
        <span className="mt-3 text-xs font-mono-tabular text-[#9aa6bc] tracking-[0.04em]">
          {curtain.realm.formula}
        </span>
      </div>
    </div>
  );
}
