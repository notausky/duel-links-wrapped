/**
 * Controller for the Card Picker & Card Details Modal.
 * Handles debounced API search, result selection, slot clearing, and detail inspection.
 */
class CardModalController {
  static DEFAULT_SEARCH_PROMPT = "Type at least 2 characters to search YGOPRODeck.";
  static FOCUS_DELAY_MS = 40;

  constructor({ apiClient, onSelectCard, onClearCard }) {
    this.apiClient = apiClient;
    this.onSelectCard = onSelectCard;
    this.onClearCard = onClearCard;

    this.activeSlotId = null;
    this.activeCard = null;
    this.debounceTimer = null;
    this.focusTimer = null;

    this.backdrop = document.getElementById("cardModalBackdrop");
    this.titleEl = document.getElementById("cardModalTitle");
    this.closeBtn = document.getElementById("btnCloseCardModal");
    this.clearBtn = document.getElementById("btnModalClear");
    this.tabSearch = document.getElementById("tabSearch");
    this.tabDetails = document.getElementById("tabDetails");
    this.panelSearch = document.getElementById("panelSearch");
    this.panelDetails = document.getElementById("panelDetails");
    this.searchInput = document.getElementById("cardSearchInput");
    this.searchStatus = document.getElementById("searchStatus");
    this.searchResults = document.getElementById("searchResults");
    this.detailsContent = document.getElementById("detailsContent");

    this._bindEvents();
  }

  _bindEvents() {
    this.tabSearch.addEventListener("click", () => this.switchTab("search"));
    this.tabDetails.addEventListener("click", () => this.switchTab("details"));
    this.closeBtn.addEventListener("click", () => this.close());

    this.backdrop.addEventListener("click", (ev) => {
      if (ev.target === this.backdrop) this.close();
    });

    this.searchInput.addEventListener("input", () => this._handleSearchInput());

    this.clearBtn.addEventListener("click", () => {
      if (!this.activeSlotId) return;
      this.onClearCard(this.activeSlotId);
      this.close();
    });
  }

  isOpen() {
    return this.backdrop.classList.contains("open");
  }

  open(slotId, currentCard) {
    this.activeSlotId = slotId;
    this.activeCard = currentCard || null;

    const meta = AppConfig.getSlotMeta(slotId);
    this.titleEl.textContent = meta ? `${meta.label} — Select Card` : "Select Card";

    this.searchInput.value = "";
    this.searchResults.replaceChildren();
    this.searchStatus.textContent = CardModalController.DEFAULT_SEARCH_PROMPT;

    this.tabDetails.style.display = this.activeCard ? "inline-block" : "none";
    this.switchTab("search");

    this.backdrop.classList.add("open");
    clearTimeout(this.focusTimer);
    this.focusTimer = setTimeout(() => this.searchInput.focus(), CardModalController.FOCUS_DELAY_MS);
  }

  close() {
    clearTimeout(this.debounceTimer);
    clearTimeout(this.focusTimer);
    this.apiClient.abortPendingSearch();
    this.backdrop.classList.remove("open");
    this.activeSlotId = null;
    this.activeCard = null;
  }

  switchTab(tab) {
    const isSearch = tab === "search";
    this.tabSearch.classList.toggle("active", isSearch);
    this.tabSearch.setAttribute("aria-selected", String(isSearch));
    this.tabDetails.classList.toggle("active", !isSearch);
    this.tabDetails.setAttribute("aria-selected", String(!isSearch));

    this.panelSearch.style.display = isSearch ? "block" : "none";
    this.panelDetails.style.display = isSearch ? "none" : "block";

    if (!isSearch) this._renderDetails();
  }

  _handleSearchInput() {
    const query = this.searchInput.value.trim();
    clearTimeout(this.debounceTimer);

    if (query.length < AppConfig.SEARCH_MIN_CHARS) {
      this.apiClient.abortPendingSearch();
      this.searchResults.replaceChildren();
      this.searchStatus.textContent = CardModalController.DEFAULT_SEARCH_PROMPT;
      return;
    }

    this.searchStatus.textContent = "Searching YGOPRODeck...";
    this.debounceTimer = setTimeout(() => this._executeSearch(query), AppConfig.SEARCH_DEBOUNCE_MS);
  }

  async _executeSearch(query) {
    try {
      const cards = await this.apiClient.searchCards(query);

      // Ignore stale responses if the modal closed or input changed while awaiting
      if (!this.isOpen() || this.searchInput.value.trim() !== query) return;

      if (!cards.length) {
        this.searchResults.replaceChildren();
        this.searchStatus.textContent = `No cards found matching "${query}".`;
        return;
      }

      const pluralSuffix = cards.length === 1 ? "" : "s";
      this.searchStatus.textContent =
        `Showing ${cards.length} result${pluralSuffix} — click a card to assign it.`;

      const frag = document.createDocumentFragment();
      cards.forEach((card) => frag.appendChild(this._buildResultCard(card)));
      this.searchResults.replaceChildren(frag);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      if (!this.isOpen()) return;
      this.searchStatus.textContent = "Search failed. Please check your connection and try again.";
    }
  }

  _buildResultCard(card) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "result-card";

    const img = document.createElement("img");
    img.src = card.image_cropped;
    img.alt = card.name;
    img.loading = "lazy";

    const nameSpan = document.createElement("span");
    nameSpan.className = "result-card-name";
    nameSpan.textContent = card.name;

    btn.appendChild(img);
    btn.appendChild(nameSpan);

    btn.addEventListener("click", () => {
      if (!this.activeSlotId) return;
      this.onSelectCard(this.activeSlotId, card);
      this.close();
    });

    return btn;
  }

  _renderDetails() {
    const card = this.activeCard;
    if (!card) {
      const emptyMsg = document.createElement("p");
      emptyMsg.className = "details-empty";
      emptyMsg.textContent = "No card selected for this slot yet.";
      this.detailsContent.replaceChildren(emptyMsg);
      return;
    }

    const layout = document.createElement("div");
    layout.className = "details-layout";

    const img = document.createElement("img");
    img.className = "details-card-img";
    img.src = card.image_full;
    img.alt = card.name;
    layout.appendChild(img);

    const infoCol = document.createElement("div");

    const nameEl = document.createElement("div");
    nameEl.className = "details-name";
    nameEl.textContent = card.name;
    infoCol.appendChild(nameEl);

    const metaEl = document.createElement("div");
    metaEl.className = "details-meta";
    this._collectCardMetadataPills(card).forEach((pillText) => {
      const pill = document.createElement("span");
      pill.className = "meta-pill";
      pill.textContent = pillText;
      metaEl.appendChild(pill);
    });
    infoCol.appendChild(metaEl);

    const descEl = document.createElement("div");
    descEl.className = "details-desc";
    descEl.textContent = card.desc;
    infoCol.appendChild(descEl);

    layout.appendChild(infoCol);
    this.detailsContent.replaceChildren(layout);
  }

  _collectCardMetadataPills(card) {
    const pills = [];
    if (card.type) pills.push(card.type);
    if (card.attribute) pills.push(card.attribute);
    if (card.race) pills.push(card.race);
    if (card.level !== null) pills.push(`Level/Rank ${card.level}`);
    if (card.linkval !== null) pills.push(`LINK-${card.linkval}`);
    if (card.atk !== null) pills.push(`ATK ${card.atk}`);
    if (card.def !== null) pills.push(`DEF ${card.def}`);
    return pills;
  }
}
