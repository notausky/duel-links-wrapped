/**
 * Safe persistence wrapper around localStorage with schema validation.
 */
class StorageManager {
  constructor(storageKey) {
    this.storageKey = storageKey;
  }

  static _isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  static _createEmptyState() {
    return { cards: {}, ranks: {} };
  }

  load() {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return StorageManager._createEmptyState();

      const parsed = JSON.parse(raw);
      if (!StorageManager._isPlainObject(parsed)) {
        return StorageManager._createEmptyState();
      }

      return {
        cards: StorageManager._isPlainObject(parsed.cards) ? parsed.cards : {},
        ranks: StorageManager._isPlainObject(parsed.ranks) ? parsed.ranks : {}
      };
    } catch (err) {
      console.warn("[StorageManager] Unable to read localStorage:", err);
      return StorageManager._createEmptyState();
    }
  }

  save(cards, ranks) {
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify({ cards, ranks }));
    } catch (err) {
      console.warn("[StorageManager] Unable to save localStorage:", err);
    }
  }

  clear() {
    try {
      window.localStorage.removeItem(this.storageKey);
    } catch (err) {
      console.warn("[StorageManager] Unable to clear localStorage:", err);
    }
  }
}
