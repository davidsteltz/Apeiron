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
  linkCopied?: boolean;
  onCopyShareLink?: () => void;
  onClose: () => void;
}

export function PostcardModal({
  sourceCanvas,
  metadata,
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
        {...metadata, caption},
        style,
      ),
    [sourceCanvas, metadata, caption, style],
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
      style={{backgroundColor: 'rgba(7, 9, 14, 0.84)'}}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl rounded-xl border border-white/12 p-4 sm:p-5 my-auto"
        style={{
          backgroundColor: '#10141e',
          boxShadow: '0 28px 72px rgba(0, 0, 0, 0.65)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h2
              id="postcard-modal-title"
              className="font-display text-lg sm:text-xl font-semibold text-[#f4f6fa] truncate"
            >
              Postcard
            </h2>
            <span className="text-xs text-[#8f9bb0] font-mono-tabular hidden sm:inline">
              {composedCanvas.width} × {composedCanvas.height} PNG
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Style Switcher */}
            <div
              role="group"
              aria-label="Postcard frame style"
              className="flex items-center gap-1 rounded-lg bg-[#090c12] p-0.5 border border-white/8"
            >
              <button
                type="button"
                aria-pressed={style === 'postcard'}
                onClick={() => setStyle('postcard')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  style === 'postcard'
                    ? 'bg-[#e2a854] text-[#0c0e14] font-semibold'
                    : 'text-[#b5bfd1] hover:text-white'
                }`}
              >
                Postcard
              </button>
              <button
                type="button"
                aria-pressed={style === 'clean'}
                onClick={() => setStyle('clean')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  style === 'clean'
                    ? 'bg-[#e2a854] text-[#0c0e14] font-semibold'
                    : 'text-[#b5bfd1] hover:text-white'
                }`}
              >
                Clean Frame
              </button>
            </div>

            <button
              type="button"
              aria-label="Close postcard preview"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#b5bfd1] hover:text-white hover:bg-white/8 transition-colors duration-150 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Rendered Postcard Preview */}
        <div className="mt-4 flex items-center justify-center rounded-lg bg-[#07090e] border border-white/6 p-2 sm:p-3 overflow-hidden">
          <img
            src={previewUrl}
            alt={`Apeiron postcard from ${metadata.realmName}`}
            data-testid="postcard-preview-image"
            className="max-h-[54vh] w-auto max-w-full rounded-sm object-contain shadow-2xl"
          />
        </div>

        {/* Optional Note & Export Actions */}
        <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {style === 'postcard' ? (
            <input
              type="text"
              maxLength={64}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add an optional note (e.g. Greetings from the boundless)…"
              aria-label="Optional postcard note"
              className="flex-1 min-w-0 rounded-lg bg-[#090c12] border border-white/10 px-3 py-2 text-xs sm:text-sm text-[#edf0f5] placeholder:text-[#6f7b91] focus:border-[#e2a854]/60 focus:outline-none"
            />
          ) : (
            <div className="text-xs text-[#8f9bb0]">
              Full-bleed 3D fractal frame with no borders or HUD overlays.
            </div>
          )}

          <div className="flex items-center justify-end gap-2 shrink-0">
            {onCopyShareLink && (
              <button
                type="button"
                onClick={onCopyShareLink}
                className="flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#181e2c] hover:bg-[#222a3d] text-[#edf0f5] border border-white/12 font-medium text-xs sm:text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                {linkCopied ? (
                  <>
                    <Check className="h-4 w-4 text-[#e2a854]" aria-hidden="true" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                    <span>Share Link</span>
                  </>
                )}
              </button>
            )}

            {canCopyImage && (
              <button
                type="button"
                onClick={handleCopyImage}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#181e2c] hover:bg-[#222a3d] text-[#edf0f5] border border-white/12 font-medium text-xs sm:text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[#e2a854]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#e2a854] hover:bg-[#ebb76b] active:bg-[#d19540] text-[#0c0e14] font-semibold text-xs sm:text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a854]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
