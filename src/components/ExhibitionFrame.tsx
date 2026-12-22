interface ExhibitionFrameProps {
  visible: boolean;
  accentHex: string;
}

/**
 * Whisper-thin exhibition passe-partout / optical ground-glass registration frame.
 * Pure fixed SVG/CSS overlay with zero pointer interception and zero WebGL overhead.
 */
export function ExhibitionFrame({visible, accentHex}: ExhibitionFrameProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="exhibition-frame"
      className={`fixed inset-3 sm:inset-4 z-15 pointer-events-none transition-opacity duration-500 ease-out ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Ultra-delicate perimeter hairline */}
      <div
        className="absolute inset-0 border"
        style={{borderColor: 'rgba(244, 246, 250, 0.11)'}}
      />

      {/* Four optical corner registration marks */}
      <span
        className="absolute -top-px -left-px h-3.5 w-3.5 border-t border-l transition-colors duration-700"
        style={{borderColor: accentHex, opacity: 0.72}}
      />
      <span
        className="absolute -top-px -right-px h-3.5 w-3.5 border-t border-r transition-colors duration-700"
        style={{borderColor: accentHex, opacity: 0.72}}
      />
      <span
        className="absolute -bottom-px -left-px h-3.5 w-3.5 border-b border-l transition-colors duration-700"
        style={{borderColor: accentHex, opacity: 0.72}}
      />
      <span
        className="absolute -bottom-px -right-px h-3.5 w-3.5 border-b border-r transition-colors duration-700"
        style={{borderColor: accentHex, opacity: 0.72}}
      />

      {/* Subtle top & bottom center framing ticks */}
      <span
        className="absolute top-0 left-1/2 -translate-x-1/2 h-2 w-px"
        style={{backgroundColor: 'rgba(244, 246, 250, 0.22)'}}
      />
      <span
        className="absolute bottom-0 left-1/2 -translate-x-1/2 h-2 w-px"
        style={{backgroundColor: 'rgba(244, 246, 250, 0.22)'}}
      />
    </div>
  );
}
