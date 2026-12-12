// =============================================================================
// Node Alignment Snap Align — drag-to-snap alignment guides
//
// Self-contained module. Does NOT modify any existing Node Alignment code.
// Default OFF. When disabled, the pointermove handler returns on the very
// first line (one boolean read) — zero overhead.
//
// Architecture (adapted from ComfyUI-Pixaroma js/align/index.js):
//   1. window.addEventListener("pointermove", …, false)  — BUBBLE phase
//      Runs AFTER LiteGraph applies its mouse delta, so we read the post-move
//      position and apply a snap correction on top.
//   2. window.addEventListener("pointerdown", …, true)   — CAPTURE phase
//      Snapshots all node sizes as the gesture-start baseline.
//   3. Monkey-patch LGraphCanvas.prototype.drawFrontCanvas
//      Draws guide lines AFTER LiteGraph finishes its render pass.
//
// Shift bypasses snap during drag.  Alt+S toggles on/off.
// =============================================================================

import { app } from "../../scripts/app.js";

const SETTING_ENABLED  = "Hk.Snap.Enabled";
const SETTING_SNAP_DIST = "Hk.Snap.SnapDistance";
const BRAND = "#8BC3F3";          // Node Alignment accent color
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 7v10"/><path d="M11 7v10"/><path d="M15 7v10"/><path d="M19 7v10"/></svg>`;

// Resolve the active UI language using the same key the Node Alignment panel
// persists ("hk-lang": "zh" | "en"). Keeps this module self-contained.
function snapLang() {
  try {
    if (localStorage.getItem("hk-lang") === "zh") return "zh";
  } catch {}
  return "en";
}

const state = {
  enabled: false,
  snapDistPx: 8,
  activeGuides: [],
  dragInfo: null,          // single-node drag session
  groupDrag: null,         // group drag session
  _prevNodeStates: null,   // per-tick node position cache
  _prevGroupRects: null,   // per-tick group rect cache
  _gestureSizes: null,     // gesture-start node sizes (resize guard)
  _gestureEligible: false, // true only when pointerdown started on graph surface
  _activePointerId: null,  // pointerId owning the active gesture
  _gestureSeq: 0,          // monotonic token invalidating stale timers/rAFs
  _snappedThisDrag: false, // true only when an axis actually snapped
  _snapGraph: null,        // graph instance owning the active snap session
  toolbarBtn: null,
  _panelCallbacks: [],     // panel snap-toggle state-change callbacks
};

const _guardedGraphs = new WeakSet();

// ── Frontend grid-snap guard ─────────────────────────────────────────────────
// 新版前端在拖动结束（LGraphCanvas._processDraggedItems → graph.snapToGrid）
// 会把选中项吸回网格——pysssss.SnapToGrid（前端原生设置，很多用户常开）开启时，
// 我们对齐好的坐标会在松手瞬间被拽回网格（实测 407.5,394 → 410,390）：引导线还
// 指着对齐位、位置却飞了，表现为"吸附不稳"。每个 graph 实例只包装一次，且仅在
// 当前图确实生效了吸附修正时拦截松手网格吸附；未命中对齐线或按住 Shift 松手时原样放行。
function ensureGridSnapGuard() {
  const g = (app.canvas && app.canvas.graph) || app.graph;
  if (!g || !g._nodes) return;
  state._snapGraph = g;
  if (_guardedGraphs.has(g) || typeof g.snapToGrid !== "function") return;
  const orig = g.snapToGrid.bind(g);
  g.snapToGrid = function (...args) {
    if (state._snapGraph === g && state._snappedThisDrag && (state.dragInfo || state.groupDrag)) {
      return false;
    }
    return orig(...args);
  };
  _guardedGraphs.add(g);
}

// ── Geometry utilities ───────────────────────────────────────────────────────

function rectEdges(r) {
  return {
    left: r.x, right: r.x + r.w, centerX: r.x + r.w / 2,
    top: r.y, bottom: r.y + r.h, centerY: r.y + r.h / 2,
  };
}

function getTitleH(n) {
  if (n.flags?.collapsed) return 0;
  if (n.flags?.no_title) return 0;
  return window.LiteGraph?.NODE_TITLE_HEIGHT || 30;
}

function nodeRect(n) {
  if (n.flags?.collapsed) {
    const th = window.LiteGraph?.NODE_TITLE_HEIGHT || 30;
    const cw = n._collapsed_width || window.LiteGraph?.NODE_COLLAPSED_WIDTH || 80;
    return { x: n.pos[0], y: n.pos[1] - th, w: cw, h: th };
  }
  const titleH = getTitleH(n);
  return { x: n.pos[0], y: n.pos[1] - titleH, w: n.size[0], h: n.size[1] + titleH };
}

// Group geometry — defensive across litegraph versions (Float32Array safe)
function arrLike(v, n) { return v != null && typeof v.length === "number" && v.length >= n; }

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

function setGroupPos(g, x, y) {
  if (arrLike(g._pos, 2)) { g._pos[0] = x; g._pos[1] = y; }
  if (arrLike(g._bounding, 4)) { g._bounding[0] = x; g._bounding[1] = y; }
  if (!g._pos && arrLike(g.pos, 2)) { g.pos[0] = x; g.pos[1] = y; }
}

function graphGroups(c) {
  return c?.graph?._groups || c?.graph?.groups || [];
}

// Unified alignment targets: every node + every group
function alignTargets(c) {
  const out = [];
  for (const n of (c.graph?._nodes || []))
    out.push({ ref: n, kind: "node", id: n.id, rect: nodeRect(n), collapsed: false });
  for (const g of graphGroups(c)) {
    const r = groupRect(g);
    if (r) out.push({ ref: g, kind: "group", id: g.id, rect: r, collapsed: false });
  }
  return out;
}

// ── Snap math ────────────────────────────────────────────────────────────────

function findClosestSnap(movingValues, targetValues, threshold, stickyTarget, stickyThreshold) {
  let best = null;
  const sT = stickyThreshold == null ? threshold : stickyThreshold;
  for (const m of movingValues) {
    for (const t of targetValues) {
      const d = t - m;
      const allowed = (stickyTarget != null && Math.abs(t - stickyTarget) < 0.01) ? sT : threshold;
      if (Math.abs(d) <= allowed && (!best || Math.abs(d) < Math.abs(best.delta)))
        best = { delta: d, target: t };
    }
  }
  return best;
}

// ── Guide rendering ──────────────────────────────────────────────────────────

function pushGuide(axis, value, perpRange) {
  if (state.activeGuides.length >= 8) return;
  state.activeGuides.push({ axis, value, minPerp: perpRange[0], maxPerp: perpRange[1] });
}

function extendGuideRange(axis, value, baseLo, baseHi, candidates, skipFn) {
  const EPS = 0.5;
  let lo = baseLo, hi = baseHi;
  for (const cand of candidates) {
    if (skipFn(cand.ref)) continue;
    const oE = rectEdges(cand.rect);
    let match = false;
    if (axis === "X")
      match = Math.abs(oE.left - value) < EPS || Math.abs(oE.right - value) < EPS || Math.abs(oE.centerX - value) < EPS;
    else
      match = Math.abs(oE.top - value) < EPS || Math.abs(oE.bottom - value) < EPS || Math.abs(oE.centerY - value) < EPS;
    if (!match) continue;
    if (axis === "X") { lo = Math.min(lo, cand.rect.y); hi = Math.max(hi, cand.rect.y + cand.rect.h); }
    else              { lo = Math.min(lo, cand.rect.x); hi = Math.max(hi, cand.rect.x + cand.rect.w); }
  }
  return [lo, hi];
}

// ── Position application ─────────────────────────────────────────────────────

// Works in Classic (array mutation), Modern Float64Array setter, and Vue / Nodes 2.0
// (deduped cancelable rAF wins over Vue's same-frame reactive write without leaking
// stale writes after pointerup / Shift bypass / cancel).
const _pendingPosWrites = new Map();
let _posRafId = 0;

function cancelPendingPosWrites() {
  if (_posRafId) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(_posRafId);
    _posRafId = 0;
  }
  _pendingPosWrites.clear();
}

function queuePosWrite(item, x, y) {
  item.pos[0] = x;
  item.pos[1] = y;
  item.pos = [x, y];
  _pendingPosWrites.set(item, [x, y]);
  if (_posRafId) return;
  const seq = state._gestureSeq;
  _posRafId = requestAnimationFrame(() => {
    _posRafId = 0;
    if (state._gestureSeq !== seq || (!state.dragInfo && !state.groupDrag)) {
      _pendingPosWrites.clear();
      return;
    }
    for (const [it, xy] of _pendingPosWrites) {
      if (it && it.pos) it.pos = [xy[0], xy[1]];
    }
    _pendingPosWrites.clear();
  });
}

function applyNodePos(node, x, y, snapActive) {
  if (!snapActive) {
    _pendingPosWrites.delete(node);
    return;
  }
  state._snappedThisDrag = true;
  queuePosWrite(node, x, y);
}

// ── Group drag ───────────────────────────────────────────────────────────────

function refreshGroupCache(c) {
  if (!state._prevGroupRects) state._prevGroupRects = new Map();
  state._prevGroupRects.clear();
  for (const g of graphGroups(c)) { const r = groupRect(g); if (r) state._prevGroupRects.set(g, r); }
}

function findDraggedGroup(c) {
  const prev = state._prevGroupRects;
  if (!prev) return null;
  for (const g of graphGroups(c)) {
    const r = groupRect(g), p = prev.get(g);
    if (!r || !p) continue;
    const moved = Math.abs(r.x - p.x) > 0.01 || Math.abs(r.y - p.y) > 0.01;
    const resized = Math.abs(r.w - p.w) > 0.01 || Math.abs(r.h - p.h) > 0.01;
    if (moved && !resized) return g;
  }
  return null;
}

function groupContainedNodes(c, g, gRect) {
  if (Array.isArray(g._nodes) && g._nodes.length) return g._nodes.slice();
  const out = [];
  for (const n of (c.graph?._nodes || [])) {
    const r = nodeRect(n);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (cx >= gRect.x && cx <= gRect.x + gRect.w && cy >= gRect.y && cy <= gRect.y + gRect.h)
      out.push(n);
  }
  return out;
}

// The item set a native group drag moves (frontend getAllNestedItems): the
// group's children — nodes, link reroutes, nested groups, recursively — minus
// pinned items. The snap correction must cover the SAME set, otherwise
// reroutes / nested groups drift off the group rect by the snap delta and
// pinned members get yanked on snap ticks only (F2).
function groupDragItems(c, g, gRect) {
  const isPinned = (it) => !!(it?.pinned || it?.flags?.pinned);
  const iterable = (v) => v != null && typeof v[Symbol.iterator] === "function";
  const kids = g?.children;
  if (iterable(kids)) {
    const out = [], seen = new Set();
    const walk = (item) => {
      if (!item || seen.has(item) || isPinned(item)) return;
      seen.add(item);
      out.push(item);
      if (iterable(item.children)) for (const ch of item.children) walk(ch);
    };
    for (const ch of kids) walk(ch);
    if (out.length) return out;
  }
  // Classic litegraph fallback: _nodes / geometric containment as before,
  // plus graph-level reroutes and nested groups geometrically inside the rect
  const out = groupContainedNodes(c, g, gRect).filter((n) => !isPinned(n));
  const inside = (x, y) =>
    x >= gRect.x && x <= gRect.x + gRect.w && y >= gRect.y && y <= gRect.y + gRect.h;
  const rrs = c?.graph?.reroutes;
  if (Array.isArray(rrs))
    for (const r of rrs)
      if (r && !isPinned(r) && arrLike(r.pos, 2) && inside(r.pos[0], r.pos[1])) out.push(r);
  for (const sg of graphGroups(c)) {
    if (sg === g) continue;
    const sr = groupRect(sg);
    // Fully-contained only: a merely OVERLAPPING sibling group (often the very
    // snap target this drag is about to align with) is not a nested child —
    // centre-point tests would swallow it into the member set and kill the snap
    if (sr && !isPinned(sg) &&
        sr.x >= gRect.x && sr.y >= gRect.y &&
        sr.x + sr.w <= gRect.x + gRect.w && sr.y + sr.h <= gRect.y + gRect.h)
      out.push(sg);
  }
  return out;
}

function handleGroupDrag(c, group, e) {
  const scale = c.ds?.scale || 1;
  const snapGraph = state.snapDistPx / scale;
  const gRect = groupRect(group);
  if (!gRect) { state.groupDrag = null; return; }

  // Size change → resize, not move → bail
  if (state.groupDrag && state.groupDrag.ref === group &&
      (Math.abs(gRect.w - state.groupDrag.w) > 0.01 || Math.abs(gRect.h - state.groupDrag.h) > 0.01)) {
    cancelPendingPosWrites();
    state._snappedThisDrag = false;
    clearGuides();
    state.groupDrag = null; return;
  }

  const moveChildren = !(e.ctrlKey || e.metaKey);

  // Init session (or rebuild baseline if Ctrl/Cmd group-only modifier toggled)
  if (!state.groupDrag || state.groupDrag.ref !== group || state.groupDrag.moveChildren !== moveChildren) {
    cancelPendingPosWrites();
    state._snappedThisDrag = false;
    clearGuides();
    const contained = moveChildren ? groupDragItems(c, group, gRect).map((item) => {
      // Origin via groupRect: nested groups carry _pos/_bounding, not plain pos
      const o = groupRect(item) || (arrLike(item?.pos, 2) ? { x: item.pos[0], y: item.pos[1] } : null);
      if (!o) return null;
      return { item, off: [o.x - gRect.x, o.y - gRect.y],
               isGroup: item._pos != null || item._bounding != null };
    }).filter(Boolean) : [];
    state.groupDrag = {
      ref: group, gx0: gRect.x, gy0: gRect.y, w: gRect.w, h: gRect.h,
      cursorX: e.clientX, cursorY: e.clientY,
      moveChildren,
      contained, containedSet: new Set(contained.map((cn) => cn.item)),
      stickyX: null, stickyY: null,
    };
    return;
  }

  const di = state.groupDrag;
  const desiredX = di.gx0 + (e.clientX - di.cursorX) / scale;
  const desiredY = di.gy0 + (e.clientY - di.cursorY) / scale;
  const movingRect = { x: desiredX, y: desiredY, w: di.w, h: di.h };
  const movingE = rectEdges(movingRect);
  const movingX = [movingE.left, movingE.right, movingE.centerX];
  const movingY = [movingE.top, movingE.bottom, movingE.centerY];

  const stickyG = snapGraph * 1.5;
  const targets = alignTargets(c);
  // Exclude nodes inside other groups (snap frame-to-frame, not to nested nodes)
  const groupedNodes = new Set();
  for (const t of targets) {
    if (t.kind !== "group" || t.ref === group) continue;
    for (const n of groupContainedNodes(c, t.ref, t.rect)) groupedNodes.add(n);
  }

  let bestX = null, bestY = null, bestXRect = null, bestYRect = null;
  for (const t of targets) {
    if (t.ref === group) continue;
    if (di.containedSet.has(t.ref)) continue;   // any dragged member: node, nested group, …
    if (t.kind === "node" && groupedNodes.has(t.ref)) continue;
    const oRect = t.rect;
    const dxc = Math.max(0, Math.max(oRect.x - (movingRect.x + movingRect.w), movingRect.x - (oRect.x + oRect.w)));
    const dyc = Math.max(0, Math.max(oRect.y - (movingRect.y + movingRect.h), movingRect.y - (oRect.y + oRect.h)));
    if (dxc > 2 * stickyG && dyc > 2 * stickyG) continue;
    const oE = rectEdges(oRect);
    const mx = findClosestSnap(movingX, [oE.left, oE.right, oE.centerX], snapGraph, di.stickyX, stickyG);
    if (mx && (!bestX || Math.abs(mx.delta) < Math.abs(bestX.delta))) { bestX = mx; bestXRect = oRect; }
    const my = findClosestSnap(movingY, [oE.top, oE.bottom, oE.centerY], snapGraph, di.stickyY, stickyG);
    if (my && (!bestY || Math.abs(my.delta) < Math.abs(bestY.delta))) { bestY = my; bestYRect = oRect; }
  }
  di.stickyX = bestX ? bestX.target : null;
  di.stickyY = bestY ? bestY.target : null;

  const fx = bestX ? desiredX + bestX.delta : desiredX;
  const fy = bestY ? desiredY + bestY.delta : desiredY;
  const snapActive = !!(bestX || bestY);

  if (snapActive) {
    state._snappedThisDrag = true;
    setGroupPos(group, fx, fy);
    if (di.moveChildren) {
      for (const cn of di.contained) {
        const nx = fx + cn.off[0], ny = fy + cn.off[1];
        if (cn.isGroup) {
          setGroupPos(cn.item, nx, ny);
        } else {
          queuePosWrite(cn.item, nx, ny);
        }
      }
    } else {
      cancelPendingPosWrites();
    }
  } else {
    state._snappedThisDrag = false;
    cancelPendingPosWrites();
  }

  // Guides
  const finalRect = { x: fx, y: fy, w: di.w, h: di.h };
  const skip = (ref) => ref === group || di.containedSet.has(ref) || groupedNodes.has(ref);
  state.activeGuides = [];
  if (bestX && bestXRect) {
    const range = extendGuideRange("X", bestX.target,
      Math.min(finalRect.y, bestXRect.y), Math.max(finalRect.y + finalRect.h, bestXRect.y + bestXRect.h),
      targets, skip);
    pushGuide("X", bestX.target, range);
  }
  if (bestY && bestYRect) {
    const range = extendGuideRange("Y", bestY.target,
      Math.min(finalRect.x, bestYRect.x), Math.max(finalRect.x + finalRect.w, bestYRect.x + bestYRect.w),
      targets, skip);
    pushGuide("Y", bestY.target, range);
  }
  c.setDirty?.(true, true);
}

// ── Reset ────────────────────────────────────────────────────────────────────

function snapshotNodeStates(c) {
  if (!c?.graph?._nodes) { state._prevNodeStates = null; return; }
  if (!state._prevNodeStates) state._prevNodeStates = new Map();
  state._prevNodeStates.clear();
  for (const n of c.graph._nodes) {
    if (n && n.pos && n.size)
      state._prevNodeStates.set(n, { x: n.pos[0], y: n.pos[1], w: n.size[0], h: n.size[1] });
  }
}

function clearGuides() {
  if (state.activeGuides.length) {
    state.activeGuides = [];
    app.canvas?.setDirty?.(true, true);
  }
}

// Temporary mid-gesture suspension (e.g. Shift bypass): drops active snap
// correction & pending rAFs while keeping live position caches so releasing
// Shift resumes snapping immediately on the next move.
function suspendSnap(c) {
  cancelPendingPosWrites();
  state.dragInfo = null;
  state.groupDrag = null;
  state._snappedThisDrag = false;
  if (c) {
    snapshotNodeStates(c);
    refreshGroupCache(c);
  }
  clearGuides();
}

function resetDrag() {
  cancelPendingPosWrites();
  state.dragInfo = null;
  state.groupDrag = null;
  state._snappedThisDrag = false;
  state._prevNodeStates = null;
  state._prevGroupRects = null;
  clearGuides();
}

function endGesture() {
  state._gestureSeq++;
  state._gestureEligible = false;
  state._activePointerId = null;
  state._gestureSizes = null;
  state._snapGraph = null;
  resetDrag();
}

// ── Pointer handlers ─────────────────────────────────────────────────────────

const _HK_UI_SELECTOR =
  '.hk-wrapper, .hk-panel, .hk-floating-btn, .hk-quick-color-popup, ' +
  '.hk-align-popup, .hk-float-hint, .hk-align-btn-hint, .hk-dblclose-hint, ' +
  '.hk-sv-picker, .hk-cp-pop, .hk-lf-popover, .hk-lf-badge, .hk-lf-toast, ' +
  '.hk-mini-dialog, .hk-custom-toolbar';
const _MODAL_SELECTOR =
  'dialog, [role="dialog"], [aria-modal="true"], ' +
  '.comfy-modal, .p-dialog, .p-dialog-mask, .p-drawer, .p-popover, .p-overlaypanel, ' +
  '.litecontextmenu, .litedialog';
// Keep <button> out of _WIDGET_SELECTOR: Vue Nodes 2.0 NodeHeader collapse button
// only stops click/dblclick and allows pointerdown to bubble into node drag.
const _WIDGET_SELECTOR =
  '.dom-widget, input, textarea, select, [contenteditable="true"]';
const _VUE_GRAPH_SELECTOR =
  '[data-node-id], [data-group-id], .lg-node, .lg-group, .vue-node';

function isForeignCanvas(el, c) {
  return !!(el && el.tagName === 'CANVAS' && c?.canvas && el !== c.canvas && el !== c.bgcanvas);
}

function eventPathElements(e, pointEl) {
  const out = [];
  if (typeof e?.composedPath === 'function') {
    for (const item of e.composedPath()) {
      if (item && typeof item.tagName === 'string') out.push(item);
    }
  }
  if (e?.target && typeof e.target.tagName === 'string' && !out.includes(e.target)) out.push(e.target);
  if (pointEl && typeof pointEl.tagName === 'string' && !out.includes(pointEl)) out.push(pointEl);
  return out;
}

function isVisibleExternalModalEl(m) {
  if (!m || m.closest?.(_HK_UI_SELECTOR)) return false;
  if (m.hidden || m.getAttribute?.('aria-hidden') === 'true') return false;
  if (m.style?.display === 'none' || m.style?.visibility === 'hidden') return false;
  if (typeof window.getComputedStyle === 'function') {
    const cs = window.getComputedStyle(m);
    if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
  }
  if (typeof m.getBoundingClientRect === 'function') {
    const r = m.getBoundingClientRect();
    if (r && r.width === 0 && r.height === 0) return false;
  }
  return true;
}

function hasOpenExternalModal(target) {
  if (target?.closest?.(_HK_UI_SELECTOR)) return false;
  const hit = target?.closest?.(_MODAL_SELECTOR);
  if (hit && isVisibleExternalModalEl(hit)) return true;
  const list = document.querySelectorAll?.('dialog[open], [role="dialog"], [aria-modal="true"], .comfy-modal, .p-dialog, .p-dialog-mask');
  if (list) {
    for (const m of list) if (isVisibleExternalModalEl(m)) return true;
  }
  return false;
}

function hasBlockingStartTarget(els, c) {
  for (const el of els) {
    if (isForeignCanvas(el, c)) return true;
    if (typeof el.closest === 'function') {
      if (el.closest(_HK_UI_SELECTOR) || el.closest(_WIDGET_SELECTOR)) return true;
      const modal = el.closest(_MODAL_SELECTOR);
      if (modal && isVisibleExternalModalEl(modal)) return true;
      // Non-Vue HUD/overlay buttons inside #graph-canvas-container are UI controls,
      // whereas Vue Nodes 2.0 NodeHeader buttons live inside _VUE_GRAPH_SELECTOR.
      if (el.closest('button, [role="button"]') && !el.closest(_VUE_GRAPH_SELECTOR)) return true;
    }
  }
  return false;
}

function isGraphSurfaceStart(els, c) {
  if (!c) return false;
  const container = c.canvas?.parentElement;
  const validContainer = !!(
    container &&
    container.tagName !== 'BODY' &&
    container.tagName !== 'HTML' &&
    typeof container.contains === 'function'
  );
  for (const el of els) {
    if (el === c.canvas || (c.bgcanvas && el === c.bgcanvas)) return true;
    if (typeof el.closest === 'function' && el.closest(_VUE_GRAPH_SELECTOR)) return true;
    if (validContainer && typeof el.tagName === 'string' && container.contains(el)) return true;
  }
  return false;
}

function isOverHKUI(e, c) {
  const pointEl = typeof document.elementFromPoint === 'function'
    ? document.elementFromPoint(e.clientX, e.clientY)
    : null;
  for (const el of eventPathElements(e, pointEl)) {
    if (isForeignCanvas(el, c)) return true;
    if (typeof el.closest === 'function') {
      if (el.closest(_HK_UI_SELECTOR)) return true;
      const modal = el.closest(_MODAL_SELECTOR);
      if (modal && isVisibleExternalModalEl(modal)) return true;
    }
  }
  return false;
}

function onWindowPointerDown(e) {
  // Secondary pointer must never steal or wipe the primary pointer's active gesture
  if (state._gestureEligible && state._activePointerId != null && e.pointerId != null && e.pointerId !== state._activePointerId) {
    return;
  }
  if (e.button !== 0) {
    if (state._gestureEligible && (state.dragInfo || state.groupDrag)) suspendSnap(app.canvas);
    return;
  }
  // Always retire any prior session first (upstream canvas pointerup calls
  // stopPropagation, so bubble pointerup cannot be relied upon alone).
  endGesture();
  const c = app.canvas;
  const pointEl = typeof document.elementFromPoint === 'function'
    ? document.elementFromPoint(e.clientX, e.clientY)
    : null;
  const els = eventPathElements(e, pointEl);
  if (!state.enabled || !c?.graph?._nodes || hasBlockingStartTarget(els, c) || !isGraphSurfaceStart(els, c)) {
    return;
  }
  state._gestureEligible = true;
  state._activePointerId = e.pointerId ?? null;
  ensureGridSnapGuard();
  const sizes = new Map();
  for (const n of c.graph._nodes) {
    if (n && n.pos && n.size) sizes.set(n, [n.size[0], n.size[1]]);
  }
  state._gestureSizes = sizes;
  snapshotNodeStates(c);
  refreshGroupCache(c);
}

function onWindowPointerUpCapture(e) {
  if (state._activePointerId != null && e.pointerId != null && e.pointerId !== state._activePointerId) return;
  if (!state._gestureEligible && !state.dragInfo && !state.groupDrag) return;
  // Holding Shift at release asks native frontend to snap to grid on drop
  if (e.shiftKey) {
    endGesture();
    return;
  }
  // Keep dragInfo/groupDrag alive for the synchronous target/bubble phase so
  // LGraphCanvas._processDraggedItems -> graph.snapToGrid() sees the guard even
  // when LGraphCanvas calls e.stopPropagation(); retire immediately afterward.
  const seq = state._gestureSeq;
  cancelPendingPosWrites();
  setTimeout(() => {
    if (state._gestureSeq === seq) endGesture();
  }, 0);
}

function onWindowPointerUpBubble(e) {
  if (state._activePointerId != null && e.pointerId != null && e.pointerId !== state._activePointerId) return;
  endGesture();
}

function onWindowPointerCancelCapture(e) {
  if (state._activePointerId != null && e.pointerId != null && e.pointerId !== state._activePointerId) return;
  endGesture();
}

function onWindowPointerMove(e) {
  try {
  if (!state.enabled) { resetDrag(); return; }
  if (state._activePointerId != null && e.pointerId != null && e.pointerId !== state._activePointerId) return;
  if (!(e.buttons & 1)) { endGesture(); return; } // left button released
  if (!state._gestureEligible) { resetDrag(); return; }
  const c = app.canvas;
  if (!c) { resetDrag(); return; }
  // Chorded secondary button or Shift temporarily suspends snap while preserving caches
  if ((e.buttons & ~1) || e.shiftKey) { suspendSnap(c); return; }
  if (window.__hkFloatingDrag) { suspendSnap(c); return; }
  if (isOverHKUI(e, c)) { suspendSnap(c); return; }
  if (c.dragging_rectangle != null || c.dragging_canvas || c.node_widget || c.resizing_node) {
    resetDrag();
    return;
  }
  // 连线拖拽（从输入/输出插槽拉线，含拖动已有连线端点）：此时没有任何节点在动，
  // 但下方 B6 的选择兜底会把选中节点当成"被拖节点"吸附挪走——表现为拉线定在
  // 原地、节点反而被挪动（输入/输出两个方向都报过）。新前端连线态走
  // linkConnector.renderLinks，经典 litegraph 是 connecting_output/_input/_slot。
  const _lc = c.linkConnector;
  if (_lc && ((_lc.renderLinks && _lc.renderLinks.length) || (_lc.state && _lc.state.draggingExistingLinks))) { resetDrag(); return; }
  if (c.connecting_output || c.connecting_input || c.connecting_slot || c.connecting_pos) { resetDrag(); return; }

  // ── Group drag takes precedence ──
  // If the group this drag session tracked got deleted mid-gesture (Delete /
  // Ctrl+Z), drop the stale session instead of dragging a ghost rect (A9)
  if (state.groupDrag && !graphGroups(c).includes(state.groupDrag.ref)) state.groupDrag = null;
  const draggedGroup = findDraggedGroup(c) || state.groupDrag?.ref || null;
  refreshGroupCache(c);
  if (draggedGroup) {
    handleGroupDrag(c, draggedGroup, e);
    return;
  }

  // ── Node drag ──
  // Detect dragged node ONLY from an active session, LiteGraph's explicit drag
  // ref, or a real position change during this gesture. Never fall back to
  // guessing selected_nodes[0] when nothing moved — otherwise any Layer-2 drag
  // (e.g. painting a mask in MaskEditor, scrubbing a widget, or dragging a
  // third-party overlay) while a node stays selected will phantom-drag and
  // teleport that selected node across the workflow.
  let draggedNode = null;
  if (state.dragInfo?.node) {
    // Hold the node REFERENCE, never its id: duplicate ids are real (hand-edited
    // workflows, stale pastes) and find-by-id resolves to whichever clone sits
    // earlier in _nodes — the drag session would be hijacked and the innocent
    // clone ghost-moved (A2)
    const node = state.dragInfo.node;
    const stillSelected = c.graph?._nodes?.includes(node) && c.selected_nodes &&
      Object.values(c.selected_nodes).some((s) => s === node);
    if (stillSelected) draggedNode = node;
    else state.dragInfo = null;
  }
  // Prefer whatever litegraph itself reports as dragged (classic builds)
  if (!draggedNode) {
    const _nd = c.node_dragged || c.dragging_node || null;
    if (_nd && _nd.pos && !_nd.flags?.pinned) draggedNode = _nd;
  }
  // Real position change (with unchanged size) on a selected node proves a node
  // actually moved in both modern LiteGraph and Vue / Nodes 2.0 (ref-keyed — A2).
  // Unselected nodes bumped by unrelated background callbacks are ignored.
  if (!draggedNode && state._prevNodeStates && c.graph?._nodes) {
    const selSet = c.selected_nodes ? new Set(Object.values(c.selected_nodes)) : null;
    for (const n of c.graph._nodes) {
      if (!n || !n.pos || !n.size || n.flags?.pinned) continue;
      if (!(selSet?.has(n) || n.is_selected)) continue;
      const p = state._prevNodeStates.get(n);
      if (!p) continue;
      const moved = Math.abs(p.x - n.pos[0]) > 0.01 || Math.abs(p.y - n.pos[1]) > 0.01;
      const resized = Math.abs(p.w - n.size[0]) > 0.01 || Math.abs(p.h - n.size[1]) > 0.01;
      if (moved && !resized) { draggedNode = n; break; }
    }
  }

  // Refresh node cache for next tick (ref-keyed, see A2 note above)
  snapshotNodeStates(c);

  if (!draggedNode) {
    if (state.activeGuides.length) { state.activeGuides = []; c.setDirty?.(true, true); }
    return;
  }
  if (draggedNode.flags?.pinned) { resetDrag(); return; }

  // Resize guard: pointerdown snapshotted node sizes (_gestureSizes). If the
  // node's size changed since then this gesture is a resize, not a move —
  // the desired position below would be a ghost rect drifting away from the
  // real node, so bail (same guard the group path applies in handleGroupDrag).
  const _gSize = state._gestureSizes && draggedNode.size ? state._gestureSizes.get(draggedNode) : null;
  if (_gSize && (Math.abs(_gSize[0] - draggedNode.size[0]) > 0.01 || Math.abs(_gSize[1] - draggedNode.size[1]) > 0.01)) {
    resetDrag();
    return;
  }

  // Multi-select detection
  let multiNodes = null;
  {
    const sel = c.selected_nodes;
    if (sel) {
      const selVals = Object.values(sel);
      if (selVals.length > 1 && selVals.includes(draggedNode)) {
        const live = selVals.filter((n) => n && !(n.flags?.pinned));
        if (live.length > 1) multiNodes = live;
      }
    }
  }

  const scale = c.ds?.scale || 1;
  const snapGraph = state.snapDistPx / scale;

  // ── Multi-select drag ──
  if (multiNodes) {
    const sessionMatches = state.dragInfo?.multiSelect &&
      state.dragInfo.origNodes?.size === multiNodes.length &&
      multiNodes.every((n) => state.dragInfo.origNodes.has(n));
    if (!sessionMatches) {
      cancelPendingPosWrites();
      state._snappedThisDrag = false;
      clearGuides();
      const origPositions = new Map();
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const n of multiNodes) {
        origPositions.set(n, { x: n.pos[0], y: n.pos[1] });
        const r = nodeRect(n);
        minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
        maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h);
      }
      state.dragInfo = {
        node: draggedNode, cursorX: e.clientX, cursorY: e.clientY,
        multiSelect: true, origPositions,
        origBBox: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
        origNodes: new Set(multiNodes),   // node refs, not ids (A2)
        stickyMoveX: null, stickyMoveY: null,
      };
      return;
    }
    const di = state.dragInfo;
    const dxGraph = (e.clientX - di.cursorX) / scale;
    const dyGraph = (e.clientY - di.cursorY) / scale;
    const movingRect = { x: di.origBBox.x + dxGraph, y: di.origBBox.y + dyGraph, w: di.origBBox.w, h: di.origBBox.h };
    const movingE = rectEdges(movingRect);
    const movingX = [movingE.left, movingE.right, movingE.centerX];
    const movingY = [movingE.top, movingE.bottom, movingE.centerY];
    const stickyG = snapGraph * 1.5;
    const targets = alignTargets(c);
    let bestX = null, bestY = null, bestXRect = null, bestYRect = null;
    for (const tg of targets) {
      if (di.origNodes.has(tg.ref)) continue;
      const oRect = tg.rect;
      const dxc = Math.max(0, Math.max(oRect.x - (movingRect.x + movingRect.w), movingRect.x - (oRect.x + oRect.w)));
      const dyc = Math.max(0, Math.max(oRect.y - (movingRect.y + movingRect.h), movingRect.y - (oRect.y + oRect.h)));
      if (dxc > 2 * stickyG && dyc > 2 * stickyG) continue;
      const oE = rectEdges(oRect);
      const mx = findClosestSnap(movingX, [oE.left, oE.right, oE.centerX], snapGraph, di.stickyMoveX, stickyG);
      if (mx && (!bestX || Math.abs(mx.delta) < Math.abs(bestX.delta))) { bestX = mx; bestXRect = oRect; }
      const my = findClosestSnap(movingY, [oE.top, oE.bottom, oE.centerY], snapGraph, di.stickyMoveY, stickyG);
      if (my && (!bestY || Math.abs(my.delta) < Math.abs(bestY.delta))) { bestY = my; bestYRect = oRect; }
    }
    di.stickyMoveX = bestX ? bestX.target : null;
    di.stickyMoveY = bestY ? bestY.target : null;
    const finalDx = dxGraph + (bestX ? bestX.delta : 0);
    const finalDy = dyGraph + (bestY ? bestY.delta : 0);
    const snapActive = !!(bestX || bestY);
    if (!snapActive) {
      state._snappedThisDrag = false;
      cancelPendingPosWrites();
    }
    for (const n of di.origNodes) {
      const orig = di.origPositions.get(n);
      if (orig) applyNodePos(n, orig.x + finalDx, orig.y + finalDy, snapActive);
    }
    const finalBBox = { x: di.origBBox.x + finalDx, y: di.origBBox.y + finalDy, w: di.origBBox.w, h: di.origBBox.h };
    state.activeGuides = [];
    if (bestX && bestXRect) {
      const range = extendGuideRange("X", bestX.target,
        Math.min(finalBBox.y, bestXRect.y), Math.max(finalBBox.y + finalBBox.h, bestXRect.y + bestXRect.h),
        targets, (ref) => ref && di.origNodes.has(ref));
      pushGuide("X", bestX.target, range);
    }
    if (bestY && bestYRect) {
      const range = extendGuideRange("Y", bestY.target,
        Math.min(finalBBox.x, bestYRect.x), Math.max(finalBBox.x + finalBBox.w, bestYRect.x + bestYRect.w),
        targets, (ref) => ref && di.origNodes.has(ref));
      pushGuide("Y", bestY.target, range);
    }
    c.setDirty?.(true, true);
    return;
  }

  // ── Single-node drag ──
  // Initialise a fresh session if none exists, or the existing one is
  // multi-select / belongs to a different node (ref compare — A2).
  if (!state.dragInfo || state.dragInfo.multiSelect || state.dragInfo.node !== draggedNode) {
    cancelPendingPosWrites();
    state._snappedThisDrag = false;
    clearGuides();
    state.dragInfo = {
      node: draggedNode,
      posX: draggedNode.pos[0], posY: draggedNode.pos[1],
      cursorX: e.clientX, cursorY: e.clientY,
      multiSelect: false,
      stickyMoveX: null, stickyMoveY: null,
    };
    return; // baseline tick — no correction so the node never jumps on grab
  }

  const di = state.dragInfo;
  const desiredX = di.posX + (e.clientX - di.cursorX) / scale;
  const desiredY = di.posY + (e.clientY - di.cursorY) / scale;

  const collapsed = !!draggedNode.flags?.collapsed;
  const TH = window.LiteGraph?.NODE_TITLE_HEIGHT || 30;
  const titleH = collapsed ? TH : getTitleH(draggedNode);
  const w = collapsed ? (draggedNode._collapsed_width || window.LiteGraph?.NODE_COLLAPSED_WIDTH || 80) : draggedNode.size[0];
  const h = collapsed ? 0 : draggedNode.size[1];
  const movingRect = { x: desiredX, y: desiredY - titleH, w, h: h + titleH };
  const movingE = rectEdges(movingRect);
  const movingX = [movingE.left, movingE.right, movingE.centerX];
  const movingY = [movingE.top, movingE.bottom, movingE.centerY];

  const stickyG = snapGraph * 1.5;
  const targets = alignTargets(c);
  let bestX = null, bestY = null, bestXRect = null, bestYRect = null;
  for (const t of targets) {
    if (t.ref === draggedNode) continue;
    const oRect = t.rect;
    const dxc = Math.max(0, Math.max(oRect.x - (movingRect.x + movingRect.w), movingRect.x - (oRect.x + oRect.w)));
    const dyc = Math.max(0, Math.max(oRect.y - (movingRect.y + movingRect.h), movingRect.y - (oRect.y + oRect.h)));
    if (dxc > 2 * stickyG && dyc > 2 * stickyG) continue;
    const oE = rectEdges(oRect);
    const mx = findClosestSnap(movingX, [oE.left, oE.right, oE.centerX], snapGraph, di.stickyMoveX, stickyG);
    if (mx && (!bestX || Math.abs(mx.delta) < Math.abs(bestX.delta))) { bestX = mx; bestXRect = oRect; }
    const my = findClosestSnap(movingY, [oE.top, oE.bottom, oE.centerY], snapGraph, di.stickyMoveY, stickyG);
    if (my && (!bestY || Math.abs(my.delta) < Math.abs(bestY.delta))) { bestY = my; bestYRect = oRect; }
  }
  di.stickyMoveX = bestX ? bestX.target : null;
  di.stickyMoveY = bestY ? bestY.target : null;

  const fx = bestX ? desiredX + bestX.delta : desiredX;
  const fy = bestY ? desiredY + bestY.delta : desiredY;
  const snapActive = !!(bestX || bestY);
  if (!snapActive) {
    state._snappedThisDrag = false;
    cancelPendingPosWrites();
  }
  applyNodePos(draggedNode, fx, fy, snapActive);

  const finalRect = { x: fx, y: fy - titleH, w, h: h + titleH };
  state.activeGuides = [];
  if (bestX && bestXRect) {
    const range = extendGuideRange("X", bestX.target,
      Math.min(finalRect.y, bestXRect.y), Math.max(finalRect.y + finalRect.h, bestXRect.y + bestXRect.h),
      targets, (ref) => ref === draggedNode);
    pushGuide("X", bestX.target, range);
  }
  if (bestY && bestYRect) {
    const range = extendGuideRange("Y", bestY.target,
      Math.min(finalRect.x, bestYRect.x), Math.max(finalRect.x + finalRect.w, bestYRect.x + bestYRect.w),
      targets, (ref) => ref === draggedNode);
    pushGuide("Y", bestY.target, range);
  }
  c.setDirty?.(true, true);
  } catch (err) {
    // One malformed node (missing pos/size while loading, buggy plugin, …)
    // must not kill the whole drag-snap loop or spam one exception per
    // mousemove — abort this gesture and skip the tick (A4)
    resetDrag();
  }
}

// ── Draw hook ────────────────────────────────────────────────────────────────

let _drawHookInstalled = false;

function installDrawHook() {
  if (_drawHookInstalled) return;
  const proto = window.LGraphCanvas?.prototype;
  if (typeof proto?.drawFrontCanvas !== "function") {
    console.warn("[Node Alignment.Snap] LGraphCanvas.drawFrontCanvas not found — guides will not render");
    return;
  }
  const orig = proto.drawFrontCanvas;
  proto.drawFrontCanvas = function () {
    const ret = orig.apply(this, arguments);
    if (state.activeGuides.length === 0) return ret;
    const ctx = this.ctx;
    if (!ctx) return ret;
    const scale = this.ds?.scale || 1;
    const offset = this.ds?.offset || [0, 0];
    const overhang = 16;
    const toScreenX = (gx) => (gx + offset[0]) * scale;
    const toScreenY = (gy) => (gy + offset[1]) * scale;
    ctx.save();
    ctx.strokeStyle = BRAND;
    // 2px 虚线比 1px 实线醒目（用户反馈：1px 太细看不清）；屏幕像素坐标，
    // 不随画布缩放，虚线段长在任意缩放下观感一致
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (const g of state.activeGuides.slice(0, 8)) {
      if (g.axis === "X") {
        const x = toScreenX(g.value);
        ctx.moveTo(x, toScreenY(g.minPerp - overhang));
        ctx.lineTo(x, toScreenY(g.maxPerp + overhang));
      } else {
        const y = toScreenY(g.value);
        ctx.moveTo(toScreenX(g.minPerp - overhang), y);
        ctx.lineTo(toScreenX(g.maxPerp + overhang), y);
      }
    }
    ctx.stroke();
    ctx.restore();
    return ret;
  };
  _drawHookInstalled = true;
}

// ── Panel header button ──────────────────────────────────────────────────────

function injectToolbarCSS() {
  if (document.getElementById("hk-snap-css")) return;
  const style = document.createElement("style");
  style.id = "hk-snap-css";
  style.textContent = `
    .hk-snap-btn .hk-snap-icon { display:inline-block; width:18px; height:18px; }
    .hk-snap-btn .hk-snap-icon svg { width:18px; height:18px; }
    .hk-snap-btn:not(.hk-snap-on) { opacity:0.55; }
    .hk-snap-btn:not(.hk-snap-on):hover { opacity:0.8; }
    .hk-snap-btn.hk-snap-on { color:${BRAND} !important; }
    .hk-snap-btn.hk-snap-on:hover { filter:brightness(1.15); }
    .hk-header-actions .hk-snap-btn {
      background: rgba(139, 195, 243, 0.1);
      border: 1px solid rgba(139, 195, 243, 0.25);
      color: var(--hk-accent);
      cursor: pointer;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      transition: all 0.2s ease;
    }
    .hk-header-actions .hk-snap-btn .hk-snap-icon { width: 13px; height: 13px; }
    .hk-header-actions .hk-snap-btn .hk-snap-icon svg { width: 13px; height: 13px; display: block; }
    .hk-header-actions .hk-snap-btn:hover { background: rgba(139, 195, 243, 0.25); transform: scale(1.1); }
    .hk-header-actions .hk-snap-btn:active { transform: scale(0.92); }
  `;
  document.head.appendChild(style);
}

function updateToolbarTint() {
  if (state.toolbarBtn) state.toolbarBtn.classList.toggle("hk-snap-on", state.enabled);
  // Notify panel snap-toggle buttons
  state._panelCallbacks.forEach((cb) => { try { cb(); } catch (e) {} });
}

// ── Public API for panel integration ─────────────────────────────────────────
window.HkSnap = {
  toggle: toggleEnabled,
  isEnabled: () => state.enabled,
  onStateChange: (cb) => { if (typeof cb === "function") state._panelCallbacks.push(cb); },
  getSnapDist: () => state.snapDistPx,
  setSnapDist: (v) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 4 || n > 16) return;
    state.snapDistPx = n;
    const s = app.ui?.settings;
    if (s) s.setSettingValue(SETTING_SNAP_DIST, n);
  },
};

function mountToolbarButton() {
  if (state.toolbarBtn?.isConnected) return;
  // 挂进插件面板标题栏按钮组（hk-header-actions 首位）。main.js 的 setup 先建面板、
  // 再动态 import 本模块，正常到这一步标题栏已存在；短重试只兜异常时序，超时静默
  // 放弃（Alt+S 热键不受影响）
  const actions = document.querySelector(".hk-panel .hk-header-actions");
  if (!actions) {
    if (mountToolbarButton._tries == null) mountToolbarButton._tries = 0;
    if (++mountToolbarButton._tries > 20) return; // give up silently after ~5s
    setTimeout(mountToolbarButton, 250);
    return;
  }
  injectToolbarCSS();
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hk-snap-btn";
  const btnTitle = () => snapLang() === "zh"
    ? "节点对齐拖拽吸附开关（Alt+S，按住 Shift 可临时绕过）"
    : "Toggle Node Alignment drag snap (Alt+S, hold Shift to bypass)";
  btn.title = btnTitle();
  btn.setAttribute("aria-label", btnTitle());
  // Tooltip text is captured at mount; refresh lazily so a language toggle
  // in the Node Alignment panel (persisted to "hk-lang") is picked up
  // without a page reload.
  btn.addEventListener("mouseenter", () => { btn.title = btnTitle(); btn.setAttribute("aria-label", btnTitle()); });
  btn.innerHTML = `<span class="hk-snap-icon">${ICON_SVG}</span>`;
  btn.addEventListener("click", toggleEnabled);
  actions.prepend(btn);
  state.toolbarBtn = btn;
  updateToolbarTint();
}

function toggleEnabled() {
  const s = app.ui?.settings;
  if (!s) {
    // Fallback: toggle state directly + localStorage
    state.enabled = !state.enabled;
    try { localStorage.setItem("hk-snap-enabled", String(state.enabled)); } catch {}
    updateToolbarTint();
    return;
  }
  const next = !s.getSettingValue(SETTING_ENABLED);
  s.setSettingValue(SETTING_ENABLED, next);
  state.enabled = next;
  updateToolbarTint();
}
// forward declaration so window.HkSnap above sees the real function

// ── Keyboard shortcut: Alt+S ─────────────────────────────────────────────────

document.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "s" || e.key === "S")) {
    const el = e.target;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
    if (hasOpenExternalModal(el)) return;
    e.preventDefault();
    toggleEnabled();
  }
});

// ── Register extension ───────────────────────────────────────────────────────

app.registerExtension({
  name: "hk.snap",
  settings: [
    {
      id: SETTING_ENABLED,
      type: "hidden",
      defaultValue: false,
      onChange: (v) => {
        state.enabled = !!v;
        updateToolbarTint();
      },
    },
    {
      id: SETTING_SNAP_DIST,
      type: "hidden",
      defaultValue: 8,
      onChange: (v) => {
        const n = Number(v);
        if (Number.isFinite(n) && n >= 4 && n <= 16) state.snapDistPx = n;
      },
    },
  ],
  setup() {
    // Read current settings (onChange only fires on subsequent changes)
    const s = app.ui?.settings;
    if (s) {
      state.enabled = !!s.getSettingValue(SETTING_ENABLED);
      const d = Number(s.getSettingValue(SETTING_SNAP_DIST));
      if (Number.isFinite(d) && d >= 4 && d <= 16) state.snapDistPx = d;
    } else {
      // Fallback: localStorage
      try { state.enabled = localStorage.getItem("hk-snap-enabled") === "true"; } catch {}
    }
    // Install hooks
    window.addEventListener("pointermove", onWindowPointerMove, false);
    window.addEventListener("pointerdown", onWindowPointerDown, true);
    window.addEventListener("pointerup", onWindowPointerUpCapture, true);
    window.addEventListener("pointerup", onWindowPointerUpBubble, false);
    window.addEventListener("pointercancel", onWindowPointerCancelCapture, true);
    window.addEventListener("lostpointercapture", (e) => {
      if (state._activePointerId != null && e.pointerId === state._activePointerId) {
        if (!(e.buttons & 1)) endGesture();
        else suspendSnap(app.canvas);
      }
    }, true);
    window.addEventListener("blur", endGesture, false);
    installDrawHook();
    mountToolbarButton();
  },
});
