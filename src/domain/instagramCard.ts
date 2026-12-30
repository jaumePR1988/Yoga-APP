export interface InstagramCardOptions {
  title: string;
  subtitle?: string;
  dateLabel: string;
  locationLabel: string;
  spotsLabel: string;
  priceLabel?: string;
  coverImageUrl: string;
  format: 'story' | 'post';
}

const PALETTE = {
  linen: '#F6F2EA',
  linenGlow: '#FDFCF8',
  travertine: '#EFECE2',
  sand: '#DDD7C7',
  oak: '#B89B7A',
  ink: '#181613',
  earth: '#5B544C',
  stone: '#6F685E',
  terracotta: '#B86B52',
  terracottaDark: '#96523C',
  terracottaSoft: '#F3E3DC',
  eucalyptus: '#6E8268',
  eucalyptusDeep: '#4B5D46',
  eucalyptusSoft: '#E8EFE6',
  eucalyptusBorder: '#C7D6C3',
} as const;

const SERIF_STACK = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
const SANS_STACK = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

/**
 * Builds the canonical deep link pointing to an event inside the Shaleta app.
 * Safe in SSR / non-browser contexts where `window` is undefined.
 */
export function getEventDeepLink(eventId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  return `${origin}/?event=${encodeURIComponent(eventId)}`;
}

async function waitForFonts(timeoutMs = 1200): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  await Promise.race([
    document.fonts.ready.catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

function isCrossOriginUrl(url: string): boolean {
  if (!url || url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/')) {
    return false;
  }
  if (typeof window === 'undefined' || !window.location?.origin) return true;
  try {
    return new URL(url, window.location.href).origin !== window.location.origin;
  } catch {
    return true;
  }
}

function loadImageSafely(url: string, timeoutMs = 4500): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null);

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    // Only set crossOrigin for external URLs to avoid unnecessary CORS failures
    // while ensuring remote images never taint canvas.toDataURL().
    if (isCrossOriginUrl(url)) {
      img.crossOrigin = 'anonymous';
    }
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        let last = lines[maxLines - 1];
        while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
          last = last.slice(0, -1).trimEnd();
        }
        lines[maxLines - 1] = `${last}…`;
        return lines;
      }
      current = word;
    } else {
      // Single very long word: slice cleanly to fit maxWidth
      let slice = word;
      while (slice.length > 1 && ctx.measureText(`${slice}…`).width > maxWidth) {
        slice = slice.slice(0, -1);
      }
      lines.push(`${slice}…`);
      if (lines.length === maxLines) return lines;
      current = '';
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  letterSpacing: number
): void {
  const chars = Array.from(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * letterSpacing;
  let cursor = centerX - totalWidth / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + letterSpacing;
  }
  ctx.textAlign = prevAlign;
}

function drawBotanicalSprig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotationRad: number,
  color: string,
  alpha = 0.24
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotationRad);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';

  // Stem
  ctx.beginPath();
  ctx.moveTo(0, 65);
  ctx.quadraticCurveTo(10, 0, -4, -68);
  ctx.stroke();

  // Leaves along stem
  const leaves: Array<{ x: number; y: number; rx: number; ry: number; rot: number }> = [
    { x: -16, y: 34, rx: 18, ry: 7.5, rot: -0.65 },
    { x: 20, y: 20, rx: 18, ry: 7.5, rot: 0.6 },
    { x: -18, y: 2, rx: 17, ry: 7, rot: -0.58 },
    { x: 18, y: -12, rx: 17, ry: 7, rot: 0.55 },
    { x: -14, y: -32, rx: 15, ry: 6, rot: -0.52 },
    { x: 11, y: -44, rx: 13, ry: 5.5, rot: 0.48 },
    { x: -4, y: -74, rx: 14, ry: 6, rot: -1.55 },
  ];

  for (const leaf of leaves) {
    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate(leaf.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, leaf.rx, leaf.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.25;
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.restore();
  }

  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) * 0.45;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawPhotoFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, '#E9E4D5');
  grad.addColorStop(0.55, '#DFD6C5');
  grad.addColorStop(1, '#CFC5B2');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Soft sunlit arch
  const cx = x + w / 2;
  const archW = w * 0.44;
  const archH = h * 0.72;
  const archTop = y + h * 0.16;

  ctx.save();
  ctx.fillStyle = 'rgba(253, 252, 248, 0.56)';
  ctx.beginPath();
  ctx.arc(cx, archTop + archW / 2, archW / 2, Math.PI, 0, false);
  ctx.lineTo(cx + archW / 2, archTop + archH);
  ctx.lineTo(cx - archW / 2, archTop + archH);
  ctx.closePath();
  ctx.fill();

  // Warm terracotta sun
  ctx.fillStyle = 'rgba(184, 107, 82, 0.24)';
  ctx.beginPath();
  ctx.arc(cx, archTop + archW * 0.54, archW * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Subtle botanical accents flanking arch
  drawBotanicalSprig(ctx, cx - archW * 0.62, y + h * 0.56, 1.35, -0.32, PALETTE.eucalyptusDeep, 0.28);
  drawBotanicalSprig(ctx, cx + archW * 0.62, y + h * 0.5, 1.25, 0.35, PALETTE.terracottaDark, 0.24);
  ctx.restore();
}

function drawCalendarGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  roundRectPath(ctx, cx - 13, cy - 11, 26, 23, 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy - 3);
  ctx.lineTo(cx + 13, cy - 3);
  ctx.moveTo(cx - 6, cy - 15);
  ctx.lineTo(cx - 6, cy - 8);
  ctx.moveTo(cx + 6, cy - 15);
  ctx.lineTo(cx + 6, cy - 8);
  ctx.stroke();
  ctx.restore();
}

function drawPinGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - 3, 9.5, Math.PI * 0.88, Math.PI * 2.12, false);
  ctx.quadraticCurveTo(cx + 9.5, cy + 7, cx, cy + 14);
  ctx.quadraticCurveTo(cx - 9.5, cy + 7, cx - 8.8, cy + 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - 3, 3.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawLotusDivider(ctx: CanvasRenderingContext2D, cx: number, y: number, halfWidth: number): void {
  ctx.save();
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, y);
  ctx.lineTo(cx - 28, y);
  ctx.moveTo(cx + 28, y);
  ctx.lineTo(cx + halfWidth, y);
  ctx.stroke();

  // Minimal 3-petal lotus glyph
  ctx.strokeStyle = PALETTE.oak;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx, y + 7);
  ctx.quadraticCurveTo(cx - 10, y - 2, cx, y - 10);
  ctx.quadraticCurveTo(cx + 10, y - 2, cx, y + 7);
  ctx.moveTo(cx, y + 7);
  ctx.quadraticCurveTo(cx - 17, y + 4, cx - 15, y - 5);
  ctx.quadraticCurveTo(cx - 7, y - 3, cx, y + 7);
  ctx.moveTo(cx, y + 7);
  ctx.quadraticCurveTo(cx + 17, y + 4, cx + 15, y - 5);
  ctx.quadraticCurveTo(cx + 7, y - 3, cx, y + 7);
  ctx.stroke();
  ctx.restore();
}

function renderCard(
  ctx: CanvasRenderingContext2D,
  opts: InstagramCardOptions,
  loadedImage: HTMLImageElement | null
): void {
  const isStory = opts.format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  // 1. Warm linen background (#F6F2EA)
  ctx.fillStyle = PALETTE.linen;
  ctx.fillRect(0, 0, width, height);

  // Soft organic radial washes
  const washTop = ctx.createRadialGradient(width * 0.85, height * 0.08, 40, width * 0.85, height * 0.08, width * 0.65);
  washTop.addColorStop(0, 'rgba(232, 239, 230, 0.52)');
  washTop.addColorStop(1, 'rgba(246, 242, 234, 0)');
  ctx.fillStyle = washTop;
  ctx.fillRect(0, 0, width, height);

  const washBottom = ctx.createRadialGradient(width * 0.14, height * 0.9, 40, width * 0.14, height * 0.9, width * 0.62);
  washBottom.addColorStop(0, 'rgba(243, 227, 220, 0.52)');
  washBottom.addColorStop(1, 'rgba(246, 242, 234, 0)');
  ctx.fillStyle = washBottom;
  ctx.fillRect(0, 0, width, height);

  // Botanical background corner whispers
  drawBotanicalSprig(ctx, isStory ? 116 : 86, isStory ? 175 : 108, isStory ? 1.15 : 0.78, -0.45, PALETTE.oak, 0.22);
  drawBotanicalSprig(
    ctx,
    width - (isStory ? 112 : 84),
    height - (isStory ? 165 : 104),
    isStory ? 1.15 : 0.78,
    2.62,
    PALETTE.eucalyptus,
    0.2
  );

  // 2. Editorial frame + Shaleta open-frame corner brackets
  const outerPad = isStory ? 44 : 30;
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = 2;
  ctx.strokeRect(outerPad, outerPad, width - outerPad * 2, height - outerPad * 2);

  const bracketLen = isStory ? 56 : 38;
  const innerPad = outerPad + 14;
  ctx.strokeStyle = PALETTE.oak;
  ctx.lineWidth = 2.4;
  const bx1 = innerPad;
  const by1 = innerPad;
  const bx2 = width - innerPad;
  const by2 = height - innerPad;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(bx1, by1 + bracketLen);
  ctx.lineTo(bx1, by1);
  ctx.lineTo(bx1 + bracketLen, by1);
  // Top-right
  ctx.moveTo(bx2 - bracketLen, by1);
  ctx.lineTo(bx2, by1);
  ctx.lineTo(bx2, by1 + bracketLen);
  // Bottom-left
  ctx.moveTo(bx1, by2 - bracketLen);
  ctx.lineTo(bx1, by2);
  ctx.lineTo(bx1 + bracketLen, by2);
  // Bottom-right
  ctx.moveTo(bx2 - bracketLen, by2);
  ctx.lineTo(bx2, by2);
  ctx.lineTo(bx2, by2 - bracketLen);
  ctx.stroke();

  // 3. Shaleta brand header
  const centerX = width / 2;
  const brandY = isStory ? 156 : 94;
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 500 ${isStory ? 62 : 44}px ${SERIF_STACK}`;
  ctx.fillText('Shaleta', centerX, brandY);

  ctx.fillStyle = PALETTE.stone;
  ctx.font = `600 ${isStory ? 19 : 15}px ${SANS_STACK}`;
  drawSpacedText(ctx, 'LAURA GRIERA', centerX, brandY + (isStory ? 44 : 32), isStory ? 8 : 6);

  // Subtle open-frame hairline flanking header
  const lineW = isStory ? 96 : 74;
  const headerRuleY = brandY + (isStory ? 44 : 32);
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(centerX - (isStory ? 236 : 194), headerRuleY);
  ctx.lineTo(centerX - (isStory ? 236 - lineW : 194 - lineW), headerRuleY);
  ctx.moveTo(centerX + (isStory ? 236 - lineW : 194 - lineW), headerRuleY);
  ctx.lineTo(centerX + (isStory ? 236 : 194), headerRuleY);
  ctx.stroke();

  // 4. Event photo frame
  const photoX = isStory ? 92 : 76;
  const photoY = isStory ? 256 : 158;
  const photoW = width - photoX * 2;
  const photoH = isStory ? 740 : 410;
  const photoR = isStory ? 34 : 26;

  ctx.save();
  ctx.shadowColor = 'rgba(42, 34, 24, 0.14)';
  ctx.shadowBlur = isStory ? 38 : 26;
  ctx.shadowOffsetY = isStory ? 18 : 12;
  ctx.fillStyle = PALETTE.travertine;
  roundRectPath(ctx, photoX, photoY, photoW, photoH, photoR);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, photoX, photoY, photoW, photoH, photoR);
  ctx.clip();
  if (loadedImage) {
    drawCoverImage(ctx, loadedImage, photoX, photoY, photoW, photoH);
    const vignette = ctx.createLinearGradient(photoX, photoY + photoH * 0.65, photoX, photoY + photoH);
    vignette.addColorStop(0, 'rgba(24, 22, 19, 0)');
    vignette.addColorStop(1, 'rgba(24, 22, 19, 0.24)');
    ctx.fillStyle = vignette;
    ctx.fillRect(photoX, photoY, photoW, photoH);
  } else {
    drawPhotoFallback(ctx, photoX, photoY, photoW, photoH);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(253, 252, 248, 0.72)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, photoX + 1.5, photoY + 1.5, photoW - 3, photoH - 3, photoR - 1);
  ctx.stroke();

  // 5. Subtitle eyebrow + Title
  let cursorY = photoY + photoH + (isStory ? 72 : 42);
  const contentMaxW = width - (isStory ? 172 : 140);

  if (opts.subtitle?.trim()) {
    ctx.fillStyle = PALETTE.terracottaDark;
    ctx.font = `700 ${isStory ? 22 : 17}px ${SANS_STACK}`;
    drawSpacedText(ctx, opts.subtitle.trim().toUpperCase(), centerX, cursorY, isStory ? 5 : 4);
    cursorY += isStory ? 44 : 28;
  } else {
    cursorY += isStory ? 12 : 6;
  }

  const titleSize = isStory ? 76 : 54;
  const titleLineH = isStory ? 84 : 58;
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${titleSize}px ${SERIF_STACK}`;
  const titleLines = wrapTextLines(ctx, opts.title, contentMaxW, isStory ? 3 : 2);
  for (const line of titleLines) {
    ctx.fillText(line, centerX, cursorY);
    cursorY += titleLineH;
  }

  // 6. Date & location editorial card
  const infoCardX = isStory ? 96 : 76;
  const infoCardW = width - infoCardX * 2;
  const infoCardPadX = isStory ? 42 : 32;
  const infoCardPadY = isStory ? 30 : 18;
  const infoY = cursorY + (isStory ? 38 : 18);

  ctx.font = `600 ${isStory ? 30 : 23}px ${SANS_STACK}`;
  const dateLines = wrapTextLines(ctx, opts.dateLabel, infoCardW - infoCardPadX * 2 - 54, 1);
  ctx.font = `500 ${isStory ? 28 : 21}px ${SANS_STACK}`;
  const locLines = wrapTextLines(ctx, opts.locationLabel, infoCardW - infoCardPadX * 2 - 54, 2);

  const rowGap = isStory ? 26 : 14;
  const dateBlockH = Math.max(36, dateLines.length * (isStory ? 38 : 28));
  const locBlockH = Math.max(36, locLines.length * (isStory ? 36 : 27));
  const infoCardH = infoCardPadY * 2 + dateBlockH + rowGap + locBlockH;

  ctx.save();
  ctx.shadowColor = 'rgba(42, 34, 24, 0.06)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = PALETTE.linenGlow;
  roundRectPath(ctx, infoCardX, infoY, infoCardW, infoCardH, isStory ? 30 : 22);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = 2;
  roundRectPath(ctx, infoCardX, infoY, infoCardW, infoCardH, isStory ? 30 : 22);
  ctx.stroke();

  const iconCenterX = infoCardX + infoCardPadX + 14;
  const textX = infoCardX + infoCardPadX + 48;

  // Date row
  const dateCenterY = infoY + infoCardPadY + dateBlockH / 2;
  drawCalendarGlyph(ctx, iconCenterX, dateCenterY, PALETTE.terracotta);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${isStory ? 30 : 23}px ${SANS_STACK}`;
  ctx.fillText(dateLines[0] ?? opts.dateLabel, textX, dateCenterY);

  // Subtle horizontal divider between rows
  const midRuleY = infoY + infoCardPadY + dateBlockH + rowGap / 2;
  ctx.strokeStyle = PALETTE.travertine;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(infoCardX + infoCardPadX, midRuleY);
  ctx.lineTo(infoCardX + infoCardW - infoCardPadX, midRuleY);
  ctx.stroke();

  // Location row
  const locStartY = infoY + infoCardPadY + dateBlockH + rowGap;
  const locLineH = isStory ? 36 : 27;
  drawPinGlyph(ctx, iconCenterX, locStartY + locBlockH / 2, PALETTE.eucalyptus);
  ctx.fillStyle = PALETTE.earth;
  ctx.font = `500 ${isStory ? 27 : 21}px ${SANS_STACK}`;
  locLines.forEach((line, idx) => {
    const lineCenterY =
      locStartY + (locBlockH - locLines.length * locLineH) / 2 + locLineH * (idx + 0.5);
    ctx.fillText(line, textX, lineCenterY);
  });

  // 7. Spots & optional Price pills
  const pillsY = infoY + infoCardH + (isStory ? 44 : 26);
  const pillH = isStory ? 66 : 50;
  const pillPadX = isStory ? 36 : 26;
  const pillFontSize = isStory ? 27 : 21;

  ctx.font = `700 ${pillFontSize}px ${SANS_STACK}`;
  const spotsText = opts.spotsLabel.trim();
  const spotsW = Math.ceil(ctx.measureText(spotsText).width + pillPadX * 2 + 24);

  const hasPrice = Boolean(opts.priceLabel?.trim());
  const priceText = opts.priceLabel?.trim() ?? '';
  ctx.font = `700 ${pillFontSize + 1}px ${SANS_STACK}`;
  const priceW = hasPrice ? Math.ceil(ctx.measureText(priceText).width + pillPadX * 2) : 0;
  const pillGap = isStory ? 22 : 16;
  const totalPillsW = hasPrice ? spotsW + pillGap + priceW : spotsW;
  const pillsStartX = centerX - totalPillsW / 2;

  // Spots pill
  ctx.fillStyle = PALETTE.eucalyptusSoft;
  roundRectPath(ctx, pillsStartX, pillsY, spotsW, pillH, pillH / 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.eucalyptusBorder;
  ctx.lineWidth = 2;
  roundRectPath(ctx, pillsStartX, pillsY, spotsW, pillH, pillH / 2);
  ctx.stroke();

  ctx.fillStyle = PALETTE.eucalyptus;
  ctx.beginPath();
  ctx.arc(pillsStartX + pillPadX, pillsY + pillH / 2, isStory ? 7 : 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.eucalyptusDeep;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${pillFontSize}px ${SANS_STACK}`;
  ctx.fillText(spotsText, pillsStartX + pillPadX + 20, pillsY + pillH / 2 + 1);

  // Price pill
  if (hasPrice) {
    const priceX = pillsStartX + spotsW + pillGap;
    ctx.fillStyle = PALETTE.terracottaSoft;
    roundRectPath(ctx, priceX, pillsY, priceW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(184, 107, 82, 0.34)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, priceX, pillsY, priceW, pillH, pillH / 2);
    ctx.stroke();

    ctx.fillStyle = PALETTE.terracottaDark;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${pillFontSize + 1}px ${SANS_STACK}`;
    ctx.fillText(priceText, priceX + priceW / 2, pillsY + pillH / 2 + 1);
  }

  // 8. Footer divider & CTA
  const ctaH = isStory ? 84 : 60;
  const ctaY = isStory ? height - 228 : height - 118;
  const dividerY = ctaY - (isStory ? 56 : 28);
  drawLotusDivider(ctx, centerX, dividerY, isStory ? 340 : 320);

  const ctaText = 'Reserva tu plaza en la app Shaleta';
  ctx.font = `600 ${isStory ? 28 : 21}px ${SANS_STACK}`;
  const ctaW = Math.min(width - (isStory ? 180 : 150), Math.ceil(ctx.measureText(ctaText).width + (isStory ? 116 : 84)));
  const ctaX = centerX - ctaW / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(150, 82, 60, 0.24)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = PALETTE.terracotta;
  roundRectPath(ctx, ctaX, ctaY, ctaW, ctaH, ctaH / 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = PALETTE.linenGlow;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${isStory ? 28 : 21}px ${SANS_STACK}`;
  ctx.fillText(ctaText, centerX, ctaY + ctaH / 2 + 1);

  if (isStory) {
    ctx.fillStyle = PALETTE.stone;
    ctx.font = `500 22px ${SANS_STACK}`;
    drawSpacedText(ctx, 'PLAZAS LIMITADAS · SHALETA', centerX, height - 102, 4);
  }
}

/**
 * Generates an editorial Shaleta linen Instagram Story (1080×1920) or Post (1080×1080)
 * card rendered on HTML5 Canvas and returns a PNG data URL.
 */
export async function generateInstagramCardDataUrl(opts: InstagramCardOptions): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser environment.');
  }

  await waitForFonts();
  const isStory = opts.format === 'story';
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = isStory ? 1920 : 1080;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  const loadedImage = await loadImageSafely(opts.coverImageUrl);
  renderCard(ctx, opts, loadedImage);

  try {
    return canvas.toDataURL('image/png');
  } catch {
    // Edge case: remote server tainted the canvas; re-render cleanly with botanical fallback.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    renderCard(ctx, opts, null);
    return canvas.toDataURL('image/png');
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function copyTextFallback(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  if (typeof document === 'undefined') return;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  } catch {
    // Ignore clipboard restrictions silently
  }
}

/**
 * Shares the generated PNG card via the Web Share API when supported with files,
 * otherwise downloads the PNG and copies `${shareText}\n${deepLink}` to clipboard.
 */
export async function downloadOrShareInstagramCard(
  dataUrl: string,
  filename: string,
  shareText: string,
  deepLink: string
): Promise<'shared' | 'downloaded'> {
  const safeFilename = filename.toLowerCase().endsWith('.png') ? filename : `${filename}.png`;
  const combinedText = deepLink ? `${shareText}\n${deepLink}` : shareText;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const blob = dataUrlToBlob(dataUrl);
      const file = new File([blob], safeFilename, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: 'Shaleta — Laura Griera',
          text: combinedText,
        });
        return 'shared';
      }
    } catch (err) {
      // If the user explicitly cancelled the native share sheet, do not force-download.
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
      // Otherwise fall back to download + clipboard copy.
    }
  }

  if (typeof document !== 'undefined') {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = safeFilename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  await copyTextFallback(combinedText);
  return 'downloaded';
}
