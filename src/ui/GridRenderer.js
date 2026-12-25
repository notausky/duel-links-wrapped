/**
 * Efficient DOM renderer for Monthly and Special Event card grids.
 * Places month and event labels directly below each card artwork frame.
 * Supports DocumentFragment batch mounting and O(1) single-slot re-rendering.
 */
class GridRenderer {
  constructor({ monthlyContainer, eventsContainer, onTileClick, onRankChange, onRetry }) {
    this.monthlyContainer = monthlyContainer;
    this.eventsContainer = eventsContainer;
    this.onTileClick = onTileClick;
    this.onRankChange = onRankChange;
    this.onRetry = onRetry;
    this.tileNodes = new Map();
  }

  renderAll(state) {
    this.tileNodes.clear();
    this._mountGrid(this.monthlyContainer, AppConfig.MONTHLY_SLOTS, false, state);
    this._mountGrid(this.eventsContainer, AppConfig.SPECIAL_EVENTS, true, state);
  }

  updateSlot(slotId, state) {
    const existing = this.tileNodes.get(slotId);
    const meta = AppConfig.getSlotMeta(slotId);
    if (!existing || !meta) {
      this.renderAll(state);
      return;
    }
    const isEvent = AppConfig.isEventSlot(slotId);
    const fresh = this._buildTileNode(meta, isEvent, state);
    existing.replaceWith(fresh);
    this.tileNodes.set(slotId, fresh);
  }

  _mountGrid(container, slots, isEvent, state) {
    const fragment = document.createDocumentFragment();
    slots.forEach((slot) => {
      const node = this._buildTileNode(slot, isEvent, state);
      this.tileNodes.set(slot.id, node);
      fragment.appendChild(node);
    });
    container.replaceChildren(fragment);
  }

  _buildTileNode(slot, isEvent, state) {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.dataset.slotId = slot.id;

    const card = state.cards[slot.id] || null;
    const rank = isEvent ? AppConfig.resolveEventRank(state.ranks[slot.id]) : null;

    // 1. Card artwork frame on top
    tile.appendChild(this._buildArtFrame(slot, card, rank, state));

    // 2. Month / Event label directly below the card art
    const label = document.createElement("div");
    label.className = "tile-label";
    label.textContent = slot.label;
    tile.appendChild(label);

    // 3. Border selector below the label for Special Events
    if (isEvent) {
      tile.appendChild(this._buildEventControls(slot, rank));
    }

    return tile;
  }

  _buildArtFrame(slot, card, rank, state) {
    const frame = document.createElement("button");
    frame.type = "button";
    frame.className = rank ? `tile-art-frame rank-${rank}` : "tile-art-frame";
    frame.setAttribute(
      "aria-label",
      card
        ? `${slot.label}: ${card.name}. Click to edit or view details.`
        : `${slot.label}: Empty slot. Click to select a card.`
    );
    frame.addEventListener("click", () => this.onTileClick(slot.id));

    const inner = document.createElement("div");
    inner.className = "tile-art-inner";
    inner.appendChild(this._buildArtContent(slot, card, state));

    frame.appendChild(inner);
    return frame;
  }

  _buildArtContent(slot, card, state) {
    if (state.loading[slot.id]) {
      const skeleton = document.createElement("div");
      skeleton.className = "tile-skeleton";
      return skeleton;
    }

    if (state.errors[slot.id]) {
      return this._buildErrorState(slot);
    }

    if (card) {
      return this._buildCardImage(slot, card);
    }

    return this._buildPlaceholder();
  }

  _buildErrorState(slot) {
    const errBox = document.createElement("div");
    errBox.className = "tile-error";

    const msg = document.createElement("span");
    msg.textContent = "Load failed";
    errBox.appendChild(msg);

    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "tile-retry-btn";
    retryBtn.textContent = "Retry";
    retryBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.onRetry(slot);
    });
    errBox.appendChild(retryBtn);

    return errBox;
  }

  _buildCardImage(slot, card) {
    const img = document.createElement("img");
    img.src = card.image_cropped;
    img.alt = `${card.name} artwork for ${slot.label}`;
    img.loading = "lazy";
    img.onerror = () => {
      img.onerror = null;
      if (card.image_full && img.src !== card.image_full) {
        img.src = card.image_full;
      }
    };
    return img;
  }

  _buildPlaceholder() {
    const ph = document.createElement("div");
    ph.className = "tile-placeholder";

    const plus = document.createElement("div");
    plus.className = "tile-placeholder-plus";
    plus.textContent = "+";

    const caption = document.createElement("span");
    caption.textContent = "Select Card";

    ph.appendChild(plus);
    ph.appendChild(caption);
    return ph;
  }

  _buildEventControls(slot, rank) {
    const controls = document.createElement("div");
    controls.className = "event-controls";

    const select = document.createElement("select");
    select.className = "rank-select";
    select.setAttribute("aria-label", `Border finish for ${slot.label}`);

    AppConfig.RANK_OPTIONS.forEach((opt) => {
      const option = document.createElement("option");
      option.value = opt.value;
      option.textContent = opt.label;
      if (opt.value === rank) option.selected = true;
      select.appendChild(option);
    });

    select.addEventListener("change", (ev) => {
      this.onRankChange(slot.id, ev.target.value);
    });

    controls.appendChild(select);
    return controls;
  }
}
