// =============================================================================
// Node Alignment Link Focus — colored link spotlight & inspection overlay
//
// Self-contained module. Does NOT modify any existing Node Alignment code.
// Default OFF. When disabled and not peeking via Alt+hover, all render hooks
// exit immediately on a single fast check — zero overhead.
//
// Features:
//   - Bulletproof color override: suppresses LiteGraph/ComfyUI_frontend's
//     all-white "#FFF" highlight at both parameter and Canvas2D stroke/fill
//     level (works across legacy LiteGraph, @comfyorg/litegraph, Spline/Linear/
//     Straight, and custom link styles).
//   - Customizable visual effects:
//       * Line thickness boost (0..3px), dark contrast border toggle
//       * Hollow luminous endpoint slot rings (custom size + glow intensity,
//         with getConnectionPos fallback so rings always align cleanly)
//       * Peer-node accent frame (neon glow / crisp solid / dashed, custom
//         width & glow intensity, zero-shadowBlur layered strokes for 60fps)
//       * 4 curated color presets (neon / pastel / warm / cool) + editable
//         per-swatch custom colors + native data-type color mode
//       * Unrelated link style: dim original color OR neutral gray/white
//       * Direction indicator: static chevron (custom size, zero RAF) or
//         animated flow dashes (custom speed) or off
//   - UI & Interactions:
//       * Live-synced opacity & frosted glass matching .hk-panel
//       * Colorful header toggle + integrated caret / right-click 2-tab side
//         popover anchored OUTSIDE .hk-panel (never overlaps)
//       * Bottom-right status pill with 3 modes: always / on-only / hidden
//       * Canvas & node right-click context menu entries
//       * Hold Alt + hover node/group for instant temporary peek when OFF
//       * Alt+L toggles persistent ON/OFF
// =============================================================================

import { app } from "../../scripts/app.js";
import {
  HK_UI_SELECTOR as _LF_UI_SEL,
  detectLocale,
  isVisibleExternalModalEl as _sharedVisibleModalEl,
  hasOpenExternalModal as _sharedOpenExternalModal,
  matchShortcut,
  formatShortcut,
  createShortcutRecorderSettingType,
} from "./shared.js";

const SETTING_ENABLED = "Hk.LinkFocus.Enabled";
const SETTING_CONFIG = "Hk.LinkFocus.Config";
const SETTING_SHORTCUT_TOGGLE = "Hk.Shortcut.ToggleLinkFocus";
const DEFAULT_SHORTCUT_TOGGLE = "Alt+L";
const STORAGE_ENABLED = "hk-link-focus-enabled";
const STORAGE_CONFIG = "hk-link-focus-config";
const BRAND = "#8BC3F3";
const MAX_TRAVERSAL_VISITS = 2000;

const PALETTE_PRESETS = Object.freeze({
  neon: [
    "#00E5FF", "#FF6B6B", "#FFD166", "#51CF66",
    "#CC5DE8", "#FF922B", "#38BDF8", "#F06595",
    "#A9E34B", "#845EF7", "#20C997", "#FCC419",
  ],
  pastel: [
    "#7DD3FC", "#FDA4AF", "#FDE68A", "#86EFAC",
    "#D8B4FE", "#FDBA74", "#67E8F9", "#F9A8D4",
    "#BEF264", "#A5B4FC", "#5EEAD4", "#FCD34D",
  ],
  warm: [
    "#FF6B6B", "#FFD166", "#FF922B", "#F06595",
    "#FCC419", "#FF8787", "#F76707", "#FFA94D",
    "#FA5252", "#FFEC99", "#E64980", "#FFC078",
  ],
  cool: [
    "#00E5FF", "#845EF7", "#51CF66", "#38BDF8",
    "#CC5DE8", "#20C997", "#66D9E8", "#748FFC",
    "#63E6BE", "#4DABF7", "#DA77F2", "#3BC9DB",
  ],
});

const LINK_PALETTE = PALETTE_PRESETS.neon;

const DEFAULT_CONFIG = Object.freeze({
  // Tab 1: Rules
  direction: "both",        // "both" | "in" | "out"
  colorMode: "distinct",    // "distinct" | "type"
  depth: 1,                 // 1 | 2 | 0 (full lineage)
  dimLinkAlpha: 0.16,       // 0.0 .. 0.45
  dimNodeAlpha: 0.45,       // 0.15 .. 1.0 (1.0 = node dimming off)
  indicator: "arrow",       // "arrow" | "flow" | "none"
  hoverPeek: false,         // true: hover any node when nothing selected to spotlight; click locks
  badgeMode: "on",          // "always" | "on" | "hidden"

  // Tab 2: Visual effects
  lineBoost: 1.2,           // 0.0 .. 3.0 px
  showBorder: true,         // dark contrast underlay
  showSlotRings: true,      // luminous endpoint slot rings
  showPeerHalo: true,       // connected peer node luminous border
  peerHaloStyle: "glow",    // "glow" | "solid" | "dashed"
  peerHaloWidth: 2.6,       // 1.5 .. 5.0 px
  glowIntensity: 0.75,      // 0.0 .. 1.0 (controls peer halo & slot ring bloom)
  slotRingSize: 7.8,        // 5.0 .. 12.0 px radius outside socket dot
  unrelatedStyle: "dim",    // "dim" | "gray"
  palettePreset: "neon",    // "neon" | "pastel" | "warm" | "cool" | "custom"
  customPalette: null,      // string[] when customized
  arrowSize: 8.2,           // 5.0 .. 14.0 px
  flowSpeed: 1.0,           // 0.3 .. 2.5 multiplier
});

const FALLBACK_TYPE_COLORS = {
  MODEL: "#B39DDB",
  CLIP: "#FFD54F",
  VAE: "#FF6E6E",
  CONDITIONING: "#FFA931",
  LATENT: "#FF9CF9",
  IMAGE: "#64B5F6",
  MASK: "#81C784",
  INT: "#29B6F6",
  FLOAT: "#4DD0E1",
  STRING: "#AED581",
  CONTROL_NET: "#6EE7B7",
  STYLE_MODEL: "#C2FFAE",
  CLIP_VISION: "#A8DADC",
  CLIP_VISION_OUTPUT: "#AD7452",
  UPSCALE_MODEL: "#D1A3FF",
  GLIGEN: "#A1E8AF",
  SIGMAS: "#F4A261",
  SAMPLER: "#ECB4B4",
  NOISE: "#B0B0B0",
  GUIDER: "#66FFFF",
};

const ICON_SVG_OFF = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="12" r="2.3"/><circle cx="19" cy="6" r="2.1"/><circle cx="19" cy="12" r="2.1"/><circle cx="19" cy="18" r="2.1"/><path d="M7.3 11.4C11.5 10.5 12.2 6 16.9 6"/><path d="M7.3 12H16.9"/><path d="M7.3 12.6C11.5 13.5 12.2 18 16.9 18"/></svg>`;

const ICON_SVG_ON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.3 11.4C11.5 10.5 12.2 6 16.9 6" stroke="#00E5FF"/><path d="M7.3 12H16.9" stroke="#FFD166"/><path d="M7.3 12.6C11.5 13.5 12.2 18 16.9 18" stroke="#FF6B6B"/><circle cx="5" cy="12" r="2.4" fill="#8BC3F3" stroke="#FFFFFF" stroke-width="1.3"/><circle cx="19" cy="6" r="2.1" fill="#00E5FF" stroke="#0B0E14" stroke-width="1"/><circle cx="19" cy="12" r="2.1" fill="#FFD166" stroke="#0B0E14" stroke-width="1"/><circle cx="19" cy="18" r="2.1" fill="#FF6B6B" stroke="#0B0E14" stroke-width="1"/></svg>`;

function linkFocusLang() {
  return detectLocale({ app });
}

function getLinkFocusShortcut() {
  try {
    const v = app.ui?.settings?.getSettingValue?.(SETTING_SHORTCUT_TOGGLE);
    if (typeof v === "string") return v;
  } catch {}
  return DEFAULT_SHORTCUT_TOGGLE;
}

function clamp(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function isValidHexColor(c) {
  return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c.trim());
}

function sanitizeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const direction = src.direction === "in" || src.direction === "out" ? src.direction : "both";
  const colorMode = src.colorMode === "type" ? "type" : "distinct";
  const depth = src.depth === 2 || src.depth === 0 ? src.depth : 1;
  const dimLinkAlpha = Math.round(clamp(src.dimLinkAlpha, 0, 0.45, DEFAULT_CONFIG.dimLinkAlpha) * 100) / 100;
  const dimNodeAlpha = Math.round(clamp(src.dimNodeAlpha, 0.15, 1.0, DEFAULT_CONFIG.dimNodeAlpha) * 100) / 100;
  const indicator = src.indicator === "flow" || src.indicator === "none" ? src.indicator : "arrow";
  const hoverPeek = src.hoverPeek == null ? DEFAULT_CONFIG.hoverPeek : !!src.hoverPeek;
  const badgeMode = src.badgeMode === "always" || src.badgeMode === "hidden" ? src.badgeMode : "on";

  const lineBoost = Math.round(clamp(src.lineBoost, 0, 3.0, DEFAULT_CONFIG.lineBoost) * 10) / 10;
  const showBorder = src.showBorder == null ? DEFAULT_CONFIG.showBorder : !!src.showBorder;
  const showSlotRings = src.showSlotRings == null ? DEFAULT_CONFIG.showSlotRings : !!src.showSlotRings;
  const showPeerHalo = src.showPeerHalo == null ? DEFAULT_CONFIG.showPeerHalo : !!src.showPeerHalo;
  const peerHaloStyle = src.peerHaloStyle === "solid" || src.peerHaloStyle === "dashed" ? src.peerHaloStyle : "glow";
  const peerHaloWidth = Math.round(clamp(src.peerHaloWidth, 1.5, 5.0, DEFAULT_CONFIG.peerHaloWidth) * 10) / 10;
  const glowIntensity = Math.round(clamp(src.glowIntensity, 0, 1.0, DEFAULT_CONFIG.glowIntensity) * 100) / 100;
  const slotRingSize = Math.round(clamp(src.slotRingSize, 5.0, 12.0, DEFAULT_CONFIG.slotRingSize) * 10) / 10;
  const unrelatedStyle = src.unrelatedStyle === "gray" ? "gray" : "dim";

  let customPalette = null;
  if (Array.isArray(src.customPalette) && src.customPalette.length >= 4) {
    const cleaned = src.customPalette.filter(isValidHexColor).slice(0, 16);
    if (cleaned.length >= 4) customPalette = cleaned;
  }
  const validPreset = src.palettePreset === "pastel" || src.palettePreset === "warm" || src.palettePreset === "cool"
    || (src.palettePreset === "custom" && customPalette != null);
  const palettePreset = validPreset ? src.palettePreset : "neon";

  const arrowSize = Math.round(clamp(src.arrowSize, 5.0, 14.0, DEFAULT_CONFIG.arrowSize) * 10) / 10;
  const flowSpeed = Math.round(clamp(src.flowSpeed, 0.3, 2.5, DEFAULT_CONFIG.flowSpeed) * 10) / 10;

  return {
    direction, colorMode, depth, dimLinkAlpha, dimNodeAlpha, indicator, hoverPeek, badgeMode,
    lineBoost, showBorder, showSlotRings, showPeerHalo,
    peerHaloStyle, peerHaloWidth, glowIntensity, slotRingSize,
    unrelatedStyle, palettePreset, customPalette, arrowSize, flowSpeed,
  };
}

function getActivePalette(config) {
  const cfg = config || DEFAULT_CONFIG;
  if (cfg.palettePreset === "custom" && Array.isArray(cfg.customPalette) && cfg.customPalette.length >= 4) {
    return cfg.customPalette;
  }
  return PALETTE_PRESETS[cfg.palettePreset] || PALETTE_PRESETS.neon;
}

const state = {
  enabled: false,
  config: { ...DEFAULT_CONFIG },
  hoverClientPos: null,    // { x, y } live client cursor over canvas for hoverPeek
  hoverNodeId: null,       // cached hovered node id to avoid redundant redraws
  hoverBlocked: false,     // true while cursor is outside graph or over a modal/UI
  toolbarWrap: null,
  toolbarBtn: null,
  toolbarCaret: null,
  statusBadge: null,
  popoverEl: null,
  popoverVisible: false,
  popoverAnchor: null,
  popoverTab: "rules", // "rules" | "effects"
  _tipEl: null,
  _panelOpacity: 0.85,
  _panelObserver: null,
  _panelCallbacks: [],
  _toastEl: null,
  _toastTimer: 0,
  _flowRafId: 0,
  _flowLastTs: 0,
  _flowPhase: 0,
  _lastFrameHadFocus: false,
  _configVersion: 0,
  _focusCache: null,
  _focusBuilds: 0,
};

function invalidateFocusCache() {
  state._focusCache = null;
}

let _frame = null;

// ── System native Comfy.LinkRenderMode switcher ──────────────────────────────

function getSystemLinkModes() {
  const LG = window.LiteGraph;
  const modes = {
    spline: LG?.SPLINE_LINK ?? 2,
    straight: LG?.STRAIGHT_LINK ?? 0, // LiteGraph 0 = 90° orthogonal right-angle
    linear: LG?.LINEAR_LINK ?? 1,     // LiteGraph 1 = direct diagonal line
    hidden: LG?.HIDDEN_LINK ?? 4,     // ComfyUI HIDDEN_LINK (introspected below)
  };
  const s = app.ui?.settings;
  const def = s?.settingsLookup?.["Comfy.LinkRenderMode"]
    || (Array.isArray(s?.settings) ? s.settings.find((x) => x?.id === "Comfy.LinkRenderMode") : null);
  const rawOpts = typeof def?.options === "function" ? def.options() : def?.options;
  if (Array.isArray(rawOpts)) {
    for (const opt of rawOpts) {
      if (!opt || typeof opt !== "object") continue;
      const label = String(opt.text || opt.label || "").toLowerCase();
      if (label.includes("spline")) modes.spline = opt.value;
      else if (label.includes("straight")) modes.straight = opt.value;
      else if (label.includes("linear")) modes.linear = opt.value;
      else if (label.includes("hidden")) modes.hidden = opt.value;
    }
  }
  return modes;
}

function getSystemLinkRenderMode() {
  const s = app.ui?.settings;
  if (s) {
    const v = s.getSettingValue("Comfy.LinkRenderMode");
    if (v != null && v !== "") {
      const n = Number(v);
      return Number.isFinite(n) ? n : v;
    }
  }
  if (app.canvas && app.canvas.links_render_mode != null) {
    return app.canvas.links_render_mode;
  }
  return getSystemLinkModes().spline;
}

function setSystemLinkRenderMode(modeValue) {
  const s = app.ui?.settings;
  if (s) {
    try { s.setSettingValue("Comfy.LinkRenderMode", modeValue); } catch {}
  }
  if (app.canvas) {
    app.canvas.links_render_mode = modeValue;
  }
  if (state.popoverVisible) renderPopoverBody();
  requestCanvasRedraw();
}

// ── Main panel opacity sync (.hk-panel -> popover & status badge) ────────────

function readMainPanelOpacity() {
  const panel = document.querySelector(".hk-panel");
  if (panel) {
    const v = parseFloat(panel.style.getPropertyValue("--hk-panel-opacity"));
    if (Number.isFinite(v)) return Math.max(0.2, Math.min(1, v));
  }
  try {
    const saved = parseFloat(localStorage.getItem("hk-panel-opacity"));
    if (Number.isFinite(saved)) return Math.max(0.2, Math.min(1, saved));
  } catch {}
  return 0.85;
}

function applyPanelOpacity() {
  const op = readMainPanelOpacity();
  state._panelOpacity = op;
  const badgeOp = Math.max(0.76, op);
  if (state.popoverEl) state.popoverEl.style.setProperty("--hk-lf-opacity", String(op));
  if (state.statusBadge) state.statusBadge.style.setProperty("--hk-lf-badge-opacity", String(badgeOp));
  if (window.HkColorPicker?.syncOpacity) window.HkColorPicker.syncOpacity(op);
}

function watchMainPanelOpacity() {
  applyPanelOpacity();
  if (state._panelObserver || typeof MutationObserver !== "function") return;
  const panel = document.querySelector(".hk-panel");
  if (!panel) return;
  const obs = new MutationObserver(() => {
    applyPanelOpacity();
    if (state.popoverVisible && state.popoverAnchor?.closest?.(".hk-panel")) {
      const hidden = panel.style.display === "none" || panel.classList.contains("hk-hidden")
        || (typeof getComputedStyle === "function" && getComputedStyle(panel).display === "none");
      if (hidden) closePopover();
    }
  });
  obs.observe(panel, { attributes: true, attributeFilter: ["style", "class"] });
  state._panelObserver = obs;
}

// ── Graph, ID & geometry helpers (pure, defensive across LiteGraph versions) ─

function arrLike(v, n) {
  return v != null && typeof v.length === "number" && v.length >= n;
}

function normalizeId(id) {
  if (id == null) return null;
  if (typeof id === "number") return id;
  if (typeof id === "string" && id.trim() !== "") {
    const n = Number(id);
    if (Number.isFinite(n) && String(n) === id.trim()) return n;
  }
  return id;
}

function compareIds(a, b) {
  const na = Number(a), nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return String(a).localeCompare(String(b));
}

function getLinkById(graph, linkId) {
  if (!graph || linkId == null) return null;
  const links = graph.links || graph._links;
  if (!links) return null;
  const nid = normalizeId(linkId);
  if (typeof links.get === "function") {
    return links.get(nid) ?? links.get(linkId) ?? links.get(String(nid)) ?? null;
  }
  return links[nid] ?? links[linkId] ?? links[String(nid)] ?? null;
}

function getNodeById(graph, nodeId) {
  if (!graph || nodeId == null) return null;
  const nid = normalizeId(nodeId);
  if (typeof graph.getNodeById === "function") {
    const n = graph.getNodeById(nid) ?? graph.getNodeById(nodeId);
    if (n) return n;
  }
  const nodes = graph._nodes || graph.nodes;
  if (!Array.isArray(nodes)) return null;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n && (n.id === nid || n.id === nodeId)) return n;
  }
  return null;
}

function isRerouteNode(node) {
  if (!node) return false;
  const t = node.type || node.comfyClass || node.constructor?.type || node.constructor?.comfyClass;
  return t === "Reroute" || t === "Reroute (rgthree)";
}

function isNativeReroute(item) {
  return !!(item && typeof item === "object" && item.linkIds && typeof item.linkIds[Symbol.iterator] === "function");
}

function isGroupLike(item) {
  if (!item || typeof item !== "object") return false;
  if (item.constructor?.name === "LGraphGroup") return true;
  if (typeof item.recomputeInsideNodes === "function") return true;
  const hasGeo = arrLike(item._pos, 2) || arrLike(item.pos, 2) || arrLike(item._bounding, 4);
  return hasGeo && !Array.isArray(item.inputs) && !Array.isArray(item.outputs) && item.linkIds == null;
}

function isNodeLike(item) {
  if (!item || typeof item !== "object") return false;
  if (isGroupLike(item) || isNativeReroute(item)) return false;
  return item.id != null && (Array.isArray(item.inputs) || Array.isArray(item.outputs));
}

function groupRect(g) {
  let x, y, w, h;
  if (arrLike(g?._pos, 2)) { x = g._pos[0]; y = g._pos[1]; }
  else if (arrLike(g?.pos, 2)) { x = g.pos[0]; y = g.pos[1]; }
  else if (arrLike(g?._bounding, 4)) { x = g._bounding[0]; y = g._bounding[1]; }
  else return null;
  if (arrLike(g?._size, 2)) { w = g._size[0]; h = g._size[1]; }
  else if (arrLike(g?.size, 2)) { w = g.size[0]; h = g.size[1]; }
  else if (arrLike(g?._bounding, 4)) { w = g._bounding[2]; h = g._bounding[3]; }
  else return null;
  return { x, y, w, h };
}

function nodeRect(n) {
  if (!n || !arrLike(n.pos, 2)) return null;
  const th = n.flags?.no_title ? 0 : (window.LiteGraph?.NODE_TITLE_HEIGHT || 30);
  if (n.flags?.collapsed) {
    const cw = n._collapsed_width || window.LiteGraph?.NODE_COLLAPSED_WIDTH || 80;
    const cth = window.LiteGraph?.NODE_TITLE_HEIGHT || 30;
    return { x: n.pos[0], y: n.pos[1] - cth, w: cw, h: cth };
  }
  if (!arrLike(n.size, 2)) return null;
  return { x: n.pos[0], y: n.pos[1] - th, w: n.size[0], h: n.size[1] + th };
}

function collectGroupNodes(group, graph, outNodes) {
  if (!group) return;
  let found = false;
  const cached = group._nodes || group.nodes;
  if (cached && typeof cached[Symbol.iterator] === "function") {
    for (const n of cached) {
      if (isNodeLike(n)) { outNodes.add(n); found = true; }
    }
  }
  if (!found && group.children && typeof group.children[Symbol.iterator] === "function") {
    for (const child of group.children) {
      if (isNodeLike(child)) { outNodes.add(child); found = true; }
    }
  }
  if (found) return;

  const rect = groupRect(group);
  const allNodes = graph?._nodes || graph?.nodes;
  if (!rect || !Array.isArray(allNodes)) return;
  for (let i = 0; i < allNodes.length; i++) {
    const n = allNodes[i];
    if (!n || !arrLike(n.pos, 2) || !arrLike(n.size, 2)) continue;
    const cx = n.pos[0] + n.size[0] * 0.5;
    const cy = n.pos[1] + n.size[1] * 0.5;
    if (cx >= rect.x && cx <= rect.x + rect.w && cy >= rect.y && cy <= rect.y + rect.h) {
      outNodes.add(n);
    }
  }
}

function iterCollection(col) {
  if (!col) return null;
  if (typeof col.values === "function") return col.values();
  if (Array.isArray(col)) return col;
  if (typeof col === "object") return Object.values(col);
  return null;
}

function collectSelection(canvas, graph) {
  const nodes = new Set();
  const extraLinkIds = new Set();
  if (!canvas) return { nodes, extraLinkIds };

  const ingest = (col) => {
    const iter = iterCollection(col);
    if (!iter) return;
    for (const item of iter) {
      if (!item) continue;
      if (isNativeReroute(item)) {
        for (const id of item.linkIds) {
          const nid = normalizeId(id);
          if (nid != null) extraLinkIds.add(nid);
        }
      } else if (isGroupLike(item)) {
        collectGroupNodes(item, graph, nodes);
      } else if (isNodeLike(item)) {
        nodes.add(item);
      }
    }
  };

  if (canvas.selectedItems && typeof canvas.selectedItems.size === "number" && canvas.selectedItems.size > 0) {
    ingest(canvas.selectedItems);
    return { nodes, extraLinkIds };
  }

  ingest(canvas.selected_nodes);
  if (nodes.size > 0 || extraLinkIds.size > 0) {
    return { nodes, extraLinkIds };
  }

  const sgIter = iterCollection(canvas.selected_groups);
  if (sgIter) {
    for (const grp of sgIter) {
      if (grp && isGroupLike(grp) && (!("selected" in grp) || grp.selected)) {
        collectGroupNodes(grp, graph, nodes);
      }
    }
  }
  if (nodes.size === 0 && canvas.selected_group) {
    const grp = canvas.selected_group;
    if (!("selected" in grp) || grp.selected) {
      collectGroupNodes(grp, graph, nodes);
    }
  }

  return { nodes, extraLinkIds };
}

function hitTestNodeAtGraphPos(graph, gx, gy) {
  const nodes = graph?._nodes || graph?.nodes;
  if (!Array.isArray(nodes)) return null;
  // Reverse order so visually topmost node wins
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    const r = nodeRect(n);
    if (!r) continue;
    if (gx >= r.x && gx <= r.x + r.w && gy >= r.y && gy <= r.y + r.h) {
      return n;
    }
  }
  return null;
}

function getCursorGraphPos(canvas) {
  if (!canvas) return null;
  const pos = state.hoverClientPos;
  const el = canvas.canvas;
  if (pos && el && typeof el.getBoundingClientRect === "function") {
    const rect = el.getBoundingClientRect();
    const scale = canvas.ds?.scale || 1;
    const offset = canvas.ds?.offset || [0, 0];
    return [
      (pos.x - rect.left) / scale - offset[0],
      (pos.y - rect.top) / scale - offset[1],
    ];
  }
  if (arrLike(canvas.graph_mouse, 2)) {
    return [canvas.graph_mouse[0], canvas.graph_mouse[1]];
  }
  return null;
}

function collectHoverPeek(canvas, graph) {
  const nodes = new Set();
  const extraLinkIds = new Set();
  if (!canvas || !graph || state.hoverBlocked) return { nodes, extraLinkIds };

  const gpos = getCursorGraphPos(canvas);
  if (gpos) {
    const hit = hitTestNodeAtGraphPos(graph, gpos[0], gpos[1]);
    if (hit) {
      nodes.add(hit);
      return { nodes, extraLinkIds };
    }
  }

  if (isNodeLike(canvas.node_over)) {
    nodes.add(canvas.node_over);
    return { nodes, extraLinkIds };
  }

  if (gpos && typeof graph.getNodeOnPos === "function") {
    const n = graph.getNodeOnPos(gpos[0], gpos[1]);
    if (isNodeLike(n)) {
      nodes.add(n);
      return { nodes, extraLinkIds };
    }
  }
  return { nodes, extraLinkIds };
}

function getNodeInputLinkIds(node) {
  const out = [];
  if (!Array.isArray(node?.inputs)) return out;
  for (let i = 0; i < node.inputs.length; i++) {
    const id = normalizeId(node.inputs[i]?.link);
    if (id != null) out.push(id);
  }
  return out;
}

function getNodeOutputLinkIds(node) {
  const out = [];
  if (!Array.isArray(node?.outputs)) return out;
  for (let i = 0; i < node.outputs.length; i++) {
    const links = node.outputs[i]?.links;
    if (!Array.isArray(links)) continue;
    for (let j = 0; j < links.length; j++) {
      const id = normalizeId(links[j]);
      if (id != null) out.push(id);
    }
  }
  return out;
}

// ── Color helpers ────────────────────────────────────────────────────────────

function isDarkBorderStyle(style) {
  if (typeof style !== "string") return false;
  const s = style.trim().toLowerCase();
  if (s === "#000" || s === "#000000" || s === "black") return true;
  if (s.startsWith("#")) {
    let r = 0, g = 0, b = 0;
    if (s.length === 4) {
      r = parseInt(s[1] + s[1], 16);
      g = parseInt(s[2] + s[2], 16);
      b = parseInt(s[3] + s[3], 16);
    } else if (s.length === 7 || s.length === 9) {
      r = parseInt(s.slice(1, 3), 16);
      g = parseInt(s.slice(3, 5), 16);
      b = parseInt(s.slice(5, 7), 16);
    } else {
      return false;
    }
    return Math.max(r, g, b) < 55;
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return Math.max(Number(m[1]), Number(m[2]), Number(m[3])) < 55;
  return false;
}

function isNearWhiteColor(style) {
  if (typeof style !== "string") return false;
  const s = style.trim().toLowerCase();
  if (s === "#fff" || s === "#ffffff" || s === "white") return true;
  if (s.startsWith("#") && (s.length === 7 || s.length === 9)) {
    const r = parseInt(s.slice(1, 3), 16);
    const g = parseInt(s.slice(3, 5), 16);
    const b = parseInt(s.slice(5, 7), 16);
    return r >= 242 && g >= 242 && b >= 242;
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return Number(m[1]) >= 242 && Number(m[2]) >= 242 && Number(m[3]) >= 242;
  return false;
}

function resolveTypeColor(link, canvas) {
  if (!link) return BRAND;
  if (typeof link.color === "string" && link.color && !isNearWhiteColor(link.color)) {
    return link.color;
  }
  const t = link.type;
  if (t != null) {
    const c1 = canvas?.default_connection_color_byType?.[t];
    if (c1 && !isNearWhiteColor(c1)) return c1;
    const c2 = window.LGraphCanvas?.link_type_colors?.[t];
    if (c2 && !isNearWhiteColor(c2)) return c2;
    const c3 = FALLBACK_TYPE_COLORS[String(t).toUpperCase()];
    if (c3) return c3;
  }
  const def = canvas?.default_link_color;
  if (typeof def === "string" && def && !isNearWhiteColor(def)) return def;
  return BRAND;
}

// ── Core focus graph traversal & deterministic coloring ──────────────────────

function buildFocusData(graph, selectedNodes, extraLinkIds, config, canvas) {
  const cfg = config || DEFAULT_CONFIG;
  const maxDepth = cfg.depth === 0 ? Infinity : cfg.depth;
  const wantIn = cfg.direction === "both" || cfg.direction === "in";
  const wantOut = cfg.direction === "both" || cfg.direction === "out";
  const palette = getActivePalette(cfg);

  const selectedNodeIds = new Set();
  const focusNodeIds = new Set();
  const focusedIds = new Set();
  let visits = 0;

  const bestUpDepth = new Map();
  const bestDownDepth = new Map();
  const upQueue = [];
  const downQueue = [];

  const enqueueUp = (node, depth) => {
    if (!node || depth > maxDepth || visits > MAX_TRAVERSAL_VISITS) return;
    const nid = normalizeId(node.id);
    const prev = bestUpDepth.get(nid);
    if (prev != null && prev <= depth) return;
    bestUpDepth.set(nid, depth);
    focusNodeIds.add(nid);
    upQueue.push({ node, depth });
  };

  const enqueueDown = (node, depth) => {
    if (!node || depth > maxDepth || visits > MAX_TRAVERSAL_VISITS) return;
    const nid = normalizeId(node.id);
    const prev = bestDownDepth.get(nid);
    if (prev != null && prev <= depth) return;
    bestDownDepth.set(nid, depth);
    focusNodeIds.add(nid);
    downQueue.push({ node, depth });
  };

  if (selectedNodes) {
    for (const node of selectedNodes) {
      if (!node) continue;
      const nid = normalizeId(node.id);
      selectedNodeIds.add(nid);
      focusNodeIds.add(nid);
      if (wantIn) enqueueUp(node, 0);
      if (wantOut) enqueueDown(node, 0);
    }
  }

  if (extraLinkIds) {
    for (const rawId of extraLinkIds) {
      const lid = normalizeId(rawId);
      if (lid == null) continue;
      focusedIds.add(lid);
      const l = getLinkById(graph, lid);
      if (!l) continue;
      const oNode = getNodeById(graph, l.origin_id);
      const tNode = getNodeById(graph, l.target_id);
      if (oNode) {
        focusNodeIds.add(normalizeId(oNode.id));
        if (wantIn) enqueueUp(oNode, isRerouteNode(oNode) ? 0 : 1);
      }
      if (tNode) {
        focusNodeIds.add(normalizeId(tNode.id));
        if (wantOut) enqueueDown(tNode, isRerouteNode(tNode) ? 0 : 1);
      }
    }
  }

  while (upQueue.length > 0 && visits <= MAX_TRAVERSAL_VISITS) {
    const { node, depth } = upQueue.shift();
    if (depth >= maxDepth) continue;
    const inLinks = getNodeInputLinkIds(node);
    for (let i = 0; i < inLinks.length; i++) {
      const lid = inLinks[i];
      visits++;
      focusedIds.add(lid);
      const link = getLinkById(graph, lid);
      if (!link) continue;
      const origin = getNodeById(graph, link.origin_id);
      if (!origin) continue;
      focusNodeIds.add(normalizeId(origin.id));
      enqueueUp(origin, isRerouteNode(origin) ? depth : depth + 1);
    }
  }

  while (downQueue.length > 0 && visits <= MAX_TRAVERSAL_VISITS) {
    const { node, depth } = downQueue.shift();
    if (depth >= maxDepth) continue;
    const outLinks = getNodeOutputLinkIds(node);
    for (let i = 0; i < outLinks.length; i++) {
      const lid = outLinks[i];
      visits++;
      focusedIds.add(lid);
      const link = getLinkById(graph, lid);
      if (!link) continue;
      const target = getNodeById(graph, link.target_id);
      if (!target) continue;
      focusNodeIds.add(normalizeId(target.id));
      enqueueDown(target, isRerouteNode(target) ? depth : depth + 1);
    }
  }

  const colorByLinkId = new Map();
  const peerNodeColors = new Map();

  if (focusedIds.size === 0) {
    return { colorByLinkId, selectedNodeIds, focusNodeIds, peerNodeColors };
  }

  if (cfg.colorMode === "type") {
    for (const lid of focusedIds) {
      const link = getLinkById(graph, lid);
      colorByLinkId.set(lid, resolveTypeColor(link, canvas));
    }
  } else {
    const parent = new Map();
    for (const id of focusedIds) parent.set(id, id);

    const find = (x) => {
      let r = x;
      while (parent.get(r) !== r) r = parent.get(r);
      let cur = x;
      while (cur !== r) {
        const next = parent.get(cur);
        parent.set(cur, r);
        cur = next;
      }
      return r;
    };
    const union = (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra === rb) return;
      if (compareIds(ra, rb) <= 0) parent.set(rb, ra);
      else parent.set(ra, rb);
    };

    const rerouteIO = new Map();
    const ensureIO = (nid) => {
      let entry = rerouteIO.get(nid);
      if (!entry) { entry = { in: [], out: [] }; rerouteIO.set(nid, entry); }
      return entry;
    };

    for (const lid of focusedIds) {
      const link = getLinkById(graph, lid);
      if (!link) continue;
      const tid = normalizeId(link.target_id);
      const oid = normalizeId(link.origin_id);
      if (isRerouteNode(getNodeById(graph, tid))) ensureIO(tid).in.push(lid);
      if (isRerouteNode(getNodeById(graph, oid))) ensureIO(oid).out.push(lid);
    }

    for (const io of rerouteIO.values()) {
      if (io.in.length === 1 && io.out.length === 1) {
        union(io.in[0], io.out[0]);
      }
    }

    const roots = new Set();
    for (const id of focusedIds) roots.add(find(id));
    const sortedRoots = Array.from(roots).sort(compareIds);
    const rootColor = new Map();
    for (let i = 0; i < sortedRoots.length; i++) {
      rootColor.set(sortedRoots[i], palette[i % palette.length]);
    }
    for (const id of focusedIds) {
      colorByLinkId.set(id, rootColor.get(find(id)));
    }
  }

  const sortedFocusedIds = Array.from(focusedIds).sort(compareIds);
  for (let i = 0; i < sortedFocusedIds.length; i++) {
    const lid = sortedFocusedIds[i];
    const link = getLinkById(graph, lid);
    if (!link) continue;
    const col = colorByLinkId.get(lid);
    const oid = normalizeId(link.origin_id);
    const tid = normalizeId(link.target_id);
    if (oid != null && !selectedNodeIds.has(oid) && !peerNodeColors.has(oid)) {
      const n = getNodeById(graph, oid);
      if (n && !isRerouteNode(n)) peerNodeColors.set(oid, col);
    }
    if (tid != null && !selectedNodeIds.has(tid) && !peerNodeColors.has(tid)) {
      const n = getNodeById(graph, tid);
      if (n && !isRerouteNode(n)) peerNodeColors.set(tid, col);
    }
  }

  return { colorByLinkId, selectedNodeIds, focusNodeIds, peerNodeColors };
}

function resolveFocusColor(colorByLinkId, link) {
  if (!colorByLinkId || link == null) return null;
  if (isNativeReroute(link)) {
    let bestId = null;
    for (const rawId of link.linkIds) {
      const lid = normalizeId(rawId);
      if (lid == null || !colorByLinkId.has(lid)) continue;
      if (bestId == null || compareIds(lid, bestId) < 0) bestId = lid;
    }
    return bestId != null ? colorByLinkId.get(bestId) : null;
  }
  if (typeof link === "object") {
    if (link.linkId != null) {
      const lid = normalizeId(link.linkId);
      if (colorByLinkId.has(lid)) return colorByLinkId.get(lid);
    }
    if (link.link != null && link.link !== link) {
      return resolveFocusColor(colorByLinkId, link.link);
    }
    if (link.id != null) {
      const lid = normalizeId(link.id);
      return colorByLinkId.get(lid) ?? null;
    }
    return null;
  }
  const lid = normalizeId(link);
  return colorByLinkId.get(lid) ?? null;
}

function suppressNativeHighlight(canvas, link) {
  const hl = canvas?.highlighted_links;
  if (!hl || link == null || typeof link !== "object" || isNativeReroute(link)) return null;
  const rawId = link.id;
  const nid = normalizeId(rawId);
  if (nid == null) return null;

  if (hl instanceof Set) {
    const key = hl.has(nid) ? nid : hl.has(rawId) ? rawId : hl.has(String(nid)) ? String(nid) : null;
    if (key == null) return null;
    hl.delete(key);
    return () => hl.add(key);
  }
  if (hl instanceof Map) {
    const key = hl.has(nid) ? nid : hl.has(rawId) ? rawId : hl.has(String(nid)) ? String(nid) : null;
    if (key == null) return null;
    const prev = hl.get(key);
    hl.delete(key);
    return () => hl.set(key, prev);
  }
  const key = Object.prototype.hasOwnProperty.call(hl, nid) && hl[nid]
    ? nid
    : Object.prototype.hasOwnProperty.call(hl, String(nid)) && hl[String(nid)]
      ? String(nid)
      : null;
  if (key == null) return null;
  const prev = hl[key];
  delete hl[key];
  return () => { hl[key] = prev; };
}

// ── Directional chevron & luminous post-node overlay (peer halos + slot rings)

function dirVector(dir, fallbackX, fallbackY) {
  const LG = window.LiteGraph;
  if (LG) {
    if (dir === LG.LEFT) return [-1, 0];
    if (dir === LG.RIGHT) return [1, 0];
    if (dir === LG.UP) return [0, -1];
    if (dir === LG.DOWN) return [0, 1];
  }
  return [fallbackX, fallbackY];
}

// Compute 1..5 evenly distributed arrow placements along Spline / Straight / Linear links.
function computeLinkArrows(a, b, renderMode, startDir, endDir) {
  if (!arrLike(a, 2) || !arrLike(b, 2)) return [];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const straightLen = Math.hypot(dx, dy);
  if (straightLen < 48) return [];

  const LG = window.LiteGraph;
  const STRAIGHT = LG?.STRAIGHT_LINK ?? 0; // orthogonal 90° H-V-H
  const LINEAR = LG?.LINEAR_LINK ?? 1;     // direct diagonal line

  if (renderMode === LINEAR) {
    const count = straightLen >= 260 ? Math.min(5, Math.max(2, Math.floor(straightLen / 190))) : 1;
    const angle = Math.atan2(dy, dx);
    const out = [];
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      out.push({ x: a[0] + dx * t, y: a[1] + dy * t, angle });
    }
    return out;
  }

  if (renderMode === STRAIGHT) {
    // Purely horizontal orthogonal wire (no vertical jog): treat as single straight segment
    if (Math.abs(dy) < 2) {
      const count = straightLen >= 260 ? Math.min(5, Math.max(2, Math.floor(straightLen / 190))) : 1;
      const angle = dx >= 0 ? 0 : Math.PI;
      const out = [];
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        out.push({ x: a[0] + dx * t, y: a[1], angle });
      }
      return out;
    }
    const midX = (a[0] + b[0]) * 0.5;
    const l1 = Math.abs(midX - a[0]);
    const l2 = Math.abs(b[1] - a[1]);
    const l3 = Math.abs(b[0] - midX);
    const total = l1 + l2 + l3;
    if (total < 48) return [];
    const count = total >= 260 ? Math.min(5, Math.max(2, Math.floor(total / 190))) : 1;
    const s1 = midX >= a[0] ? 1 : -1;
    const s2 = b[1] >= a[1] ? 1 : -1;
    const s3 = b[0] >= midX ? 1 : -1;
    const a1 = s1 >= 0 ? 0 : Math.PI;
    const a2 = s2 >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const a3 = s3 >= 0 ? 0 : Math.PI;
    const cornerMargin = 14;
    const out = [];
    for (let i = 1; i <= count; i++) {
      const d = (total * i) / (count + 1);
      if (d <= l1) {
        if (l1 >= cornerMargin * 2 && d > cornerMargin && d < l1 - cornerMargin) {
          out.push({ x: a[0] + s1 * d, y: a[1], angle: a1 });
        }
      } else if (d <= l1 + l2) {
        const d2 = d - l1;
        if (l2 >= cornerMargin * 2 && d2 > cornerMargin && d2 < l2 - cornerMargin) {
          out.push({ x: midX, y: a[1] + s2 * d2, angle: a2 });
        }
      } else {
        const d3 = d - l1 - l2;
        if (l3 >= cornerMargin * 2 && d3 > cornerMargin && d3 < l3 - cornerMargin) {
          out.push({ x: midX + s3 * d3, y: b[1], angle: a3 });
        }
      }
    }
    if (out.length === 0) {
      if (l2 >= l1 && l2 >= l3 && l2 > 20) {
        out.push({ x: midX, y: (a[1] + b[1]) * 0.5, angle: a2 });
      } else if (l1 >= l3 && l1 > 20) {
        out.push({ x: (a[0] + midX) * 0.5, y: a[1], angle: a1 });
      } else if (l3 > 20) {
        out.push({ x: (midX + b[0]) * 0.5, y: b[1], angle: a3 });
      }
    }
    return out;
  }

  // Default Spline (cubic Bezier)
  const dist = Math.max(20, straightLen * 0.25);
  const [sx, sy] = dirVector(startDir, 1, 0);
  const [ex, ey] = dirVector(endDir, -1, 0);
  const cp1x = a[0] + sx * dist;
  const cp1y = a[1] + sy * dist;
  const cp2x = b[0] + ex * dist;
  const cp2y = b[1] + ey * dist;

  const count = straightLen >= 260 ? Math.min(5, Math.max(2, Math.floor(straightLen / 190))) : 1;
  const out = [];
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const u = 1 - t;
    const x = u * u * u * a[0] + 3 * u * u * t * cp1x + 3 * u * t * t * cp2x + t * t * t * b[0];
    const y = u * u * u * a[1] + 3 * u * u * t * cp1y + 3 * u * t * t * cp2y + t * t * t * b[1];
    const tx = 3 * u * u * (cp1x - a[0]) + 6 * u * t * (cp2x - cp1x) + 3 * t * t * (b[0] - cp2x);
    const ty = 3 * u * u * (cp1y - a[1]) + 6 * u * t * (cp2y - cp1y) + 3 * t * t * (b[1] - cp2y);
    out.push({ x, y, angle: Math.atan2(ty, tx) });
  }
  return out;
}

function computeLinkMidpoint(a, b, renderMode, startDir, endDir) {
  const list = computeLinkArrows(a, b, renderMode, startDir, endDir);
  if (list.length === 0) return null;
  return list[Math.floor(list.length / 2)];
}

function drawDirectionChevron(ctx, mid, color, size, withBorder, lineBoost) {
  if (!mid || !ctx) return;
  const s = Math.max(size || 8.2, (3 + (lineBoost || 0)) * 1.45);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(mid.angle);

  ctx.beginPath();
  ctx.moveTo(s * 1.18, 0);
  ctx.lineTo(-s * 0.72, -s * 0.84);
  ctx.lineTo(-s * 0.24, 0);
  ctx.lineTo(-s * 0.72, s * 0.84);
  ctx.closePath();

  if (withBorder) {
    ctx.lineWidth = Math.max(2.6, s * 0.42);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(6, 8, 14, 0.95)";
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(s * 0.68, 0);
  ctx.lineTo(-s * 0.34, -s * 0.38);
  ctx.lineTo(-s * 0.12, 0);
  ctx.lineTo(-s * 0.34, s * 0.38);
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  ctx.fill();

  ctx.restore();
}

function collectFallbackSlotEndpoints(graph, colorByLinkId) {
  const endpoints = [];
  if (!graph || !colorByLinkId) return endpoints;
  const buf = [0, 0];
  for (const [lid, col] of colorByLinkId.entries()) {
    const link = getLinkById(graph, lid);
    if (!link) continue;
    const oNode = getNodeById(graph, link.origin_id);
    if (oNode && typeof oNode.getConnectionPos === "function") {
      const p = oNode.getConnectionPos(false, link.origin_slot ?? 0, buf);
      if (arrLike(p, 2)) endpoints.push({ x: p[0], y: p[1], color: col });
    }
    const tNode = getNodeById(graph, link.target_id);
    if (tNode && typeof tNode.getConnectionPos === "function") {
      const p = tNode.getConnectionPos(true, link.target_slot ?? 0, buf);
      if (arrLike(p, 2)) endpoints.push({ x: p[0], y: p[1], color: col });
    }
  }
  return endpoints;
}

function drawPostNodeOverlay(canvas, frame) {
  const ctx = canvas?.ctx;
  if (!ctx || !frame) return;
  const cfg = frame.config;
  if (!cfg.showPeerHalo && !cfg.showSlotRings) return;

  const scale = canvas.ds?.scale || 1;
  const offset = canvas.ds?.offset || [0, 0];
  const toX = (gx) => (gx + offset[0]) * scale;
  const toY = (gy) => (gy + offset[1]) * scale;
  const glow = cfg.glowIntensity;

  ctx.save();

  // 1) Peer node luminous accent frame (layered translucent strokes — fast 60fps neon bloom)
  if (cfg.showPeerHalo && frame.peerNodeColors.size > 0 && frame.graph) {
    const rScreen = Math.max(4, Math.min(12, 8 * scale));
    const baseW = Math.max(1.5, cfg.peerHaloWidth);
    const style = cfg.peerHaloStyle;
    const pad = Math.max(1.5, baseW * 0.55);

    const traceBox = (x, y, w, h, rad) => {
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, rad);
      else ctx.rect(x, y, w, h);
    };

    for (const [nid, col] of frame.peerNodeColors.entries()) {
      const node = getNodeById(frame.graph, nid);
      const nr = nodeRect(node);
      if (!nr) continue;
      const x = toX(nr.x) - pad;
      const y = toY(nr.y) - pad;
      const w = nr.w * scale + pad * 2;
      const h = nr.h * scale + pad * 2;

      if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);

      // Layered neon outer bloom (strongest in "glow" mode; subtle aura in solid/dashed when glow > 0)
      if (glow > 0.01) {
        const mult = style === "glow" ? 1.0 : 0.45;
        ctx.strokeStyle = col;

        // Outer wide bloom
        traceBox(x, y, w, h, rScreen);
        ctx.globalAlpha = 0.16 * glow * mult;
        ctx.lineWidth = baseW + 12 * glow * mult;
        ctx.stroke();

        // Mid bloom
        traceBox(x, y, w, h, rScreen);
        ctx.globalAlpha = 0.30 * glow * mult;
        ctx.lineWidth = baseW + 6.5 * glow * mult;
        ctx.stroke();

        // Inner bright halo
        traceBox(x, y, w, h, rScreen);
        ctx.globalAlpha = 0.52 * glow * mult;
        ctx.lineWidth = baseW + 2.6 * glow * mult;
        ctx.stroke();
      }

      // Dark contrast separator when border enabled
      if (cfg.showBorder) {
        traceBox(x, y, w, h, rScreen);
        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = "rgba(8, 10, 16, 0.85)";
        ctx.lineWidth = baseW + 1.8;
        ctx.stroke();
      }

      // Core crisp colored border
      if (style === "dashed" && typeof ctx.setLineDash === "function") {
        ctx.setLineDash([8, 5]);
      }
      traceBox(x, y, w, h, rScreen);
      ctx.globalAlpha = 0.98;
      ctx.strokeStyle = col;
      ctx.lineWidth = baseW;
      ctx.stroke();
      if (style === "dashed" && typeof ctx.setLineDash === "function") {
        ctx.setLineDash([]);
      }
    }
  }

  // 2) Hollow luminous endpoint slot rings surrounding the native socket dot
  if (cfg.showSlotRings) {
    const linksHidden = canvas.links_render_mode === getSystemLinkModes().hidden;
    const endpoints = frame.drawnEndpoints.length > 0
      ? frame.drawnEndpoints
      : (linksHidden ? [] : collectFallbackSlotEndpoints(frame.graph, frame.colorByLinkId));

    if (endpoints.length > 0) {
      // Deduplicate closely overlapping points (e.g. fan-out from the same output slot)
      const drawnKeys = new Set();
      const ringR = Math.max(5.0, Math.min(14.0, cfg.slotRingSize * Math.max(0.7, scale)));
      const coreW = Math.max(1.8, Math.min(3.2, 2.2 * Math.max(0.8, scale)));

      for (let i = 0; i < endpoints.length; i++) {
        const ep = endpoints[i];
        const sx = toX(ep.x);
        const sy = toY(ep.y);
        const key = `${Math.round(sx * 0.5)},${Math.round(sy * 0.5)}`;
        if (drawnKeys.has(key)) continue;
        drawnKeys.add(key);

        // Luminous outer halo layers (hollow center so native socket dot stays visible!)
        if (glow > 0.01) {
          ctx.strokeStyle = ep.color;

          ctx.beginPath();
          ctx.arc(sx, sy, ringR + 2.2 * glow, 0, Math.PI * 2);
          ctx.globalAlpha = 0.22 * glow;
          ctx.lineWidth = coreW + 5.0 * glow;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx, sy, ringR + 0.8 * glow, 0, Math.PI * 2);
          ctx.globalAlpha = 0.45 * glow;
          ctx.lineWidth = coreW + 2.2 * glow;
          ctx.stroke();
        }

        // Crisp dark outline behind the ring for contrast on light/bright nodes
        if (cfg.showBorder) {
          ctx.beginPath();
          ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = "rgba(8, 10, 16, 0.9)";
          ctx.lineWidth = coreW + 1.8;
          ctx.stroke();
        }

        // Crisp bright outer ring
        ctx.beginPath();
        ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
        ctx.globalAlpha = 1.0;
        ctx.strokeStyle = ep.color;
        ctx.lineWidth = coreW;
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

// ── Optional animated flow loop (runs ONLY when flow active + selection exists)

function stopFlowLoop() {
  if (state._flowRafId) {
    cancelAnimationFrame(state._flowRafId);
    state._flowRafId = 0;
  }
}

function ensureFlowLoop() {
  const active = state.enabled && state.config.indicator === "flow" && state._lastFrameHadFocus;
  if (!active || document.visibilityState === "hidden") {
    stopFlowLoop();
    return;
  }
  if (state._flowRafId) return;
  const tick = (ts) => {
    state._flowRafId = 0;
    const stillActive = state.enabled && state.config.indicator === "flow" && state._lastFrameHadFocus;
    if (!stillActive || document.visibilityState === "hidden") return;
    if (ts - state._flowLastTs >= 33) {
      const dt = state._flowLastTs ? Math.min(80, ts - state._flowLastTs) : 33;
      state._flowLastTs = ts;
      state._flowPhase = (state._flowPhase + dt * 0.045 * state.config.flowSpeed) % 22;
      requestCanvasRedraw();
    }
    state._flowRafId = requestAnimationFrame(tick);
  };
  state._flowRafId = requestAnimationFrame(tick);
}

// ── Frame snapshot preparation ───────────────────────────────────────────────

function computeFocusCacheKey(graph, selNodes, extraLinkIds, configVersion) {
  const nodeIds = [];
  for (const n of selNodes) {
    const id = normalizeId(n?.id);
    if (id != null) nodeIds.push(id);
  }
  nodeIds.sort(compareIds);

  const extraIds = [];
  for (const id of extraLinkIds) {
    const nid = normalizeId(id);
    if (nid != null) extraIds.push(nid);
  }
  extraIds.sort(compareIds);

  const links = graph?.links;
  let linkCount = 0;
  let topoHash = 2166136261;
  const mix = (n) => {
    topoHash ^= n & 0xffffffff;
    topoHash = Math.imul(topoHash, 16777619) >>> 0;
  };
  if (links) {
    const iter = links instanceof Map ? links.values() : Object.values(links);
    for (const l of iter) {
      if (!l) continue;
      linkCount++;
      mix(Number(l.id) || 0);
      mix(Number(l.origin_id) || 0);
      mix(Number(l.target_id) || 0);
      mix((Number(l.origin_slot) || 0) * 31 + (Number(l.target_slot) || 0));
      if (typeof l.type === "string" && l.type.length) {
        mix(l.type.charCodeAt(0) * 131 + l.type.length);
      }
    }
  }
  const nCount = Array.isArray(graph?._nodes) ? graph._nodes.length : 0;
  const rCount = graph?.reroutes instanceof Map ? graph.reroutes.size : (graph?.reroutes ? Object.keys(graph.reroutes).length : 0);
  const gVer = Number.isFinite(graph?._version) ? graph._version : -1;
  return `${configVersion}|${gVer}|${nCount}|${linkCount}|${rCount}|${topoHash}|N:${nodeIds.join(",")}|L:${extraIds.join(",")}`;
}

function prepareFrame(canvas) {
  if (!state.enabled || !canvas || !canvas.graph) {
    state._lastFrameHadFocus = false;
    state._focusCache = null;
    return null;
  }
  const graph = canvas.graph;
  let sel = collectSelection(canvas, graph);
  if (sel.nodes.size === 0 && sel.extraLinkIds.size === 0 && state.config.hoverPeek) {
    sel = collectHoverPeek(canvas, graph);
  }
  if (sel.nodes.size === 0 && sel.extraLinkIds.size === 0) {
    state._lastFrameHadFocus = false;
    state._focusCache = null;
    return null;
  }
  const cfg = state.config;
  const cacheKey = computeFocusCacheKey(graph, sel.nodes, sel.extraLinkIds, state._configVersion);
  let data;
  if (state._focusCache && state._focusCache.graph === graph && state._focusCache.key === cacheKey) {
    data = state._focusCache.data;
  } else {
    data = buildFocusData(graph, sel.nodes, sel.extraLinkIds, cfg, canvas);
    state._focusBuilds++;
    state._focusCache = { graph, key: cacheKey, data };
  }
  state._lastFrameHadFocus = data.colorByLinkId.size > 0;
  if (cfg.indicator === "flow" && state._lastFrameHadFocus) {
    ensureFlowLoop();
  } else {
    stopFlowLoop();
  }
  return {
    canvas,
    graph,
    config: cfg,
    colorByLinkId: data.colorByLinkId,
    selectedNodeIds: data.selectedNodeIds,
    focusNodeIds: data.focusNodeIds,
    peerNodeColors: data.peerNodeColors,
    drawnEndpoints: [],
  };
}

// ── Canvas & context menu hooks ──────────────────────────────────────────────

function resolveCanvasProto() {
  return app.canvas?.constructor?.prototype || window.LGraphCanvas?.prototype || null;
}

function buildContextMenuSubmenu() {
  const zh = linkFocusLang() === "zh";
  const cfg = state.config;
  const mark = (cond) => (cond ? "✓ " : "　 ");
  const lm = getSystemLinkModes();
  const curLm = getSystemLinkRenderMode();
  return {
    content: zh
      ? `🎨 连线彩色聚焦（${state.enabled ? "开" : "关"}）`
      : `🎨 Link Color Focus (${state.enabled ? "ON" : "OFF"})`,
    has_submenu: true,
    submenu: {
      options: [
        {
          content: zh
            ? (state.enabled ? "关闭连线彩色聚焦 (Alt+L)" : "开启连线彩色聚焦 (Alt+L)")
            : (state.enabled ? "Turn Off Link Focus (Alt+L)" : "Turn On Link Focus (Alt+L)"),
          callback: () => toggleEnabled(false),
        },
        null,
        {
          content: mark(curLm === lm.spline) + (zh ? "连线样式：曲线 (Spline)" : "Link Style: Spline"),
          callback: () => setSystemLinkRenderMode(lm.spline),
        },
        {
          content: mark(curLm === lm.straight) + (zh ? "连线样式：直角 (Straight)" : "Link Style: Straight"),
          callback: () => setSystemLinkRenderMode(lm.straight),
        },
        {
          content: mark(curLm === lm.linear) + (zh ? "连线样式：直线 (Linear)" : "Link Style: Linear"),
          callback: () => setSystemLinkRenderMode(lm.linear),
        },
        {
          content: mark(curLm === lm.hidden) + (zh ? "连线样式：隐藏 (Hidden)" : "Link Style: Hidden"),
          callback: () => setSystemLinkRenderMode(lm.hidden),
        },
        null,
        {
          content: mark(cfg.direction === "both") + (zh ? "方向：双向（输入 + 输出）" : "Direction: Both"),
          callback: () => updateConfig({ direction: "both" }),
        },
        {
          content: mark(cfg.direction === "in") + (zh ? "方向：仅上游输入" : "Direction: Upstream Only"),
          callback: () => updateConfig({ direction: "in" }),
        },
        {
          content: mark(cfg.direction === "out") + (zh ? "方向：仅下游输出" : "Direction: Downstream Only"),
          callback: () => updateConfig({ direction: "out" }),
        },
        null,
        {
          content: mark(cfg.colorMode === "distinct") + (zh ? "配色：每线独立彩色" : "Colors: Distinct Per Link"),
          callback: () => updateConfig({ colorMode: "distinct" }),
        },
        {
          content: mark(cfg.colorMode === "type") + (zh ? "配色：数据类型原色" : "Colors: Native Data Type"),
          callback: () => updateConfig({ colorMode: "type" }),
        },
        null,
        {
          content: mark(cfg.depth === 1) + (zh ? "深度：1 跳直接相连" : "Depth: 1 Hop"),
          callback: () => updateConfig({ depth: 1 }),
        },
        {
          content: mark(cfg.depth === 2) + (zh ? "深度：2 跳邻居" : "Depth: 2 Hops"),
          callback: () => updateConfig({ depth: 2 }),
        },
        {
          content: mark(cfg.depth === 0) + (zh ? "深度：全链路追踪" : "Depth: Full Lineage"),
          callback: () => updateConfig({ depth: 0 }),
        },
        null,
        {
          content: mark(cfg.hoverPeek) + (zh ? "悬停即透视（未选中时滑过节点高亮）" : "Hover Peek (highlight on hover when unselected)"),
          callback: () => updateConfig({ hoverPeek: !cfg.hoverPeek }),
        },
        null,
        {
          content: mark(cfg.badgeMode === "always") + (zh ? "右下角按钮：始终常驻" : "Corner Pill: Always"),
          callback: () => updateConfig({ badgeMode: "always" }),
        },
        {
          content: mark(cfg.badgeMode === "on") + (zh ? "右下角按钮：仅开启时显示" : "Corner Pill: Only When ON"),
          callback: () => updateConfig({ badgeMode: "on" }),
        },
        {
          content: mark(cfg.badgeMode === "hidden") + (zh ? "右下角按钮：隐藏" : "Corner Pill: Hidden"),
          callback: () => updateConfig({ badgeMode: "hidden" }),
        },
      ],
    },
  };
}

function installLinkHooks() {
  const proto = resolveCanvasProto();
  if (!proto) {
    if (installLinkHooks._tries == null) installLinkHooks._tries = 0;
    if (++installLinkHooks._tries > 20) return;
    setTimeout(installLinkHooks, 250);
    return;
  }
  if (proto._hkLinkFocusHooked) return;
  if (typeof proto.drawConnections !== "function" || typeof proto.renderLink !== "function") {
    console.warn("[Node Alignment.LinkFocus] LGraphCanvas drawConnections/renderLink not found — link focus inactive");
    return;
  }

  if (typeof proto.drawFrontCanvas === "function") {
    const origDrawFront = proto.drawFrontCanvas;
    proto.drawFrontCanvas = function () {
      if (!state.enabled) {
        return origDrawFront.apply(this, arguments);
      }
      const prev = _frame;
      const frame = prepareFrame(this);
      _frame = frame;
      try {
        const ret = origDrawFront.apply(this, arguments);
        if (frame) drawPostNodeOverlay(this, frame);
        return ret;
      } finally {
        _frame = prev;
      }
    };
  }

  const origDrawConnections = proto.drawConnections;
  proto.drawConnections = function (ctx) {
    if (!state.enabled) {
      return origDrawConnections.apply(this, arguments);
    }
    if (_frame && _frame.canvas === this) {
      return origDrawConnections.apply(this, arguments);
    }
    const prev = _frame;
    _frame = prepareFrame(this);
    try {
      return origDrawConnections.apply(this, arguments);
    } finally {
      _frame = prev;
    }
  };

  const origRenderLink = proto.renderLink;
  proto.renderLink = function (ctx, a, b, link, skip_border, flow, color, start_dir, end_dir, num_sublines) {
    const frame = _frame;
    if (!frame || frame.canvas !== this || !ctx || link == null) {
      return origRenderLink.apply(this, arguments);
    }

    const cfg = frame.config;
    const focusColor = resolveFocusColor(frame.colorByLinkId, link);

    if (focusColor) {
      const restoreHl = suppressNativeHighlight(this, link);

      const ownStroke = Object.prototype.hasOwnProperty.call(ctx, "stroke");
      const prevStroke = ctx.stroke;
      const origStroke = ctx.stroke;
      const ownFill = Object.prototype.hasOwnProperty.call(ctx, "fill");
      const prevFill = ctx.fill;
      const origFill = ctx.fill;

      let drewBorder = false;
      const wantFlow = cfg.indicator === "flow";
      const wantBorder = cfg.showBorder;
      const boost = cfg.lineBoost;

      ctx.stroke = function (...strokeArgs) {
        const curStyle = ctx.strokeStyle;
        const curW = Number(ctx.lineWidth) || 3;

        if (isDarkBorderStyle(curStyle)) {
          if (!wantBorder) return;
          drewBorder = true;
          const savedStyle = ctx.strokeStyle;
          const savedW = ctx.lineWidth;
          ctx.strokeStyle = "rgba(8, 10, 16, 0.85)";
          ctx.lineWidth = curW + boost + 0.2;
          try {
            return origStroke.apply(ctx, strokeArgs);
          } finally {
            ctx.strokeStyle = savedStyle;
            ctx.lineWidth = savedW;
          }
        }

        const savedStyle = ctx.strokeStyle;
        const savedW = ctx.lineWidth;
        const savedCap = ctx.lineCap;
        try {
          if (wantBorder && !drewBorder) {
            drewBorder = true;
            ctx.strokeStyle = "rgba(8, 10, 16, 0.82)";
            ctx.lineWidth = curW + boost + 2.0;
            origStroke.apply(ctx, strokeArgs);
          }
          ctx.strokeStyle = focusColor;
          ctx.lineWidth = curW + boost;
          const res = origStroke.apply(ctx, strokeArgs);

          if (wantFlow && typeof ctx.setLineDash === "function") {
            const savedDash = typeof ctx.getLineDash === "function" ? ctx.getLineDash() : [];
            const savedOffset = ctx.lineDashOffset;
            try {
              ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
              ctx.lineWidth = Math.max(1.2, (curW + boost) * 0.45);
              ctx.lineCap = "round";
              ctx.setLineDash([7, 15]);
              ctx.lineDashOffset = -state._flowPhase;
              origStroke.apply(ctx, strokeArgs);
            } finally {
              ctx.setLineDash(savedDash);
              ctx.lineDashOffset = savedOffset;
            }
          }
          return res;
        } finally {
          ctx.strokeStyle = savedStyle;
          ctx.lineWidth = savedW;
          ctx.lineCap = savedCap;
        }
      };

      ctx.fill = function (...fillArgs) {
        const curStyle = ctx.fillStyle;
        if (isDarkBorderStyle(curStyle)) {
          return origFill.apply(ctx, fillArgs);
        }
        const savedStyle = ctx.fillStyle;
        ctx.fillStyle = focusColor;
        try {
          return origFill.apply(ctx, fillArgs);
        } finally {
          ctx.fillStyle = savedStyle;
        }
      };

      let ret;
      try {
        const args = Array.prototype.slice.call(arguments);
        while (args.length < 7) args.push(undefined);
        args[6] = focusColor;
        ret = origRenderLink.apply(this, args);
      } finally {
        if (ownStroke) ctx.stroke = prevStroke;
        else delete ctx.stroke;
        if (ownFill) ctx.fill = prevFill;
        else delete ctx.fill;
        if (restoreHl) restoreHl();
      }

      // Draw bold directional arrows on clean unwrapped ctx (both "arrow" & "flow" modes)
      if (cfg.indicator === "arrow" || cfg.indicator === "flow") {
        const arrows = computeLinkArrows(a, b, this.links_render_mode, start_dir, end_dir);
        for (let i = 0; i < arrows.length; i++) {
          drawDirectionChevron(ctx, arrows[i], focusColor, cfg.arrowSize, cfg.showBorder, cfg.lineBoost);
        }
      }

      if (cfg.showSlotRings) {
        if (arrLike(a, 2)) frame.drawnEndpoints.push({ x: a[0], y: a[1], color: focusColor });
        if (arrLike(b, 2)) frame.drawnEndpoints.push({ x: b[0], y: b[1], color: focusColor });
      }

      return ret;
    }

    // Unrelated link
    if (cfg.dimLinkAlpha <= 0.001) return;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * cfg.dimLinkAlpha;

    if (cfg.unrelatedStyle === "gray") {
      const neutralColor = "#E2E8F0";
      const ownStroke = Object.prototype.hasOwnProperty.call(ctx, "stroke");
      const prevStroke = ctx.stroke;
      const origStroke = ctx.stroke;
      const ownFill = Object.prototype.hasOwnProperty.call(ctx, "fill");
      const prevFill = ctx.fill;
      const origFill = ctx.fill;

      ctx.stroke = function (...strokeArgs) {
        if (isDarkBorderStyle(ctx.strokeStyle)) return origStroke.apply(ctx, strokeArgs);
        const saved = ctx.strokeStyle;
        ctx.strokeStyle = neutralColor;
        try { return origStroke.apply(ctx, strokeArgs); }
        finally { ctx.strokeStyle = saved; }
      };
      ctx.fill = function (...fillArgs) {
        if (isDarkBorderStyle(ctx.fillStyle)) return origFill.apply(ctx, fillArgs);
        const saved = ctx.fillStyle;
        ctx.fillStyle = neutralColor;
        try { return origFill.apply(ctx, fillArgs); }
        finally { ctx.fillStyle = saved; }
      };

      try {
        const args = Array.prototype.slice.call(arguments);
        while (args.length < 7) args.push(undefined);
        args[6] = neutralColor;
        return origRenderLink.apply(this, args);
      } finally {
        if (ownStroke) ctx.stroke = prevStroke;
        else delete ctx.stroke;
        if (ownFill) ctx.fill = prevFill;
        else delete ctx.fill;
        ctx.globalAlpha = prevAlpha;
      }
    }

    try {
      return origRenderLink.apply(this, arguments);
    } finally {
      ctx.globalAlpha = prevAlpha;
    }
  };

  if (typeof proto.drawNode === "function") {
    const origDrawNode = proto.drawNode;
    proto.drawNode = function (node, ctx) {
      const frame = _frame;
      if (!frame || frame.canvas !== this || !ctx || !node || frame.config.dimNodeAlpha >= 0.99) {
        return origDrawNode.apply(this, arguments);
      }
      const nid = normalizeId(node.id);
      if (frame.focusNodeIds.has(nid)) {
        return origDrawNode.apply(this, arguments);
      }
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * frame.config.dimNodeAlpha;
      try {
        return origDrawNode.apply(this, arguments);
      } finally {
        ctx.globalAlpha = prevAlpha;
      }
    };
  }

  if (typeof proto.getCanvasMenuOptions === "function") {
    const origCanvasMenu = proto.getCanvasMenuOptions;
    proto.getCanvasMenuOptions = function () {
      const opts = origCanvasMenu.apply(this, arguments);
      if (Array.isArray(opts)) opts.push(null, buildContextMenuSubmenu());
      return opts;
    };
  }
  if (typeof proto.getNodeMenuOptions === "function") {
    const origNodeMenu = proto.getNodeMenuOptions;
    proto.getNodeMenuOptions = function () {
      const opts = origNodeMenu.apply(this, arguments);
      if (Array.isArray(opts)) opts.push(null, buildContextMenuSubmenu());
      return opts;
    };
  }

  proto._hkLinkFocusHooked = true;
}

// ── State persistence, redraw & toast ────────────────────────────────────────

function requestCanvasRedraw() {
  const c = app.canvas;
  if (!c) return;
  c.dirty_canvas = true;
  c.dirty_bgcanvas = true;
  if (typeof c.setDirty === "function") c.setDirty(true, true);
}

function saveConfig() {
  const serialized = JSON.stringify(state.config);
  const s = app.ui?.settings;
  if (s) {
    try { s.setSettingValue(SETTING_CONFIG, serialized); } catch {}
  }
  try { localStorage.setItem(STORAGE_CONFIG, serialized); } catch {}
}

function updateConfig(patch) {
  state.config = sanitizeConfig({ ...state.config, ...patch });
  state._configVersion++;
  invalidateFocusCache();
  saveConfig();
  if (state.config.indicator !== "flow") stopFlowLoop();
  updateStatusBadge();
  if (state.popoverVisible) renderPopoverBody();
  requestCanvasRedraw();
}

function showToggleToast(enabled) {
  const zh = linkFocusLang() === "zh";
  const msg = zh
    ? (enabled ? "连线彩色聚焦：已开启（右键按钮可自定义）" : "连线彩色聚焦：已关闭")
    : (enabled ? "Link Color Focus: ON (right-click icon to customize)" : "Link Color Focus: OFF");
  if (window.HkMenuBridge && typeof window.HkMenuBridge.toast === "function") {
    window.HkMenuBridge.toast(msg, enabled ? "success" : "info");
    return;
  }
  if (state._toastEl) {
    clearTimeout(state._toastTimer);
    state._toastEl.remove();
    state._toastEl = null;
  }
  const el = document.createElement("div");
  el.textContent = msg;
  el.translate = false;
  el.setAttribute?.("translate", "no");
  el.style.cssText = `
    position: fixed;
    top: 58px;
    right: 14px;
    background: rgba(20, 23, 31, ${Math.min(0.95, state._panelOpacity + 0.08)});
    border: 1px solid ${enabled ? "rgba(139, 195, 243, 0.45)" : "rgba(139, 195, 243, 0.22)"};
    backdrop-filter: blur(18px) saturate(1.25);
    color: #F0F7FF;
    padding: 8px 14px;
    border-radius: 10px;
    z-index: 100030;
    font-size: 12.5px;
    pointer-events: none;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45), 0 0 16px rgba(139, 195, 243, 0.12);
    opacity: 0;
    transform: translateX(14px);
    transition: opacity 0.2s ease, transform 0.2s ease;
  `;
  document.body.appendChild(el);
  state._toastEl = el;
  requestAnimationFrame(() => {
    el.style.opacity = "1";
    el.style.transform = "translateX(0)";
  });
  state._toastTimer = setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateX(14px)";
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
      if (state._toastEl === el) state._toastEl = null;
    }, 220);
  }, 1600);
}

// ── UI: CSS, Split Header Control, 2-Tab Side Popover & Status Badge ─────────

function injectUIStyles() {
  if (document.getElementById("hk-link-focus-css")) return;
  const style = document.createElement("style");
  style.id = "hk-link-focus-css";
  style.textContent = `
    .hk-header-actions .hk-lf-wrap {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      background: rgba(139, 195, 243, 0.1);
      border: 1px solid rgba(139, 195, 243, 0.25);
      height: 24px;
      padding: 0 2px 0 0;
      transition: all 0.2s ease;
    }
    .hk-header-actions .hk-lf-wrap.hk-link-focus-on {
      background: rgba(139, 195, 243, 0.22);
      border-color: rgba(139, 195, 243, 0.55);
      box-shadow: 0 0 10px rgba(139, 195, 243, 0.34);
    }
    .hk-header-actions .hk-link-focus-btn {
      background: transparent;
      border: none;
      color: var(--hk-accent, ${BRAND});
      cursor: pointer;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .hk-header-actions .hk-link-focus-btn:not(.hk-link-focus-on) { opacity: 0.62; }
    .hk-header-actions .hk-link-focus-btn:hover { opacity: 1; transform: scale(1.08); }
    .hk-header-actions .hk-link-focus-btn:active { transform: scale(0.92); }
    .hk-header-actions .hk-link-focus-btn .hk-link-focus-icon { width: 14px; height: 14px; display: block; }
    .hk-header-actions .hk-link-focus-btn .hk-link-focus-icon svg { width: 14px; height: 14px; display: block; }
    .hk-header-actions .hk-lf-caret {
      background: transparent;
      border: none;
      border-left: 1px solid rgba(139, 195, 243, 0.2);
      color: #9BA6B2;
      cursor: pointer;
      padding: 0 3px 0 2px;
      height: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 9px;
      line-height: 1;
      transition: color 0.15s ease;
    }
    .hk-header-actions .hk-lf-caret:hover,
    .hk-header-actions .hk-lf-caret.open { color: #FFFFFF; }

    .hk-lf-popover {
      --hk-lf-opacity: 0.85;
      position: fixed;
      z-index: 100010;
      width: 282px;
      padding: 10px 12px;
      border-radius: var(--hk-radius-xl, 14px);
      background: rgba(20, 22, 28, var(--hk-lf-opacity));
      border: 1px solid var(--hk-panel-border, rgba(139, 195, 243, 0.25));
      box-shadow:
        0 20px 50px rgba(0, 0, 0, 0.52),
        0 0 22px rgba(139, 195, 243, 0.08),
        0 0 0 1px rgba(255, 255, 255, 0.03) inset,
        0 1px 0 rgba(255, 255, 255, 0.07) inset;
      backdrop-filter: blur(20px) saturate(1.2);
      -webkit-backdrop-filter: blur(20px) saturate(1.2);
      color: var(--hk-text-strong, #F0F7FF);
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      font-size: 12px;
      user-select: none;
      box-sizing: border-box;
      overflow: hidden;
      transition: background 0.15s ease;
      display: none;
    }
    .hk-lf-popover.hk-lf-open {
      display: block;
      animation: hk-lf-enter 0.2s cubic-bezier(0.22, 0.61, 0.36, 1) both;
    }
    @keyframes hk-lf-enter {
      0% { opacity: 0; transform: translateY(5px) scale(0.97); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    .hk-lf-popover::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 1px;
      background: linear-gradient(90deg, transparent 0%, rgba(139, 195, 243, 0.3) 20%, rgba(139, 195, 243, 0.62) 50%, rgba(139, 195, 243, 0.3) 80%, transparent 100%);
      pointer-events: none;
      z-index: 1;
    }
    .hk-lf-popover::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: var(--hk-radius-xl, 14px);
      padding: 1px;
      background: linear-gradient(135deg, rgba(255, 255, 255, 0.1) 0%, transparent 30%, transparent 70%, rgba(139, 195, 243, 0.1) 100%);
      -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
      -webkit-mask-composite: xor;
      mask-composite: exclude;
      pointer-events: none;
    }
    .hk-lf-pop-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 7px;
    }
    .hk-lf-pop-title {
      font-weight: 600;
      font-size: 13px;
      letter-spacing: 0.02em;
      color: #F0F7FF;
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .hk-lf-dots { display: inline-flex; gap: 2.5px; }
    .hk-lf-dots i { width: 6px; height: 6px; border-radius: 50%; display: block; box-shadow: 0 0 5px rgba(255, 255, 255, 0.25); }
    .hk-lf-switch {
      position: relative;
      width: 36px;
      height: 20px;
      padding: 0;
      border-radius: 999px;
      border: 1px solid rgba(139, 195, 243, 0.28);
      background: rgba(18, 21, 28, 0.9);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.22, 0.61, 0.36, 1);
      flex-shrink: 0;
    }
    .hk-lf-switch::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: rgba(200, 214, 229, 0.78);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
      transition: transform 0.2s cubic-bezier(0.22, 0.61, 0.36, 1), background 0.2s ease, box-shadow 0.2s ease;
    }
    .hk-lf-switch:hover { border-color: rgba(139, 195, 243, 0.55); }
    .hk-lf-switch.on {
      background: linear-gradient(90deg, rgba(90, 159, 212, 0.42) 0%, rgba(139, 195, 243, 0.52) 100%);
      border-color: rgba(139, 195, 243, 0.72);
      box-shadow: 0 0 10px rgba(139, 195, 243, 0.3);
    }
    .hk-lf-switch.on::after {
      transform: translateX(16px);
      background: #FFFFFF;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4), 0 0 8px rgba(139, 195, 243, 0.75);
    }
    .hk-lf-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      background: linear-gradient(180deg, rgba(28, 31, 40, 0.84) 0%, rgba(18, 20, 26, 0.92) 100%);
      border: 1px solid rgba(139, 195, 243, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03), inset 0 -1px 0 rgba(0, 0, 0, 0.25);
      padding: 2.5px;
      border-radius: 8px;
      margin-bottom: 7px;
    }
    .hk-lf-tabs button {
      border: 1px solid transparent;
      background: transparent;
      color: #C2D0DF;
      font-size: 11.5px;
      font-weight: 500;
      padding: 4.5px 6px;
      border-radius: 5.5px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: all 0.15s ease;
    }
    .hk-lf-tabs button:hover { color: #FFFFFF; background: rgba(255, 255, 255, 0.06); }
    .hk-lf-tabs button.active {
      background: rgba(139, 195, 243, 0.26);
      border-color: rgba(139, 195, 243, 0.45);
      color: #FFFFFF;
      font-weight: 600;
    }
    .hk-lf-group {
      padding: 6px 7px 2px;
      border-radius: 9px;
      background: linear-gradient(145deg, rgba(32, 35, 45, 0.52) 0%, rgba(22, 25, 32, 0.66) 100%);
      border: 1px solid rgba(139, 195, 243, 0.12);
      margin-bottom: 6px;
    }
    .hk-lf-row { margin-bottom: 6px; }
    .hk-lf-col { min-width: 0; }
    .hk-lf-label {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 3.5px;
      color: rgba(240, 247, 255, 0.72);
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.03em;
    }
    .hk-lf-label > span:first-child {
      display: inline-flex;
      align-items: center;
      gap: 4.5px;
    }
    .hk-lf-label > span:first-child::before {
      content: '';
      width: 2px;
      height: 8.5px;
      border-radius: 2px;
      background: linear-gradient(180deg, #8BC3F3, #5A9FD4);
      flex-shrink: 0;
    }
    .hk-lf-slider-card .hk-lf-label {
      margin-bottom: 3px;
    }
    .hk-lf-slider-card .hk-lf-label > span:first-child::before {
      display: none;
    }
    .hk-lf-custom-tag {
      font-size: 9.5px;
      font-weight: 600;
      color: #8BC3F3;
      background: rgba(139, 195, 243, 0.14);
      border: 1px solid rgba(139, 195, 243, 0.32);
      border-radius: 999px;
      padding: 0.5px 6px;
    }
    .hk-lf-label span[data-val] {
      color: #8BC3F3;
      font-size: 10.5px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .hk-lf-seg {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: 3px;
      background: linear-gradient(180deg, rgba(26, 29, 38, 0.86) 0%, rgba(17, 19, 25, 0.94) 100%);
      border: 1px solid rgba(139, 195, 243, 0.15);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03), inset 0 -1px 0 rgba(0, 0, 0, 0.22);
      padding: 2.5px;
      border-radius: 7px;
    }
    .hk-lf-seg button {
      min-height: 25px;
      border: 1px solid transparent;
      background: transparent;
      color: #C4D2E0;
      font-size: 11px;
      font-weight: 500;
      padding: 3.5px 4px;
      border-radius: 5px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      white-space: nowrap;
      transition: all 0.15s cubic-bezier(0.22, 0.61, 0.36, 1);
    }
    .hk-lf-seg button:hover {
      color: #FFFFFF;
      background: rgba(139, 195, 243, 0.10);
    }
    .hk-lf-seg button.active {
      background: rgba(139, 195, 243, 0.28);
      border-color: rgba(139, 195, 243, 0.50);
      color: #FFFFFF;
      font-weight: 600;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2), 0 0 8px rgba(139, 195, 243, 0.14) inset;
    }
    .hk-lf-preset-dots {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }
    .hk-lf-preset-dots i {
      width: 6.5px;
      height: 6.5px;
      border-radius: 50%;
      display: block;
      box-shadow: 0 0 3px rgba(0, 0, 0, 0.45);
    }
    .hk-lf-preset-dots i + i {
      margin-left: -2px;
    }
    .hk-lf-checks {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
    }
    .hk-lf-chip {
      border: 1px solid rgba(139, 195, 243, 0.18);
      background: linear-gradient(180deg, rgba(28, 31, 40, 0.84) 0%, rgba(18, 20, 26, 0.92) 100%);
      color: #C4D2E0;
      border-radius: 6px;
      padding: 4.5px 3px;
      font-size: 11px;
      font-weight: 500;
      text-align: center;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .hk-lf-chip:hover { color: #FFFFFF; border-color: rgba(139, 195, 243, 0.38); }
    .hk-lf-chip.active {
      border-color: rgba(139, 195, 243, 0.60);
      background: rgba(139, 195, 243, 0.28);
      color: #FFFFFF;
      font-weight: 600;
    }
    .hk-lf-slider-card {
      background: linear-gradient(180deg, rgba(26, 29, 38, 0.82) 0%, rgba(17, 19, 25, 0.90) 100%);
      border: 1px solid rgba(139, 195, 243, 0.14);
      border-radius: 7px;
      padding: 4.5px 7px 5.5px;
      transition: border-color 0.15s ease;
    }
    .hk-lf-slider-card:hover {
      border-color: rgba(139, 195, 243, 0.30);
    }
    .hk-lf-range {
      width: 100%;
      -webkit-appearance: none;
      appearance: none;
      height: 4px;
      border-radius: 2px;
      background: linear-gradient(90deg, rgba(139, 195, 243, 0.16) 0%, var(--hk-accent, ${BRAND}) 100%);
      outline: none;
      cursor: pointer;
      display: block;
      margin: 4px 0 1px;
      transition: background 0.15s ease;
    }
    .hk-lf-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--hk-accent, ${BRAND});
      border: 2px solid rgba(255, 255, 255, 0.88);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 6px var(--hk-accent-glow, rgba(139, 195, 243, 0.45));
      cursor: pointer;
      transition: transform 0.15s ease;
    }
    .hk-lf-range::-webkit-slider-thumb:hover { transform: scale(1.2); }
    .hk-lf-range:active::-webkit-slider-thumb { transform: scale(1.35); transition: transform 0.1s ease; }
    .hk-lf-range::-moz-range-thumb {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--hk-accent, ${BRAND});
      border: 2px solid rgba(255, 255, 255, 0.88);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 6px var(--hk-accent-glow, rgba(139, 195, 243, 0.45));
      cursor: pointer;
      transition: transform 0.15s ease;
    }
    .hk-lf-range::-moz-range-thumb:hover,
    .hk-lf-range:active::-moz-range-thumb { transform: scale(1.2); }
    .hk-lf-grid2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    .hk-lf-split-2-3 {
      display: grid;
      grid-template-columns: 2fr 2.75fr;
      gap: 6px;
    }
    .hk-lf-split-2-4 {
      display: grid;
      grid-template-columns: 2fr 3.5fr;
      gap: 6px;
    }
    .hk-lf-swatches {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 4.5px;
      margin-top: 5px;
      padding: 5.5px;
      border-radius: 7.5px;
      background: linear-gradient(180deg, rgba(24, 27, 36, 0.82) 0%, rgba(16, 18, 24, 0.90) 100%);
      border: 1px solid rgba(139, 195, 243, 0.14);
    }
    .hk-lf-swatch {
      position: relative;
      height: 20px;
      width: 100%;
      padding: 0;
      border-radius: 5px;
      border: 1.5px solid transparent;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.32);
      cursor: pointer;
      transition: transform 0.15s cubic-bezier(0.22, 0.61, 0.36, 1), border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .hk-lf-swatch:hover {
      transform: translateY(-1px) scale(1.1);
      border-color: #FFFFFF;
      box-shadow: 0 3px 8px rgba(0, 0, 0, 0.38), 0 0 0 2px rgba(139, 195, 243, 0.45);
    }
    .hk-lf-swatch.editing {
      border-color: #FFFFFF;
      box-shadow: 0 0 0 2px rgba(139, 195, 243, 0.72), 0 0 10px rgba(139, 195, 243, 0.35);
      transform: scale(1.08);
    }
    .hk-lf-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 2px;
      padding: 2px 2px 0;
    }
    .hk-lf-kbd {
      display: inline-flex;
      align-items: center;
      padding: 2px 7px;
      border-radius: 5px;
      background: rgba(139, 195, 243, 0.08);
      border: 1px solid rgba(139, 195, 243, 0.18);
      color: rgba(240, 247, 255, 0.58);
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.03em;
    }
    .hk-lf-reset-btn {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      border: 1px solid rgba(139, 195, 243, 0.22);
      background: linear-gradient(180deg, rgba(139, 195, 243, 0.10) 0%, rgba(139, 195, 243, 0.05) 100%);
      color: #9DD2FF;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: all 0.2s ease;
    }
    .hk-lf-reset-btn svg { width: 13px; height: 13px; transition: transform 0.25s ease; color: inherit !important; }
    .hk-lf-reset-btn svg path { stroke: currentColor !important; fill: none !important; }
    .hk-lf-reset-btn:hover {
      background: linear-gradient(180deg, rgba(139, 195, 243, 0.24) 0%, rgba(139, 195, 243, 0.12) 100%);
      border-color: rgba(139, 195, 243, 0.5);
      color: #FFFFFF !important;
      box-shadow: 0 0 8px rgba(139, 195, 243, 0.28);
    }
    .hk-lf-reset-btn:hover svg { transform: rotate(-45deg); }
    .hk-lf-reset-btn:active { transform: scale(0.92); }
    .hk-lf-tip {
      position: fixed;
      z-index: 100035;
      background: linear-gradient(145deg, rgba(28, 32, 42, 0.96) 0%, rgba(18, 20, 26, 0.98) 100%);
      border: 1px solid rgba(139, 195, 243, 0.34);
      border-radius: 5px;
      padding: 4px 8px;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45), 0 0 10px rgba(139, 195, 243, 0.14);
      backdrop-filter: blur(12px) saturate(1.2);
      -webkit-backdrop-filter: blur(12px) saturate(1.2);
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      font-size: 10.5px;
      font-weight: 500;
      line-height: 1.3;
      color: #F0F7FF;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      transform: translateY(3px);
      visibility: hidden;
      transition: opacity 0.14s ease, transform 0.14s ease, visibility 0s linear 0.14s;
    }
    .hk-lf-tip.visible {
      opacity: 1;
      transform: translateY(0);
      visibility: visible;
      transition: opacity 0.14s ease, transform 0.14s ease, visibility 0s;
    }

    .hk-lf-badge {
      --hk-lf-badge-opacity: 0.85;
      position: fixed;
      right: 16px;
      bottom: 72px;
      z-index: 99998;
      display: none;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(20, 23, 31, var(--hk-lf-badge-opacity));
      border: 1px solid rgba(139, 195, 243, 0.45);
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45), 0 0 14px rgba(139, 195, 243, 0.18), 0 1px 0 rgba(255, 255, 255, 0.08) inset;
      backdrop-filter: blur(20px) saturate(1.2);
      -webkit-backdrop-filter: blur(20px) saturate(1.2);
      color: #F0F7FF;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
    }
    .hk-lf-badge.hk-lf-show { display: inline-flex; }
    .hk-lf-badge.hk-lf-off {
      border-color: rgba(139, 195, 243, 0.22);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42), 0 1px 0 rgba(255, 255, 255, 0.06) inset;
      color: rgba(240, 247, 255, 0.68);
      opacity: 0.88;
    }
    .hk-lf-badge.hk-lf-off .hk-lf-dots i { filter: grayscale(1); opacity: 0.5; }
    .hk-lf-badge:hover { transform: translateY(-1px); opacity: 1; border-color: rgba(139, 195, 243, 0.78); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5), 0 0 16px rgba(139, 195, 243, 0.32); }
  `;
  document.head.appendChild(style);
}

function computeSidePopoverPos(anchorRect, panelRect, popW, popH, viewW, viewH) {
  const gap = 10;
  const margin = 8;
  let left;
  let top;

  if (panelRect) {
    const canRight = panelRect.right + gap + popW <= viewW - margin;
    const canLeft = panelRect.left - gap - popW >= margin;
    if (canRight) {
      left = panelRect.right + gap;
    } else if (canLeft) {
      left = panelRect.left - gap - popW;
    } else {
      const spaceRight = viewW - panelRect.right;
      const spaceLeft = panelRect.left;
      left = spaceRight >= spaceLeft
        ? Math.min(viewW - popW - margin, panelRect.right + gap)
        : Math.max(margin, panelRect.left - gap - popW);
    }
    top = Math.max(margin, Math.min(panelRect.top, viewH - popH - margin));
  } else if (anchorRect) {
    left = Math.max(margin, Math.min(anchorRect.right - popW, viewW - popW - margin));
    top = anchorRect.top - popH - gap;
    if (top < margin) top = Math.min(viewH - popH - margin, anchorRect.bottom + gap);
  } else {
    left = margin;
    top = margin;
  }

  return { left: Math.round(left), top: Math.round(top) };
}

function positionPopoverNear(anchorEl) {
  const pop = state.popoverEl;
  if (!pop) return;
  const panelEl = anchorEl?.closest?.(".hk-panel") || null;
  const panelRect = panelEl ? panelEl.getBoundingClientRect() : null;
  const anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : null;
  const pw = pop.offsetWidth || 270;
  const ph = pop.offsetHeight || 360;
  const { left, top } = computeSidePopoverPos(anchorRect, panelRect, pw, ph, window.innerWidth, window.innerHeight);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

const RESET_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`;

function ensureLfTip() {
  if (state._tipEl?.isConnected) return state._tipEl;
  const el = document.createElement("div");
  el.className = "hk-lf-tip notranslate";
  el.translate = false;
  el.setAttribute?.("translate", "no");
  document.body.appendChild(el);
  state._tipEl = el;
  return el;
}

function showLfTip(anchor, text) {
  if (!anchor || !text || typeof anchor.getBoundingClientRect !== "function") return;
  const tip = ensureLfTip();
  tip.textContent = text;
  tip.style.visibility = "hidden";
  tip.classList.add("visible");
  const ar = anchor.getBoundingClientRect();
  const tw = tip.offsetWidth || 96;
  const th = tip.offsetHeight || 22;
  let left = ar.left + ar.width * 0.5 - tw * 0.5;
  let top = ar.top - th - 7;
  left = Math.max(6, Math.min(left, window.innerWidth - tw - 6));
  if (top < 6) top = ar.bottom + 7;
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
  tip.style.visibility = "";
}

function hideLfTip() {
  if (state._tipEl) state._tipEl.classList.remove("visible");
}

function renderPopoverBody() {
  const pop = state.popoverEl;
  if (!pop) return;
  hideLfTip();
  const zh = linkFocusLang() === "zh";
  const cfg = state.config;
  const tab = state.popoverTab;

  const segBtn = (val, cur, label, key) =>
    `<button type="button" data-k="${key}" data-v="${val}" class="${cur === val ? "active" : ""}">${label}</button>`;

  const presetBtn = (val, cur, c1, c2, label) =>
    `<button type="button" data-k="palettePreset" data-v="${val}" class="${cur === val ? "active" : ""}"><span class="hk-lf-preset-dots"><i style="background:${c1}"></i><i style="background:${c2}"></i></span><span>${label}</span></button>`;

  const chipBtn = (key, on, label) =>
    `<button type="button" data-bool="${key}" class="hk-lf-chip ${on ? "active" : ""}">${label}</button>`;

  const sliderCard = (label, valKey, valText, min, max, step, curVal, scale, unit = "", prefix = "") => `
    <div class="hk-lf-slider-card">
      <div class="hk-lf-label">
        <span>${label}</span>
        <span data-val="${valKey}">${valText}</span>
      </div>
      <input class="hk-lf-range" type="range" min="${min}" max="${max}" step="${step}" value="${curVal}" aria-label="${label}" data-range="${valKey}" data-scale="${scale}" data-prefix="${prefix}" data-unit="${unit}">
    </div>`;

  let tabBody = "";
  if (tab === "rules") {
    const lm = getSystemLinkModes();
    const curLm = getSystemLinkRenderMode();
    const lmBtn = (val, label) =>
      `<button type="button" data-linkmode="${val}" class="${curLm === val ? "active" : ""}">${label}</button>`;

    tabBody = `
      <div class="hk-lf-group">
        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "系统连线样式" : "System Link Style"}</span></div>
          <div class="hk-lf-seg">
            ${lmBtn(lm.spline, zh ? "曲线" : "Spline")}
            ${lmBtn(lm.straight, zh ? "直角" : "Straight")}
            ${lmBtn(lm.linear, zh ? "直线" : "Linear")}
            ${lmBtn(lm.hidden, zh ? "隐藏" : "Hidden")}
          </div>
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "方向过滤" : "Direction"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("both", cfg.direction, zh ? "双向" : "Both", "direction")}
            ${segBtn("in", cfg.direction, zh ? "仅输入" : "In", "direction")}
            ${segBtn("out", cfg.direction, zh ? "仅输出" : "Out", "direction")}
          </div>
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "配色模式" : "Color Mode"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("distinct", cfg.colorMode, zh ? "每线独立色" : "Per Link", "colorMode")}
            ${segBtn("type", cfg.colorMode, zh ? "数据类型色" : "By Type", "colorMode")}
          </div>
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "链路深度" : "Depth"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("1", String(cfg.depth), zh ? "1 跳" : "1 Hop", "depth")}
            ${segBtn("2", String(cfg.depth), zh ? "2 跳" : "2 Hops", "depth")}
            ${segBtn("0", String(cfg.depth), zh ? "全链路" : "Full", "depth")}
          </div>
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "方向指示" : "Flow Marker"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("arrow", cfg.indicator, zh ? "静态箭头" : "Arrow", "indicator")}
            ${segBtn("flow", cfg.indicator, zh ? "流动动画" : "Flow", "indicator")}
            ${segBtn("none", cfg.indicator, zh ? "无" : "Off", "indicator")}
          </div>
        </div>
      </div>

      <div class="hk-lf-group">
        <div class="hk-lf-row hk-lf-grid2">
          ${sliderCard(zh ? "无关连线" : "Dim Links", "dimLinkAlpha", `${Math.round(cfg.dimLinkAlpha * 100)}%`, 0, 45, 1, Math.round(cfg.dimLinkAlpha * 100), 0.01, "%")}
          ${sliderCard(zh ? "无关节点" : "Dim Nodes", "dimNodeAlpha", `${Math.round(cfg.dimNodeAlpha * 100)}%`, 15, 100, 1, Math.round(cfg.dimNodeAlpha * 100), 0.01, "%")}
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "触发方式" : "Trigger"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("click", cfg.hoverPeek ? "hover" : "click", zh ? "仅点击选中" : "Click Only", "triggerMode")}
            ${segBtn("hover", cfg.hoverPeek ? "hover" : "click", zh ? "点击 + 悬停透视" : "Click + Hover", "triggerMode")}
          </div>
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "右下角快捷按钮" : "Corner Button"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("always", cfg.badgeMode, zh ? "始终常驻" : "Always", "badgeMode")}
            ${segBtn("on", cfg.badgeMode, zh ? "仅开启显示" : "When ON", "badgeMode")}
            ${segBtn("hidden", cfg.badgeMode, zh ? "隐藏" : "Hide", "badgeMode")}
          </div>
        </div>
      </div>
    `;
  } else {
    const pal = getActivePalette(cfg);
    const swatches = pal.map((hex, idx) =>
      `<button type="button" class="hk-lf-swatch" data-swatch="${idx}" style="background:${hex}" data-tip="${zh ? `第 ${idx + 1} 色 ${hex}（点击取色）` : `Color #${idx + 1} ${hex} (click to edit)`}" aria-label="Color ${idx + 1}"></button>`
    ).join("");
    const customTag = cfg.palettePreset === "custom"
      ? `<span class="hk-lf-custom-tag">${zh ? "已自定义" : "Custom"}</span>`
      : "";

    tabBody = `
      <div class="hk-lf-group">
        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "视觉增强开关" : "Visual Extras"}</span></div>
          <div class="hk-lf-checks">
            ${chipBtn("showBorder", cfg.showBorder, zh ? "深色描边" : "Border")}
            ${chipBtn("showSlotRings", cfg.showSlotRings, zh ? "槽位光环" : "Slot Halo")}
            ${chipBtn("showPeerHalo", cfg.showPeerHalo, zh ? "对端外框" : "Peer Box")}
          </div>
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "对端外框风格" : "Peer Frame Style"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("glow", cfg.peerHaloStyle, zh ? "霓虹发光" : "Neon Glow", "peerHaloStyle")}
            ${segBtn("solid", cfg.peerHaloStyle, zh ? "醒目实线" : "Crisp Solid", "peerHaloStyle")}
            ${segBtn("dashed", cfg.peerHaloStyle, zh ? "虚线框" : "Dashed", "peerHaloStyle")}
          </div>
        </div>

        <div class="hk-lf-row hk-lf-grid2">
          ${sliderCard(zh ? "连线加粗" : "Line Boost", "lineBoost", `+${cfg.lineBoost.toFixed(1)}px`, 0, 3, 0.2, cfg.lineBoost, 1, "px", "+")}
          ${sliderCard(zh ? "外框粗细" : "Frame Width", "peerHaloWidth", `${cfg.peerHaloWidth.toFixed(1)}px`, 1.5, 5, 0.2, cfg.peerHaloWidth, 1, "px")}
        </div>

        <div class="hk-lf-row hk-lf-grid2">
          ${sliderCard(zh ? "光效强度" : "Glow Power", "glowIntensity", `${Math.round(cfg.glowIntensity * 100)}%`, 0, 100, 5, Math.round(cfg.glowIntensity * 100), 0.01, "%")}
          ${sliderCard(zh ? "光环大小" : "Slot Size", "slotRingSize", `${cfg.slotRingSize.toFixed(1)}px`, 5, 12, 0.5, cfg.slotRingSize, 1, "px")}
        </div>
      </div>

      <div class="hk-lf-group">
        <div class="hk-lf-row">
          <div class="hk-lf-label"><span>${zh ? "无关连线风格" : "Unrelated Style"}</span></div>
          <div class="hk-lf-seg">
            ${segBtn("dim", cfg.unrelatedStyle, zh ? "压暗原色" : "Dimmed Hue", "unrelatedStyle")}
            ${segBtn("gray", cfg.unrelatedStyle, zh ? "统一淡灰/白" : "Neutral Gray", "unrelatedStyle")}
          </div>
        </div>

        <div class="hk-lf-row">
          <div class="hk-lf-label">
            <span>${zh ? "彩线预设（点色块自定义）" : "Palette (click swatch)"}</span>
            ${customTag}
          </div>
          <div class="hk-lf-seg">
            ${presetBtn("neon", cfg.palettePreset, "#00E5FF", "#FF6B6B", zh ? "霓虹" : "Neon")}
            ${presetBtn("pastel", cfg.palettePreset, "#7DD3FC", "#F9A8D4", zh ? "柔和" : "Pastel")}
            ${presetBtn("warm", cfg.palettePreset, "#FF6B6B", "#FFD166", zh ? "暖色" : "Warm")}
            ${presetBtn("cool", cfg.palettePreset, "#00E5FF", "#845EF7", zh ? "冷色" : "Cool")}
          </div>
          <div class="hk-lf-swatches">${swatches}</div>
        </div>

        <div class="hk-lf-row hk-lf-grid2">
          ${sliderCard(zh ? "箭头大小" : "Arrow", "arrowSize", cfg.arrowSize.toFixed(1), 5, 14, 0.5, cfg.arrowSize, 1)}
          ${sliderCard(zh ? "流动速度" : "Speed", "flowSpeed", `${cfg.flowSpeed.toFixed(1)}x`, 0.3, 2.5, 0.1, cfg.flowSpeed, 1, "x")}
        </div>
      </div>
    `;
  }

  const kbdText = formatShortcut(getLinkFocusShortcut(), DEFAULT_SHORTCUT_TOGGLE);
  const kbdSuffix = kbdText ? ` (${kbdText.replace(/\s+/g, "")})` : "";
  const switchTip = zh
    ? (state.enabled ? `已开启 · 点击关闭${kbdSuffix}` : `已关闭 · 点击开启${kbdSuffix}`)
    : (state.enabled ? `ON · Click to turn off${kbdSuffix}` : `OFF · Click to turn on${kbdSuffix}`);

  pop.innerHTML = `
    <div class="hk-lf-pop-head">
      <span class="hk-lf-pop-title">
        <span class="hk-lf-dots"><i style="background:#00E5FF"></i><i style="background:#FFD166"></i><i style="background:#FF6B6B"></i></span>
        ${zh ? "连线彩色聚焦" : "Link Color Focus"}
      </span>
      <button type="button" class="hk-lf-switch ${state.enabled ? "on" : ""}" data-act="toggle" data-tip="${switchTip}" aria-label="${switchTip}"></button>
    </div>

    <div class="hk-lf-tabs">
      <button type="button" data-tab="rules" class="${tab === "rules" ? "active" : ""}">${zh ? "规则" : "Rules"}</button>
      <button type="button" data-tab="effects" class="${tab === "effects" ? "active" : ""}">${zh ? "效果自定义" : "Effects"}</button>
    </div>

    ${tabBody}

    <div class="hk-lf-foot">
      <span class="hk-lf-kbd">${kbdText || (zh ? "快捷键已禁用" : "Hotkey off")}</span>
      <button type="button" class="hk-lf-reset-btn" data-act="reset" data-tip="${zh ? "恢复默认设置" : "Reset defaults"}" aria-label="Reset">${RESET_ICON_SVG}</button>
    </div>
  `;
}

function ensurePopover() {
  if (state.popoverEl?.isConnected) return state.popoverEl;
  injectUIStyles();
  const pop = document.createElement("div");
  pop.className = "hk-lf-popover notranslate";
  pop.translate = false;
  pop.setAttribute?.("translate", "no");

  pop.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.swatch != null) {
      const idx = Number(btn.dataset.swatch);
      const curPal = getActivePalette(state.config);
      const origHex = curPal[idx] || "#00E5FF";
      if (!window.HkColorPicker) return;
      pop.querySelectorAll(".hk-lf-swatch.editing").forEach((el) => el.classList.remove("editing"));
      btn.classList.add("editing");
      let committedHex = origHex;
      let origConfigSnapshot = {
        palettePreset: state.config.palettePreset,
        customPalette: state.config.customPalette ? [...state.config.customPalette] : null,
      };
      window.HkColorPicker.open({
        anchorEl: btn,
        color: origHex,
        onChange: (hex) => {
          if (!isValidHexColor(hex)) return;
          const nextPal = [...getActivePalette(state.config)];
          nextPal[idx] = hex.toUpperCase();
          const sw = pop.querySelector(`[data-swatch="${idx}"]`);
          if (sw) sw.style.background = nextPal[idx];
          state.config = sanitizeConfig({ ...state.config, palettePreset: "custom", customPalette: nextPal });
          state._configVersion++;
          invalidateFocusCache();
          requestCanvasRedraw();
        },
        onCommit: (hex) => {
          if (!isValidHexColor(hex)) return;
          const nextPal = [...getActivePalette(state.config)];
          nextPal[idx] = hex.toUpperCase();
          state.config = sanitizeConfig({ ...state.config, palettePreset: "custom", customPalette: nextPal });
          state._configVersion++;
          invalidateFocusCache();
          saveConfig();
          committedHex = nextPal[idx];
          origConfigSnapshot = {
            palettePreset: state.config.palettePreset,
            customPalette: state.config.customPalette ? [...state.config.customPalette] : null,
          };
          const sw = pop.querySelector(`[data-swatch="${idx}"]`);
          if (sw) sw.style.background = nextPal[idx];
          pop.querySelectorAll('[data-k="palettePreset"]').forEach((b) => b.classList.remove("active"));
          if (!pop.querySelector(".hk-lf-custom-tag")) {
            const palRowLbl = sw?.closest?.(".hk-lf-row")?.querySelector?.(".hk-lf-label");
            if (palRowLbl) {
              const tag = document.createElement("span");
              tag.className = "hk-lf-custom-tag";
              tag.textContent = linkFocusLang() === "zh" ? "已自定义" : "Custom";
              palRowLbl.appendChild(tag);
            }
          }
          requestCanvasRedraw();
        },
        onCancel: () => {
          state.config = sanitizeConfig({ ...state.config, ...origConfigSnapshot });
          state._configVersion++;
          invalidateFocusCache();
          const sw = pop.querySelector(`[data-swatch="${idx}"]`);
          if (sw) sw.style.background = committedHex;
          requestCanvasRedraw();
        },
        onClose: () => {
          pop.querySelectorAll(".hk-lf-swatch.editing").forEach((el) => el.classList.remove("editing"));
        },
      });
      return;
    }
    if (btn.dataset.tab) {
      if (window.HkColorPicker?.isOpen()) window.HkColorPicker.close();
      state.popoverTab = btn.dataset.tab;
      renderPopoverBody();
      positionPopoverNear(state.popoverAnchor);
      return;
    }
    if (btn.dataset.linkmode != null) {
      const n = Number(btn.dataset.linkmode);
      setSystemLinkRenderMode(Number.isFinite(n) ? n : btn.dataset.linkmode);
      return;
    }
    const act = btn.dataset.act;
    if (act === "toggle") {
      toggleEnabled(false);
      return;
    }
    if (act === "reset") {
      if (window.HkColorPicker?.isOpen()) window.HkColorPicker.close({ silent: true });
      updateConfig({ ...DEFAULT_CONFIG });
      return;
    }
    if (btn.dataset.bool) {
      const bk = btn.dataset.bool;
      updateConfig({ [bk]: !state.config[bk] });
      return;
    }
    const k = btn.dataset.k;
    const v = btn.dataset.v;
    if (!k) return;
    if (k === "palettePreset" && window.HkColorPicker?.isOpen()) {
      window.HkColorPicker.close({ silent: true });
    }
    if (k === "depth") updateConfig({ depth: Number(v) });
    else if (k === "triggerMode") updateConfig({ hoverPeek: v === "hover" });
    else updateConfig({ [k]: v });
  });

  const applyRange = (inp, persist) => {
    const rk = inp?.dataset?.range;
    if (!rk) return;
    const raw = Number(inp.value);
    const scale = Number(inp.dataset.scale || 1);
    const val = raw * scale;
    const lbl = pop.querySelector(`[data-val="${rk}"]`);
    if (lbl) {
      const prefix = inp.dataset.prefix || "";
      const unit = inp.dataset.unit || "";
      const txt = unit === "%" ? `${Math.round(raw)}%` : `${prefix}${raw.toFixed(1)}${unit}`;
      lbl.textContent = txt;
    }
    if (persist) {
      updateConfig({ [rk]: val });
    } else {
      state.config = sanitizeConfig({ ...state.config, [rk]: val });
      requestCanvasRedraw();
    }
  };

  pop.addEventListener("input", (e) => {
    const inp = e.target;
    if (inp?.dataset?.range) {
      applyRange(inp, false);
    }
  });

  pop.addEventListener("change", (e) => {
    const inp = e.target;
    if (inp?.dataset?.range) {
      applyRange(inp, true);
    }
  });

  pop.addEventListener("pointerover", (e) => {
    const tipHost = e.target?.closest?.("[data-tip]");
    if (tipHost && pop.contains(tipHost)) showLfTip(tipHost, tipHost.getAttribute("data-tip"));
    else hideLfTip();
  });
  pop.addEventListener("pointerleave", hideLfTip);

  document.body.appendChild(pop);
  state.popoverEl = pop;
  applyPanelOpacity();
  return pop;
}

function openPopover(anchorEl) {
  const pop = ensurePopover();
  applyPanelOpacity();
  state.popoverAnchor = anchorEl;
  renderPopoverBody();
  pop.classList.add("hk-lf-open");
  state.popoverVisible = true;
  if (state.toolbarCaret) state.toolbarCaret.classList.add("open");
  positionPopoverNear(anchorEl);
}

function closePopover() {
  hideLfTip();
  if (window.HkColorPicker?.isOpen()) window.HkColorPicker.close();
  if (state.popoverEl) state.popoverEl.classList.remove("hk-lf-open");
  state.popoverVisible = false;
  if (state.toolbarCaret) state.toolbarCaret.classList.remove("open");
}

function togglePopover(anchorEl) {
  if (state.popoverVisible && state.popoverAnchor === anchorEl) {
    closePopover();
  } else {
    openPopover(anchorEl);
  }
}

function updateToolbarVisuals() {
  if (state.toolbarWrap) state.toolbarWrap.classList.toggle("hk-link-focus-on", state.enabled);
  const btn = state.toolbarBtn;
  if (btn) {
    btn.classList.toggle("hk-link-focus-on", state.enabled);
    const iconSpan = btn.querySelector(".hk-link-focus-icon");
    if (iconSpan) iconSpan.innerHTML = state.enabled ? ICON_SVG_ON : ICON_SVG_OFF;
  }
  updateStatusBadge();
  if (state.popoverVisible) renderPopoverBody();
  state._panelCallbacks.forEach((cb) => { try { cb(); } catch {} });
}

function ensureStatusBadge() {
  if (state.statusBadge?.isConnected) return state.statusBadge;
  injectUIStyles();
  const badge = document.createElement("button");
  badge.type = "button";
  badge.className = "hk-lf-badge notranslate";
  badge.translate = false;
  badge.setAttribute?.("translate", "no");
  badge.addEventListener("click", () => toggleEnabled(false));
  badge.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    togglePopover(badge);
  });
  document.body.appendChild(badge);
  state.statusBadge = badge;
  applyPanelOpacity();
  return badge;
}

function shouldShowBadge(enabled, badgeMode) {
  if (badgeMode === "hidden") return false;
  if (badgeMode === "always") return true;
  return !!enabled;
}

function updateStatusBadge() {
  const badge = ensureStatusBadge();
  const visible = shouldShowBadge(state.enabled, state.config.badgeMode);
  if (!visible) {
    badge.classList.remove("hk-lf-show");
    return;
  }
  const zh = linkFocusLang() === "zh";
  const dirTag = state.enabled && state.config.direction === "in"
    ? " ↑"
    : state.enabled && state.config.direction === "out"
      ? " ↓"
      : "";
  const depthTag = state.enabled && state.config.depth === 0
    ? (zh ? " · 全" : " · All")
    : state.enabled && state.config.depth === 2
      ? " · 2"
      : "";
  badge.innerHTML = `<span class="hk-lf-dots"><i style="background:#00E5FF"></i><i style="background:#FFD166"></i><i style="background:#FF6B6B"></i></span><span>${zh ? "连线聚焦" : "Link Focus"}${dirTag}${depthTag}</span>`;
  badge.title = zh
    ? (state.enabled ? "左键关闭连线彩色聚焦 · 右键自定义效果（Alt+L）" : "左键开启连线彩色聚焦 · 右键自定义效果（Alt+L）")
    : (state.enabled ? "Click to turn off · Right-click to customize (Alt+L)" : "Click to turn on · Right-click to customize (Alt+L)");
  badge.classList.toggle("hk-lf-off", !state.enabled);
  badge.classList.add("hk-lf-show");
  applyPanelOpacity();
}

function toggleEnabled(fromHotkey = false) {
  const s = app.ui?.settings;
  let next;
  if (!s) {
    next = !state.enabled;
    state.enabled = next;
    try { localStorage.setItem(STORAGE_ENABLED, String(next)); } catch {}
  } else {
    next = !s.getSettingValue(SETTING_ENABLED);
    s.setSettingValue(SETTING_ENABLED, next);
    state.enabled = next;
  }
  state.hoverClientPos = null;
  state.hoverNodeId = null;
  invalidateFocusCache();
  if (!next) stopFlowLoop();
  updateToolbarVisuals();
  requestCanvasRedraw();
  if (fromHotkey) showToggleToast(next);
}

window.HkLinkFocus = {
  toggle: () => toggleEnabled(false),
  isEnabled: () => state.enabled,
  getConfig: () => ({ ...state.config }),
  setConfig: (patch) => updateConfig(patch),
  onStateChange: (cb) => { if (typeof cb === "function") state._panelCallbacks.push(cb); },
};

function mountToolbarButton() {
  if (state.toolbarWrap?.isConnected) return;
  const actions = document.querySelector(".hk-panel .hk-header-actions");
  if (!actions) {
    if (mountToolbarButton._tries == null) mountToolbarButton._tries = 0;
    if (++mountToolbarButton._tries > 20) return;
    setTimeout(mountToolbarButton, 250);
    return;
  }
  injectUIStyles();
  watchMainPanelOpacity();

  const wrap = document.createElement("div");
  wrap.className = "hk-lf-wrap notranslate";
  wrap.translate = false;
  wrap.setAttribute?.("translate", "no");

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hk-link-focus-btn";
  const btnTitle = () => linkFocusLang() === "zh"
    ? "连线彩色聚焦开关（左键开关 / 右键自定义 / Alt+L）"
    : "Link Color Focus (Click toggle / Right-click customize / Alt+L)";
  const syncTitles = () => {
    const bt = btnTitle();
    btn.title = bt;
    btn.setAttribute("aria-label", bt);
    const ct = caretTitle();
    caret.title = ct;
    caret.setAttribute("aria-label", ct);
  };
  btn.innerHTML = `<span class="hk-link-focus-icon">${state.enabled ? ICON_SVG_ON : ICON_SVG_OFF}</span>`;
  btn.addEventListener("mouseenter", syncTitles);
  btn.addEventListener("click", () => toggleEnabled(false));
  btn.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    togglePopover(wrap);
  });

  const caret = document.createElement("button");
  caret.type = "button";
  caret.className = "hk-lf-caret";
  caret.textContent = "▾";
  const caretTitle = () => linkFocusLang() === "zh"
    ? "展开连线聚焦规则与效果自定义"
    : "Customize Link Focus rules & effects";
  syncTitles();
  caret.addEventListener("mouseenter", syncTitles);
  caret.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePopover(wrap);
  });

  wrap.appendChild(btn);
  wrap.appendChild(caret);

  const snapBtn = actions.querySelector(".hk-snap-btn");
  if (snapBtn && snapBtn.nextSibling) actions.insertBefore(wrap, snapBtn.nextSibling);
  else if (snapBtn) actions.appendChild(wrap);
  else actions.prepend(wrap);

  state.toolbarWrap = wrap;
  state.toolbarBtn = btn;
  state.toolbarCaret = caret;

  // Live-sync language via custom event and main panel toggle fallback
  const onLangSync = () => {
    syncTitles();
    updateStatusBadge();
    if (state.popoverVisible) renderPopoverBody();
  };
  window.addEventListener?.("hk-lang-change", onLangSync);
  const langBtn = actions.querySelector(".hk-lang-toggle");
  if (langBtn && !langBtn._hkLinkFocusLangBound) {
    langBtn.addEventListener("click", () => {
      setTimeout(onLangSync, 0);
    });
    langBtn._hkLinkFocusLangBound = true;
  }

  updateToolbarVisuals();
}

// ── Keyboard & Hover-Peek pointer listeners ──────────────────────────────────

const _LF_MODAL_SEL = 'dialog[open], [role="dialog"], [aria-modal="true"], .comfy-modal, .p-dialog, .p-dialog-mask, .litecontextmenu, .litedialog';

function isVisibleModalEl(m) {
  return _sharedVisibleModalEl(m, { ownSel: _LF_UI_SEL });
}

function isExternalModalOpen(target) {
  return _sharedOpenExternalModal(target, { ownSel: _LF_UI_SEL, targetModalSel: _LF_MODAL_SEL });
}

function clearHoverPeek() {
  const hadHover = state.hoverNodeId != null || state.hoverClientPos != null || !state.hoverBlocked;
  state.hoverClientPos = null;
  state.hoverNodeId = null;
  state.hoverBlocked = true;
  if (hadHover && state.enabled && state.config.hoverPeek) {
    requestCanvasRedraw();
  }
}

document.addEventListener("keydown", (e) => {
  const el = e.target;
  const inText = !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable));

  if (e.repeat) return;
  if (matchShortcut(e, getLinkFocusShortcut(), DEFAULT_SHORTCUT_TOGGLE)) {
    if (inText || isExternalModalOpen(el)) return;
    e.preventDefault();
    toggleEnabled(true);
    return;
  }
  if (e.key === "Escape" && state.popoverVisible && !window.HkColorPicker?.isOpen()) {
    if (isExternalModalOpen(el)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closePopover();
  }
}, true);

window.addEventListener("resize", () => {
  if (state.popoverVisible) positionPopoverNear(state.popoverAnchor);
}, { passive: true });

window.addEventListener("pointermove", (e) => {
  if (!state.enabled || !state.config.hoverPeek) return;
  const c = app.canvas;
  if (!c || !c.graph) return;
  // When a selection is locked, avoid needless hover hit-tests and redraws
  const sel = collectSelection(c, c.graph);
  if (sel.nodes.size > 0 || sel.extraLinkIds.size > 0) return;
  const path = typeof e.composedPath === "function" ? e.composedPath() : [e.target];
  const hasDomCanvas = typeof c.canvas?.tagName === "string";
  const container = c.canvas?.parentElement;
  const validContainer = !!(container && container.tagName !== "BODY" && container.tagName !== "HTML" && typeof container.contains === "function");
  let blocked = false;
  let onGraph = !hasDomCanvas;
  for (const node of path) {
    if (!node || typeof node !== "object") continue;
    const isElement = typeof node.tagName === "string";
    if (isElement && node.tagName === "CANVAS" && c.canvas && node !== c.canvas && node !== c.bgcanvas) { blocked = true; break; }
    if (node.closest?.(_LF_UI_SEL)) { blocked = true; break; }
    const modal = node.closest?.(_LF_MODAL_SEL);
    if (modal && isVisibleModalEl(modal)) { blocked = true; break; }
    if (hasDomCanvas && isElement && (node === c.canvas || (c.bgcanvas && node === c.bgcanvas) || node.closest?.('[data-node-id], .lg-node, .vue-node') || (validContainer && container.contains(node)))) {
      onGraph = true;
    }
  }
  if (blocked || !onGraph) {
    if (!state.hoverBlocked || state.hoverNodeId != null) clearHoverPeek();
    return;
  }
  if (e.buttons) return; // skip while panning canvas, dragging nodes, or marquee-selecting
  state.hoverBlocked = false;
  state.hoverClientPos = { x: e.clientX, y: e.clientY };
  const gpos = getCursorGraphPos(c);
  const hit = gpos ? hitTestNodeAtGraphPos(c.graph, gpos[0], gpos[1]) : null;
  const nextId = hit ? normalizeId(hit.id) : null;
  if (nextId !== state.hoverNodeId) {
    state.hoverNodeId = nextId;
    requestCanvasRedraw();
  }
}, { passive: true });

if (document.documentElement && typeof document.documentElement.addEventListener === "function") {
  document.documentElement.addEventListener("pointerleave", clearHoverPeek);
}

window.addEventListener("blur", clearHoverPeek);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    clearHoverPeek();
    stopFlowLoop();
  } else {
    state._flowLastTs = 0;
    ensureFlowLoop();
  }
});

document.addEventListener("pointerdown", (e) => {
  if (!state.popoverVisible || !state.popoverEl) return;
  if (state.popoverEl.contains(e.target)) return;
  if (window.HkColorPicker?.contains(e.target)) return;
  if (state.toolbarWrap?.contains(e.target) || state.statusBadge?.contains(e.target)) return;
  closePopover();
}, true);

// ── Register extension ───────────────────────────────────────────────────────

function loadSavedConfig(s) {
  let raw = null;
  if (s) {
    try {
      const v = s.getSettingValue(SETTING_CONFIG);
      if (typeof v === "string" && v) raw = JSON.parse(v);
      else if (v && typeof v === "object") raw = v;
    } catch {}
  }
  if (!raw) {
    try {
      const ls = localStorage.getItem(STORAGE_CONFIG);
      if (ls) raw = JSON.parse(ls);
    } catch {}
  }
  state.config = sanitizeConfig(raw);
}

app.registerExtension({
  name: "hk.linkFocus",
  settings: [
    {
      id: SETTING_ENABLED,
      type: "hidden",
      defaultValue: false,
      onChange: (v) => {
        state.enabled = !!v;
        if (!state.enabled) stopFlowLoop();
        updateToolbarVisuals();
        requestCanvasRedraw();
      },
    },
    {
      id: SETTING_CONFIG,
      type: "hidden",
      defaultValue: JSON.stringify(DEFAULT_CONFIG),
      onChange: (v) => {
        try {
          const parsed = typeof v === "string" ? JSON.parse(v) : v;
          state.config = sanitizeConfig(parsed);
          state._configVersion++;
          invalidateFocusCache();
          updateStatusBadge();
          if (state.popoverVisible) renderPopoverBody();
          requestCanvasRedraw();
        } catch {}
      },
    },
    {
      id: SETTING_SHORTCUT_TOGGLE,
      name: "Toggle Link Color Focus Shortcut / 连线彩色聚焦快捷键",
      category: ["ComfyUI-Majordomo", "Shortcuts", "ToggleLinkFocus"],
      tooltip: "Click then press keys to rebind (Esc cancels, Backspace disables).",
      type: createShortcutRecorderSettingType(DEFAULT_SHORTCUT_TOGGLE),
      defaultValue: DEFAULT_SHORTCUT_TOGGLE,
      onChange: () => {
        if (state.popoverVisible) renderPopoverBody();
        updateToolbarVisuals();
      },
    },
  ],
  setup() {
    const s = app.ui?.settings;
    if (s) {
      state.enabled = !!s.getSettingValue(SETTING_ENABLED);
    } else {
      try { state.enabled = localStorage.getItem(STORAGE_ENABLED) === "true"; } catch {}
    }
    loadSavedConfig(s);
    installLinkHooks();
    mountToolbarButton();
    watchMainPanelOpacity();
    updateStatusBadge();
  },
});
