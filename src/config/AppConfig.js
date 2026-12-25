/**
 * Centralized application configuration and immutable slot/rank metadata.
 * Edit MONTHLY_SLOTS or SPECIAL_EVENTS to pre-populate default deck cards.
 */
class AppConfig {
  static STORAGE_KEY = "duelLinks2026_state_v3";
  static API_CARDINFO = "https://db.ygoprodeck.com/api/v7/cardinfo.php";

  static TITLE = "Duel Links Wrapped 2026";
  static EVENTS_HEADING = "KC Cup & WCQ";
  static FOOTER_PREFIX = "Card data from YGOPRODeck. | Created by";
  static FOOTER_HANDLE = "aa_ygodl";
  static FOOTER_X_URL = "https://x.com/aa_ygodl";
  static FOOTER_ORG = "DLPH";
  static EXPORT_FILENAME = "duel-links-wrapped-2026.png";

  static DEFAULT_EVENT_RANK = "bronze";

  static SEARCH_MIN_CHARS = 2;
  static SEARCH_DEBOUNCE_MS = 280;
  static SEARCH_RESULT_LIMIT = 24;
  static SEARCH_CACHE_MAX_SIZE = 60;

  // Full month names (January through December)
  static MONTHLY_SLOTS = Object.freeze([
    Object.freeze({ id: "m-jan", label: "January",   defaultCard: "" }),
    Object.freeze({ id: "m-feb", label: "February",  defaultCard: "" }),
    Object.freeze({ id: "m-mar", label: "March",     defaultCard: "" }),
    Object.freeze({ id: "m-apr", label: "April",     defaultCard: "" }),
    Object.freeze({ id: "m-may", label: "May",       defaultCard: "" }),
    Object.freeze({ id: "m-jun", label: "June",      defaultCard: "" }),
    Object.freeze({ id: "m-jul", label: "July",      defaultCard: "" }),
    Object.freeze({ id: "m-aug", label: "August",    defaultCard: "" }),
    Object.freeze({ id: "m-sep", label: "September", defaultCard: "" }),
    Object.freeze({ id: "m-oct", label: "October",   defaultCard: "" }),
    Object.freeze({ id: "m-nov", label: "November",  defaultCard: "" }),
    Object.freeze({ id: "m-dec", label: "December",  defaultCard: "" })
  ]);

  // Special events using full month names
  static SPECIAL_EVENTS = Object.freeze([
    Object.freeze({ id: "e-feb-kc",  label: "February – KC Cup",  defaultCard: "" }),
    Object.freeze({ id: "e-apr-kc",  label: "April – KC Cup",     defaultCard: "" }),
    Object.freeze({ id: "e-jun-wcq", label: "June – WCQ",         defaultCard: "" }),
    Object.freeze({ id: "e-sep-kc",  label: "September – KC Cup", defaultCard: "" }),
    Object.freeze({ id: "e-nov-kc",  label: "November – KC Cup",  defaultCard: "" })
  ]);

  // Default border is Bronze; options are Bronze, Silver, and Gold
  static RANK_OPTIONS = Object.freeze([
    Object.freeze({ value: "bronze", label: "Bronze" }),
    Object.freeze({ value: "silver", label: "Silver" }),
    Object.freeze({ value: "gold",   label: "Gold" })
  ]);

  static RANK_METALLIC_STYLES = Object.freeze({
    bronze: Object.freeze({
      stops: Object.freeze([
        [0.00, "#8f5129"],
        [0.18, "#d79563"],
        [0.36, "#f8dcc4"],
        [0.52, "#c27b49"],
        [0.72, "#8a4b23"],
        [0.88, "#ebb991"],
        [1.00, "#783e1b"]
      ]),
      outerEdge: "#6e3817",
      innerRim: "rgba(255, 240, 224, 0.78)",
      glow: "rgba(176, 102, 52, 0.40)"
    }),
    silver: Object.freeze({
      stops: Object.freeze([
        [0.00, "#677485"],
        [0.18, "#b4c1ce"],
        [0.36, "#f5f9fd"],
        [0.52, "#96a4b4"],
        [0.72, "#626f80"],
        [0.88, "#dfe7ef"],
        [1.00, "#525e6e"]
      ]),
      outerEdge: "#4e5968",
      innerRim: "rgba(255, 255, 255, 0.88)",
      glow: "rgba(105, 120, 140, 0.38)"
    }),
    gold: Object.freeze({
      stops: Object.freeze([
        [0.00, "#9f7412"],
        [0.18, "#ebd054"],
        [0.36, "#fff9c8"],
        [0.52, "#d9af26"],
        [0.72, "#91680c"],
        [0.88, "#f9e47c"],
        [1.00, "#7d5608"]
      ]),
      outerEdge: "#7a5308",
      innerRim: "rgba(255, 252, 220, 0.88)",
      glow: "rgba(206, 158, 22, 0.45)"
    })
  });

  // Precomputed read-only collections for O(1) slot lookups
  static ALL_SLOTS = Object.freeze([
    ...AppConfig.MONTHLY_SLOTS,
    ...AppConfig.SPECIAL_EVENTS
  ]);

  static _SLOT_MAP = new Map(
    AppConfig.ALL_SLOTS.map((slot) => [slot.id, slot])
  );

  static _EVENT_SLOT_IDS = new Set(
    AppConfig.SPECIAL_EVENTS.map((slot) => slot.id)
  );

  static hasRankStyle(rank) {
    return typeof rank === "string" &&
      Object.prototype.hasOwnProperty.call(AppConfig.RANK_METALLIC_STYLES, rank);
  }

  static resolveEventRank(rank) {
    return AppConfig.hasRankStyle(rank) ? rank : AppConfig.DEFAULT_EVENT_RANK;
  }

  static getAllSlots() {
    return AppConfig.ALL_SLOTS;
  }

  static getSlotMeta(slotId) {
    return AppConfig._SLOT_MAP.get(slotId) || null;
  }

  static isEventSlot(slotId) {
    return AppConfig._EVENT_SLOT_IDS.has(slotId);
  }
}
