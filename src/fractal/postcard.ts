import {formatCoord} from './math';
import type {RealmId} from './realms';

export type PostcardStyle = 'postcard' | 'clean';

export interface PostcardMetadata {
  realmId: RealmId;
  plate?: string;
  realmName: string;
  formula: string;
  x: number;
  y: number;
  z: number;
  accentHex?: string;
  caption?: string;
}

export interface PostcardLayout {
  width: number;
  height: number;
  artX: number;
  artY: number;
  artWidth: number;
  artHeight: number;
  footerY: number;
  footerHeight: number;
  padding: number;
}

export function computePostcardLayout(
  sourceWidth: number,
  sourceHeight: number,
  style: PostcardStyle,
): PostcardLayout {
  const safeW = Math.max(320, Math.round(sourceWidth));
  const safeH = Math.max(180, Math.round(sourceHeight));

  // Target crisp high-resolution export (~1600px on long edge without extreme upscaling)
  const longEdge = Math.max(safeW, safeH);
  const scale = longEdge < 1400 ? Math.min(1600 / longEdge, 2.0) : 1.0;
  const artWidth = Math.round(safeW * scale);
  const artHeight = Math.round(safeH * scale);

  if (style === 'clean') {
    return {
      width: artWidth,
      height: artHeight,
      artX: 0,
      artY: 0,
      artWidth,
      artHeight,
      footerY: artHeight,
      footerHeight: 0,
      padding: 0,
    };
  }

  const padding = Math.max(28, Math.round(Math.min(artWidth, artHeight) * 0.048));
  const footerHeight = Math.max(116, Math.round(artHeight * 0.145));

  return {
    width: artWidth + padding * 2,
    height: artHeight + padding + footerHeight,
    artX: padding,
    artY: padding,
    artWidth,
    artHeight,
    footerY: padding + artHeight,
    footerHeight,
    padding,
  };
}

export function buildPostcardFilename(
  realmId: RealmId,
  style: PostcardStyle,
  date: Date = new Date(),
): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    date.getFullYear(),
    pad2(date.getMonth() + 1),
    pad2(date.getDate()),
    '-',
    pad2(date.getHours()),
    pad2(date.getMinutes()),
    pad2(date.getSeconds()),
  ].join('');
  const suffix = style === 'clean' ? 'frame' : 'postcard';
  return `apeiron-${realmId}-${suffix}-${stamp}.png`;
}

function drawHexEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  accentHex: string,
) {
  const drawPoly = (r: number, stroke: string, lineWidth: number, fill?: string) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };

  ctx.save();
  ctx.lineJoin = 'round';
  drawPoly(radius, accentHex, Math.max(1.5, radius * 0.085), 'rgba(14, 17, 24, 0.9)');
  drawPoly(radius * 0.66, 'rgba(237, 240, 245, 0.55)', Math.max(1.2, radius * 0.065));
  drawPoly(radius * 0.34, accentHex, Math.max(1.2, radius * 0.07));

  ctx.strokeStyle = 'rgba(237, 240, 245, 0.26)';
  ctx.lineWidth = Math.max(1, radius * 0.055);
  const spokeAngles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
  for (const angle of spokeAngles) {
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.lineTo(cx + Math.cos(angle) * radius * 0.34, cy + Math.sin(angle) * radius * 0.34);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Composites a captured 3D fractal frame into a high-resolution Postcard or Clean Frame PNG canvas.
 */
export function renderPostcardCanvas(
  source: HTMLCanvasElement,
  metadata: PostcardMetadata,
  style: PostcardStyle,
): HTMLCanvasElement {
  const layout = computePostcardLayout(source.width, source.height, style);
  const out = document.createElement('canvas');
  out.width = layout.width;
  out.height = layout.height;

  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (style === 'clean') {
    ctx.drawImage(source, 0, 0, layout.artWidth, layout.artHeight);
    return out;
  }

  // Minimal museum-dark obsidian mat background
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, layout.width, layout.height);

  // Subtle outer hairline border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, layout.width - 2, layout.height - 2);

  // Draw captured 3D fractal artwork
  ctx.drawImage(source, layout.artX, layout.artY, layout.artWidth, layout.artHeight);

  // Crisp inner hairline frame around the fractal window
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(layout.artX, layout.artY, layout.artWidth, layout.artHeight);

  // Editorial postcard footer
  const footerCenterY = layout.footerY + layout.footerHeight * 0.52;
  const leftX = layout.padding;
  const rightX = layout.width - layout.padding;
  const scaleFactor = Math.max(0.75, Math.min(1.25, layout.width / 1500));

  const accentHex = metadata.accentHex ?? '#e2a854';
  const emblemRadius = Math.round(18 * scaleFactor);
  drawHexEmblem(ctx, leftX + emblemRadius, footerCenterY, emblemRadius, accentHex);

  const brandX = leftX + emblemRadius * 2 + Math.round(16 * scaleFactor);
  const titleSize = Math.round(28 * scaleFactor);
  const greekSize = Math.round(24 * scaleFactor);
  const captionSize = Math.round(17 * scaleFactor);
  const metaSize = Math.round(14 * scaleFactor);

  const trimmedCaption = (metadata.caption ?? '').trim();
  const titleBaselineY = footerCenterY - Math.round(4 * scaleFactor);

  // "Apeiron" + polytonic Greek "ἄπειρον"
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f4f6fa';
  ctx.font = `600 ${titleSize}px "Archivo", ui-sans-serif, system-ui, sans-serif`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '-0.02em';
  }
  ctx.fillText('Apeiron', brandX, titleBaselineY);

  const titleWidth = ctx.measureText('Apeiron').width;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '0.015em';
  }
  ctx.fillStyle = accentHex;
  ctx.font = `italic 400 ${greekSize}px "Cormorant Garamond", Georgia, serif`;
  const greekX = brandX + titleWidth + Math.round(13 * scaleFactor);
  ctx.fillText('ἄπειρον', greekX, titleBaselineY);

  if (trimmedCaption) {
    // Keep user's italic inscription prominent on line 2 and tuck colophon quietly on line 1
    const greekWidth = ctx.measureText('ἄπειρον').width;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '0.04em';
    }
    ctx.fillStyle = '#7e8aa0';
    ctx.font = `400 ${Math.round(13 * scaleFactor)}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(
      '·  fractalfold.art',
      greekX + greekWidth + Math.round(14 * scaleFactor),
      titleBaselineY - Math.round(1 * scaleFactor),
    );

    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '0.005em';
    }
    ctx.fillStyle = '#aeb8ca';
    ctx.font = `italic 400 ${captionSize}px "Cormorant Garamond", Georgia, serif`;
    ctx.fillText(
      trimmedCaption,
      brandX,
      titleBaselineY + Math.round(24 * scaleFactor),
      Math.max(180, layout.width * 0.48),
    );
  } else {
    // Symmetrical 2-line museum colophon mirroring the coordinate stamp on the right
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '0.045em';
    }
    ctx.fillStyle = '#8490a6';
    ctx.font = `400 ${metaSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText('fractalfold.art', brandX, footerCenterY + Math.round(22 * scaleFactor));
  }

  // Right-aligned Realm & 3D Coordinate Stamp
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e8edf7';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '-0.012em';
  }
  ctx.font = `600 ${Math.round(18 * scaleFactor)}px "Archivo", ui-sans-serif, system-ui, sans-serif`;
  const plateLabel = metadata.plate ? `Plate ${metadata.plate} · ${metadata.realmName}` : metadata.realmName;
  ctx.fillText(
    plateLabel,
    rightX,
    footerCenterY - Math.round(3 * scaleFactor),
  );

  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '0.01em';
  }
  ctx.fillStyle = '#8f9bb0';
  ctx.font = `400 ${metaSize}px "JetBrains Mono", ui-monospace, monospace`;
  const coordLine = `X ${formatCoord(metadata.x)} · Y ${formatCoord(metadata.y)} · Z ${formatCoord(metadata.z)}`;
  ctx.fillText(coordLine, rightX, footerCenterY + Math.round(20 * scaleFactor));

  return out;
}
