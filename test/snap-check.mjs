// 拖拽吸附与跨层隔离完整回归测试（node test/snap-check.mjs）
// 模拟真实浏览器的「捕获 → 目标(可 stopPropagation) → 冒泡」三阶段事件传播，
// 以及独立推进的 requestAnimationFrame / cancelAnimationFrame / setTimeout 队列。
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const rawSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "js", "snap.js"),
  "utf8"
);
const sharedSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "js", "shared.js"),
  "utf8"
).replace(/^export\s+/gm, "");

function makeEl(tagName = "DIV", { classes = [], attrs = {}, parent = null } = {}) {
  const classSet = new Set(classes);
  const listeners = [];
  const el = {
    tagName: tagName.toUpperCase(),
    parentElement: parent,
    isConnected: true,
    style: {},
    classList: {
      add: (...cs) => cs.forEach((c) => classSet.add(c)),
      remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
      toggle: (c, f) => {
        const on = f === undefined ? !classSet.has(c) : !!f;
        if (on) classSet.add(c); else classSet.delete(c);
        return on;
      },
      contains: (c) => classSet.has(c),
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] ?? null; },
    addEventListener(type, fn, opts) {
      const capture = typeof opts === "boolean" ? opts : !!opts?.capture;
      listeners.push({ type, fn, capture });
    },
    _listeners: listeners,
    prepend() {},
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentElement || null;
      }
      return false;
    },
    matches(sel) {
      return sel.split(",").some((part) => {
        const s = part.trim();
        if (!s) return false;
        if (s.startsWith(".")) return classSet.has(s.slice(1));
        if (s.startsWith("[") && s.endsWith("]")) {
          const inner = s.slice(1, -1);
          const eq = inner.indexOf("=");
          if (eq < 0) return inner in attrs;
          const k = inner.slice(0, eq).trim();
          const v = inner.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
          return attrs[k] === v;
        }
        return el.tagName === s.toUpperCase();
      });
    },
    closest(sel) {
      let cur = el;
      while (cur) {
        if (typeof cur.matches === "function" && cur.matches(sel)) return cur;
        cur = cur.parentElement || null;
      }
      return null;
    },
  };
  return el;
}

function createHarness() {
  const winListeners = [];
  const docListeners = [];
  const settings = new Map([
    ["Hk.Snap.Enabled", true],
    ["Hk.Snap.SnapDistance", 8],
  ]);
  const rafMap = new Map();
  let nextRafId = 1;
  const timers = [];
  let pointEl = null;
  let activeModal = null;
  let registeredExt = null;

  class FakeLGraphCanvas {
    drawFrontCanvas() {}
  }

  const graphContainer = makeEl("DIV", { attrs: { id: "graph-canvas-container" } });
  const graphCanvasEl = makeEl("CANVAS", { attrs: { id: "graph-canvas" }, parent: graphContainer });

  function makeGraph(name) {
    return {
      name,
      _nodes: [],
      _groups: [],
      snapToGridCalls: 0,
      snapToGrid() {
        this.snapToGridCalls++;
        return true;
      },
    };
  }

  const rootGraph = makeGraph("root");
  const canvas = new FakeLGraphCanvas();
  Object.assign(canvas, {
    canvas: graphCanvasEl,
    bgcanvas: null,
    graph: rootGraph,
    ds: { scale: 1, offset: [0, 0] },
    selected_nodes: {},
    dragging_rectangle: null,
    dragging_canvas: false,
    node_dragged: null,
    dragging_node: null,
    node_widget: null,
    resizing_node: null,
    linkConnector: null,
    connecting_output: null,
    connecting_input: null,
    connecting_slot: null,
    connecting_pos: null,
    stopUpPropagation: true, // 默认模拟真实 LiteGraph processMouseUp 的 stopPropagation()
    runSnapToGridOnUp: false,
    lastUpSnapResult: null,
    dirtyCount: 0,
    ctx: {
      strokes: 0,
      save() {},
      restore() {},
      setLineDash() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() { this.strokes++; },
    },
    setDirty() { this.dirtyCount++; },
  });

  // 模拟上游 LGraphCanvas 在 canvas 元素上监听 pointerup：调用 graph.snapToGrid() 并 stopPropagation()
  graphCanvasEl.addEventListener("pointerup", (e) => {
    if (canvas.runSnapToGridOnUp) {
      canvas.lastUpSnapResult = canvas.graph.snapToGrid();
    }
    if (canvas.stopUpPropagation) e.stopPropagation();
  }, false);

  const app = {
    graph: rootGraph,
    canvas,
    ui: {
      settings: {
        getSettingValue: (k) => settings.get(k),
        setSettingValue: (k, v) => settings.set(k, v),
      },
    },
    registerExtension(ext) { registeredExt = ext; },
  };

  const headerActions = makeEl("DIV", { classes: ["hk-header-actions"] });
  const fakeWindow = {
    LiteGraph: { NODE_TITLE_HEIGHT: 30, NODE_COLLAPSED_WIDTH: 80 },
    LGraphCanvas: FakeLGraphCanvas,
    app,
    addEventListener(type, fn, opts) {
      const capture = typeof opts === "boolean" ? opts : !!opts?.capture;
      winListeners.push({ type, fn, capture });
    },
  };

  const fakeDocument = {
    getElementById: () => null,
    querySelector: (sel) => {
      if (sel.includes(".hk-header-actions")) return headerActions;
      if (activeModal && sel.includes("dialog")) return activeModal;
      return null;
    },
    elementFromPoint: () => pointEl,
    head: { appendChild() {} },
    body: { appendChild() {} },
    addEventListener(type, fn, opts) {
      const capture = typeof opts === "boolean" ? opts : !!opts?.capture;
      docListeners.push({ type, fn, capture });
    },
    createElement: (tag) => makeEl(tag),
  };

  const executable = rawSrc.replace(
    /^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm,
    ""
  );

  const sharedBundle = `const __hkShared = (() => {\n${sharedSrc}\nreturn { HK_UI_SELECTOR, detectLocale, isVisibleExternalModalEl, hasOpenExternalModal, matchShortcut, formatShortcut, createShortcutRecorderSettingType };\n})();\nconst { HK_UI_SELECTOR: _HK_UI_SELECTOR, detectLocale, isVisibleExternalModalEl: _sharedVisibleModalEl, hasOpenExternalModal: _sharedOpenExternalModal, matchShortcut, createShortcutRecorderSettingType } = __hkShared;\n`;

  const fn = new Function(
    "window",
    "document",
    "app",
    "localStorage",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "setTimeout",
    sharedBundle + executable + "\nreturn { state };"
  );
  const { state } = fn(
    fakeWindow,
    fakeDocument,
    app,
    { getItem: () => "zh", setItem() {} },
    (cb) => { const id = nextRafId++; rafMap.set(id, cb); return id; },
    (id) => { rafMap.delete(id); },
    (cb) => { timers.push(cb); return timers.length; }
  );

  assert.ok(registeredExt, "hk.snap extension should register");
  registeredExt.setup();

  function buildChain(target) {
    const els = [];
    let cur = target;
    while (cur) { els.push(cur); cur = cur.parentElement || null; }
    return els; // [target, parent, ...]
  }

  function dispatchPointer(type, target, clientX, clientY, extra = {}) {
    let stopped = false;
    const chain = buildChain(target);
    const customPath = extra.composedPath;
    const ev = {
      type,
      pointerId: 1,
      button: 0,
      buttons: type === "pointerup" ? 0 : 1,
      clientX,
      clientY,
      target,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      ...extra,
      stopPropagation() { stopped = true; },
      composedPath: () => customPath || [...chain, fakeDocument, fakeWindow],
    };

    // 1. Capture: window -> document -> ancestors -> target
    for (const l of winListeners) if (l.type === type && l.capture) l.fn(ev);
    if (!stopped) for (const l of docListeners) if (l.type === type && l.capture) l.fn(ev);
    for (let i = chain.length - 1; i >= 0 && !stopped; i--) {
      for (const l of chain[i]._listeners || []) if (l.type === type && l.capture) l.fn(ev);
    }
    // 2. Target & Bubble: target -> ancestors -> document -> window
    for (let i = 0; i < chain.length && !stopped; i++) {
      for (const l of chain[i]._listeners || []) if (l.type === type && !l.capture) l.fn(ev);
    }
    if (!stopped) for (const l of docListeners) if (l.type === type && !l.capture) l.fn(ev);
    if (!stopped) for (const l of winListeners) if (l.type === type && !l.capture) l.fn(ev);
  }

  function flushRaf() {
    const entries = [...rafMap.entries()];
    rafMap.clear();
    for (const [, cb] of entries) cb();
  }

  function flushTimers() {
    while (timers.length) timers.shift()();
  }

  return {
    app,
    canvas,
    rootGraph,
    makeGraph,
    graphContainer,
    graphCanvasEl,
    state,
    docListeners,
    flushRaf,
    flushTimers,
    pendingRafCount: () => rafMap.size,
    setPointEl(el) { pointEl = el; },
    setActiveModal(el) { activeModal = el; },
    pointerDown(target, x, y, extra = {}) {
      if (pointEl == null) pointEl = target;
      dispatchPointer("pointerdown", target, x, y, extra);
    },
    pointerMove(target, x, y, extra = {}) {
      dispatchPointer("pointermove", target, x, y, extra);
    },
    pointerUp(target, x, y, extra = {}) {
      dispatchPointer("pointerup", target, x, y, extra);
      pointEl = null;
    },
    pointerCancel(target, x, y, extra = {}) {
      dispatchPointer("pointercancel", target, x, y, extra);
      pointEl = null;
    },
  };
}

const h = createHarness();

const loadImageNode = { id: 1, pos: [100, 200], size: [220, 260], flags: {} };
const ksamplerNode = { id: 2, pos: [420, 200], size: [220, 260], flags: {} };
const otherNode = { id: 3, pos: [100, 520], size: [220, 260], flags: {} };
h.rootGraph._nodes = [loadImageNode, ksamplerNode, otherNode];
h.canvas.selected_nodes = { 1: loadImageNode };

// ── 1) 用户反馈原场景：MaskEditor 遮罩弹窗涂抹（含滑出弹窗边界悬停在主画布上方） ──
{
  const maskModal = makeEl("DIV", { classes: ["p-dialog"], attrs: { role: "dialog", "aria-modal": "true" } });
  const maskBrushCanvas = makeEl("CANVAS", { classes: ["mask-editor-canvas"], parent: maskModal });

  h.setPointEl(maskBrushCanvas);
  h.pointerDown(maskBrushCanvas, 600, 350);
  h.pointerMove(maskBrushCanvas, 320, 345);
  h.setPointEl(h.graphCanvasEl);
  h.pointerMove(maskBrushCanvas, 150, 330);
  h.pointerUp(maskBrushCanvas, 150, 330);
  h.flushRaf();
  h.flushTimers();

  assert.deepEqual(loadImageNode.pos, [100, 200], "MaskEditor 涂抹期间底层选中节点必须零位移");
  assert.equal(h.state.activeGuides.length, 0);
}

// ── 2) Codex P1 #3 复现：无标记第三方画板按下 + 后台回调异步微调未选中节点 -> 不得劫持吸附 ──
{
  const unmarkedBoard = makeEl("DIV", { classes: ["custom-side-board"] }); // 不在 graphContainer 内
  h.setPointEl(unmarkedBoard);
  h.pointerDown(unmarkedBoard, 500, 300);
  otherNode.pos = [100, 204]; // 模拟后台布局回调移动了未选中的 otherNode 到距离 Y=200 仅 4px 处
  h.pointerMove(unmarkedBoard, 380, 300);
  h.pointerMove(unmarkedBoard, 260, 300);
  h.pointerUp(unmarkedBoard, 260, 300);
  h.flushRaf();
  h.flushTimers();

  assert.deepEqual(loadImageNode.pos, [100, 200], "非图容器手势不得移动选中节点");
  assert.deepEqual(otherNode.pos, [100, 204], "未选中节点的后台坐标变化不得被误判为拖拽并强行吸到 Y=200");
  otherNode.pos = [100, 520];
}

// ── 3) Open Shadow DOM 自定义画布控件（e.target 被重定向到图内宿主，但 composedPath 暴露内部 canvas） ──
{
  const shadowHostInNode = makeEl("DIV", { attrs: { "data-node-id": "1" }, parent: h.graphContainer });
  const innerShadowCanvas = makeEl("CANVAS", { classes: ["inner-painter"] });
  h.setPointEl(shadowHostInNode);
  h.pointerDown(shadowHostInNode, 200, 250, {
    composedPath: [innerShadowCanvas, shadowHostInNode, h.graphContainer],
  });
  assert.equal(h.state._gestureEligible, false, "composedPath 含内部非主画布 <canvas> 时必须拦截");
  h.pointerUp(shadowHostInNode, 200, 250);
  h.flushTimers();
}

// ── 4) Codex P1 #1 & P1 #2 复现：LGraphCanvas pointerup stopPropagation() + 松手后外部新位置不被旧 rAF 覆盖 ──
{
  loadImageNode.pos = [100, 225];
  h.canvas.runSnapToGridOnUp = true;
  h.canvas.lastUpSnapResult = null;

  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 150, 210);

  loadImageNode.pos = [102, 220];
  h.pointerMove(h.graphCanvasEl, 152, 205); // baseline

  loadImageNode.pos = [105, 204];
  h.pointerMove(h.graphCanvasEl, 155, 189); // 吸到 Y=200，且排队了 rAF
  assert.equal(loadImageNode.pos[1], 200, "拖动进入阈值应立即吸附到 Y=200");
  assert.equal(h.pendingRafCount(), 1, "同一帧只应排队 1 个去重 rAF");

  // 此时尚未触发下一帧 rAF，用户立刻松手（LGraphCanvas 在 pointerup 中调 snapToGrid 并 stopPropagation）
  h.pointerUp(h.graphCanvasEl, 155, 189);
  assert.equal(h.canvas.lastUpSnapResult, false, "松手瞬间（stopPropagation 前）应成功拦截前端 snapToGrid");

  // 松手后、下一帧 rAF 到来前，外部逻辑（如撤销/脚本）把节点移到了 Y=237
  loadImageNode.pos = [105, 237];
  h.flushRaf();
  assert.equal(loadImageNode.pos[1], 237, "松手后的残留 rAF 绝不能把新坐标 Y=237 覆盖回旧吸附值 200");

  // 宏任务触发清理后，旧会话彻底退休，普通 snapToGrid 恢复放行
  h.flushTimers();
  assert.equal(h.state.dragInfo, null, "stopPropagation 下仍须通过捕获+宏任务彻底清理 dragInfo");
  assert.equal(h.rootGraph.snapToGrid(), true, "会话退休后 snapToGrid 必须恢复正常放行");
  h.canvas.runSnapToGridOnUp = false;
}

// ── 5) Codex P1 #5 复现：Vue / Nodes 2.0 从标题栏折叠 <button> 起拖仍可正常吸附 ──
{
  loadImageNode.pos = [100, 225];
  const vueNodeEl = makeEl("DIV", { classes: ["lg-node"], attrs: { "data-node-id": "1" }, parent: h.graphContainer });
  const collapseBtn = makeEl("BUTTON", { classes: ["node-collapse-btn"], parent: vueNodeEl });

  h.setPointEl(collapseBtn);
  h.pointerDown(collapseBtn, 120, 195);
  assert.equal(h.state._gestureEligible, true, "Vue 节点标题栏内的 <button> 起拖不应被误杀");

  loadImageNode.pos = [100, 220];
  h.pointerMove(collapseBtn, 120, 190); // baseline
  loadImageNode.pos = [100, 204];
  h.pointerMove(collapseBtn, 120, 174); // 距 200 仅 4px
  // 模拟 Vue 在同一帧稍早把 pos 写回未吸附的 [100, 204]，随后的 rAF 应把吸附值 [100, 200] 落盘
  loadImageNode.pos = [100, 204];
  h.flushRaf();
  assert.equal(loadImageNode.pos[1], 200, "Vue 节点拖拽在 rAF 冲刷后应保持吸附位 Y=200");

  h.pointerUp(collapseBtn, 120, 174);
  h.flushTimers();
}

// ── 6) Classic LiteGraph c.node_dragged 显式引用路径 & 次级 pointerId 干扰隔离 ──
{
  loadImageNode.pos = [100, 225];
  h.canvas.node_dragged = loadImageNode;
  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 150, 210, { pointerId: 1 });
  h.pointerMove(h.graphCanvasEl, 150, 205, { pointerId: 1 }); // baseline via node_dragged

  // 第二根手指 pointerId=2 抬起/取消不得打断 pointerId=1 的拖拽会话
  h.pointerUp(h.graphCanvasEl, 500, 500, { pointerId: 2 });
  h.pointerCancel(h.graphCanvasEl, 500, 500, { pointerId: 2 });
  assert.ok(h.state.dragInfo, "其他 pointerId 的释放不得清理当前活动指针的会话");

  h.pointerMove(h.graphCanvasEl, 150, 184, { pointerId: 1 }); // desiredY = 225 - 21 = 204 -> snap 200
  assert.equal(loadImageNode.pos[1], 200, "Classic node_dragged 路径应精确吸附");
  h.canvas.node_dragged = null;
  h.pointerUp(h.graphCanvasEl, 150, 184, { pointerId: 1 });
  h.flushTimers();
}

// ── 7) Codex P2 #2 & P2 #1 复现：Shift 中途旁路后松开第 1 拍建新基线、第 2 拍即吸附；按住 Shift 松手放行网格 ──
{
  loadImageNode.pos = [100, 230];
  h.canvas.runSnapToGridOnUp = true;
  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 150, 215);

  loadImageNode.pos = [100, 225];
  h.pointerMove(h.graphCanvasEl, 150, 210); // baseline

  loadImageNode.pos = [110, 203];
  h.pointerMove(h.graphCanvasEl, 160, 188, { shiftKey: true });
  assert.equal(loadImageNode.pos[1], 203, "按住 Shift 应临时旁路吸附");

  // 松开 Shift 后仅需两次移动（1 拍重设当前基线 + 1 拍进入吸附），不再有旧缓存被清空导致的 3 拍空窗
  loadImageNode.pos = [112, 204];
  h.pointerMove(h.graphCanvasEl, 162, 189, { shiftKey: false });
  loadImageNode.pos = [114, 205];
  h.pointerMove(h.graphCanvasEl, 164, 190, { shiftKey: false });
  assert.equal(loadImageNode.pos[1], 200, "松开 Shift 后两拍内即可立即恢复吸附");

  // 松手瞬间按住 Shift：应立即放行原生 snapToGrid
  h.pointerUp(h.graphCanvasEl, 164, 190, { shiftKey: true });
  assert.equal(h.canvas.lastUpSnapResult, true, "按住 Shift 松手时应放行前端原生 snapToGrid");
  h.flushTimers();
  h.canvas.runSnapToGridOnUp = false;
}

// ── 8) Codex P1 #6 复现：多选集合中途变更重建基线 & Ctrl 拖组不误搬子节点 ──
{
  // 8a: 多选 A+C 拖动，中途选区变为 A+B -> 旧的 C 不得再被继续改位
  loadImageNode.pos = [100, 225];
  otherNode.pos = [100, 525];
  h.canvas.selected_nodes = { 1: loadImageNode, 3: otherNode };

  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 150, 210);
  loadImageNode.pos = [100, 220];
  otherNode.pos = [100, 520];
  h.pointerMove(h.graphCanvasEl, 150, 205); // A+C baseline

  // 选区中途改为仅 A+B（otherNode 退出选区）
  ksamplerNode.pos = [420, 400];
  const anchorNode = { id: 4, pos: [700, 200], size: [220, 260], flags: {} };
  h.rootGraph._nodes.push(anchorNode);
  h.canvas.selected_nodes = { 1: loadImageNode, 2: ksamplerNode };

  loadImageNode.pos = [100, 210];
  ksamplerNode.pos = [420, 390];
  h.pointerMove(h.graphCanvasEl, 150, 195); // 检测到多选集合变化，重建 A+B 基线并清掉旧吸附标记/引导线
  assert.equal(h.state._snappedThisDrag, false, "重建多选基线时应同步重置 _snappedThisDrag");
  assert.equal(h.state.activeGuides.length, 0, "重建多选基线时应同步清空旧引导线");
  loadImageNode.pos = [100, 204];
  ksamplerNode.pos = [420, 384];
  h.pointerMove(h.graphCanvasEl, 150, 189); // A 吸到 anchorNode Y=200

  assert.equal(loadImageNode.pos[1], 200, "新多选集合应吸到目标");
  assert.equal(otherNode.pos[1], 520, "已移出多选集合的旧节点不得再被改写坐标");
  h.pointerUp(h.graphCanvasEl, 150, 189);
  h.flushTimers();
  h.rootGraph._nodes.pop();

  // 8b: 按住 Ctrl 拖动分组外框时，组内子节点保持原位不动
  const childInGroup = { id: 5, pos: [140, 530], size: [120, 80], flags: {} };
  const g1 = { id: 10, _pos: [100, 512], _size: [300, 200], _nodes: [childInGroup] };
  const g2 = { id: 11, _pos: [500, 500], _size: [300, 200], _nodes: [] };
  h.rootGraph._nodes = [childInGroup];
  h.rootGraph._groups = [g1, g2];
  h.canvas.selected_nodes = {};

  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 200, 520, { ctrlKey: true });
  g1._pos = [100, 508];
  h.pointerMove(h.graphCanvasEl, 200, 516, { ctrlKey: true }); // Ctrl group baseline
  g1._pos = [100, 504];
  h.pointerMove(h.graphCanvasEl, 200, 512, { ctrlKey: true }); // snap group to 500
  assert.equal(g1._pos[1], 500, "Ctrl 拖组时组框本身应正常吸附");
  assert.deepEqual(childInGroup.pos, [140, 530], "Ctrl 拖组时组内子节点必须保持静止不被拉走");
  h.pointerUp(h.graphCanvasEl, 200, 512, { ctrlKey: true });
  h.flushTimers();
}

// ── 9) Codex P2 #1 复现：主图 <-> 子图 多次往返切换不会重复包装 snapToGrid ──
{
  const subGraph = h.makeGraph("sub");
  subGraph._nodes = [{ id: 21, pos: [0, 0], size: [100, 100], flags: {} }];

  const rootFn1 = h.rootGraph.snapToGrid;
  h.canvas.graph = subGraph;
  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 50, 50);
  h.pointerUp(h.graphCanvasEl, 50, 50);
  h.flushTimers();
  const subFn1 = subGraph.snapToGrid;

  h.canvas.graph = h.rootGraph;
  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 50, 50);
  h.pointerUp(h.graphCanvasEl, 50, 50);
  h.flushTimers();

  assert.equal(h.rootGraph.snapToGrid, rootFn1, "返回主图时不得重复包装 rootGraph.snapToGrid");
  h.canvas.graph = subGraph;
  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 50, 50);
  h.pointerUp(h.graphCanvasEl, 50, 50);
  h.flushTimers();
  assert.equal(subGraph.snapToGrid, subFn1, "再次进入子图时不得重复包装 subGraph.snapToGrid");
  h.canvas.graph = h.rootGraph;
}

// ── 10) 第二轮复验新增：同帧移出吸附阈值不回拉、多指针按下/画布外松手不串扰、图容器内普通 HUD 按钮拦截 ──
{
  const a = { id: 31, pos: [100, 225], size: [220, 260], flags: {} };
  const b = { id: 32, pos: [420, 200], size: [220, 260], flags: {} };
  h.rootGraph._nodes = [a, b];
  h.rootGraph._groups = [];
  h.canvas.selected_nodes = { 31: a };

  // 10a: 图容器内的非 Vue HUD 按钮（如缩放工具条 <button>）不得被当作图表面起拖
  const hudBtn = makeEl("BUTTON", { classes: ["canvas-hud-zoom"], parent: h.graphContainer });
  h.setPointEl(hudBtn);
  h.pointerDown(hudBtn, 40, 40);
  assert.equal(h.state._gestureEligible, false, "图容器内的普通 HUD <button> 必须被排除在拖拽起点外");
  h.pointerUp(hudBtn, 40, 40);
  h.flushTimers();

  // 10b: 同一帧内先进入吸附（排队 rAF 到 Y=200），紧接着在 rAF 触发前移出吸附范围（Y=240）-> flushRaf 不得拉回 200
  h.setPointEl(h.graphCanvasEl);
  h.pointerDown(h.graphCanvasEl, 150, 210, { pointerId: 1 });
  a.pos = [100, 220];
  h.pointerMove(h.graphCanvasEl, 150, 205, { pointerId: 1 }); // baseline
  a.pos = [100, 204];
  h.pointerMove(h.graphCanvasEl, 150, 189, { pointerId: 1 }); // snap to 200 + queue rAF
  assert.equal(a.pos[1], 200);

  // 同一帧（未 flushRaf）继续大幅向下拖出阈值到 Y=240
  a.pos = [100, 240];
  h.pointerMove(h.graphCanvasEl, 150, 225, { pointerId: 1 });
  h.flushRaf();
  assert.equal(a.pos[1], 240, "同帧移出吸附范围后，先前排队的 rAF 不得把节点拉回旧吸附位 200");

  // 10c: 第二指针（pointerId=2）按下并在画布外（走 window 冒泡 pointerup）松手，不得打断 pointerId=1 的会话
  const outsideDiv = makeEl("DIV", { classes: ["outside-sidebar"] });
  h.pointerDown(outsideDiv, 800, 100, { pointerId: 2 });
  h.pointerUp(outsideDiv, 800, 100, { pointerId: 2 }); // outsideDiv 不调 stopPropagation，直达 window bubble pointerup
  assert.equal(h.state._gestureEligible, true, "第二指针按下与画布外冒泡松手不得清空主指针会话");

  h.pointerUp(h.graphCanvasEl, 150, 225, { pointerId: 1 });
  h.flushTimers();
}

// ── 11) 自定义拖拽吸附快捷键（Hk.Shortcut.ToggleSnap & 置空禁用） ──
{
  const dispatchKey = (ev) => {
    const e = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, target: h.graphCanvasEl, preventDefault() {}, ...ev };
    for (const l of h.docListeners) {
      if (l.type === "keydown") l.fn(e);
    }
  };
  h.app.ui.settings.setSettingValue("Hk.Shortcut.ToggleSnap", "Ctrl+Shift+S");
  const before = h.state.enabled;
  dispatchKey({ altKey: true, key: "s" }); // old Alt+S should not fire
  assert.equal(h.state.enabled, before, "改绑后旧默认键 Alt+S 不应再触发");
  dispatchKey({ ctrlKey: true, shiftKey: true, key: "S" });
  assert.equal(h.state.enabled, !before, "新快捷键 Ctrl+Shift+S 应切换拖拽吸附状态");

  // Empty string disables shortcut
  h.app.ui.settings.setSettingValue("Hk.Shortcut.ToggleSnap", "");
  const after = h.state.enabled;
  dispatchKey({ altKey: true, key: "s" });
  dispatchKey({ ctrlKey: true, shiftKey: true, key: "S" });
  assert.equal(h.state.enabled, after, "置空快捷键后应完全禁用");

  // Restore default
  h.app.ui.settings.setSettingValue("Hk.Shortcut.ToggleSnap", "Alt+S");
}

console.log("snap-check: all assertions passed.");
