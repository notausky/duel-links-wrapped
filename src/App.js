/**
 * Main Application Orchestrator.
 * Connects LogoAssets, StorageManager, YgoApiClient, GridRenderer,
 * CardModalController, and CanvasPosterExporter.
 */
class DuelLinksApp {
  constructor() {
    this.storage = new StorageManager(AppConfig.STORAGE_KEY);
    this.apiClient = new YgoApiClient(AppConfig.API_CARDINFO);

    const persisted = this.storage.load();
    this.state = {
      cards: persisted.cards,
      ranks: persisted.ranks,
      loading: {},
      errors: {}
    };

    this.gridRenderer = new GridRenderer({
      monthlyContainer: document.getElementById("monthlyGrid"),
      eventsContainer: document.getElementById("eventsGrid"),
      onTileClick: (slotId) => this.cardModal.open(slotId, this.state.cards[slotId]),
      onRankChange: (slotId, rank) => this._handleRankChange(slotId, rank),
      onRetry: (slot) => this._retrySlot(slot)
    });

    this.cardModal = new CardModalController({
      apiClient: this.apiClient,
      onSelectCard: (slotId, card) => this._handleCardSelected(slotId, card),
      onClearCard: (slotId) => this._handleCardCleared(slotId)
    });

    this.exporter = new CanvasPosterExporter(this.apiClient);

    this._mountHeadingLogos();
    this._bindToolbar();
    this._bindKeyboard();
  }

  init() {
    this.gridRenderer.renderAll(this.state);
    this._loadDefaultCardsIfNeeded();
  }

  _mountHeadingLogos() {
    if (typeof LogoAssets !== "undefined") {
      const logoBindings = [
        ["titleLogoImg", LogoAssets.DUEL_LINKS_LOGO_DATA_URL],
        ["kcLogoImg", LogoAssets.KC_CUP_LOGO_DATA_URL],
        ["footerAvatarImg", LogoAssets.AUTHOR_AVATAR_DATA_URL]
      ];
      logoBindings.forEach(([elementId, dataUrl]) => {
        const img = document.getElementById(elementId);
        if (img && dataUrl) img.src = dataUrl;
      });
    }

    const xLink = document.getElementById("footerXLink");
    if (xLink && AppConfig.FOOTER_X_URL) {
      xLink.href = AppConfig.FOOTER_X_URL;
    }
  }

  _persist() {
    this.storage.save(this.state.cards, this.state.ranks);
  }

  _handleCardSelected(slotId, card) {
    this.state.cards[slotId] = card;
    delete this.state.errors[slotId];
    this._persist();
    this.gridRenderer.updateSlot(slotId, this.state);
  }

  _handleCardCleared(slotId) {
    delete this.state.cards[slotId];
    delete this.state.errors[slotId];
    this._persist();
    this.gridRenderer.updateSlot(slotId, this.state);
  }

  _handleRankChange(slotId, rank) {
    this.state.ranks[slotId] = AppConfig.resolveEventRank(rank);
    this._persist();
    this.gridRenderer.updateSlot(slotId, this.state);
  }

  async _loadSlotDefaultCard(slot) {
    this.state.loading[slot.id] = true;
    delete this.state.errors[slot.id];
    this.gridRenderer.updateSlot(slot.id, this.state);

    try {
      this.state.cards[slot.id] = await this.apiClient.fetchCardByName(slot.defaultCard);
      this._persist();
    } catch (err) {
      this.state.errors[slot.id] = (err && err.message) || "Load failed";
    } finally {
      this.state.loading[slot.id] = false;
      this.gridRenderer.updateSlot(slot.id, this.state);
    }
  }

  async _retrySlot(slot) {
    if (!slot.defaultCard) {
      delete this.state.errors[slot.id];
      this.gridRenderer.updateSlot(slot.id, this.state);
      this.cardModal.open(slot.id, this.state.cards[slot.id]);
      return;
    }
    await this._loadSlotDefaultCard(slot);
  }

  async _loadDefaultCardsIfNeeded() {
    const slotsToLoad = AppConfig.getAllSlots().filter(
      (slot) => slot.defaultCard && !this.state.cards[slot.id]
    );
    if (!slotsToLoad.length) return;

    await Promise.all(slotsToLoad.map((slot) => this._loadSlotDefaultCard(slot)));
  }

  _bindToolbar() {
    const btnDownload = document.getElementById("btnDownloadPng");
    if (btnDownload) {
      btnDownload.addEventListener("click", async () => {
        const origLabel = btnDownload.textContent;
        btnDownload.disabled = true;
        try {
          await this.exporter.export(this.state, (done, total) => {
            btnDownload.textContent = `Rendering (${done}/${total})...`;
          });
        } catch (err) {
          alert(
            "Export failed due to browser image security restrictions. Try again or use Clean Preview to screenshot."
          );
          console.error(err);
        } finally {
          btnDownload.textContent = origLabel;
          btnDownload.disabled = false;
        }
      });
    }

    const btnClean = document.getElementById("btnCleanPreview");
    if (btnClean) {
      btnClean.addEventListener("click", () => {
        const active = document.body.classList.toggle("clean-preview");
        btnClean.setAttribute("aria-pressed", String(active));
        btnClean.textContent = `Clean Preview: ${active ? "On" : "Off"}`;
      });
    }

    const btnReset = document.getElementById("btnResetAll");
    if (btnReset) {
      btnReset.addEventListener("click", () => {
        if (!window.confirm("Reset all cards and border selections?")) return;
        this.state.cards = {};
        this.state.ranks = {};
        this.state.errors = {};
        this.storage.clear();
        this.gridRenderer.renderAll(this.state);
        this._loadDefaultCardsIfNeeded();
      });
    }
  }

  _bindKeyboard() {
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape") return;
      if (this.cardModal.isOpen()) this.cardModal.close();
      if (this.exporter.isModalOpen()) this.exporter.closeModal();
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.duelLinksApp = new DuelLinksApp();
  window.duelLinksApp.init();
});
