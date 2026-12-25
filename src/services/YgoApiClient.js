/**
 * Optimized YGOPRODeck API & CORS-safe Image Client.
 * Features in-memory response caching, AbortController search cancellation,
 * and multi-proxy fallback image loading for canvas PNG exports.
 */
class YgoApiClient {
  static DEFAULT_IMAGE_TIMEOUT_MS = 8000;
  static DATA_URL_TIMEOUT_MS = 4000;

  static CORS_IMAGE_URL_BUILDERS = Object.freeze([
    (url) => `https://wsrv.nl/?url=${encodeURIComponent(url)}&output=png`,
    (url) => `https://corsproxy.io/?${encodeURIComponent(url)}`,
    (url) => url
  ]);

  constructor(cardInfoUrl) {
    this.cardInfoUrl = cardInfoUrl;
    this.searchCache = new Map();
    this.nameCache = new Map();
    this.imageCache = new Map();
    this.activeSearchController = null;
  }

  static normalizeCard(raw) {
    if (!raw) return null;
    const imgObj = (Array.isArray(raw.card_images) && raw.card_images[0]) || {};
    return {
      id: raw.id,
      name: raw.name || "Unknown Card",
      type: raw.type || "",
      race: raw.race || "",
      attribute: raw.attribute || "",
      level: raw.level ?? null,
      linkval: raw.linkval ?? null,
      atk: raw.atk ?? null,
      def: raw.def ?? null,
      desc: raw.desc || "",
      image_cropped: imgObj.image_url_cropped || imgObj.image_url || "",
      image_full: imgObj.image_url || imgObj.image_url_cropped || ""
    };
  }

  abortPendingSearch() {
    if (this.activeSearchController) {
      this.activeSearchController.abort();
      this.activeSearchController = null;
    }
  }

  async fetchCardByName(name) {
    const trimmed = typeof name === "string" ? name.trim() : "";
    if (!trimmed) throw new Error("Card name is required");

    const key = trimmed.toLowerCase();
    if (this.nameCache.has(key)) return this.nameCache.get(key);

    const res = await fetch(`${this.cardInfoUrl}?name=${encodeURIComponent(trimmed)}`);
    if (!res.ok) throw new Error(`Card "${trimmed}" not found`);
    const json = await res.json();
    const first = json && Array.isArray(json.data) ? json.data[0] : null;
    if (!first) throw new Error("Empty card response");

    const normalized = YgoApiClient.normalizeCard(first);
    this.nameCache.set(key, normalized);
    return normalized;
  }

  async searchCards(query) {
    const trimmed = typeof query === "string" ? query.trim() : "";
    if (!trimmed) return [];

    // Always cancel any superseded in-flight search, even on cache hits
    this.abortPendingSearch();

    const key = trimmed.toLowerCase();
    if (this.searchCache.has(key)) {
      return this.searchCache.get(key);
    }

    const controller = new AbortController();
    this.activeSearchController = controller;

    try {
      const limit = AppConfig.SEARCH_RESULT_LIMIT;
      const res = await fetch(
        `${this.cardInfoUrl}?fname=${encodeURIComponent(trimmed)}&num=${limit}&offset=0`,
        { signal: controller.signal }
      );

      if (res.status === 400) {
        this._setSearchCache(key, []);
        return [];
      }
      if (!res.ok) throw new Error("Search request failed");

      const json = await res.json();
      const rawList = json && Array.isArray(json.data) ? json.data : [];
      const results = rawList.map(YgoApiClient.normalizeCard).filter(Boolean);

      this._setSearchCache(key, results);
      return results;
    } finally {
      if (this.activeSearchController === controller) {
        this.activeSearchController = null;
      }
    }
  }

  _setSearchCache(key, value) {
    if (this.searchCache.size > AppConfig.SEARCH_CACHE_MAX_SIZE) {
      const oldestKey = this.searchCache.keys().next().value;
      this.searchCache.delete(oldestKey);
    }
    this.searchCache.set(key, value);
  }

  static loadImageWithTimeout(src, timeoutMs = YgoApiClient.DEFAULT_IMAGE_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!src.startsWith("data:")) {
        img.crossOrigin = "anonymous";
      }

      const cleanup = () => {
        clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
      };

      const timer = setTimeout(() => {
        cleanup();
        img.src = "";
        reject(new Error("Image load timeout"));
      }, timeoutMs);

      img.onload = () => {
        cleanup();
        resolve(img);
      };
      img.onerror = () => {
        cleanup();
        reject(new Error("Image load error"));
      };
      img.src = src;
    });
  }

  async loadDataUrlImage(dataUrl) {
    if (!dataUrl) return null;
    if (this.imageCache.has(dataUrl)) return this.imageCache.get(dataUrl);
    try {
      const img = await YgoApiClient.loadImageWithTimeout(
        dataUrl,
        YgoApiClient.DATA_URL_TIMEOUT_MS
      );
      this.imageCache.set(dataUrl, img);
      return img;
    } catch (_) {
      return null;
    }
  }

  async loadCorsSafeImage(url) {
    if (!url) return null;
    if (this.imageCache.has(url)) return this.imageCache.get(url);

    for (const buildUrl of YgoApiClient.CORS_IMAGE_URL_BUILDERS) {
      try {
        const loaded = await YgoApiClient.loadImageWithTimeout(
          buildUrl(url),
          YgoApiClient.DEFAULT_IMAGE_TIMEOUT_MS
        );
        this.imageCache.set(url, loaded);
        return loaded;
      } catch (_) {
        // Fallback to next CORS-safe source
      }
    }
    return null;
  }
}
