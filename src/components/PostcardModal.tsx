import {Check, Copy, Download, Link2, X} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {
  buildPostcardFilename,
  renderPostcardCanvas,
  type PostcardMetadata,
  type PostcardStyle,
} from '../fractal/postcard';

interface PostcardModalProps {
  sourceCanvas: HTMLCanvasElement;
  metadata: PostcardMetadata;
  accentHex: string;
  linkCopied?: boolean;
  onCopyShareLink?: () => void;
  onClose: () => void;
}

export function PostcardModal({
  sourceCanvas,
  metadata,
  accentHex,
  linkCopied = false,
  onCopyShareLink,
  onClose,
}: PostcardModalProps) {
  const [style, setStyle] = useState<PostcardStyle>('postcard');
  const [caption, setCaption] = useState('');
  const [copied, setCopied] = useState(false);

  const composedCanvas = useMemo(
    () =>
      renderPostcardCanvas(
        sourceCanvas,
        {...metadata, accentHex, caption},
        style,
      ),
    [sourceCanvas, metadata, accentHex, caption, style],
  );

  const previewUrl = useMemo(() => composedCanvas.toDataURL('image/png'), [composedCanvas]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDownload = () => {
    const filename = buildPostcardFilename(metadata.realmId, style);
    composedCanvas.toBlob((blob) => {
      if (!blob) {
        const link = document.createElement('a');
        link.href = previewUrl;
        link.download = filename;
        link.click();
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };

  const canCopyImage =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== 'undefined';

  const handleCopyImage = () => {
    if (!canCopyImage) return;
    composedCanvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        // Ignore clipboard permission denials in restricted frames
      }
    }, 'image/png');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="postcard-modal-title"
      data-testid="postcard-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      style={{
        backgroundColor: 'rgba(6, 8, 13, 0.78)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl rounded-md gallery-glass p-5 sm:p-6 my-auto">
        {/* Archival Header */}
        <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-white/10">
          <div className="flex items-baseline gap-3 min-w-0">
            <h2
              id="postcard-modal-title"
              className="font-editorial italic text-2xl sm:text-[28px] font-normal text-[#f4f6fa] leading-none truncate"
            >
              Archival Print
            </h2>
            <span className="text-[11px] text-[#8f9bb0] font-mono-tabular hidden sm:inline">
              {composedCanvas.width} × {composedCanvas.height} PNG
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {/* Clean Hairline Style Switcher */}
            <div
              role="group"
              aria-label="Postcard frame style"
              className="flex items-center gap-3"
            >
              {(
                [
                  ['postcard', 'Matte Plate'],
                  ['clean', 'Full Bleed'],
                ] as const
              ).map(([id, label]) => {
                const active = style === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStyle(id)}
                    className={`relative py-1 text-xs transition-colors duration-150 cursor-pointer whitespace-nowrap ${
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
              aria-label="Close postcard preview"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-sm text-[#a5b0c4] hover:text-white hover:bg-white/8 hover:backdrop-blur-sm transition-all duration-150 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Rendered Postcard Preview */}
        <div className="mt-4 flex items-center justify-center bg-[#06080d]/70 backdrop-blur-md p-2.5 sm:p-4 overflow-hidden">
          <img
            src={previewUrl}
            alt={`Apeiron postcard from ${metadata.realmName}`}
            data-testid="postcard-preview-image"
            className="max-h-[54vh] w-auto max-w-full object-contain shadow-2xl"
          />
        </div>

        {/* Optional Note & Export Actions */}
        <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3.5 border-t border-white/10">
          {style === 'postcard' ? (
            <input
              type="text"
              maxLength={64}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Inscribe an optional note…"
              aria-label="Optional postcard note"
              className="flex-1 min-w-0 bg-transparent border-b border-white/15 focus:border-white/45 px-1 py-2 text-xs sm:text-sm text-[#edf0f5] placeholder:text-[#6f7b91] focus:outline-none transition-colors duration-150"
            />
          ) : (
            <div className="text-xs text-[#8f9bb0]">
              Unframed 3D fractal plate without borders or inscriptions.
            </div>
          )}

          <div className="flex items-center justify-end gap-2 shrink-0">
            {onCopyShareLink && (
              <button
                type="button"
                onClick={onCopyShareLink}
                className="flex items-center gap-1.5 px-3 py-2 rounded-sm bg-white/5 hover:bg-white/10 backdrop-blur-md text-[#edf0f5] border border-white/12 font-medium text-xs transition-all duration-150 whitespace-nowrap cursor-pointer"
              >
                {linkCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5" style={{color: accentHex}} aria-hidden="true" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Share Link</span>
                  </>
                )}
              </button>
            )}

            {canCopyImage && (
              <button
                type="button"
                onClick={handleCopyImage}
                className="flex items-center gap-1.5 px-3 py-2 rounded-sm bg-white/5 hover:bg-white/10 backdrop-blur-md text-[#edf0f5] border border-white/12 font-medium text-xs transition-all duration-150 whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" style={{color: accentHex}} aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-sm text-[#0b0e14] font-semibold text-xs transition-opacity duration-150 hover:opacity-92 whitespace-nowrap cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-2"
              style={{backgroundColor: accentHex, outlineColor: accentHex}}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
