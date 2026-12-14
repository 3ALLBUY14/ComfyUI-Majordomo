// 连线彩色聚焦自检（node test/link-focus-check.mjs）
// 直接加载 js/link_focus.js 真实代码（轻量 stub 替代 ../../scripts/app.js），
// 覆盖：强制 #FFF 覆写拦截（解决点击节点连线仍变白）、深色外描边与加粗、
// 静态箭头/流动动画、方向过滤、1/2/全链路深度、数据类型原色、节点压暗、
// 槽位光环与对端节点外框、Alt 悬停临时透视、右键菜单、Reroute 与子图。
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const src = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "js", "link_focus.js"),
  "utf8"
);
const sharedSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "js", "shared.js"),
  "utf8"
).replace(/^export\s+/gm, "");

function createFakeCtx() {
  const ops = [];
  let dash = [];
  return {
    ops,
    globalAlpha: 1,
    strokeStyle: "#000",
    fillStyle: "#000",
    lineWidth: 3,
    lineCap: "butt",
    lineJoin: "miter",
    lineDashOffset: 0,
    save() { ops.push({ op: "save" }); },
    restore() { ops.push({ op: "restore" }); },
    beginPath() { ops.push({ op: "beginPath" }); },
    closePath() {},
    moveTo() {},
    lineTo() {},
    translate() {},
    rotate() {},
    arc(x, y, r) { ops.push({ op: "arc", x, y, r }); },
    rect(x, y, w, h) { ops.push({ op: "rect", x, y, w, h }); },
    roundRect(x, y, w, h, r) { ops.push({ op: "roundRect", x, y, w, h, r }); },
    setLineDash(d) { dash = Array.isArray(d) ? [...d] : []; },
    getLineDash() { return [...dash]; },
    stroke() {
      ops.push({
        op: "stroke",
        strokeStyle: this.strokeStyle,
        lineWidth: this.lineWidth,
        alpha: this.globalAlpha,
        dash: [...dash],
      });
    },
    fill() {
      ops.push({
        op: "fill",
        fillStyle: this.fillStyle,
        alpha: this.globalAlpha,
      });
    },
  };
}

function createHarness() {
  const settingsStore = new Map();
  let registeredExt = null;

  class FakeLGraphCanvas {
    constructor(graph) {
      this.graph = graph;
      this.ctx = createFakeCtx();
      this.ds = { scale: 1, offset: [0, 0] };
      this.selected_nodes = {};
      this.selected_group = null;
      this.selected_groups = null;
      this.selectedItems = null;
      this.highlighted_links = {};
      this.node_over = null;
      this.graph_mouse = [0, 0];
      this.links_render_mode = 2; // SPLINE_LINK
      this.link_marker_shape = 0; // None (so static chevron draws)
      this.dirty_canvas = false;
      this.dirty_bgcanvas = false;
      this._renderCalls = [];
      this._nodeDrawAlphas = new Map();
      this._forceWhiteInsideRenderLink = false;
      this._throwOnLinkId = null;
      this._draggingWire = false;
    }
    setDirty(fg, bg) {
      if (fg) this.dirty_canvas = true;
      if (bg) this.dirty_bgcanvas = true;
    }
    drawFrontCanvas() {
      this.drawConnections(this.ctx);
      const nodes = this.graph?._nodes || [];
      for (const n of nodes) {
        this.drawNode(n, this.ctx);
      }
    }
    drawConnections(ctx) {
      const links = this.graph?.links;
      const iter = links instanceof Map ? links.values() : Object.values(links || {});
      for (const l of iter) {
        const defaultColor = this.highlighted_links[l.id] ? "#FFF" : "#888";
        this.renderLink(ctx, [0, 0], [200, 0], l, false, false, defaultColor);
      }
      if (this._draggingWire) {
        this.renderLink(ctx, [0, 0], [100, 50], null, false, false, "#AAA");
      }
    }
    renderLink(ctx, a, b, link, skip_border, flow, color) {
      // Simulate modern ComfyUI_frontend forcing "#ffffff" internally (e.g. via node.selected)
      // EVEN IF caller passed a custom color and cleared highlighted_links!
      const strokesBefore = ctx.ops.length;
      const isForcedWhite = this._forceWhiteInsideRenderLink && link != null && (
        this.selected_nodes[link.origin_id] || this.selected_nodes[link.target_id]
      );
      const wireColor = isForcedWhite ? "#ffffff" : (this.highlighted_links[link?.id] ? "#FFF" : color);

      // Draw main wire stroke (and simulate midpoint fill)
      ctx.lineWidth = 3;
      ctx.strokeStyle = wireColor;
      ctx.stroke();
      ctx.fillStyle = wireColor;
      ctx.fill();

      const recordedStrokes = ctx.ops.slice(strokesBefore).filter((o) => o.op === "stroke");
      const recordedFills = ctx.ops.slice(strokesBefore).filter((o) => o.op === "fill");
      this._renderCalls.push({
        link,
        passedColor: color,
        alpha: ctx.globalAlpha,
        strokes: recordedStrokes,
        fills: recordedFills,
      });

      if (link && link.id === this._throwOnLinkId) {
        throw new Error("simulated render failure");
      }
    }
    drawNode(node, ctx) {
      this._nodeDrawAlphas.set(node.id, ctx.globalAlpha);
    }
    getCanvasMenuOptions() {
      return [{ content: "Existing Canvas Item" }];
    }
    getNodeMenuOptions() {
      return [{ content: "Existing Node Item" }];
    }
  }

  FakeLGraphCanvas.link_type_colors = {
    IMAGE: "#64B5F6",
    LATENT: "#FF9CF9",
    MODEL: "#B39DDB",
  };

  const fakeCanvas = new FakeLGraphCanvas(null);
  const app = {
    canvas: fakeCanvas,
    graph: null,
    ui: {
      settings: {
        getSettingValue: (id) => settingsStore.get(id),
        setSettingValue: (id, v) => {
          settingsStore.set(id, v);
          const def = registeredExt?.settings?.find((s) => s.id === id);
          if (def?.onChange) def.onChange(v);
        },
      },
    },
    registerExtension(ext) {
      registeredExt = ext;
      for (const s of ext.settings || []) {
        if (!settingsStore.has(s.id)) settingsStore.set(s.id, s.defaultValue);
      }
    },
  };

  const docListeners = new Map();
  const winListeners = new Map();
  const fakeWindow = {
    LGraphCanvas: FakeLGraphCanvas,
    LiteGraph: {
      NODE_TITLE_HEIGHT: 30,
      STRAIGHT_LINK: 0,
      LINEAR_LINK: 1,
      SPLINE_LINK: 2,
      LEFT: 1,
      RIGHT: 2,
      UP: 3,
      DOWN: 4,
      LinkMarkerShape: { None: 0, Circle: 1, Arrow: 2 },
    },
    HkLinkFocus: null,
    innerWidth: 1920,
    innerHeight: 1080,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
  };

  const makeFakeEl = () => ({
    style: { setProperty() {}, getPropertyValue: () => "" },
    dataset: {},
    innerHTML: "",
    textContent: "",
    isConnected: true,
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {},
    addEventListener() {},
    querySelector: () => null,
    contains: () => false,
    getBoundingClientRect: () => ({ left: 100, right: 124, top: 10, bottom: 34 }),
    remove() {},
  });

  const fakeDocument = {
    visibilityState: "visible",
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    querySelector: () => null,
    getElementById: () => null,
    head: { appendChild() {} },
    body: { appendChild() {} },
    createElement: makeFakeEl,
  };

  const body = src.replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "");
  const sharedBundle = `const __hkShared = (() => {\n${sharedSrc}\nreturn { HK_UI_SELECTOR, detectLocale, isVisibleExternalModalEl, hasOpenExternalModal, matchShortcut, formatShortcut, createShortcutRecorderSettingType };\n})();\nconst { HK_UI_SELECTOR: _LF_UI_SEL, detectLocale, isVisibleExternalModalEl: _sharedVisibleModalEl, hasOpenExternalModal: _sharedOpenExternalModal, matchShortcut, formatShortcut, createShortcutRecorderSettingType } = __hkShared;\n`;
  const exported = new Function(
    "app", "window", "document", "localStorage", "requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout",
    sharedBundle +
      body +
      "\nreturn { LINK_PALETTE, PALETTE_PRESETS, DEFAULT_CONFIG, state, sanitizeConfig, getActivePalette, getSystemLinkModes, getSystemLinkRenderMode, setSystemLinkRenderMode, shouldShowBadge, readMainPanelOpacity, collectSelection, buildFocusData, resolveFocusColor, computeLinkArrows, computeLinkMidpoint, computeSidePopoverPos, collectFallbackSlotEndpoints, toggleEnabled, updateConfig };"
  )(
    app,
    fakeWindow,
    fakeDocument,
    { getItem: (k) => (k === "hk-panel-opacity" ? "0.35" : "zh"), setItem() {} },
    () => 1,
    () => {},
    () => 0,
    () => {}
  );

  registeredExt.setup();
  return { app, FakeLGraphCanvas, fakeCanvas, fakeWindow, docListeners, winListeners, ...exported };
}

function makeGraph({ nodes, edges, useMap = false, stringLinkKeys = false }) {
  const nodeList = nodes.map((spec) => {
    const n = typeof spec === "object" ? { ...spec } : { id: spec };
    n.pos = n.pos || [0, 0];
    n.size = n.size || [120, 60];
    n.inputs = n.inputs || [];
    n.outputs = n.outputs || [];
    return n;
  });
  const byId = new Map(nodeList.map((n) => [n.id, n]));
  const links = useMap ? new Map() : {};
  let nextLinkId = 1;

  for (const e of edges) {
    const [fromId, toId, opts = {}] = e;
    const lid = opts.id ?? nextLinkId++;
    const fromSlot = opts.fromSlot ?? 0;
    const toSlot = opts.toSlot ?? 0;
    const srcNode = byId.get(fromId);
    const dstNode = byId.get(toId);
    while (srcNode.outputs.length <= fromSlot) srcNode.outputs.push({ links: [] });
    while (dstNode.inputs.length <= toSlot) dstNode.inputs.push({ link: null });
    srcNode.outputs[fromSlot].links.push(lid);
    dstNode.inputs[toSlot].link = lid;
    const linkObj = {
      id: stringLinkKeys ? String(lid) : lid,
      origin_id: fromId,
      origin_slot: fromSlot,
      target_id: toId,
      target_slot: toSlot,
      type: opts.type || "IMAGE",
    };
    const key = stringLinkKeys ? String(lid) : lid;
    if (useMap) links.set(key, linkObj);
    else links[key] = linkObj;
  }

  return {
    _nodes: nodeList,
    links,
    getNodeById: (id) => byId.get(id) || byId.get(Number(id)) || null,
    getNodeOnPos: (x, y) => nodeList.find((n) => x >= n.pos[0] && x <= n.pos[0] + n.size[0] && y >= n.pos[1] && y <= n.pos[1] + n.size[1]) || null,
    byId,
  };
}

const h = createHarness();

// 1) Default state is OFF with expected defaults
assert.equal(h.state.enabled, false, "默认必须关闭");
assert.equal(h.state.config.direction, "both");
assert.equal(h.state.config.colorMode, "distinct");
assert.equal(h.state.config.depth, 1);
assert.equal(h.state.config.indicator, "arrow");

// 2) CRITICAL REGRESSION: even when ComfyUI internally forces ctx.strokeStyle = "#ffffff"
//    (ignoring color arg), our hook MUST enforce focusColor + dark underlay + +1.2px width!
{
  const g = makeGraph({
    nodes: [
      { id: 1, pos: [0, 0] },
      { id: 2, pos: [300, 0] },
      { id: 3, pos: [300, 120] },
      { id: 4, pos: [600, 120] },
    ],
    edges: [
      [1, 2, { id: 10, fromSlot: 0, type: "IMAGE" }],
      [1, 3, { id: 11, fromSlot: 0, type: "IMAGE" }],
      [3, 4, { id: 99, fromSlot: 0, type: "LATENT" }], // unrelated to node 1 at depth=1
    ],
    stringLinkKeys: true, // also verify "10" vs 10 normalization!
  });

  const c = h.fakeCanvas;
  c.graph = g;
  c.selected_nodes = { 1: g.byId.get(1) };
  c.highlighted_links = { 10: true, 11: true };
  c._forceWhiteInsideRenderLink = true;
  c._draggingWire = true;

  h.fakeWindow.HkLinkFocus.toggle(); // ON
  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c._nodeDrawAlphas.clear();
  c.drawFrontCanvas();

  const call10 = c._renderCalls.find((r) => Number(r.link?.id) === 10);
  const call11 = c._renderCalls.find((r) => Number(r.link?.id) === 11);
  const call99 = c._renderCalls.find((r) => Number(r.link?.id) === 99);
  const callDrag = c._renderCalls.find((r) => r.link === null);

  // Underlay stroke (dark) + colored stroke (+1.2px) — NEVER "#ffffff"!
  assert.equal(call10.strokes.length, 2, "应自动补深色对比外描边 + 彩色主线");
  assert.equal(call10.strokes[0].strokeStyle, "rgba(8, 10, 16, 0.82)");
  assert.equal(call10.strokes[1].strokeStyle, h.LINK_PALETTE[0], "必须彻底覆盖内部强制 #ffffff");
  assert.ok(Math.abs(call10.strokes[1].lineWidth - 4.2) < 1e-6, "聚焦连线应加粗 +1.2px");
  assert.equal(call10.fills[0].fillStyle, h.LINK_PALETTE[0], "中点标记 fill 也必须同步彩色");

  assert.equal(call11.strokes[1].strokeStyle, h.LINK_PALETTE[1], "一分二第二根线必须不同色");
  assert.ok(Math.abs(call99.alpha - h.state.config.dimLinkAlpha) < 1e-6, "无关连线按配置压暗");
  assert.equal(callDrag.alpha, 1, "拖拽中的新线绝不压暗");
  assert.equal(c.highlighted_links[10], true, "绘制结束后原样恢复 highlighted_links");

  // Unrelated node 4 should be dimmed; selected node 1 & peers 2, 3 stay bright!
  assert.equal(c._nodeDrawAlphas.get(1), 1, "选中节点保持不透明");
  assert.equal(c._nodeDrawAlphas.get(2), 1, "关联对端节点保持不透明");
  assert.equal(c._nodeDrawAlphas.get(3), 1, "关联对端节点保持不透明");
  assert.ok(Math.abs(c._nodeDrawAlphas.get(4) - h.state.config.dimNodeAlpha) < 1e-6, "无关节点应按配置轻度压暗");

  // Post-node overlay drew luminous endpoint rings (arc) and neon peer-node halos (roundRect)
  const arcs = c.ctx.ops.filter((o) => o.op === "arc");
  const halos = c.ctx.ops.filter((o) => o.op === "roundRect");
  assert.ok(arcs.length >= 6, "镂空发光槽位光环应绘制多层外晕 + 锐利主环");
  assert.ok(halos.length >= 8, "两个对端节点在霓虹发光模式下应绘制多层柔光 + 核心框");

  // Context stroke/fill must be cleanly restored (no leftover own properties)
  assert.equal(Object.prototype.hasOwnProperty.call(c.ctx, "stroke"), true); // fake ctx has own stroke
  assert.equal(c.ctx.globalAlpha, 1);

  // Exception recovery test
  c._throwOnLinkId = "10";
  c.ctx.globalAlpha = 0.75;
  assert.throws(() => c.drawFrontCanvas(), /simulated render failure/);
  assert.equal(c.ctx.globalAlpha, 0.75, "异常时 globalAlpha 恢复");
  assert.equal(c.highlighted_links[10], true, "异常时 highlighted_links 恢复");
  c._throwOnLinkId = null;
  c._draggingWire = false;
  c._forceWhiteInsideRenderLink = false;
}

// 3) Direction filter (in / out / both) + multi-hop depth (1 / 2 / full) + Reroute 0-hop
{
  const g = makeGraph({
    nodes: [
      { id: 1 },
      { id: 2 },
      { id: 3, type: "Reroute" },
      { id: 4 }, // selected node
      { id: 5 },
      { id: 6 },
    ],
    edges: [
      [1, 2, { id: 101 }], // 2 hops upstream of 4
      [2, 3, { id: 102 }], // 1 hop upstream via Reroute
      [3, 4, { id: 103 }],
      [4, 5, { id: 104 }], // 1 hop downstream of 4
      [5, 6, { id: 105 }], // 2 hops downstream of 4
    ],
    useMap: true,
  });

  // 1-hop upstream only: {102, 103} (Reroute counts as 0 hops!)
  const in1 = h.buildFocusData(g, new Set([g.byId.get(4)]), null, { ...h.DEFAULT_CONFIG, direction: "in", depth: 1 }, h.fakeCanvas);
  assert.deepEqual([...in1.colorByLinkId.keys()].sort((a, b) => a - b), [102, 103]);
  assert.equal(in1.colorByLinkId.get(102), in1.colorByLinkId.get(103), "Reroute 串联段同色");

  // 1-hop downstream only: {104}
  const out1 = h.buildFocusData(g, new Set([g.byId.get(4)]), null, { ...h.DEFAULT_CONFIG, direction: "out", depth: 1 }, h.fakeCanvas);
  assert.deepEqual([...out1.colorByLinkId.keys()], [104]);

  // 2-hop both: {101, 102, 103, 104, 105}
  const both2 = h.buildFocusData(g, new Set([g.byId.get(4)]), null, { ...h.DEFAULT_CONFIG, direction: "both", depth: 2 }, h.fakeCanvas);
  assert.deepEqual([...both2.colorByLinkId.keys()].sort((a, b) => a - b), [101, 102, 103, 104, 105]);

  // Full lineage upstream from 6: all 5 links
  const fullUp = h.buildFocusData(g, new Set([g.byId.get(6)]), null, { ...h.DEFAULT_CONFIG, direction: "in", depth: 0 }, h.fakeCanvas);
  assert.deepEqual([...fullUp.colorByLinkId.keys()].sort((a, b) => a - b), [101, 102, 103, 104, 105]);
}

// 4) Native data-type color mode ("type")
{
  const g = makeGraph({
    nodes: [1, 2, 3],
    edges: [
      [1, 2, { id: 201, type: "IMAGE" }],
      [1, 3, { id: 202, fromSlot: 1, type: "LATENT" }],
    ],
  });
  const res = h.buildFocusData(g, new Set([g.byId.get(1)]), null, { ...h.DEFAULT_CONFIG, colorMode: "type" }, h.fakeCanvas);
  assert.equal(res.colorByLinkId.get(201), "#64B5F6", "数据类型模式 IMAGE 应取原生类型色");
  assert.equal(res.colorByLinkId.get(202), "#FF9CF9", "数据类型模式 LATENT 应取原生类型色");
}

// 5) Flow animation mode strokes dashed highlight pass AND still draws bold directional arrows
{
  const g = makeGraph({
    nodes: [1, 2],
    edges: [[1, 2, { id: 301 }]],
  });
  const c = h.fakeCanvas;
  c.graph = g;
  c.selected_nodes = { 1: g.byId.get(1) };
  c.link_marker_shape = 2; // even with ComfyUI native Arrow ON, bold arrows must still draw!
  h.updateConfig({ indicator: "flow", dimNodeAlpha: 1.0 });
  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c.drawFrontCanvas();
  const call301 = c._renderCalls[0];
  assert.equal(call301.strokes.length, 3, "流动模式应绘制：深色外描边 + 彩色主线 + 流动虚线");
  assert.deepEqual(call301.strokes[2].dash, [7, 15], "流动虚线参数正确");
  const whiteCoreFill = c.ctx.ops.find((o) => o.op === "fill" && o.fillStyle === "rgba(255, 255, 255, 0.62)");
  assert.ok(whiteCoreFill, "流动模式下也必须同时绘制高对比亮心方向箭头（且不被系统 Arrow 屏蔽）");
  c.link_marker_shape = 0;
  h.updateConfig({ ...h.DEFAULT_CONFIG }); // reset back to arrow
}

// 6) Hover-Peek mode (no Alt key needed): hover highlights when unselected; click locks selection
{
  const g = makeGraph({
    nodes: [
      { id: 1, pos: [10, 10], size: [100, 60] },
      { id: 2, pos: [260, 10], size: [100, 60] },
      { id: 3, pos: [500, 10], size: [100, 60] },
    ],
    edges: [
      [1, 2, { id: 401 }],
      [2, 3, { id: 402 }],
    ],
  });
  const c = h.fakeCanvas;
  c.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }) };
  c.graph = g;
  c.selected_nodes = {};
  c.selectedItems = new Set();
  if (!h.state.enabled) h.fakeWindow.HkLinkFocus.toggle();
  h.updateConfig({ hoverPeek: true });

  const pointermoves = h.winListeners.get("pointermove") || [];
  assert.ok(pointermoves.length > 0);

  // Move cursor over node 1 (pos [10..110, -20..70]) -> highlights link 401, dims 402
  pointermoves[0]({ clientX: 50, clientY: 30, target: { closest: () => null } });
  assert.equal(h.state.hoverNodeId, 1, "悬停到节点 1 时应命中节点 1");

  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c.drawFrontCanvas();
  const c401 = c._renderCalls.find((r) => r.link.id === 401);
  const c402 = c._renderCalls.find((r) => r.link.id === 402);
  assert.equal(c401.strokes[1].strokeStyle, h.LINK_PALETTE[0], "悬停透视应高亮悬停节点的连线");
  assert.ok(Math.abs(c402.alpha - h.state.config.dimLinkAlpha) < 1e-6, "悬停透视应压暗无关连线");

  // Click/select node 3 -> selection locks to node 3 even while cursor is still over node 1!
  c.selected_nodes = { 3: g.byId.get(3) };
  c.selectedItems = new Set([g.byId.get(3)]);
  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c.drawFrontCanvas();
  assert.equal(c._renderCalls.find((r) => r.link.id === 402).strokes[1].strokeStyle, h.LINK_PALETTE[0], "点击选中节点后必须锁定选区不被悬停抢走");

  // Clear selection + move to empty canvas -> restores native rendering
  c.selected_nodes = {};
  c.selectedItems = new Set();
  pointermoves[0]({ clientX: 900, clientY: 500, target: { closest: () => null } });
  assert.equal(h.state.hoverNodeId, null);
  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c.drawFrontCanvas();
  assert.equal(c._renderCalls[1].alpha, 1, "移出节点后画布完全恢复原样");

  // Move cursor onto a Layer-2 modal over node 1 (even while graph_mouse / node_over still point at node 1) -> must clear hover focus and not resurrect from graph_mouse/node_over
  pointermoves[0]({ clientX: 50, clientY: 30, target: { closest: () => null } });
  assert.equal(h.state.hoverNodeId, 1);
  c.graph_mouse = [50, 30];
  c.node_over = g.byId.get(1);
  pointermoves[0]({
    clientX: 50,
    clientY: 30,
    target: { tagName: "CANVAS", closest: (s) => (s.includes("p-dialog") ? {} : null) },
  });
  assert.equal(h.state.hoverNodeId, null, "移入第二层弹窗后应立即清除悬停节点");
  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c.drawFrontCanvas();
  assert.equal(c._renderCalls[1].alpha, 1, "弹窗激活期间不得通过旧 graph_mouse 或 node_over 复活底层悬停高亮");
  c.node_over = null;

  // Real DOM canvas + parent container + full browser composedPath ending in [documentElement, document, window] must NOT throw TypeError on container.contains(window)
  const fakeContainer = {
    tagName: "DIV",
    contains(el) {
      if (!el || typeof el.tagName !== "string") {
        throw new TypeError("Failed to execute 'contains' on 'Node': parameter 1 is not of type 'Node'.");
      }
      return el === realCanvas;
    },
  };
  const realCanvas = {
    tagName: "CANVAS",
    parentElement: fakeContainer,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }),
    closest: () => null,
  };
  c.canvas = realCanvas;
  pointermoves[0]({
    clientX: 50,
    clientY: 30,
    buttons: 0,
    target: realCanvas,
    composedPath: () => [realCanvas, fakeContainer, { tagName: "HTML" }, {}, h.fakeWindow],
  });
  assert.equal(h.state.hoverNodeId, 1, "真实 DOM canvas 完整 composedPath（含 document/window）悬停不得抛 TypeError 且应正常命中节点");

  h.updateConfig({ hoverPeek: false });
}

// 7) Context menu injection on both canvas & node menus
{
  const cm = h.fakeCanvas.getCanvasMenuOptions();
  const nm = h.fakeCanvas.getNodeMenuOptions();
  assert.ok(cm.some((item) => item && item.has_submenu && item.content.includes("连线彩色聚焦")), "画布右键菜单应包含子菜单");
  assert.ok(nm.some((item) => item && item.has_submenu && item.content.includes("连线彩色聚焦")), "节点右键菜单应包含子菜单");
}

// 8) Native Reroute ID collision safety + Midpoint calculation across Spline/Linear/Straight
{
  const g = makeGraph({
    nodes: [1, 2, 3, 4],
    edges: [
      [1, 2, { id: 1 }],
      [3, 4, { id: 2 }],
    ],
    useMap: true,
  });
  const data = h.buildFocusData(g, new Set([g.byId.get(1)]), null, h.DEFAULT_CONFIG, h.fakeCanvas);
  assert.equal(h.resolveFocusColor(data.colorByLinkId, { id: 1, linkIds: new Set([2]) }), null, "原生 Reroute ID 不得与 LLink ID 撞车");
  assert.equal(h.resolveFocusColor(data.colorByLinkId, { id: 99, linkIds: new Set([1, 2]) }), data.colorByLinkId.get(1));

  const mSpline = h.computeLinkMidpoint([0, 0], [200, 0], 2);
  const mStraight = h.computeLinkMidpoint([0, 0], [200, 200], 0); // STRAIGHT_LINK = orthogonal 90°
  const mLinear = h.computeLinkMidpoint([0, 0], [200, 100], 1);   // LINEAR_LINK = direct diagonal
  assert.ok(mSpline && Math.abs(mSpline.x - 100) < 1e-6);
  assert.ok(mStraight && Math.abs(mStraight.angle - Math.PI * 0.5) < 1e-6, "STRAIGHT_LINK(0) 直角中段垂直向下");
  assert.ok(mLinear && Math.abs(mLinear.x - 100) < 1e-6 && Math.abs(mLinear.y - 50) < 1e-6);
  assert.ok(Math.abs(mLinear.angle - Math.atan2(100, 200)) < 1e-6, "LINEAR_LINK(1) 直线应沿对角角度");
  assert.equal(h.computeLinkMidpoint([0, 0], [20, 0], 2), null, "极短连线不绘制箭头防拥挤");

  // Long wire generates multiple evenly distributed arrows
  const multiStraight = h.computeLinkArrows([0, 0], [600, 400], 0);
  const multiSpline = h.computeLinkArrows([0, 0], [600, 200], 2);
  assert.ok(multiStraight.length >= 2, "长直角连线应沿路径分布多个方向箭头");
  assert.ok(multiSpline.length >= 2, "长曲线连线应沿路径分布多个方向箭头");
}

// 9) Config sanitization bounds
{
  const clean = h.sanitizeConfig({
    direction: "bad", depth: 99, dimLinkAlpha: -5, dimNodeAlpha: 9, indicator: "weird", badgeMode: "bad",
    lineBoost: 99, peerHaloStyle: "bad", peerHaloWidth: 99, glowIntensity: 5, slotRingSize: 1,
    arrowSize: 1, flowSpeed: 99, unrelatedStyle: "nope", palettePreset: "unknown",
  });
  assert.deepEqual(clean, {
    direction: "both",
    colorMode: "distinct",
    depth: 1,
    dimLinkAlpha: 0,
    dimNodeAlpha: 1,
    indicator: "arrow",
    hoverPeek: false,
    badgeMode: "on",
    lineBoost: 3.0,
    showBorder: true,
    showSlotRings: true,
    showPeerHalo: true,
    peerHaloStyle: "glow",
    peerHaloWidth: 5.0,
    glowIntensity: 1.0,
    slotRingSize: 5.0,
    unrelatedStyle: "dim",
    palettePreset: "neon",
    customPalette: null,
    arrowSize: 5.0,
    flowSpeed: 2.5,
  });
}

// 10) CRITICAL REGRESSION: Group -> Node selection switch (stale canvas.selected_group must NOT stick)
{
  const g = makeGraph({
    nodes: [
      { id: 1, pos: [20, 20], size: [100, 50] },
      { id: 2, pos: [150, 20], size: [100, 50] },
      { id: 3, pos: [500, 20], size: [100, 50] },
      { id: 4, pos: [700, 20], size: [100, 50] },
    ],
    edges: [
      [1, 2, { id: 601 }],
      [3, 4, { id: 602 }],
    ],
  });
  const grp = { pos: [0, 0], size: [280, 120], _nodes: [g.byId.get(1), g.byId.get(2)], recomputeInsideNodes() {}, selected: true };

  // 10a) Click group only -> selects group nodes [1, 2]
  const selGroup = h.collectSelection({ selected_nodes: {}, selected_group: grp, selectedItems: new Set([grp]) }, g);
  assert.deepEqual([...selGroup.nodes].map((n) => n.id).sort(), [1, 2]);

  // 10b) Then click node 3 (modern ComfyUI: selectedItems updated, stale selected_group still set!)
  const selModernNode = h.collectSelection({
    selected_nodes: { 3: g.byId.get(3) },
    selected_group: grp,
    selectedItems: new Set([g.byId.get(3)]),
  }, g);
  assert.deepEqual([...selModernNode.nodes].map((n) => n.id), [3], "点组后再点节点必须立刻切到节点的线（modern selectedItems）");

  // 10c) Legacy LiteGraph: no selectedItems, stale selected_group still set while selected_nodes has node 3
  const selLegacyNode = h.collectSelection({
    selected_nodes: { 3: g.byId.get(3) },
    selected_group: grp,
    selectedItems: null,
  }, g);
  assert.deepEqual([...selLegacyNode.nodes].map((n) => n.id), [3], "点组后再点节点必须立刻切到节点的线（legacy fallback）");

  // 10d) Deselected group (`selected: false`) with empty selected_nodes -> empty selection
  const selNone = h.collectSelection({
    selected_nodes: {},
    selected_group: { ...grp, selected: false },
    selectedItems: new Set(),
  }, g);
  assert.equal(selNone.nodes.size, 0, "取消选中分组后不得继续高亮旧分组");
}

// 11) Side popover placement: NEVER overlaps .hk-panel (auto flips right -> left)
{
  // Panel on left -> opens strictly outside panel right edge
  const rightPos = h.computeSidePopoverPos(null, { left: 100, right: 400, top: 80, bottom: 580 }, 264, 320, 1920, 1080);
  assert.ok(rightPos.left >= 410, "面板左侧时浮窗必须弹在面板右侧外部不遮挡");

  // Panel near right edge -> flips strictly outside panel left edge
  const leftPos = h.computeSidePopoverPos(null, { left: 1580, right: 1880, top: 80, bottom: 580 }, 264, 320, 1920, 1080);
  assert.ok(leftPos.left + 264 <= 1570, "面板靠右时浮窗必须自动翻到面板左侧外部不遮挡");
}

// 12) Custom effects: lineBoost, showBorder=false, showSlotRings=false, showPeerHalo=false, unrelatedStyle="gray", palettes
{
  const g = makeGraph({
    nodes: [
      { id: 1, pos: [0, 0] },
      { id: 2, pos: [300, 0] },
      { id: 3, pos: [600, 0] },
    ],
    edges: [
      [1, 2, { id: 701 }],
      [2, 3, { id: 702 }],
    ],
  });
  const c = h.fakeCanvas;
  c.graph = g;
  c.selected_nodes = { 1: g.byId.get(1) };
  c.selectedItems = new Set([g.byId.get(1)]);
  if (!h.state.enabled) h.fakeWindow.HkLinkFocus.toggle();

  // Custom palette + custom lineBoost + border/rings/halo OFF + neutral gray unrelated links
  const customPal = ["#123456", "#654321", "#ABCDEF", "#FEDCBA"];
  h.updateConfig({
    lineBoost: 2.4,
    showBorder: false,
    showSlotRings: false,
    showPeerHalo: false,
    unrelatedStyle: "gray",
    palettePreset: "custom",
    customPalette: customPal,
  });

  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c.drawFrontCanvas();

  const call701 = c._renderCalls.find((r) => r.link.id === 701);
  const call702 = c._renderCalls.find((r) => r.link.id === 702);

  assert.equal(call701.strokes.length, 1, "关闭深色描边后应只绘制彩色主线");
  assert.equal(call701.strokes[0].strokeStyle, "#123456", "应应用自定义调色板首色");
  assert.ok(Math.abs(call701.strokes[0].lineWidth - 5.4) < 1e-6, "自定义线宽加粗 +2.4px 应精确生效");
  assert.equal(call702.strokes[0].strokeStyle, "#E2E8F0", "无关连线切换淡灰模式应转为中性淡灰/白");
  assert.equal(c.ctx.ops.filter((o) => o.op === "arc").length, 0, "关闭槽位光环后不得绘制圆环");
  assert.equal(c.ctx.ops.filter((o) => o.op === "roundRect").length, 0, "关闭对端外框后不得绘制外框");

  // Built-in preset switch ("pastel")
  h.updateConfig({ palettePreset: "pastel" });
  assert.equal(h.getActivePalette(h.state.config)[0], h.PALETTE_PRESETS.pastel[0]);

  h.updateConfig({ ...h.DEFAULT_CONFIG });
}

// 13) Panel opacity sync, 3-state corner badge, peer dashed/glow style & slot fallback
{
  // Main panel opacity synced from localStorage ("0.35")
  assert.ok(Math.abs(h.readMainPanelOpacity() - 0.35) < 1e-6, "应同步主面板保存的透明度");

  // 3-state corner badge visibility
  assert.equal(h.shouldShowBadge(false, "always"), true, "始终常驻模式在关闭时也必须显示");
  assert.equal(h.shouldShowBadge(true, "always"), true);
  assert.equal(h.shouldShowBadge(false, "on"), false, "仅开启模式在关闭时隐藏");
  assert.equal(h.shouldShowBadge(true, "on"), true);
  assert.equal(h.shouldShowBadge(true, "hidden"), false, "隐藏模式即使开启也不显示");

  // Dashed peer frame style + custom width + custom slotRingSize
  const g = makeGraph({
    nodes: [
      { id: 1, pos: [0, 0], getConnectionPos: (isIn, slot, out) => { out[0] = 120; out[1] = 20; return out; } },
      { id: 2, pos: [300, 0], getConnectionPos: (isIn, slot, out) => { out[0] = 300; out[1] = 20; return out; } },
    ],
    edges: [[1, 2, { id: 801 }]],
  });
  const fb = h.collectFallbackSlotEndpoints(g, new Map([[801, "#00E5FF"]]));
  assert.equal(fb.length, 2, "getConnectionPos 兜底应提取出起止两个槽位坐标");
  assert.deepEqual([fb[0].x, fb[1].x], [120, 300]);

  const c = h.fakeCanvas;
  c.graph = g;
  c.selected_nodes = { 1: g.byId.get(1) };
  c.selectedItems = new Set([g.byId.get(1)]);
  h.updateConfig({ peerHaloStyle: "dashed", peerHaloWidth: 4.0, glowIntensity: 0.8, slotRingSize: 10.0 });
  c.ctx = createFakeCtx();
  c._renderCalls = [];
  c.drawFrontCanvas();
  const dashedStroke = c.ctx.ops.find((o) => o.op === "stroke" && o.dash && o.dash[0] === 8);
  assert.ok(dashedStroke, "虚线框模式应绘制 [8, 5] 虚线外框");
  assert.ok(Math.abs(dashedStroke.lineWidth - 4.0) < 1e-6, "自定义外框粗细 4.0px 应生效");
  const slotArc = c.ctx.ops.find((o) => o.op === "arc" && Math.abs(o.r - 10.0) < 1e-6);
  assert.ok(slotArc, "自定义槽位光环大小 10.0px 应生效");

  h.updateConfig({ ...h.DEFAULT_CONFIG });
}

// 14) Native Comfy.LinkRenderMode switcher & introspection
{
  h.app.ui.settings.settingsLookup = {
    "Comfy.LinkRenderMode": {
      id: "Comfy.LinkRenderMode",
      options: [
        { text: "Straight", value: 0 },
        { text: "Linear", value: 1 },
        { text: "Spline", value: 2 },
        { text: "Hidden", value: 3 },
      ],
    },
  };
  const modes = h.getSystemLinkModes();
  assert.deepEqual(modes, { spline: 2, straight: 0, linear: 1, hidden: 3 }, "应自动读取 ComfyUI 注册的 LinkRenderMode 枚举值");

  h.fakeCanvas.dirty_canvas = false;
  h.setSystemLinkRenderMode(modes.straight);
  assert.equal(h.getSystemLinkRenderMode(), 0, "切换后应写入 Comfy.LinkRenderMode");
  assert.equal(h.fakeCanvas.links_render_mode, 0, "切换后应同步 canvas.links_render_mode");
  assert.equal(h.fakeCanvas.dirty_canvas, true, "切换系统连线样式应立即触发重绘");

  h.setSystemLinkRenderMode(modes.spline);
  assert.equal(h.getSystemLinkRenderMode(), 2);
}

// 15) Flow-animation prepareFrame cache hit & instant invalidation on selection/topology/config changes
{
  const g = makeGraph({
    nodes: [{ id: 1, pos: [0, 0] }, { id: 2, pos: [240, 0] }, { id: 3, pos: [480, 0] }],
    edges: [[1, 2], [2, 3]],
  });
  const c = h.fakeCanvas;
  c.graph = g;
  c.selected_nodes = { 2: g.byId.get(2) };
  c.selectedItems = new Set([g.byId.get(2)]);
  if (!h.state.enabled) h.toggleEnabled(false);
  h.updateConfig({ indicator: "flow", depth: 1 });

  const buildsBefore = h.state._focusBuilds;
  c.drawFrontCanvas();
  c.drawFrontCanvas();
  c.drawFrontCanvas();
  c.drawFrontCanvas();
  assert.equal(h.state._focusBuilds, buildsBefore + 1, "同一选区与图拓扑连续 4 帧流动重绘应仅执行 1 次 buildFocusData");

  // Mutating selection invalidates cache immediately
  c.selected_nodes = { 1: g.byId.get(1) };
  c.selectedItems = new Set([g.byId.get(1)]);
  c.drawFrontCanvas();
  assert.equal(h.state._focusBuilds, buildsBefore + 2, "切换选中节点应立即失效并重建聚焦缓存");

  // Mutating link topology (adding a link) invalidates cache even without _version
  g.links[99] = { id: 99, origin_id: 1, origin_slot: 0, target_id: 3, target_slot: 0, type: "IMAGE" };
  c.drawFrontCanvas();
  assert.equal(h.state._focusBuilds, buildsBefore + 3, "连线拓扑变化应立即失效聚焦缓存");

  // Updating config invalidates cache
  h.updateConfig({ depth: 2 });
  c.drawFrontCanvas();
  assert.equal(h.state._focusBuilds, buildsBefore + 4, "配置变化应立即失效聚焦缓存");

  // 16) Custom shortcut setting (Hk.Shortcut.ToggleLinkFocus)
  const fireKey = (ev) => {
    const e = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, target: null, preventDefault() {}, stopImmediatePropagation() {}, ...ev };
    for (const fn of h.docListeners.get("keydown") || []) fn(e);
  };
  h.app.ui.settings.setSettingValue("Hk.Shortcut.ToggleLinkFocus", "Alt+K");
  const curOn = h.state.enabled;
  fireKey({ altKey: true, key: "l" });
  assert.equal(h.state.enabled, curOn, "改绑后旧 Alt+L 不应再生效");
  fireKey({ altKey: true, key: "k" });
  assert.equal(h.state.enabled, !curOn, "自定义 Alt+K 应切换连线聚焦");

  h.app.ui.settings.setSettingValue("Hk.Shortcut.ToggleLinkFocus", "");
  const cur2 = h.state.enabled;
  fireKey({ altKey: true, key: "k" });
  assert.equal(h.state.enabled, cur2, "置空后连线聚焦快捷键应禁用");

  h.app.ui.settings.setSettingValue("Hk.Shortcut.ToggleLinkFocus", "Alt+L");
  h.updateConfig({ ...h.DEFAULT_CONFIG });
}

console.log("link-focus-check: all assertions passed");
