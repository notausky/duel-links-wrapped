/**
 * Native HTML5 <canvas> PNG Poster Exporter.
 * Renders a 1600px pure-white infographic using Rubik typography,
 * matched heading font sizes with left-aligned Duel Links & KC Cup logos,
 * full month names below each card art, thick metallic Bronze/Silver/Gold
 * beveled borders, automatic cropping of empty KC Cup & WCQ section,
 * clean blank empty tiles, and the X (Twitter) logo beside aa_ygodl | DLPH.
 */
class CanvasPosterExporter {
  static FONT_FAMILY =
    '"Rubik", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  static FONT_LOAD_TIMEOUT_MS = 1500;
  static DOWNLOAD_URL_REVOKE_MS = 4000;
  static NEW_TAB_URL_REVOKE_MS = 60000;
  static DEFAULT_HINT =
    "Tip: You can also right-click (or long-press on mobile) the preview above to save directly.";

  static LAYOUT = Object.freeze({
    width: 1600,
    padX: 80,
    monthCols: 4,
    monthRows: 3,
    monthGapX: 32,
    monthGapY: 68,
    eventCols: 5,
    eventGapX: 28,
    titleY: 92,
    titleLogoHeight: 88,
    titleLogoGap: 22,
    monthStartY: 168,
    monthBottomPad: 46,
    dividerOffset: 34,
    eventTitleOffset: 64,
    eventLogoHeight: 68,
    eventLogoGap: 18,
    eventStartOffset: 64,
    eventFooterOffset: 92,
    compactFooterOffset: 56,
    footerBottomPad: 48,
    tileOuterRadius: 14,
    tileMetalBorderWidth: 12,
    tileMetalArtRadius: 6,
    tileLabelOffsetY: 14,
    footerIconSize: 20,
    footerIconGap: 7,
    footerAvatarSize: 36,
    footerAvatarGap: 8
  });

  constructor(apiClient) {
    this.apiClient = apiClient;
    this.fontFamily = CanvasPosterExporter.FONT_FAMILY;
    this.lastBlob = null;
    this.lastDataUrl = null;

    this.backdrop = document.getElementById("exportModalBackdrop");
    this.previewImg = document.getElementById("exportPreviewImg");
    this.hintEl = document.getElementById("exportHint");
    this.closeBtn = document.getElementById("btnCloseExportModal");
    this.downloadAgainBtn = document.getElementById("btnDownloadAgain");
    this.copyPngBtn = document.getElementById("btnCopyPng");
    this.openNewTabBtn = document.getElementById("btnOpenNewTab");

    this._bindModalEvents();
  }

  _bindModalEvents() {
    this.closeBtn.addEventListener("click", () => this.closeModal());
    this.backdrop.addEventListener("click", (ev) => {
      if (ev.target === this.backdrop) this.closeModal();
    });

    this.downloadAgainBtn.addEventListener("click", () => this.triggerDownload());
    this.copyPngBtn.addEventListener("click", () => this._handleCopyPng());
    this.openNewTabBtn.addEventListener("click", () => this._handleOpenNewTab());
  }

  async _handleCopyPng() {
    if (!this.lastBlob || !navigator.clipboard || !window.ClipboardItem) {
      this.hintEl.textContent =
        "Clipboard image copy is not supported in this browser — use Download PNG Again or right-click to save.";
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": this.lastBlob })]);
      this.hintEl.textContent = "Image copied to clipboard!";
    } catch (_) {
      this.hintEl.textContent =
        "Could not copy automatically — right-click the preview image to copy or save.";
    }
  }

  _handleOpenNewTab() {
    if (!this.lastBlob && !this.lastDataUrl) return;
    if (this.lastBlob) {
      const objUrl = URL.createObjectURL(this.lastBlob);
      window.open(objUrl, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(objUrl), CanvasPosterExporter.NEW_TAB_URL_REVOKE_MS);
      return;
    }
    window.open(this.lastDataUrl, "_blank", "noopener");
  }

  isModalOpen() {
    return this.backdrop.classList.contains("open");
  }

  openModal(dataUrl) {
    this.previewImg.src = dataUrl;
    this.hintEl.textContent = CanvasPosterExporter.DEFAULT_HINT;
    this.backdrop.classList.add("open");
  }

  closeModal() {
    this.backdrop.classList.remove("open");
  }

  async _ensureFontsLoaded() {
    if (!document.fonts) return;
    try {
      await Promise.race([
        Promise.all([
          document.fonts.ready,
          document.fonts.load('400 22px "Rubik"'),
          document.fonts.load('600 22px "Rubik"'),
          document.fonts.load('700 26px "Rubik"'),
          document.fonts.load('800 48px "Rubik"')
        ]),
        new Promise((resolve) => setTimeout(resolve, CanvasPosterExporter.FONT_LOAD_TIMEOUT_MS))
      ]);
    } catch (_) {
      // Fallback safely to system sans-serif if offline
    }
  }

  static drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  static drawCoverImage(ctx, img, x, y, size) {
    const scale = Math.max(size / img.width, size / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const offsetX = x + (size - drawW) / 2;
    const offsetY = y + (size - drawH) / 2;
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  }

  _computeLayout(hasSpecialEvents) {
    const L = CanvasPosterExporter.LAYOUT;
    const usableW = L.width - L.padX * 2;
    const monthTileSize = Math.floor((usableW - L.monthGapX * (L.monthCols - 1)) / L.monthCols);
    const eventTileSize = Math.floor((usableW - L.eventGapX * (L.eventCols - 1)) / L.eventCols);

    const monthRowsBottom =
      L.monthStartY +
      L.monthRows * monthTileSize +
      (L.monthRows - 1) * L.monthGapY +
      L.monthBottomPad;

    let dividerY = 0;
    let eventTitleY = 0;
    let eventStartY = 0;
    let footerY = 0;

    if (hasSpecialEvents) {
      dividerY = monthRowsBottom + L.dividerOffset;
      eventTitleY = dividerY + L.eventTitleOffset;
      eventStartY = eventTitleY + L.eventStartOffset;
      footerY = eventStartY + eventTileSize + L.eventFooterOffset;
    } else {
      footerY = monthRowsBottom + L.compactFooterOffset;
    }

    const monthRowTotalW = L.monthCols * monthTileSize + (L.monthCols - 1) * L.monthGapX;
    const eventRowTotalW = L.eventCols * eventTileSize + (L.eventCols - 1) * L.eventGapX;

    return {
      width: L.width,
      height: footerY + L.footerBottomPad,
      padX: L.padX,
      monthCols: L.monthCols,
      monthGapX: L.monthGapX,
      monthGapY: L.monthGapY,
      monthTileSize,
      monthStartY: L.monthStartY,
      monthOffsetX: (L.width - monthRowTotalW) / 2,
      eventGapX: L.eventGapX,
      eventTileSize,
      eventOffsetX: (L.width - eventRowTotalW) / 2,
      titleY: L.titleY,
      dividerY,
      eventTitleY,
      eventStartY,
      footerY
    };
  }

  async _preloadAssets(state, slotsToRender, hasSpecialEvents, onProgress) {
    const loadedImages = {};
    let completed = 0;

    if (onProgress) onProgress(0, slotsToRender.length);

    const [titleLogoImg, kcLogoImg, xLogoImg, avatarImg] = await Promise.all([
      this.apiClient.loadDataUrlImage(LogoAssets.DUEL_LINKS_LOGO_DATA_URL),
      hasSpecialEvents
        ? this.apiClient.loadDataUrlImage(LogoAssets.KC_CUP_LOGO_DATA_URL)
        : Promise.resolve(null),
      this.apiClient.loadDataUrlImage(LogoAssets.X_LOGO_DATA_URL),
      this.apiClient.loadDataUrlImage(LogoAssets.AUTHOR_AVATAR_DATA_URL),
      ...slotsToRender.map(async (slot) => {
        const card = state.cards[slot.id];
        if (card && card.image_cropped) {
          loadedImages[slot.id] = await this.apiClient.loadCorsSafeImage(card.image_cropped);
        }
        completed += 1;
        if (onProgress) onProgress(completed, slotsToRender.length);
      })
    ]);

    return { titleLogoImg, kcLogoImg, xLogoImg, avatarImg, loadedImages };
  }

  _drawHeadingWithLogo(ctx, { text, logoImg, centerX, centerY, font, logoHeight, gap }) {
    ctx.save();
    ctx.fillStyle = "#111827";
    ctx.font = font;
    ctx.textBaseline = "middle";

    const textWidth = ctx.measureText(text).width;
    if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
      const logoWidth = (logoImg.naturalWidth / logoImg.naturalHeight) * logoHeight;
      const totalWidth = logoWidth + gap + textWidth;
      const startX = centerX - totalWidth / 2;

      ctx.drawImage(logoImg, startX, centerY - logoHeight / 2, logoWidth, logoHeight);
      ctx.textAlign = "left";
      ctx.fillText(text, startX + logoWidth + gap, centerY);
    } else {
      ctx.textAlign = "center";
      ctx.fillText(text, centerX, centerY);
    }
    ctx.restore();
  }

  _drawFooterWithXLogo(ctx, { centerX, centerY, xLogoImg, avatarImg }) {
    const L = CanvasPosterExporter.LAYOUT;
    const regularFont = `400 22px ${this.fontFamily}`;
    const boldFont = `600 22px ${this.fontFamily}`;

    const prefixText = `${AppConfig.FOOTER_PREFIX} `;
    const handleText = AppConfig.FOOTER_HANDLE;
    const separatorText = "  |  ";
    const orgText = AppConfig.FOOTER_ORG;

    const hasIcon = Boolean(xLogoImg && xLogoImg.naturalWidth > 0);
    const hasAvatar = Boolean(avatarImg && avatarImg.naturalWidth > 0);

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    ctx.font = regularFont;
    const prefixW = ctx.measureText(prefixText).width;
    const sepW = ctx.measureText(separatorText).width;

    ctx.font = boldFont;
    const handleW = ctx.measureText(handleText).width;
    const orgW = ctx.measureText(orgText).width;

    const iconTotalW = hasIcon ? L.footerIconSize + L.footerIconGap : 0;
    const avatarTotalW = hasAvatar ? L.footerAvatarGap + L.footerAvatarSize : 0;
    const totalW = prefixW + iconTotalW + handleW + avatarTotalW + sepW + orgW;
    let cursorX = centerX - totalW / 2;

    ctx.font = regularFont;
    ctx.fillStyle = "#6b7280";
    ctx.fillText(prefixText, cursorX, centerY);
    cursorX += prefixW;

    if (hasIcon) {
      ctx.drawImage(
        xLogoImg,
        cursorX,
        centerY - L.footerIconSize / 2 - 1,
        L.footerIconSize,
        L.footerIconSize
      );
      cursorX += L.footerIconSize + L.footerIconGap;
    }

    ctx.font = boldFont;
    ctx.fillStyle = "#111827";
    ctx.fillText(handleText, cursorX, centerY);
    cursorX += handleW;

    if (hasAvatar) {
      cursorX += L.footerAvatarGap;
      ctx.drawImage(
        avatarImg,
        cursorX,
        centerY - L.footerAvatarSize / 2,
        L.footerAvatarSize,
        L.footerAvatarSize
      );
      cursorX += L.footerAvatarSize;
    }

    ctx.font = regularFont;
    ctx.fillStyle = "#6b7280";
    ctx.fillText(separatorText, cursorX, centerY);
    cursorX += sepW;

    ctx.font = boldFont;
    ctx.fillStyle = "#4b5563";
    ctx.fillText(orgText, cursorX, centerY);

    ctx.restore();
  }

  _drawMetallicFrame(ctx, x, y, size, outerRadius, metalStyle) {
    ctx.save();
    ctx.shadowColor = metalStyle.glow;
    ctx.shadowBlur = 20;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;

    const grad = ctx.createLinearGradient(x, y, x + size, y + size);
    metalStyle.stops.forEach(([stop, color]) => grad.addColorStop(stop, color));

    CanvasPosterExporter.drawRoundedRectPath(ctx, x, y, size, size, outerRadius);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.save();
    CanvasPosterExporter.drawRoundedRectPath(ctx, x + 0.75, y + 0.75, size - 1.5, size - 1.5, outerRadius);
    ctx.strokeStyle = metalStyle.outerEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    CanvasPosterExporter.drawRoundedRectPath(ctx, x + 2.5, y + 2.5, size - 5, size - 5, outerRadius - 2);
    ctx.strokeStyle = metalStyle.innerRim;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  }

  _drawTile(ctx, { x, y, size, label, img, rank, isEvent }) {
    const L = CanvasPosterExporter.LAYOUT;
    const outerRadius = L.tileOuterRadius;
    const metalStyle = AppConfig.hasRankStyle(rank) ? AppConfig.RANK_METALLIC_STYLES[rank] : null;
    const borderWidth = metalStyle ? L.tileMetalBorderWidth : 0;

    if (metalStyle) {
      this._drawMetallicFrame(ctx, x, y, size, outerRadius, metalStyle);
    }

    const artX = x + borderWidth;
    const artY = y + borderWidth;
    const artSize = size - borderWidth * 2;
    const artRadius = metalStyle ? L.tileMetalArtRadius : outerRadius;

    ctx.save();
    CanvasPosterExporter.drawRoundedRectPath(ctx, artX, artY, artSize, artSize, artRadius);
    ctx.clip();

    if (img) {
      CanvasPosterExporter.drawCoverImage(ctx, img, artX, artY, artSize);
    } else {
      ctx.fillStyle = "#f3f4f6";
      ctx.fillRect(artX, artY, artSize, artSize);
    }
    ctx.restore();

    ctx.save();
    CanvasPosterExporter.drawRoundedRectPath(ctx, artX, artY, artSize, artSize, artRadius);
    ctx.strokeStyle = metalStyle ? "rgba(0, 0, 0, 0.35)" : "#d1d5db";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Month / Event label centered directly BELOW card art
    ctx.save();
    ctx.fillStyle = "#111827";
    ctx.font = `700 ${isEvent ? 21 : 26}px ${this.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(label, x + size / 2, y + size + L.tileLabelOffsetY);
    ctx.restore();
  }

  _drawMonthlySection(ctx, layout, loadedImages, headingFont, titleLogoImg) {
    const L = CanvasPosterExporter.LAYOUT;

    this._drawHeadingWithLogo(ctx, {
      text: AppConfig.TITLE,
      logoImg: titleLogoImg,
      centerX: layout.width / 2,
      centerY: layout.titleY,
      font: headingFont,
      logoHeight: L.titleLogoHeight,
      gap: L.titleLogoGap
    });

    AppConfig.MONTHLY_SLOTS.forEach((slot, i) => {
      const col = i % layout.monthCols;
      const row = Math.floor(i / layout.monthCols);
      this._drawTile(ctx, {
        x: layout.monthOffsetX + col * (layout.monthTileSize + layout.monthGapX),
        y: layout.monthStartY + row * (layout.monthTileSize + layout.monthGapY),
        size: layout.monthTileSize,
        label: slot.label,
        img: loadedImages[slot.id] || null,
        rank: null,
        isEvent: false
      });
    });
  }

  _drawEventsSection(ctx, layout, state, loadedImages, headingFont, kcLogoImg) {
    const L = CanvasPosterExporter.LAYOUT;

    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(layout.padX, layout.dividerY);
    ctx.lineTo(layout.width - layout.padX, layout.dividerY);
    ctx.stroke();

    this._drawHeadingWithLogo(ctx, {
      text: AppConfig.EVENTS_HEADING,
      logoImg: kcLogoImg,
      centerX: layout.width / 2,
      centerY: layout.eventTitleY,
      font: headingFont,
      logoHeight: L.eventLogoHeight,
      gap: L.eventLogoGap
    });

    AppConfig.SPECIAL_EVENTS.forEach((slot, i) => {
      const rank = AppConfig.resolveEventRank(state.ranks[slot.id]);
      this._drawTile(ctx, {
        x: layout.eventOffsetX + i * (layout.eventTileSize + layout.eventGapX),
        y: layout.eventStartY,
        size: layout.eventTileSize,
        label: slot.label,
        img: loadedImages[slot.id] || null,
        rank,
        isEvent: true
      });
    });
  }

  async export(state, onProgress) {
    await this._ensureFontsLoaded();

    const hasSpecialEvents = AppConfig.SPECIAL_EVENTS.some((slot) => Boolean(state.cards[slot.id]));
    const slotsToRender = hasSpecialEvents
      ? AppConfig.getAllSlots()
      : AppConfig.MONTHLY_SLOTS;

    const { titleLogoImg, kcLogoImg, xLogoImg, avatarImg, loadedImages } =
      await this._preloadAssets(state, slotsToRender, hasSpecialEvents, onProgress);

    const layout = this._computeLayout(hasSpecialEvents);
    const canvas = document.createElement("canvas");
    canvas.width = layout.width;
    canvas.height = layout.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context is unavailable");

    // Pure white background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, layout.width, layout.height);

    // Matched heading font for both "Duel Links Wrapped 2026" and "KC Cup & WCQ"
    const matchedHeadingFont = `800 48px ${this.fontFamily}`;

    this._drawMonthlySection(ctx, layout, loadedImages, matchedHeadingFont, titleLogoImg);

    if (hasSpecialEvents) {
      this._drawEventsSection(ctx, layout, state, loadedImages, matchedHeadingFont, kcLogoImg);
    }

    this._drawFooterWithXLogo(ctx, {
      centerX: layout.width / 2,
      centerY: layout.footerY,
      xLogoImg,
      avatarImg
    });

    this.lastDataUrl = canvas.toDataURL("image/png");
    this.lastBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    this.triggerDownload();
    this.openModal(this.lastDataUrl);
  }

  triggerDownload() {
    if (!this.lastBlob && !this.lastDataUrl) return;

    const link = document.createElement("a");
    link.download = AppConfig.EXPORT_FILENAME;

    const objUrl = this.lastBlob ? URL.createObjectURL(this.lastBlob) : null;
    link.href = objUrl || this.lastDataUrl;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (objUrl) {
      setTimeout(() => URL.revokeObjectURL(objUrl), CanvasPosterExporter.DOWNLOAD_URL_REVOKE_MS);
    }
  }
}
