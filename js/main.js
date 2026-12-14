import { app as v0 } from "../../scripts/app.js";
import { he, y0, k0, z0, A0, L0, E0, M0, S0, H0, F0, B0, N0, P0, _0, DH0, DV0 } from "./icons.js";
import { panelCSS } from "./panel_style.js";
import { detectLocale, hasOpenExternalModal, matchShortcut, createShortcutRecorderSettingType } from "./shared.js";
let U2 = null;
const V0 = v0;
const SETTING_SHORTCUT_PANEL = "Hk.Shortcut.TogglePanel";
const SETTING_SHORTCUT_UNDO = "Hk.Shortcut.AlignUndo";
const SETTING_SHORTCUT_REDO = "Hk.Shortcut.AlignRedo";
const DEFAULT_SHORTCUT_PANEL = "Alt+V";
const DEFAULT_SHORTCUT_UNDO = "Alt+U";
const DEFAULT_SHORTCUT_REDO = "Alt+Shift+U";
V0.registerExtension({
  name: "node-alignment-panel",
  settings: [
    {
      id: SETTING_SHORTCUT_PANEL,
      name: "Toggle Panel Shortcut / 打开/关闭面板快捷键",
      category: ["ComfyUI-Majordomo", "Shortcuts", "TogglePanel"],
      tooltip: "Click then press keys to rebind (Esc cancels, Backspace disables).",
      type: createShortcutRecorderSettingType(DEFAULT_SHORTCUT_PANEL),
      defaultValue: DEFAULT_SHORTCUT_PANEL
    },
    {
      id: SETTING_SHORTCUT_UNDO,
      name: "Undo Alignment Shortcut / 撤销对齐快捷键",
      category: ["ComfyUI-Majordomo", "Shortcuts", "AlignUndo"],
      tooltip: "Click then press keys to rebind (Esc cancels, Backspace disables).",
      type: createShortcutRecorderSettingType(DEFAULT_SHORTCUT_UNDO),
      defaultValue: DEFAULT_SHORTCUT_UNDO
    },
    {
      id: SETTING_SHORTCUT_REDO,
      name: "Redo Alignment Shortcut / 重做对齐快捷键",
      category: ["ComfyUI-Majordomo", "Shortcuts", "AlignRedo"],
      tooltip: "Click then press keys to rebind (Esc cancels, Backspace disables).",
      type: createShortcutRecorderSettingType(DEFAULT_SHORTCUT_REDO),
      defaultValue: DEFAULT_SHORTCUT_REDO
    }
  ],
  async setup() {
    try {
      D0();
    } catch {
    }
  },
  nodeCreated(T) {
    if (T.constructor.comfyClass === "node-alignment-panel") {
      T.setSize([200, 100]);
      if (T.title) T.title = window.HkMenuBridge?.t ? window.HkMenuBridge.t("nodeActiveTitle") : "🎯 Alignment Panel Active";
    }
  },
  // 右键菜单：颜色复制/粘贴/重置（新前端上下文菜单 API；旧前端不识别这两个
  // 属性、自动忽略）。取目标用前端自己的选中集，粘贴目标跨节点/组共享剪贴板。
  getNodeMenuItems(node) {
    return _nodeColorMenuItems(node);
  },
  getCanvasMenuItems(canvas) {
    return _groupColorMenuItems(canvas);
  }
});
// ── 右键颜色复制/粘贴/重置 ───────────────────────────────────────────────────
// 会话剪贴板跨节点/组共享：节点带 color+bgcolor 一对，组只有 color 一个；
// 节点对粘贴到组时取饱和度较高的一方（组只有一个填充色）。
let _colorClip = null;
function _hkHexSat(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return -1;
  const v2 = parseInt(m[1], 16), r = (v2 >> 16) & 255, g2 = (v2 >> 8) & 255, b = v2 & 255;
  return Math.max(r, g2, b) - Math.min(r, g2, b);
}
function _hkMenuTargets(node) {
  const sel = Object.values(V0.canvas?.selected_nodes || {});
  return node.is_selected && sel.length > 1 ? sel : [node];
}
function _nodeColorMenuItems(node) {
  if (!node) return [];
  const T = (k) => (window.HkMenuBridge ? window.HkMenuBridge.t(k) : k);
  const toast = (m, ty) => window.HkMenuBridge && window.HkMenuBridge.toast(m, ty);
  const targets = _hkMenuTargets(node);
  const suffix = targets.length > 1 ? ` (${targets.length})` : "";
  const items = [null, { content: T("colorCopy") + suffix, callback: () => {
    _colorClip = { color: node.color || null, bgcolor: node.bgcolor || null };
    toast(T("colorCopied"), "success");
  } }];
  if (_colorClip) items.push({ content: T("colorPaste") + suffix, callback: () => {
    targets.forEach((n) => { n.color = _colorClip.color, n.bgcolor = _colorClip.bgcolor; });
    V0.canvas?.setDirty?.(true, true), toast(T("colorPasted") + suffix, "success");
  } });
  items.push({ content: T("colorReset") + suffix, callback: () => {
    targets.forEach((n) => { n.color = null, n.bgcolor = null; });
    V0.canvas?.setDirty?.(true, true), toast(T("colorResetDone") + suffix, "info");
  } });
  return items;
}
function _groupColorMenuItems(canvas) {
  const g2 = canvas?.graph;
  if (!g2?.getGroupOnPos) return [];
  const T = (k) => (window.HkMenuBridge ? window.HkMenuBridge.t(k) : k);
  const toast = (m, ty) => window.HkMenuBridge && window.HkMenuBridge.toast(m, ty);
  const grp = g2.getGroupOnPos(canvas.graph_mouse[0], canvas.graph_mouse[1]);
  if (!grp) return [];
  const items = [null, { content: T("colorCopyGroup"), callback: () => {
    _colorClip = { color: grp.color || null };
    toast(T("colorCopied"), "success");
  } }];
  if (_colorClip) items.push({ content: T("colorPasteGroup"), callback: () => {
    grp.color = _colorClip.bgcolor && _hkHexSat(_colorClip.bgcolor) > _hkHexSat(_colorClip.color) ? _colorClip.bgcolor : (_colorClip.color || _colorClip.bgcolor);
    V0.canvas?.setDirty?.(true, true), toast(T("colorPasted"), "success");
  } });
  items.push({ content: T("colorResetGroup"), callback: () => {
    grp.color = null;
    V0.canvas?.setDirty?.(true, true), toast(T("colorResetDone"), "info");
  } });
  items.push({ content: T("fitGroup"), callback: () => {
    const fitted = window.HkGroups?.fitGroupToNodes ? window.HkGroups.fitGroupToNodes(grp) : 0;
    toast(fitted > 0 ? T("groupFitted") : T("groupFitEmpty"), fitted > 0 ? "success" : "warning");
  } });
  return items;
}
function D0() {
  try {
    if (window.LiteGraph && window.LiteGraph.LGraphNode) {
      const _proto = window.LiteGraph.LGraphNode.prototype;
      if (!_proto._hkPatchedDrawTitleText) {
        const _origDrawTitleText = _proto.drawTitleText;
        if (typeof _origDrawTitleText === "function") {
          _proto._hkPatchedDrawTitleText = true;
          _proto.drawTitleText = function(ctx, opts) {
            if (this.textcolor) {
              opts = Object.assign({}, opts, { default_title_color: this.textcolor });
            }
            return _origDrawTitleText.call(this, ctx, opts);
          };
        }
      }
      if (!_proto._hkPatchedDrawSlots) {
        const _origDrawSlots = _proto.drawSlots;
        if (typeof _origDrawSlots === "function") {
          _proto._hkPatchedDrawSlots = true;
          _proto.drawSlots = function(ctx, opts) {
            if (this.textcolor && window.LiteGraph.NODE_TEXT_COLOR) {
              // Slot label text: default white, black only when bgcolor is near-white
              let _slotColor = "#FFFFFF";
              if (this.bgcolor) {
                const _hex = String(this.bgcolor).replace("#", "");
                if (_hex.length === 6) {
                  const _r = parseInt(_hex.substr(0, 2), 16) / 255;
                  const _g = parseInt(_hex.substr(2, 2), 16) / 255;
                  const _b = parseInt(_hex.substr(4, 2), 16) / 255;
                  const _lum = 0.2126 * _r + 0.7152 * _g + 0.0722 * _b;
                  if (_lum >= 0.56) _slotColor = "#14171F";
                }
              }
              const _orig = window.LiteGraph.NODE_TEXT_COLOR;
              window.LiteGraph.NODE_TEXT_COLOR = _slotColor;
              try { return _origDrawSlots.call(this, ctx, opts); }
              finally { window.LiteGraph.NODE_TEXT_COLOR = _orig; }
            }
            return _origDrawSlots.call(this, ctx, opts);
          };
        }
      }
      // Patch serialize to persist textcolor
      if (!_proto._hkPatchedSerialize) {
        const _origSerialize = _proto.serialize;
        if (typeof _origSerialize === "function") {
          _proto._hkPatchedSerialize = true;
          _proto.serialize = function() {
            const _o = _origSerialize.call(this);
            if (this.textcolor) _o.textcolor = this.textcolor;
            return _o;
          };
        }
      }
      // Patch configure to restore/recompute textcolor on workflow load
      if (!_proto._hkPatchedConfigure) {
        const _origConfigure = _proto.configure;
        if (typeof _origConfigure === "function") {
          _proto._hkPatchedConfigure = true;
          _proto.configure = function(data) {
            _origConfigure.call(this, data);
            if (data && data.textcolor) {
              this.textcolor = data.textcolor;
            } else if (this.color) {
              // Recompute textcolor from the restored title bar color
              const _hex = String(this.color).replace("#", "");
              if (_hex.length === 6) {
                const _r = parseInt(_hex.substr(0, 2), 16) / 255;
                const _g = parseInt(_hex.substr(2, 2), 16) / 255;
                const _b = parseInt(_hex.substr(4, 2), 16) / 255;
                const _lum = 0.2126 * _r + 0.7152 * _g + 0.0722 * _b;
                this.textcolor = _lum >= 0.5 ? "#000000" : "#FFFFFF";
              }
            }
          };
        }
      }
    }
  } catch {}
  let T = null, H = null, x2 = "en", d2 = null, K2 = null;
  const ue = {
    en: {
      title: "Node Alignment",
      basicAlignment: "Basic Alignment",
      sizeAdjustment: "Size Adjustment",
      flowAlignment: "Flow & Distribute",
      presetPalettes: "Preset palettes",
      custom: "Custom",
      recentColors: "Recent colors",
      selectToApply: "Select nodes or groups to apply color",
      needTwoNodes: "Please select at least 2 nodes to align",
      needThreeNodes: "Please select at least 3 nodes to distribute",
      errorAlign: "Error during alignment",
      errorHFlow: "Error in horizontal flow alignment",
      errorVFlow: "Error in vertical flow alignment",
      notEnoughNodes: "Not enough valid nodes: {valid}/{total} nodes are valid",
      opacity: "Opacity",
      saveColor: "Save",
      colorPreview: "Preview",
      savedColors: "Saved",
      floatHintLeft: "Left-click",
      floatHintRight: "Right-click",
      floatHintOpen: "Open panel",
      floatHintAlign: "Alignment tools",
      dblclickClose: "Double-click to close",
      randomColor: "Random color",
      clearVram: "Free VRAM & RAM",
      alignGap: "Spacing",
      ok: "OK",
      cancel: "Cancel",
      muteGroup: "Mute group",
      bypassGroup: "Bypass group",
      needSelectGroup: "Click a group title to select it",
      groupModeMuted: "Group muted (click again to restore)",
      groupModeBypassed: "Group bypassed (click again to restore)",
      groupModeRestored: "Group restored",
      colorCopy: "Copy color",
      colorPaste: "Paste color",
      colorReset: "Reset color",
      colorCopied: "Color copied",
      colorPasted: "Color pasted",
      colorResetDone: "Color reset",
      colorCopyGroup: "Copy group color",
      colorPasteGroup: "Paste group color",
      colorResetGroup: "Reset group color",
      undo: "Undo alignment",
      redo: "Redo alignment",
      noUndo: "Nothing to undo",
      noRedo: "Nothing to redo",
      pickColor: "Pick color from node",
      noNodeColor: "No color found on selected node",
      savePalette: "Save saved colors as palette",
      paletteNamePrompt: "Enter palette name:",
      paletteSaved: "Palette saved",
      paletteDeleted: "Palette deleted",
      deletePalette: "Delete palette",
      confirmDeletePalette: "Delete this custom palette?",
      noSavedColors: "No saved colors to create palette",
      colorUndo: "Undo color",
      colorRedo: "Redo color",
      noColorUndo: "No color to undo",
      noColorRedo: "No color to redo",
      saveAsTemplate: "Save color",
      "align:left": "Align left edges",
      "align:height-center": "Center horizontally",
      "align:right": "Align right edges",
      "align:top": "Align top edges",
      "align:width-center": "Center vertically",
      "align:bottom": "Align bottom edges",
      "align:width-max": "Match widest width",
      "align:width-min": "Match narrowest width",
      "align:height-max": "Match tallest height",
      "align:height-min": "Match shortest height",
      "align:size-max": "Match largest size",
      "align:size-min": "Shrink each to its minimum size",
      "align:horizontal-flow": "Horizontal flow",
      "align:vertical-flow": "Vertical flow",
      "align:distribute-h": "Distribute evenly horizontally",
      "align:distribute-v": "Distribute evenly vertically",
      langLabel: "中",
      titleColor: "Title color",
      bodyColor: "Body color",
      dualLink: "Link title & body",
      copyColor: "Copy color",
      pasteColor: "Paste color",
      noColorClip: "No color copied",
      groupSection: "Grouping",
      createGroup: "Create group",
      fitGroup: "Fit group to nodes",
      fitGroupShort: "Fit group",
      groupFitted: "Group fitted to nodes",
      groupFitEmpty: "No nodes inside group",
      groupCreated: "Group created",
      selectToGroup: "Select nodes to create group",
      groupFontSize: "Group font",
      groupFontPresetHint: "Right-click / F2 to edit",
      eyedropper: "Eyedropper (pick from screen)",
      snapDistance: "Snap",
      applyColor: "Apply color",
      harmonyPaletteOf: "Color harmony palette {a} of {o}",
      showColorSetOf: "Show color set {a} of {o}",
      prevSavedColors: "Prev saved colors",
      nextSavedColors: "Next saved colors",
      switchLanguage: "Switch language",
      dualTLabel: "T",
      dualBLabel: "B",
      defaultPaletteName: "My Palette {n}",
      customPaletteFallback: "Custom {n}",
      paletteFallback: "Palette {n}",
      defaultGroupTitle: "Group {n}",
      panelRegionLabel: "Node Alignment tools",
      nodeActiveTitle: "🎯 Alignment Panel Active",
      exportConfig: "Export JSON",
      importConfig: "Import JSON",
      configExported: "Configuration exported",
      configImported: "Configuration imported",
      configImportInvalid: "Invalid configuration file"
    },
    zh: {
      title: "节点对齐",
      basicAlignment: "基础对齐",
      sizeAdjustment: "尺寸调整",
      flowAlignment: "排列与分布",
      presetPalettes: "预设调色板",
      custom: "自定义",
      recentColors: "最近使用",
      selectToApply: "选择节点或分组以应用颜色",
      needTwoNodes: "请至少选择 2 个节点进行对齐",
      needThreeNodes: "请至少选择 3 个节点进行等距分布",
      errorAlign: "对齐过程中出错",
      errorHFlow: "水平流式排列出错",
      errorVFlow: "垂直流式排列出错",
      notEnoughNodes: "有效节点不足: {valid}/{total} 个节点有效",
      opacity: "透明度",
      saveColor: "保存",
      colorPreview: "预览",
      savedColors: "已保存",
      floatHintLeft: "左键",
      floatHintRight: "右键",
      floatHintOpen: "打开面板",
      floatHintAlign: "对齐工具",
      dblclickClose: "双击关闭",
      randomColor: "随机配色",
      clearVram: "清理显存内存",
      alignGap: "间距",
      ok: "确定",
      cancel: "取消",
      muteGroup: "整组静音",
      bypassGroup: "整组旁路",
      needSelectGroup: "先点击组标题选中组",
      groupModeMuted: "已整组静音（再点一次恢复）",
      groupModeBypassed: "已整组旁路（再点一次恢复）",
      groupModeRestored: "已恢复运行",
      colorCopy: "复制颜色",
      colorPaste: "粘贴颜色",
      colorReset: "重置颜色",
      colorCopied: "颜色已复制",
      colorPasted: "颜色已粘贴",
      colorResetDone: "颜色已重置",
      colorCopyGroup: "复制组颜色",
      colorPasteGroup: "粘贴组颜色",
      colorResetGroup: "重置组颜色",
      undo: "撤销对齐",
      redo: "重做对齐",
      noUndo: "没有可撤销的操作",
      noRedo: "没有可重做的操作",
      pickColor: "从节点取色",
      noNodeColor: "选中节点未找到颜色",
      savePalette: "将已保存颜色存为调色板",
      paletteNamePrompt: "输入调色板名称：",
      paletteSaved: "调色板已保存",
      paletteDeleted: "调色板已删除",
      deletePalette: "删除调色板",
      confirmDeletePalette: "确认删除此自定义调色板？",
      noSavedColors: "没有已保存的颜色可创建调色板",
      colorUndo: "撤销颜色",
      colorRedo: "重做颜色",
      noColorUndo: "没有可撤销的颜色",
      noColorRedo: "没有可重做的颜色",
      saveAsTemplate: "保存颜色",
      "align:left": "左对齐",
      "align:height-center": "水平居中",
      "align:right": "右对齐",
      "align:top": "顶对齐",
      "align:width-center": "垂直居中",
      "align:bottom": "底对齐",
      "align:width-max": "匹配最宽",
      "align:width-min": "匹配最窄",
      "align:height-max": "匹配最高",
      "align:height-min": "匹配最矮",
      "align:size-max": "匹配最大",
      "align:size-min": "各自收紧到最小尺寸",
      "align:horizontal-flow": "水平流式排列",
      "align:vertical-flow": "垂直流式排列",
      "align:distribute-h": "水平等距分布",
      "align:distribute-v": "垂直等距分布",
      langLabel: "EN",
      titleColor: "标题色",
      bodyColor: "正文色",
      dualLink: "标题/正文联动",
      copyColor: "复制颜色",
      pasteColor: "粘贴颜色",
      noColorClip: "未复制颜色",
      groupSection: "分组",
      createGroup: "创建分组",
      fitGroup: "贴合组内节点",
      fitGroupShort: "贴合节点",
      groupFitted: "分组已贴合节点",
      groupFitEmpty: "选中分组内没有节点",
      groupCreated: "已创建分组",
      selectToGroup: "请选择节点以创建分组",
      groupFontSize: "组字体",
      groupFontPresetHint: "右键 / F2 修改",
      eyedropper: "屏幕取色滴管",
      snapDistance: "吸附",
      applyColor: "应用颜色",
      harmonyPaletteOf: "协调色配色 第 {a} / {o} 组",
      showColorSetOf: "显示配色 第 {a} / {o} 组",
      prevSavedColors: "上一组保存的颜色",
      nextSavedColors: "下一组保存的颜色",
      switchLanguage: "切换语言",
      dualTLabel: "T",
      dualBLabel: "B",
      defaultPaletteName: "我的调色板 {n}",
      customPaletteFallback: "自定义 {n}",
      paletteFallback: "调色板 {n}",
      defaultGroupTitle: "分组 {n}",
      panelRegionLabel: "节点对齐工具面板",
      nodeActiveTitle: "🎯 节点对齐面板已启用",
      exportConfig: "导出配置",
      importConfig: "导入配置",
      configExported: "配置已导出",
      configImported: "配置已导入",
      configImportInvalid: "配置文件格式无效"
    }
  };
  let _langManual = false;
  function De() {
    return detectLocale({ skipBridge: true, app: V0, onManual: () => { _langManual = true; } });
  }
  function _(i) {
    if (!_langManual) {
      const auto = De();
      if (auto !== x2) x2 = auto;
    }
    return ue[x2][i] || ue.en[i] || i;
  }
  // 顶层右键菜单函数（registerExtension 处）及子模块共享翻译、毛玻璃提示与当前语言
  window.HkMenuBridge = { t: (k) => _(k), toast: (msg, ty) => k2(msg, ty), lang: () => (!_langManual ? (x2 = De()) : x2) };
  function Te(i) {
    var t;
    _langManual = true;
    try {
      (t = window.localStorage) == null || t.setItem("hk-lang", i);
    } catch {
    }
  }
  function Oe() {
    var i;
    try {
      const t = (i = window.localStorage) == null ? void 0 : i.getItem("hk-panel-opacity");
      if (t !== null) {
        const o = parseFloat(t);
        if (!isNaN(o)) return Math.max(0.2, Math.min(1, o));
      }
    } catch {
    }
    return 0.85;
  }
  function Re(i) {
    var t;
    try {
      (t = window.localStorage) == null || t.setItem("hk-panel-opacity", String(i));
    } catch {
    }
  }
  let _toastEl = null, _toastTimer = 0, _toastRemoveTimer = 0;
  function k2(i, t = "info") {
    // 单例冰蓝毛玻璃提示：新提示直接替换旧提示，视觉与透明度同步主面板
    if (_toastEl) {
      clearTimeout(_toastTimer);
      clearTimeout(_toastRemoveTimer);
      _toastEl.remove(), _toastEl = null;
    }
    const kind = (t === "success" || t === "warning" || t === "error") ? t : "info";
    const o = document.createElement("div");
    o.className = `hk-toast hk-toast-${kind} notranslate`;
    o.translate = false;
    o.setAttribute("translate", "no");
    o.style.setProperty("--hk-toast-opacity", String(Math.min(0.96, Oe() + 0.08)));
    const dot = document.createElement("span");
    dot.className = "hk-toast-dot";
    const txt = document.createElement("span");
    txt.className = "hk-toast-text";
    txt.textContent = i;
    o.appendChild(dot), o.appendChild(txt);
    document.body.appendChild(o), _toastEl = o;
    requestAnimationFrame(() => {
      o.classList.add("visible");
    });
    _toastTimer = setTimeout(() => {
      o.classList.remove("visible");
      _toastRemoveTimer = setTimeout(() => {
        if (o.parentNode) o.parentNode.removeChild(o);
        if (_toastEl === o) _toastEl = null;
      }, 240);
    }, 2600);
  }
  async function _freeVram() {
    try {
      const api = window.app?.api || window.api;
      if (!api || typeof api.fetchApi != "function") {
        k2(_("clearVram") + " ✗", "warning");
        return;
      }
      const resp = await api.fetchApi("/free", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unload_models: !0, free_memory: !0 })
      });
      if (resp.ok) {
        k2(_("clearVram") + " ✓", "success");
      } else {
        k2(_("clearVram") + " ✗", "warning");
      }
    } catch {
      k2(_("clearVram") + " ✗", "warning");
    }
  }
  function Ie() {
    if (!H) return;
    const roots = [H, document.querySelector(".hk-align-popup")].filter(Boolean);
    roots.forEach((root) => {
      root.querySelectorAll("[data-i18n]").forEach((p) => {
        const d = p.getAttribute("data-i18n");
        d && (p.textContent = _(d));
      });
      root.querySelectorAll("[data-i18n-label]").forEach((p) => {
        const d = p.getAttribute("data-i18n-label");
        if (d) {
          const lbl = _(d);
          p.setAttribute("data-label", lbl), p.setAttribute("title", lbl), p.setAttribute("aria-label", lbl);
        }
      });
    });
    H.setAttribute("aria-label", _("panelRegionLabel"));
    d2 && (d2.textContent = "", d2.setAttribute("data-lang-label", _("langLabel")));
    const n = _paletteCount();
    const i = H.querySelector(".palette-index-display");
    i && (i.textContent = `${o2 + 1}/${n}`);
    const t = H.querySelector(".hk-palette-select");
    if (t) {
      t.setAttribute("aria-label", _("presetPalettes")), Array.from(t.options).forEach((p, d) => {
        p.textContent = `${d + 1}. ${N2(d)}`;
      }), t.value = String(o2);
    }
    const selLbl = H.querySelector(".hk-palette-select-label");
    if (selLbl) selLbl.textContent = `${o2 + 1}. ${N2(o2)}`;
    const selBtn = H.querySelector(".hk-palette-select-btn");
    if (selBtn) selBtn.setAttribute("aria-label", _("presetPalettes"));
    const gridEl = H.querySelector(".hk-palette-grid");
    if (gridEl && n) gridEl.setAttribute("aria-label", _("harmonyPaletteOf").replace("{a}", o2 + 1).replace("{o}", n));
    const prevPalBtn = H.querySelector(".hk-palette-arrow-prev"), nextPalBtn = H.querySelector(".hk-palette-arrow-next");
    if (n) {
      const prevIdx = (o2 - 1 + n) % n, nextIdx = (o2 + 1) % n;
      const prevLbl = _("showColorSetOf").replace("{a}", prevIdx + 1).replace("{o}", n);
      const nextLbl = _("showColorSetOf").replace("{a}", nextIdx + 1).replace("{o}", n);
      if (prevPalBtn) prevPalBtn.setAttribute("aria-label", prevLbl), prevPalBtn.title = prevLbl;
      if (nextPalBtn) nextPalBtn.setAttribute("aria-label", nextLbl), nextPalBtn.title = nextLbl;
    }
    H.querySelectorAll(".hk-palette-dot").forEach((p, d) => {
      const u = N2(d) || _("paletteFallback").replace("{n}", d + 1);
      p.setAttribute("aria-label", u), p.title = u;
    });
    H.querySelectorAll("button.hk-color-chip[data-color-hex]").forEach((chip) => {
      const raw = chip.dataset.colorHex || "";
      if (raw) {
        const disp = raw.includes("|") ? raw.split("|").map((s) => s.toUpperCase()).join(" / ") : raw.toUpperCase();
        const lbl = `${_("applyColor")} ${disp}`;
        chip.setAttribute("aria-label", lbl), chip.title = lbl;
      }
    });
    const qPop = document.querySelector(".hk-quick-color-popup");
    if (qPop) {
      qPop.querySelectorAll("button.hk-quick-chip[data-color-hex]").forEach((chip) => {
        const raw = chip.dataset.colorHex || "";
        if (raw) {
          const disp = raw.includes("|") ? raw.split("|").map((s) => s.toUpperCase()).join(" / ") : raw.toUpperCase();
          const lbl = `${_("applyColor")} ${disp}`;
          chip.setAttribute("aria-label", lbl); chip.title = lbl;
        }
      });
      const qMap = [[".hk-quick-random", "randomColor"], [".hk-quick-pick", "pickColor"], [".hk-quick-copy", "copyColor"], [".hk-quick-paste", "pasteColor"]];
      qMap.forEach(([sel, key]) => {
        const btn = qPop.querySelector(sel);
        if (btn) { const lbl = _(key); btn.title = lbl; btn.setAttribute("aria-label", lbl); }
      });
    }
    K2 && K2(), je();
    const o = H.querySelector(".hk-dblclose-hint") || document.querySelector(".hk-dblclose-hint");
    o && (o.textContent = _("dblclickClose"));
    const a = H.querySelector(".hk-opacity-slider");
    a && a.setAttribute("aria-label", _("opacity"));
    const l = H.querySelector(".hk-custom-preview");
    if (l) {
      l.setAttribute("data-label", _("colorPreview"));
      l.setAttribute("aria-label", _("custom"));
      l.title = _("custom");
    }
    try { window.dispatchEvent(new CustomEvent("hk-lang-change", { detail: { lang: x2 } })); } catch {}
  }
  let A = [], L2 = [], J2 = [], o2 = 0;
  const de = "hk-recent-colors", E2 = 9, Q2 = ["#295f94", "#26825a", "#963043", "#966523", "#5e3694", "#2b8076", "#317680", "#91465d", "#4a515e"], fe = "hk-saved-colors", ee = 25;
  let f2 = Qe(), M2 = null, C2 = t0(), w2 = null, U = null, c2 = null, D2 = !1;
  const T2 = /* @__PURE__ */ new WeakMap();
  // 新版 ComfyUI 前端把 node.pos/node.size 换成了 Float64Array 视图，
  // Array.isArray 对它们返回 false；判定容器必须走"类数组"而不是 Array.isArray，
  // 否则兜底逻辑会把真实位置/尺寸当成异常数据重置掉（撤销快照存 [0,0] 的根因）。
  const _arrLike = (v) => !!v && typeof v.length == "number";
  function _ns(n) { let w = 150, h = 100; if (n.size && _arrLike(n.size)) { Number.isFinite(n.size[0]) && n.size[0] > 0 && (w = n.size[0]); Number.isFinite(n.size[1]) && n.size[1] > 0 && (h = n.size[1]); } else { typeof n.width == "number" && Number.isFinite(n.width) && n.width > 0 && (w = n.width); typeof n.height == "number" && Number.isFinite(n.height) && n.height > 0 && (h = n.height); if (n.properties) { typeof n.properties.width == "number" && Number.isFinite(n.properties.width) && n.properties.width > 0 && (w = n.properties.width); typeof n.properties.height == "number" && Number.isFinite(n.properties.height) && n.properties.height > 0 && (h = n.properties.height); } } return { width: w, height: h }; }
  // Math.max(...arr) 展开的实参超过 V8 上限（约 12 万）直接抛 RangeError，被外层
  // catch 吞成一条 toast —— 大图全选的对齐/预览整体静默失效。极值一律走循环（A4）。
  // 注：数组元素经上游过滤/兜底均为有限数，循环里 NaN 会被跳过（比 Math.max 的 NaN 传染更稳）。
  function _mx(a) { let m = -Infinity; for (let i = 0; i < a.length; i++) a[i] > m && (m = a[i]); return m; }
  function _mn(a) { let m = Infinity; for (let i = 0; i < a.length; i++) a[i] < m && (m = a[i]); return m; }
  let O2 = null, ge = !1;
  const R2 = 48, Ze = 24;
  function be() {
    const i = document.querySelector("#comfyui-body-top, .comfyui-body-top");
    return i && i.getBoundingClientRect().top === 0 ? i : document.querySelector("#comfy-menu, .comfyui-menu, .litegraph-menu, .comfyui-toolbar");
  }
  function Ye() {
    const i = be();
    if (!i)
      return R2;
    const t = i.getBoundingClientRect();
    return !t || t.width === 0 && t.height === 0 ? R2 : t.top < 100 ? Math.max(R2, Math.ceil(t.bottom + 8)) : R2;
  }
  function S2() {
    const i = Ye(), t = window.innerHeight || document.documentElement.clientHeight || 0, o = Math.max(t - i - Ze, 280);
    document.documentElement.style.setProperty("--hk-top-offset", `${i}px`), document.documentElement.style.setProperty("--hk-panel-max-height", `${o}px`);
  }
  function me() {
    if (ge || (ge = !0, window.addEventListener("resize", S2), window.addEventListener("orientationchange", S2)), typeof ResizeObserver < "u") {
      const i = be();
      i && (O2 ? O2.disconnect() : O2 = new ResizeObserver(() => S2()), O2.observe(i));
    }
  }
  const xe = [
    { type: "left", icon: y0, label: "Align left edges", group: "basic" },
    { type: "height-center", icon: E0, label: "Center horizontally", group: "basic" },
    { type: "right", icon: k0, label: "Align right edges", group: "basic" },
    { type: "top", icon: z0, label: "Align top edges", group: "basic" },
    { type: "width-center", icon: L0, label: "Center vertically", group: "basic" },
    { type: "bottom", icon: A0, label: "Align bottom edges", group: "basic" }
  ], Ce = [
    { type: "width-max", icon: M0, label: "Match widest width", group: "size" },
    { type: "width-min", icon: S0, label: "Match narrowest width", group: "size" },
    { type: "height-max", icon: H0, label: "Match tallest height", group: "size" },
    { type: "height-min", icon: F0, label: "Match shortest height", group: "size" },
    { type: "size-max", icon: B0, label: "Match largest size", group: "size" },
    { type: "size-min", icon: N0, label: "Match smallest size", group: "size" }
  ], we = [
    { type: "horizontal-flow", icon: P0, label: "Horizontal flow", group: "flow" },
    { type: "vertical-flow", icon: _0, label: "Vertical flow", group: "flow" },
    { type: "distribute-h", icon: DH0, label: "Distribute evenly horizontally", group: "flow" },
    { type: "distribute-v", icon: DV0, label: "Distribute evenly vertically", group: "flow" }
  ];
  function I2(i, t) {
    const _tr = _("align:" + i);
    return _tr !== "align:" + i ? _tr : t;
  }
  const g2 = [
    // 1. 工作流职能 / Workflow Pro — Deep 22% / Vivid 39% / Airy Pastel 68%
    [
      "#3b82f6|#162a45", "#10b981|#123326", "#f43f5e|#3d1620", "#f59e0b|#3d2a12", "#a855f7|#2b1742",
      "#2764a3", "#238a5e", "#9e2e44", "#a36d1e", "#60359c",
      "#1d5b9e|#a8ccf0", "#167a50|#9ee0c2", "#a82442|#f2b0be", "#9c6314|#f5d493", "#5c2d9e|#ccb2f0"
    ],
    // 2. 暗夜霓虹 / Cyber Dark — 15 unique vivid neon headers over sleek dark obsidian bodies
    [
      "#00e5ff|#161c26", "#38bdf8|#171c26", "#3b82f6|#181c28", "#6366f1|#1a1c2a", "#a855f7|#1f1829",
      "#ec4899|#261722", "#fb7185|#26181d", "#ef4444|#261718", "#f97316|#261c15", "#eab308|#242014",
      "#84cc16|#1a2215", "#22c55e|#15231b", "#14b8a6|#142322", "#e2e8f0|#1d212b", "#94a3b8|#161920"
    ],
    // 3. 撞色大师 / Duotone Clash — 15 designer-curated high-contrast duotone pairs
    [
      "#facc15|#1a1c22", "#fb7185|#1b3556", "#4ade80|#2f1847", "#00e5ff|#4c1829", "#ff6b35|#1c252c",
      "#fbbf24|#3b2063", "#2dd4bf|#4a251c", "#f43f5e|#33241e", "#fde047|#1e3052", "#fda4af|#1b3b2f",
      "#312e81|#f3e8d2", "#be123c|#e2edf7", "#14532d|#f7c59f", "#6d28d9|#b5f2dc", "#d97706|#cbd5e1"
    ],
    // 4. 糖果马卡龙 / Candy Macaron — 15 true sweet high-lightness pastel macarons
    [
      "#d9467a|#fbcfe8", "#e05a7a|#fecdd3", "#e87058|#fed7aa", "#d9822b|#fde68a", "#c084fc|#e9d5ff",
      "#16a370|#bbf7d0", "#0d9488|#99f6e4", "#0284c7|#bae6fd", "#3b82f6|#bfdbfe", "#6366f1|#c7d2fe",
      "#c026d3|#f5d0fe", "#e11d48|#fda4af", "#65a30d|#d9f99d", "#0891b2|#a5f3fc", "#a16207|#f3e5ab"
    ],
    // 5. 全景彩虹 / Vivid Spectrum — 15 distinct pure hues spanning the entire wheel
    [
      "#b91c1c", "#c2410c", "#b45309", "#a16207", "#4d7c0f",
      "#15803d", "#0f766e", "#0369a1", "#1d4ed8", "#4338ca",
      "#6d28d9", "#a21caf", "#be185d", "#784421", "#3f4654"
    ],
    // 6. 奶油莫兰迪 / Morandi Cream — Deep smoked / classic muted / creamy oat & rose
    [
      "#9e6b73|#472f34", "#6f917c|#2c3d33", "#6a849e|#2b3847", "#9e856a|#42362a", "#857096|#372c40",
      "#82535c", "#51705d", "#4c657d", "#7d6852", "#675478",
      "#9c5d6b|#e8cfd4", "#4d735e|#cde0d4", "#466582|#cbd9e6", "#876e54|#e8dfd3", "#6d5780|#dcd2e6"
    ],
    // 7. 落日余晖 / Sunset Glow — Golden hour / twilight horizon / pastel afterglow
    [
      "#fde047|#9a3412", "#fb923c|#7c2d12", "#f97316|#5c2018", "#fb7185|#6b1d34", "#f43f5e|#4c1428",
      "#f472b6|#4a1942", "#e879f9|#3b1854", "#c084fc|#2e1a5e", "#818cf8|#1e2252", "#38bdf8|#162847",
      "#ea580c|#fed7aa", "#e11d48|#fecdd3", "#c026d3|#f5d0fe", "#4f46e5|#c7d2fe", "#0284c7|#bae6fd"
    ],
    // 8. 黑金商务 / Obsidian & Gold — Executive obsidian, gold, bronze & cool titanium
    [
      "#fcd34d|#17181c", "#eab308|#1d1c18", "#d97706|#211c17", "#b45309|#1c1816", "#e6b8a2|#21191a",
      "#f8fafc|#1a1d24", "#cbd5e1|#232730", "#8bc3f3|#19202b", "#38bdf8|#18232e", "#34d399|#162420",
      "#27272a|#d4d4d8", "#1e293b|#cbd5e1", "#78350f|#f5e6c8", "#334155|#e2e8f0", "#18181b|#94a3b8"
    ],
    // 9. 猫布奇诺 / Catppuccin — Mocha Dark / Frappé Mid / Latte Bright
    [
      "#f38ba8|#1e1e2e", "#cba6f7|#1e1e2e", "#89b4fa|#1e1e2e", "#94e2d5|#1e1e2e", "#fab387|#1e1e2e",
      "#a8425e", "#6e4c9e", "#35649e", "#2b8278", "#9e5c35",
      "#d20f39|#f5d5df", "#8839ef|#e6d6fb", "#1e66f5|#d3e2fc", "#179299|#caecee", "#fe640b|#fde1cc"
    ],
    // 10. 森林与海洋 / Forest & Ocean — Deep abyss / lush nature / seafoam & warm sand
    [
      "#34d399|#102b22", "#2dd4bf|#0f2b2b", "#38bdf8|#0f2538", "#60a5fa|#14223d", "#a3e635|#1c2b14",
      "#247a46", "#1d7a6e", "#1d658a", "#2e548a", "#6e5536",
      "#15803d|#bbf7d0", "#0f766e|#99f6e4", "#0369a1|#bae6fd", "#a16207|#f3e5c3", "#4d7c0f|#d9f99d"
    ],
    // 11. 复古胶片 / Retro Film — Film shadows / cinematic mid-tones / Portra highlights
    [
      "#e07a5f|#3b1f1c", "#f2cc8f|#382d1b", "#81b29a|#1d332a", "#6b9ac4|#1c2b3d", "#d4a373|#36271c",
      "#9e3f2e", "#a87928", "#4d7552", "#2f6678", "#7d354f",
      "#9a3412|#f2d2c2", "#854d0e|#f4e4bd", "#2d6a4f|#cce3d4", "#1d4e6b|#c9dce8", "#6b2737|#e8ccd2"
    ],
    // 12. 冰蓝科技 / Frost Tech — Signature ice-blue glass, glacier steel & polar mist
    [
      "#8bc3f3|#141923", "#b8d8f5|#171e2b", "#38bdf8|#121e2b", "#22d3ee|#112026", "#818cf8|#171a2e",
      "#295f94", "#247299", "#2a7c8a", "#3a568c", "#475569",
      "#1d5fa3|#cce4fb", "#0284c7|#bae6fd", "#0e7490|#cffafe", "#4338ca|#dbe4ff", "#334155|#e2e8f0"
    ]
  ], ye = {
    en: [
      "Workflow Pro",
      "Cyber Dark",
      "Duotone Clash",
      "Candy Macaron",
      "Vivid Spectrum",
      "Morandi Cream",
      "Sunset Glow",
      "Obsidian & Gold",
      "Catppuccin",
      "Forest & Ocean",
      "Retro Film",
      "Frost Tech"
    ],
    zh: [
      "工作流职能",
      "暗夜霓虹",
      "撞色大师",
      "糖果马卡龙",
      "全景彩虹",
      "奶油莫兰迪",
      "落日余晖",
      "黑金商务",
      "猫布奇诺",
      "森林与海洋",
      "复古胶片",
      "冰蓝科技"
    ]
  };
  const _CUSTOM_PALETTE_KEY = "hk-custom-palettes";
  let _customPalettes = [];
  // ── 面板小对话框（替代 window.prompt / window.confirm）─────────────────────
  // Electron 壳（桌面版/启动器）不实现 window.prompt；页面处于隐藏态时
  // window.confirm 被浏览器静默拒绝直接返回 false —— 两者都表现为"点了没反应"
  // （Pixaroma 同款踩坑结论）。needInput=true 时是命名框，否则是确认框；
  // onOk 在确认时回调（needInput 时收到去空格后的文本）。
  function _hkDialog({ message, needInput = false, defaultValue = "", anchor = null, onOk }) {
    // 独占：先关掉已开的小对话框（避免叠加后一次 Enter 触发多个 onOk）
    document.querySelectorAll(".hk-mini-dialog").forEach((d) => d.remove());
    const wrap = document.createElement("div");
    wrap.className = "hk-mini-dialog notranslate";
    wrap.translate = false;
    wrap.setAttribute("translate", "no");
    const close = () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onOutside, true);
      wrap.remove();
    };
    let done = false;
    const ok = () => {
      // 被后续对话框清场移除后，残留的 document 监听必须自熄
      if (done || !wrap.isConnected) return;
      const v = needInput ? input.value.trim() : true;
      if (needInput && !v) return;
      done = true;
      close();
      onOk(v);
    };
    const onKey = (e) => {
      if (!wrap.isConnected) return;
      const inSelf = wrap.contains(e.target) || (document.activeElement && wrap.contains(document.activeElement));
      if (e.key === "Enter") {
        if (!inSelf) return;
        if (e.target === cancelBtn || document.activeElement === cancelBtn) { e.preventDefault(); close(); return; }
        e.preventDefault();
        ok();
      }
      else if (e.key === "Escape") {
        if (!inSelf && _hasVisibleExternalModal(e.target)) return;
        e.preventDefault();
        close();
      }
    };
    const onOutside = (e) => {
      if (!wrap.contains(e.target) && !(anchor && (e.target === anchor || anchor.contains(e.target)))) close();
    };
    const msg = document.createElement("div");
    msg.className = "hk-mini-dialog-msg";
    msg.textContent = message;
    wrap.appendChild(msg);
    let input = null;
    if (needInput) {
      input = document.createElement("input");
      input.type = "text";
      input.value = defaultValue;
      input.className = "hk-mini-dialog-input";
      wrap.appendChild(input);
    }
    const row = document.createElement("div");
    row.className = "hk-mini-dialog-row";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button", cancelBtn.className = "hk-mini-dialog-cancel", cancelBtn.textContent = _("cancel");
    cancelBtn.addEventListener("click", close);
    const okBtn = document.createElement("button");
    okBtn.type = "button", okBtn.className = "hk-mini-dialog-ok", okBtn.textContent = _("ok");
    okBtn.addEventListener("click", ok);
    row.appendChild(cancelBtn), row.appendChild(okBtn), wrap.appendChild(row);
    document.body.appendChild(wrap);
    // 定位：优先贴在面板外侧（右→左），绝不压住面板与头像；两侧都放不下时
    // 才退回触发按钮下方并整体夹取到视口内
    const wr = wrap.getBoundingClientRect();
    const panelR = document.querySelector(".hk-wrapper")?.getBoundingClientRect();
    const ar = anchor ? anchor.getBoundingClientRect() : null;
    let x, y;
    if (panelR && panelR.right + 8 + wr.width <= window.innerWidth - 8) {
      x = panelR.right + 8, y = ar ? ar.top : (window.innerHeight - wr.height) / 2;
    } else if (panelR && panelR.left - 8 - wr.width >= 8) {
      x = panelR.left - 8 - wr.width, y = ar ? ar.top : (window.innerHeight - wr.height) / 2;
    } else if (ar) {
      x = ar.left, y = ar.bottom + 6;
    } else {
      x = (window.innerWidth - wr.width) / 2, y = (window.innerHeight - wr.height) / 2;
    }
    x = Math.max(8, Math.min(x, window.innerWidth - wr.width - 8));
    y = Math.max(8, Math.min(y, window.innerHeight - wr.height - 8));
    wrap.style.left = x + "px", wrap.style.top = y + "px";
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onOutside, true);
    if (input) input.focus(), input.select();
    else okBtn.focus();
  }
  function _loadCustomPalettes() {
    try {
      const t = localStorage.getItem(_CUSTOM_PALETTE_KEY);
      if (t) { const o = JSON.parse(t); if (Array.isArray(o)) _customPalettes = o.filter(p => p && p.name && Array.isArray(p.colors)).map(p => ({ ...p, colors: p.colors.map(_normChipVal).filter(Boolean) })); }
    } catch {}
  }
  function _saveCustomPalettes() {
    try { localStorage.setItem(_CUSTOM_PALETTE_KEY, JSON.stringify(_customPalettes)); } catch {}
  }
  function _allPalettes() { return [...g2, ..._customPalettes.map(p => p.colors)]; }
  function _paletteCount() { return g2.length + _customPalettes.length; }
  function _isCustomPalette(i) { return i >= g2.length; }
  function N2(i) {
    if (i < g2.length) return (ye[x2] || ye.en)[i] || "";
    const ci = i - g2.length;
    return (_customPalettes[ci] && _customPalettes[ci].name) || _("customPaletteFallback").replace("{n}", ci + 1);
  }
  function Xe() {
    const i = "node-alignment-panel-styles";
    if (document.getElementById(i)) return;
    const t = document.createElement("style");
    t.id = i, t.textContent = panelCSS, document.head.appendChild(t);
  }
  Xe(), me(), S2();
  function ke() {
    const i = document.createElement("section");
    return i.className = "hk-section", i;
  }
  function H2(i, t) {
    const o = document.createElement("p");
    return o.className = "hk-subtitle", o.textContent = i, t && o.setAttribute("data-i18n", t), o;
  }
  function Z2(i, t) {
    const o = document.createElement("div");
    return o.className = `hk-button-grid hk-button-grid-${t}`, i.forEach((a) => {
      o.appendChild($e(a));
    }), o;
  }
  function $e(i) {
    const t = document.createElement("button");
    t.type = "button", t.className = "hk-button", t.dataset.alignmentType = i.type, t.dataset.labelEn = i.label;
    const o = I2(i.type, i.label);
    t.setAttribute("aria-label", o), t.title = o;
    const a = document.createElement("img");
    return a.src = i.icon, a.alt = "", a.draggable = !1, t.appendChild(a), t.addEventListener("mouseenter", (l) => {
      _e(i.type), Ge(t, I2(i.type, i.label));
    }), t.addEventListener("mouseleave", () => {
      X2(), ze();
    }), t.addEventListener("focus", () => _e(i.type)), t.addEventListener("blur", () => X2()), t.addEventListener("click", () => {
      y2(i.type);
    }), t;
  }
  let b2 = null;
  function qe() {
    return b2 || (b2 = document.createElement("div"), b2.className = "hk-align-btn-hint", document.body.appendChild(b2), b2);
  }
  function Ge(i, t) {
    const o = qe();
    o.textContent = t;
    const a = i.getBoundingClientRect();
    o.style.visibility = "hidden", o.classList.add("visible");
    const l = o.offsetWidth, c = o.offsetHeight;
    let p = a.left + a.width / 2 - l / 2, d = a.top - c - 8;
    p = Math.max(6, Math.min(p, window.innerWidth - l - 6)), d < 6 && (d = a.bottom + 8), o.style.left = p + "px", o.style.top = d + "px", o.style.visibility = "";
  }
  function ze() {
    b2 && b2.classList.remove("visible");
  }
  function je() {
    if (!H) return;
    H.querySelectorAll(".hk-button").forEach((o) => {
      const a = o.dataset.alignmentType || "", l = o.dataset.labelEn || "", c = I2(a, l);
      o.setAttribute("aria-label", c), o.title = c;
    }), document.querySelectorAll(".hk-align-popup .hk-button").forEach((o) => {
      const a = o.dataset.alignmentType || "", l = o.dataset.labelEn || "", c = I2(a, l);
      o.setAttribute("aria-label", c), o.title = c;
    });
    const _popupTitles = document.querySelectorAll(".hk-align-popup-title");
    const _titleKeys = ["basicAlignment", "sizeAdjustment", "flowAlignment", "groupSection"];
    _popupTitles.forEach((el, idx) => { if (_titleKeys[idx]) el.textContent = _(_titleKeys[idx]); });
    const _gBtnEl = document.querySelector(".hk-align-popup .hk-create-group-btn");
    if (_gBtnEl) {
      _gBtnEl.setAttribute("aria-label", _("createGroup"));
      const _gSpan = _gBtnEl.querySelector("span");
      if (_gSpan) _gSpan.textContent = _("createGroup");
    }
    const _fitBtnEl = document.querySelector(".hk-align-popup .hk-fit-group-btn");
    if (_fitBtnEl) {
      _fitBtnEl.setAttribute("aria-label", _("fitGroup"));
      const _fSpan = _fitBtnEl.querySelector("span");
      if (_fSpan) _fSpan.textContent = _("fitGroupShort");
    }
    const _fsLabEl = document.querySelector(".hk-align-popup .hk-grp-font-label");
    if (_fsLabEl) _fsLabEl.textContent = _("groupFontSize");
    const _fsSlEl = document.querySelector(".hk-align-popup .hk-grp-font-slider");
    if (_fsSlEl) _fsSlEl.setAttribute("aria-label", _("groupFontSize"));
    document.querySelectorAll(".hk-grp-font-preset").forEach((el) => {
      el.title = `${_("groupFontSize")} ${el.textContent} · ${_("groupFontPresetHint")}`;
      el.setAttribute("aria-label", el.title);
    });
  }
  function Ae(i) {
    if (typeof i !== "string") return null;
    const t = i.replace("#", "");
    if (t.length === 3) {
      const o = parseInt(t[0] + t[0], 16), a = parseInt(t[1] + t[1], 16), l = parseInt(t[2] + t[2], 16);
      return { r: o, g: a, b: l };
    }
    return t.length === 6 ? {
      r: parseInt(t.slice(0, 2), 16),
      g: parseInt(t.slice(2, 4), 16),
      b: parseInt(t.slice(4, 6), 16)
    } : null;
  }
  function Ue(i, t, o) {
    const a = (l) => Math.max(0, Math.min(255, Math.round(l))).toString(16).padStart(2, "0");
    return `#${a(i)}${a(t)}${a(o)}`;
  }
  function re(i) {
    const t = Ae(i);
    // Malformed hex parses to NaN channels — treat like unparsable (A5)
    if (!t || Number.isNaN(t.r + t.g + t.b)) return null;
    const o = t.r / 255, a = t.g / 255, l = t.b / 255, c = Math.max(o, a, l), p = Math.min(o, a, l), d = c - p;
    let u = 0;
    d !== 0 && (c === o ? u = (a - l) / d % 6 : c === a ? u = (l - o) / d + 2 : u = (o - a) / d + 4), u = Math.round(u * 60), u < 0 && (u += 360);
    const y = (c + p) / 2, x = d === 0 ? 0 : d / (1 - Math.abs(2 * y - 1));
    return { h: u, s: x, l: y };
  }
  function Le(i, t, o) {
    const a = (1 - Math.abs(2 * o - 1)) * t, l = a * (1 - Math.abs(i / 60 % 2 - 1)), c = o - a / 2;
    let p = 0, d = 0, u = 0;
    return 0 <= i && i < 60 ? (p = a, d = l, u = 0) : 60 <= i && i < 120 ? (p = l, d = a, u = 0) : 120 <= i && i < 180 ? (p = 0, d = a, u = l) : 180 <= i && i < 240 ? (p = 0, d = l, u = a) : 240 <= i && i < 300 ? (p = l, d = 0, u = a) : (p = a, d = 0, u = l), Ue((p + c) * 255, (d + c) * 255, (u + c) * 255);
  }
  function Y2(i, t) {
    const o = re(i);
    if (!o) return i;
    const a = Math.max(0, Math.min(1, o.l + t));
    return Le(o.h, o.s, a);
  }
  function P2(i) {
    const t = Ae(i);
    // Same NaN-channel guard as re() — a truthy garbage object must not
    // produce a NaN luminance for a0/Ne (B4)
    return t && !Number.isNaN(t.r + t.g + t.b) ? Ke(t) : 0;
  }
  function Ke(i) {
    const t = (o) => {
      const a = o / 255;
      return a <= 0.03928 ? a / 12.92 : Math.pow((a + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * t(i.r) + 0.7152 * t(i.g) + 0.0722 * t(i.b);
  }
  function Ee(i, t) {
    const o = Math.max(i, t), a = Math.min(i, t);
    return (o + 0.05) / (a + 0.05);
  }
  function p2(i) {
    if (typeof i != "string") return null;
    let t = i.trim();
    return t ? (t.startsWith("#") || (t = `#${t}`), /^#([0-9a-fA-F]{3})$/.test(t) && (t = `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`), /^#([0-9a-fA-F]{6})$/.test(t) ? t.toLowerCase() : null) : null;
  }
  function _splitChipVal(i) {
    if (Array.isArray(i) && i.length >= 2) {
      const t = p2(i[0]), b = p2(i[1]);
      return t && b ? { title: t, body: b } : null;
    }
    if (typeof i === "string" && i.includes("|")) {
      const parts = i.split("|");
      const t = p2(parts[0]), b = p2(parts[1]);
      return t && b ? { title: t, body: b } : null;
    }
    return null;
  }
  function _normChipVal(i) {
    const pair = _splitChipVal(i);
    if (pair) return `${pair.title}|${pair.body}`;
    return p2(i);
  }
  function Je() {
    var o;
    const i = [], t = (o = window.LGraphCanvas) == null ? void 0 : o.node_colors;
    if (t)
      for (const a of Object.keys(t)) {
        const l = t[a], c = (l == null ? void 0 : l.bgcolor) || (l == null ? void 0 : l.color) || (l == null ? void 0 : l.groupcolor), p = p2(c);
        if (p && !i.includes(p) && i.push(p), i.length >= E2) break;
      }
    return i.length || Q2.forEach((a) => {
      const l = p2(a);
      l && !i.includes(l) && i.length < E2 && i.push(l);
    }), i.slice(0, E2);
  }
  function Qe() {
    var i;
    try {
      const t = (i = window.localStorage) == null ? void 0 : i.getItem(de);
      if (t) {
        const o = JSON.parse(t);
        if (Array.isArray(o)) {
          const a = o.map((l) => _normChipVal(l)).filter((l) => !!l);
          if (a.length)
            return a.slice(0, E2);
        }
      }
    } catch {
    }
    return Je();
  }
  function e0(i) {
    var t;
    try {
      (t = window.localStorage) == null || t.setItem(de, JSON.stringify(i));
    } catch {
    }
  }
  function t0() {
    var i;
    try {
      const t = (i = window.localStorage) == null ? void 0 : i.getItem(fe);
      if (t) {
        const o = JSON.parse(t);
        if (Array.isArray(o)) {
          const a = o.map((l) => _normChipVal(l)).filter((l) => !!l);
          if (a.length)
            return a.slice(0, ee);
        }
      }
    } catch {
    }
    return [];
  }
  function i0(i) {
    var t;
    try {
      (t = window.localStorage) == null || t.setItem(fe, JSON.stringify(i));
    } catch {
    }
  }
  let _savedPage = 0;
  function Me() {
    if (w2) {
      if (w2.replaceChildren(), !C2.length) {
        const i = document.createElement("span");
        i.className = "hk-saved-empty", i.textContent = "—", w2.appendChild(i);
        return;
      }
      const _perPage = 9;
      const _total = C2.length;
      const _maxPage = Math.max(0, Math.ceil(_total / _perPage) - 1);
      _savedPage = Math.min(_savedPage, _maxPage);
      const _start = _savedPage * _perPage;
      const _page = C2.slice(_start, _start + _perPage);
      _page.forEach((i) => {
        const t = ne(i);
        w2.appendChild(t);
      });
    }
  }
  let _activeChipToken = null;
  function r0(i) {
    const t = _normChipVal(i);
    t && (C2 = [t, ...C2.filter((o) => o !== t)], C2.length > ee && (C2.length = ee), i0(C2), Me());
  }
  function Se() {
    M2 && (M2.replaceChildren(), f2.forEach((i) => {
      const t = ne(i);
      M2.appendChild(t);
    }));
  }
  function He(i) {
    const t = _normChipVal(i);
    if (!t || !c2) return;
    const o = _splitChipVal(t) ? v2(t) : _previewOpt(t);
    c2.style.setProperty("--hk-custom-preview-color", o.bgcolor), c2.style.background = `linear-gradient(90deg,
            ${o.color} 0%,
            ${o.color} 33%,
            ${o.bgcolor} 33%,
            ${o.bgcolor} 66%,
            ${o.groupcolor} 66%,
            ${o.groupcolor} 100%)`;
  }
  function Fe(i) {
    const t = _normChipVal(i);
    if (!t) return;
    const pair = _splitChipVal(t);
    _activeChipToken = pair ? t : null;
    const dispHex = pair ? pair.body : t;
    U && (U.value = dispHex.toUpperCase()), He(t);
  }
  function o0(i) {
    const t = _normChipVal(i);
    t && (f2 = [t, ...f2.filter((o) => o !== t)], f2.length > E2 && (f2.length = E2), e0(f2), Se(), Fe(t));
  }
  function Be(i) {
    const t = p2(i);
      // End the live preview FIRST (restores pre-input colors), then commit —
      // the reverse order let _2() overwrite the just-committed color and
      // poisoned the undo baseline (A7, same order as the SV picker path)
      t && (_2(), oe(t, !0));
  }
  function Ne(i, t, o, a = 6) {
    let l = t, c = 0;
    for (; Math.abs(P2(i) - P2(l)) < 0.08 && c < a; ) {
      const p = Y2(l, o);
      if (p === l) break;
      l = p, c += 1;
    }
    return l;
  }
  function v2(i) {
    const _pair = _splitChipVal(i);
    if (_pair) {
      const _thsl = re(_pair.title), _bhsl = re(_pair.body);
      let _gc = _pair.title;
      if (_thsl && _thsl.s >= 0.14) _gc = Le(_thsl.h, Math.min(0.82, _thsl.s * 0.92), Math.max(0.32, Math.min(0.62, _thsl.l)));
      else if (_bhsl) _gc = Le(_bhsl.h, _bhsl.s, Math.min(0.56, Math.max(0.28, _bhsl.l + 0.14)));
      const _tc = P2(_pair.title) >= 0.34 ? "#000000" : "#FFFFFF";
      return {
        color: _pair.title,
        bgcolor: _pair.body,
        groupcolor: p2(_gc) || _pair.title,
        textcolor: _tc
      };
    }
    i = typeof i === "string" ? i : "";
    const a = p2(i) || "#295f94";
    const l = re(a);
    let c, p;
    if (l) {
      if (l.l < 0.56) {
        // Unified polarity: vivid high-saturation top header + comfortable colored body (L: 30%–42%)
        const _tgtL = Math.min(0.68, Math.max(0.46, l.l + 0.20));
        const _tgtS = l.s < 0.08 ? l.s : Math.min(0.88, l.s * 1.22 + 0.08);
        c = Le(l.h, _tgtS, _tgtL);
        p = Le(l.h, l.s < 0.08 ? l.s : Math.min(0.68, l.s * 1.08), Math.min(0.54, l.l + 0.12));
      } else {
        // Explicit bright custom body: deeper companion header
        const _tgtL = Math.max(0.26, l.l - 0.18);
        const _tgtS = l.s < 0.08 ? l.s : Math.min(0.82, l.s * 1.06);
        c = Le(l.h, _tgtS, _tgtL);
        p = Le(l.h, l.s, Math.max(0.22, l.l - 0.10));
      }
      p = Ne(a, p, 0.08);
    } else {
      c = "#4a89c7";
      p = "#386fa6";
    }
    const _tc = P2(c) >= 0.34 ? "#000000" : "#FFFFFF";
    return {
      color: p2(c) || "#4a89c7",
      bgcolor: a,
      groupcolor: p2(p) || "#386fa6",
      textcolor: _tc
    };
  }
  function _randomNiceHex() {
    const h = Math.floor(Math.random() * 360);
    const s = 0.18 + Math.random() * 0.64; // 18%–82%: Morandi soft to vivid
    const l = 0.22 + Math.random() * 0.54; // 22%–76%: deep to bright pastel
    return Le(h, s, l);
  }
  // ── Dual-track color option builder ──
  // When linked, behaves exactly like v2(hex).
  // When unlinked, uses stored _titleHex and _bodyHex independently.
  function _dualOpt(titleHex, bodyHex) {
    const _bhsl = re(bodyHex), _thsl = re(titleHex);
    let _gc = bodyHex;
    if (_bhsl) { _gc = Le(_bhsl.h, _bhsl.s, Math.max(0.02, Math.min(0.98, _bhsl.l + 0.15))); }
    _gc = Ne(bodyHex, _gc, 0.1);
    const _tc = (_thsl && _thsl.l >= 0.56) ? "#000000" : "#FFFFFF";
    return { color: titleHex, bgcolor: bodyHex, groupcolor: _gc, textcolor: _tc };
  }
  function _previewOpt(hex) {
    const t = p2(hex) || "#252830";
    if (_dualLinked || !_titleHex || !_bodyHex) return v2(t);
    return _dualMode === "T" ? _dualOpt(t, _bodyHex) : _dualOpt(_titleHex, t);
  }
  function _buildOpt(hex) {
    if (_splitChipVal(hex)) return v2(hex);
    if (_dualLinked || !_titleHex || !_bodyHex) return v2(hex);
    if (_dualMode === "T") { _titleHex = hex; return _dualOpt(_titleHex, _bodyHex); }
    _bodyHex = hex; return _dualOpt(_titleHex, _bodyHex);
  }
  // Shared "create group from selection" — used by BOTH the align-popup button
  // and the panel toolbar button so group colors can never diverge between the
  // two entry points (both honor the title/body dual-track mode via _buildOpt).
  function _hkCreateGroup() {
    const _grp = window.HkGroups && window.HkGroups.createGroupFromSelection && window.HkGroups.createGroupFromSelection();
    if (_grp) {
      let _colorOpt = null;
      if (_colorClip) {
        _colorOpt = _colorClip;
      } else if (f2.length > 0 && f2[0]) {
        _colorOpt = _buildOpt(f2[0]);
      }
      if (_colorOpt && A.length > 0) {
        // Colour-undo baseline BEFORE repainting, same as oe()/paste do —
        // otherwise this repaint has no ↶ entry (F6)
        _cPushUndo([...A], [...L2]);
        const _graphs = /* @__PURE__ */ new Set();
        A.forEach((u) => { u != null && u.graph && _graphs.add(u.graph); });
        _graphs.forEach((u) => { var y; return (y = u == null ? void 0 : u.beforeChange) == null ? void 0 : y.call(u); });
        A.forEach((u) => { ae(u, _colorOpt); });
        _graphs.forEach((u) => { var y; return (y = u == null ? void 0 : u.afterChange) == null ? void 0 : y.call(u); });
        _grp.color = _colorOpt.groupcolor || _colorOpt.bgcolor || _colorOpt.color;
        const _l = (window.LGraphCanvas == null ? void 0 : window.LGraphCanvas.active_canvas) ?? (window.app == null ? void 0 : window.app.canvas);
        _l == null || _l.setDirty == null || _l.setDirty.call(_l, !0, !0);
      }
      k2(_("groupCreated") + " \u2713", "success");
    } else k2(_("selectToGroup"), "warning");
  }
  // ── Unified color picker bridge ──
  function _openSvPicker(anchorEl, onPick, onCommit) {
    if (window.HkColorPicker?.isOpen?.() && window.HkColorPicker.getAnchor?.() === anchorEl) {
      _closeSvPicker();
      return;
    }
    _closeSvPicker();
    const _pickerInitHex = (!(_dualLinked) && (_dualMode === "T" ? _titleHex : _bodyHex)) || p2((U == null ? void 0 : U.value) || "") || "#252830";
    if (window.HkColorPicker && typeof window.HkColorPicker.open === "function") {
      window.HkColorPicker.open({
        anchorEl,
        color: _pickerInitHex,
        onChange: onPick,
        onCommit,
        onCancel: () => { _2(); Fe(_pickerInitHex); },
      });
    }
  }
  function _closeSvPicker() {
    // Any close is a CANCEL for the in-flight preview: restore the pre-preview
    // colors first — same _2() the swatch mouseleave / hex blur paths call —
    // otherwise the node stays painted and e2.active dangles, poisoning the
    // next preview's baseline (F5). No-op when no preview is active.
    _2();
    if (window.HkColorPicker && typeof window.HkColorPicker.close === "function") {
      window.HkColorPicker.close({ silent: true });
    }
  }
  function oe(i, useDual) {
    var c, p, d;
    const t = [...A, ...L2];
    if (!t.length) {
      k2(_("selectToApply"), "warning");
      return;
    }
    if (e2.active) {
      // Preview still on: build the undo baseline from the pre-preview colors
      // the e2 snapshot holds — the current colors are preview-covered (A7)
      _cPushSnapshot({ nodes: [...e2.nodes].map(([n, co]) => ({ n, color: co.color, bgcolor: co.bgcolor, groupcolor: co.groupcolor, textcolor: co.textcolor })), groups: [...e2.groups].map(([g, gc]) => ({ g, color: gc.color })) });
    } else _cPushUndo([...A], [...L2]);
    const o = useDual ? _buildOpt(i) : v2(i), a = /* @__PURE__ */ new Set();
    t.forEach((u) => {
      u != null && u.graph && a.add(u.graph);
    }), a.forEach((u) => {
      var y;
      return (y = u == null ? void 0 : u.beforeChange) == null ? void 0 : y.call(u);
    }), t.forEach((u) => {
      ae(u, o);
    }), a.forEach((u) => {
      var y;
      return (y = u == null ? void 0 : u.afterChange) == null ? void 0 : y.call(u);
    });
    const _recTok = !useDual ? (_normChipVal(i) || o.bgcolor) : (!_dualLinked && _titleHex && _bodyHex ? `${_titleHex}|${_bodyHex}` : o.bgcolor);
    o0(_recTok), Pe();
    const l = ((c = window.LGraphCanvas) == null ? void 0 : c.active_canvas) ?? ((p = window.app) == null ? void 0 : p.canvas);
    (d = l == null ? void 0 : l.setDirty) == null || d.call(l, !0, !0);
  }
  function ae(i, t) {
    var _isGroup = !("is_selected" in i) && ("selected" in i || (i == null ? void 0 : (_c = i.constructor) == null ? void 0 : _c.name) === "LGraphGroup");
    var _c;
    var _gc = t.groupcolor || t.bgcolor || t.color;
    if (typeof i.setColorOption == "function") {
      if (_isGroup) i.setColorOption({ color: _gc, bgcolor: _gc, groupcolor: _gc });
      else i.setColorOption(t);
    } else {
      if (_isGroup) i.color = _gc;
      else { i.color = t.color, i.bgcolor = t.bgcolor, i.groupcolor = t.groupcolor; }
    }
    if (t.textcolor !== undefined && !_isGroup) i.textcolor = t.textcolor;
  }
  function W2(i) {
    if (e2.active) return;
    e2.active = !0, e2.colorOption = i, e2.nodes.clear(), e2.groups.clear(), A.forEach((o) => {
      e2.nodes.set(o, {
        color: o.color,
        bgcolor: o.bgcolor,
        groupcolor: o.groupcolor,
        textcolor: o.textcolor
      });
    }), L2.forEach((o) => {
      e2.groups.set(o, {
        color: o.color
      });
    });
  }
  function se(i) {
    var o, a, l;
    A.forEach((c) => ae(c, i)), L2.forEach((c) => ae(c, i));
    const t = ((o = window.LGraphCanvas) == null ? void 0 : o.active_canvas) ?? ((a = window.app) == null ? void 0 : a.canvas);
    (l = t == null ? void 0 : t.setDirty) == null || l.call(t, !0, !0);
  }
  function _2() {
    var o, a, l;
    if (!e2.active) return;
    let i;
    for (const c of e2.nodes.values())
      if (c.bgcolor) {
        i = c.bgcolor;
        break;
      }
    if (!i) {
      for (const c of e2.groups.values())
        if (c.color) {
          i = c.color;
          break;
        }
    }
    e2.nodes.forEach((c, p) => {
      if (!p) return;
      if (typeof p.setColorOption == "function") {
        if (c.color === void 0 && c.bgcolor === void 0 && c.groupcolor === void 0) p.setColorOption(null);
        else p.setColorOption({ color: c.color, bgcolor: c.bgcolor, groupcolor: c.groupcolor });
      } else {
        if (c.color === void 0) delete p.color; else p.color = c.color;
        if (c.bgcolor === void 0) delete p.bgcolor; else p.bgcolor = c.bgcolor;
        if (c.groupcolor === void 0) delete p.groupcolor; else p.groupcolor = c.groupcolor;
      }
      if (c.textcolor === void 0) delete p.textcolor; else p.textcolor = c.textcolor;
    }), e2.groups.forEach((c, p) => {
      p && (typeof p.setColorOption == "function" ? c.color === void 0 ? p.setColorOption(null) : p.setColorOption({
        color: c.color,
        bgcolor: c.color,
        groupcolor: c.color
      }) : c.color === void 0 ? delete p.color : p.color = c.color);
    }), e2.active = !1, e2.colorOption = null;
    const t = ((o = window.LGraphCanvas) == null ? void 0 : o.active_canvas) ?? ((a = window.app) == null ? void 0 : a.canvas);
    (l = t == null ? void 0 : t.setDirty) == null || l.call(t, !0, !0);
  }
  function s0(i, t) {
    const o = (a) => {
      a == null || a.preventDefault(), _2(), D2 = !0, oe(t);
    };
    i.addEventListener("click", o), i.addEventListener("keydown", (a) => {
      (a.key === "Enter" || a.key === " ") && (a.preventDefault(), o());
    }), i.addEventListener("mouseenter", () => {
      if (D2) return;
      const a = v2(t);
      W2(a), se(a);
    }), i.addEventListener("focus", () => {
      const a = v2(t);
      W2(a), se(a);
    }), i.addEventListener("mouseleave", () => { _2(), D2 = !1; }), i.addEventListener("blur", () => { _2(), D2 = !1; });
  }
  function ne(i, t = !0) {
    const _tok = _normChipVal(i) || "#295f94", o = v2(_tok), a = _splitChipVal(_tok) ? `${o.color.toUpperCase()} / ${o.bgcolor.toUpperCase()}` : o.bgcolor.toUpperCase(), l = document.createElement(t ? "button" : "div");
    return t && (l.type = "button", l.setAttribute("aria-label", `${_("applyColor")} ${a}`), l.title = `${_("applyColor")} ${a}`), l.className = "hk-color-chip hk-color-chip-dual", l.style.setProperty("--hk-chip-title", o.color), l.style.setProperty("--hk-chip-body", o.bgcolor), l.dataset.colorHex = _tok, t && s0(l, _tok), l;
  }
  function le(i, t) {
    const _all = _allPalettes();
    if (!_all.length) return;
    const o = _all.length, a = (t % o + o) % o;
    o2 = a;
    const l = _all[a].map(c => c);
    i.replaceChildren(), l.forEach((p) => {
      const d = ne(p);
      i.appendChild(d);
    }), i.setAttribute("aria-label", _("harmonyPaletteOf").replace("{a}", a + 1).replace("{o}", o));
    const c = H == null ? void 0 : H.querySelector(".hk-palette-select");
    c && (c.value = String(a));
    const cLbl = H == null ? void 0 : H.querySelector(".hk-palette-select-label");
    cLbl && (cLbl.textContent = `${a + 1}. ${N2(a)}`), Pe();
  }
  function Pe() {
    var o, a, b;
    if (!H) return;
    const i = (a = (o = e2.colorOption) == null ? void 0 : o.bgcolor) == null ? void 0 : a.toLowerCase();
    const tc = (b = (o = e2.colorOption) == null ? void 0 : o.color) == null ? void 0 : b.toLowerCase();
    const pairKey = tc && i ? `${tc}|${i}` : null;
    H.querySelectorAll(".hk-color-chip").forEach((l) => {
      var p;
      const c = (p = l.dataset.colorHex) == null ? void 0 : p.toLowerCase();
      l.classList.toggle("selected", !!c && ((!!pairKey && c === pairKey) || (!!i && !c.includes("|") && c === i)));
    });
  }
  let F2 = !1, v = null, ce = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  let _dualMode = "B", _dualLinked = !0, _titleHex = null, _bodyHex = null, _colorClip = null;
  let _clipBtns = { mainCopy: null, mainPaste: null, quickCopy: null, quickPaste: null };
  let _grpPreviewCbs = [];
  function _updateClipUI() {
    const _hex = _colorClip ? (_colorClip.bgcolor || _colorClip.color || null) : null;
    Object.values(_clipBtns).forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle("has-clip", !!_colorClip);
      if (_hex && (btn.classList.contains("hk-paste-btn") || btn.classList.contains("hk-quick-paste"))) {
        let ind = btn.querySelector(".hk-clip-indicator");
        if (!ind) { ind = document.createElement("div"); ind.className = "hk-clip-indicator"; btn.appendChild(ind); }
        ind.style.background = _hex;
      }
    });
    _grpPreviewCbs.forEach((cb) => { try { cb(); } catch (e) {} });
  }
  function _hkBindClipButtons(copyBtn, pasteBtn, quick, afterPaste) {
    copyBtn.addEventListener("click", (P) => {
      quick && (P.stopPropagation(), _2());
      if (!A.length && !L2.length) { k2(_("selectToApply"), "warning"); return; }
      let raw = null;
      for (const n of A) { if (n) { raw = { color: n.color, bgcolor: n.bgcolor, groupcolor: n.groupcolor, textcolor: n.textcolor }; break; } }
      if (!raw) for (const g of L2) { if (g && g.color) { raw = { color: g.color, bgcolor: g.color, groupcolor: g.color, textcolor: void 0 }; break; } }
      if (raw) {
        _colorClip = raw, k2(_("copyColor") + " ✓", "success");
        _clipBtns[quick ? "quickCopy" : "mainCopy"] = copyBtn, _clipBtns[quick ? "quickPaste" : "mainPaste"] = pasteBtn, _updateClipUI();
        copyBtn.classList.add("clip-flash"), setTimeout(() => copyBtn.classList.remove("clip-flash"), 600);
      } else k2(_("noNodeColor"), "info");
    }), pasteBtn.addEventListener("click", (P) => {
      quick && (P.stopPropagation(), _2());
      if (!_colorClip) { k2(_("noColorClip"), "info"); return; }
      if (!A.length && !L2.length) { k2(_("selectToApply"), "warning"); return; }
      _cPushUndo([...A], [...L2]);
      const t = [...A, ...L2], a = /* @__PURE__ */ new Set();
      t.forEach((u) => { u != null && u.graph && a.add(u.graph); }), a.forEach((u) => { var y; return (y = u == null ? void 0 : u.beforeChange) == null ? void 0 : y.call(u); }), t.forEach((u) => { ae(u, _colorClip); }), a.forEach((u) => { var y; return (y = u == null ? void 0 : u.afterChange) == null ? void 0 : y.call(u); }), Pe();
      { const _l = (window.LGraphCanvas == null ? void 0 : window.LGraphCanvas.active_canvas) ?? (window.app == null ? void 0 : window.app.canvas); _l == null ? void 0 : _l.setDirty == null ? void 0 : _l.setDirty.call(_l, !0, !0); }
      k2(_("pasteColor") + " ✓", "success"), afterPaste == null || afterPaste();
    });
  }
  document.addEventListener("mousemove", (i) => {
    ce.x = i.clientX, ce.y = i.clientY;
  });
  function n0() {
    if (!T) return;
    if (!_langManual) {
      const auto = De();
      if (auto !== x2) { x2 = auto; Ie(); }
    }
    S2(), F2 = !0;
    const i = T.offsetWidth || 280, t = T.offsetHeight || 500;
    let o = ce.x - i / 2, a = ce.y - t / 2;
    // Restore last dragged position ("hk-position", written by the header-drag
    // mouseup handler) — fall back to centering on the mouse for first open
    try {
      const _sv = JSON.parse(window.localStorage.getItem("hk-position") || "null");
      if (_sv && _sv.left != null && _sv.top != null) o = _sv.left, a = _sv.top;
    } catch {
    }
    const l = 20;
    o = Math.max(l, Math.min(o, window.innerWidth - i - l)), a = Math.max(l, Math.min(a, window.innerHeight - t - l)), T.style.left = o + "px", T.style.top = a + "px", T.style.transform = "", T.classList.add("visible"), v && v.classList.add("hidden");
    const c = document.querySelector(".hk-quick-color-popup");
    c && c.classList.remove("visible");
    const p = document.querySelector(".hk-align-popup");
    p && p.classList.remove("visible");
    const d = document.querySelector(".hk-float-hint");
    d && d.classList.remove("visible"), $2(), _scheduleSelFallback(300), setTimeout(() => {
      H == null || H.focus();
    }, 0);
  }
  function l0() {
    if (!T) return;
    F2 = !1, T.classList.remove("visible");
    const i = document.querySelector(".hk-dblclose-hint");
    i && i.classList.remove("visible"), v && v.classList.remove("hidden");
    const q = document.querySelector(".hk-quick-color-popup");
    q && q.classList.remove("visible");
    const a = document.querySelector(".hk-align-popup");
    a && a.classList.remove("visible");
    document.querySelectorAll(".hk-palette-menu").forEach((el) => el.remove());
    document.querySelectorAll(".hk-palette-select-wrap.open").forEach((el) => el.classList.remove("open"));
  }
  function pe(i) {
    (typeof i === "boolean" ? i : !F2) ? n0() : l0();
  }
  function c0() {
    var i;
    try {
      const t = (i = window.localStorage) == null ? void 0 : i.getItem("hk-user-icon");
      t && (U2 = t);
    } catch {
    }
  }
  function p0(i) {
    var t;
    try {
      (t = window.localStorage) == null || t.setItem("hk-user-icon", i), U2 = i;
    } catch {
    }
  }
  function h0() {
    const i = document.createElement("input");
    return i.type = "file", i.accept = "image/*", i.style.display = "none", i.addEventListener("change", (t) => {
      const o = t.target;
      if (o.files && o.files[0]) {
        const a = new FileReader();
        a.onload = (l) => {
          var p;
          const c = (p = l.target) == null ? void 0 : p.result;
          c && (p0(c), u0());
        }, a.readAsDataURL(o.files[0]);
      }
    }), i;
  }
  function u0() {
    if (!v) return;
    const i = v.querySelector("img");
    i && (i.src = U2 || he);
  }
  function d0() {
    var M;
    if (v) return;
    v = document.createElement("div"), v.className = "hk-floating-btn", v.style.right = "24px", v.style.bottom = "24px";
    const i = document.createElement("img");
    i.src = U2 || he, i.alt = "", i.draggable = !1, v.appendChild(i), v.addEventListener("click", (m) => {
      if (m.stopPropagation(), a) {
        a = !1;
        return;
      }
      pe();
    }), v.addEventListener("contextmenu", (m) => {
      m.preventDefault(), m.stopPropagation(), !F2 && (Z.classList.contains("visible") ? Y() : L());
    }, !0);
    let t = !1, o = !1, a = !1, l = 0, c = 0, p = 0, d = 0, u = 0;
    const y = 4, x = (m) => {
      if (!o || !v) return;
      if (m.buttons !== void 0 && !(m.buttons & 1)) { k(m); return; }
      const C = m.clientX - l, z = m.clientY - c;
      if (!t) {
        if (Math.abs(C) < y && Math.abs(z) < y)
          return;
        t = !0, a = !0, window.__hkFloatingDrag = !0, v.style.cursor = "grabbing", v.style.transition = "none", F && (window.clearTimeout(F), F = void 0), N.classList.remove("visible"), V(), Z.classList.remove("visible"), ze();
      }
      u || (u = requestAnimationFrame(() => {
        if (u = 0, !o || !t || !v) return;
        let P = p + (m.clientX - l), j = d + (m.clientY - c);
        const R = 48;
        P = Math.max(10, Math.min(P, window.innerWidth - R - 10)), j = Math.max(10, Math.min(j, window.innerHeight - R - 10)), v.style.left = P + "px", v.style.top = j + "px", v.style.right = "auto", v.style.bottom = "auto";
      }));
    }, k = (m) => {
      var C;
      if (v) {
        if (t) {
          m.stopPropagation(), m.preventDefault(), v.style.transition = "";
          try {
            const z = v.getBoundingClientRect();
            (C = window.localStorage) == null || C.setItem(
              "hk-float-btn-pos",
              JSON.stringify({ left: z.left, top: z.top })
            );
          } catch {
          }
          F && (window.clearTimeout(F), F = void 0), v.matches(":hover") && (F = window.setTimeout(S, 120));
        }
        o = !1, t = !1, window.__hkFloatingDrag = !1, v.style.cursor = "pointer";
      }
    };
    v.addEventListener("mousedown", (m) => {
      if (m.button !== 0) return;
      o = !0, t = !1, F && (window.clearTimeout(F), F = void 0), i2 && (window.clearTimeout(i2), i2 = void 0), l = m.clientX, c = m.clientY;
      const C = v.getBoundingClientRect();
      p = C.left, d = C.top, m.preventDefault();
    }), document.addEventListener("mousemove", x), document.addEventListener("mouseup", k);
    try {
      const m = (M = window.localStorage) == null ? void 0 : M.getItem("hk-float-btn-pos");
      if (m) {
        const C = JSON.parse(m);
        if (C.left != null && C.top != null) {
          const _R = 48;
          let _cl = Math.max(10, Math.min(C.left, window.innerWidth - _R - 10));
          let _ct = Math.max(10, Math.min(C.top, window.innerHeight - _R - 10));
          v.style.left = _cl + "px", v.style.top = _ct + "px", v.style.right = "auto", v.style.bottom = "auto";
        }
      }
    } catch {
    }
    window.addEventListener("resize", () => {
      if (!v) return;
      if (v.style.left === "" || v.style.top === "") return;
      const _R = 48;
      const _vw = Math.max(window.innerWidth, _R + 20);
      const _vh = Math.max(window.innerHeight, _R + 20);
      let _origLeft = parseFloat(v.style.left);
      let _origTop = parseFloat(v.style.top);
      try {
        const _saved = JSON.parse(window.localStorage.getItem("hk-float-btn-pos") || "{}");
        if (_saved.left != null) _origLeft = _saved.left;
        if (_saved.top != null) _origTop = _saved.top;
      } catch {
      }
      let _cl = Math.max(10, Math.min(_origLeft, _vw - _R - 10));
      let _ct = Math.max(10, Math.min(_origTop, _vh - _R - 10));
      v.style.left = _cl + "px", v.style.top = _ct + "px";
    });
    document.body.appendChild(v);
    const N = document.createElement("div");
    N.className = "hk-quick-color-popup notranslate", N.translate = false, N.setAttribute("translate", "no"), document.body.appendChild(N);
    let X, F, f = "right";
    const w = () => {
      N.replaceChildren();
      const _grid = document.createElement("div");
      _grid.className = "hk-quick-grid";
      const _colors = (f2.length ? f2 : Q2).slice(0, 9);
      _colors.forEach((C, idx) => {
        if (idx === 4) {
          const z = document.createElement("button");
          z.type = "button", z.className = "hk-quick-random", z.innerHTML = "&#127922;", z.title = _("randomColor"), z.setAttribute("aria-label", _("randomColor")), z.addEventListener("click", (P) => {
            P.stopPropagation(), _2();
            const hex = _randomNiceHex();
            oe(hex), w();
          }), _grid.appendChild(z);
        } else {
          const z = document.createElement("button");
          const _tok = _normChipVal(C) || "#295f94", _o = v2(_tok), _disp = _splitChipVal(_tok) ? `${_o.color.toUpperCase()} / ${_o.bgcolor.toUpperCase()}` : _o.bgcolor.toUpperCase(), _lbl = `${_("applyColor")} ${_disp}`;
          z.type = "button", z.className = "hk-quick-chip hk-color-chip-dual", z.style.setProperty("--hk-chip-title", _o.color), z.style.setProperty("--hk-chip-body", _o.bgcolor), z.dataset.colorHex = _tok, z.title = _lbl, z.setAttribute("aria-label", _lbl), z.addEventListener("mouseenter", () => {
            if (!A.length && !L2.length) return;
            const _o = v2(_tok);
            W2(_o), se(_o);
          }), z.addEventListener("mouseleave", () => _2()), z.addEventListener("click", (P) => {
            P.stopPropagation(), _2(), oe(_tok);
          }), _grid.appendChild(z);
        }
      });
      N.appendChild(_grid);
      const _bar = document.createElement("div");
      _bar.className = "hk-quick-actionbar";
      const _pick = document.createElement("button");
      _pick.type = "button", _pick.className = "hk-quick-pick", _pick.innerHTML = "\u{1F4A7}", _pick.title = _("pickColor"), _pick.setAttribute("aria-label", _("pickColor")), _pick.addEventListener("click", (P) => {
        P.stopPropagation(), _2();
        if (!A.length && !L2.length) { k2(_("selectToApply"), "warning"); return; }
        let raw = null;
        for (const n of A) { if (n && n.bgcolor) { raw = n.bgcolor; break; } if (n && n.color) { raw = n.color; break; } }
        if (!raw) for (const g of L2) { if (g && g.color) { raw = g.color; break; } }
        if (!raw) { k2(_("noNodeColor"), "info"); return; }
        const hex = p2(raw);
        if (!hex) { k2(_("noNodeColor"), "info"); return; }
        o0(hex), k2(_("pickColor") + " \u2713", "success"), w();
      }), _bar.appendChild(_pick);
      const _qCopy = document.createElement("button");
      _qCopy.type = "button", _qCopy.className = "hk-quick-copy", _qCopy.innerHTML = "\u{1F4CB}", _qCopy.title = _("copyColor"), _qCopy.setAttribute("aria-label", _("copyColor"));
      const _qPaste = document.createElement("button");
      _qPaste.type = "button", _qPaste.className = "hk-quick-paste", _qPaste.innerHTML = "\u{1F4E5}", _qPaste.title = _("pasteColor"), _qPaste.setAttribute("aria-label", _("pasteColor"));
      _hkBindClipButtons(_qCopy, _qPaste, !0, w), _bar.appendChild(_qCopy), _bar.appendChild(_qPaste), N.appendChild(_bar);
      _clipBtns.quickCopy = _qCopy; _clipBtns.quickPaste = _qPaste; _updateClipUI();
    }, s = () => {
      if (!v) return;
      const m = v.getBoundingClientRect(), C = 3 * 28 + 2 * 5 + 16, z = 3 * 28 + 2 * 5 + 16 + 26 + 5 + 8, P = 12, j = m.right + P + C < window.innerWidth;
      let R;
      j ? (R = m.right + P, N.classList.remove("left-side"), N.classList.add("right-side"), f = "right") : (R = m.left - P - C, N.classList.remove("right-side"), N.classList.add("left-side"), f = "left");
      let Q = m.top + m.height / 2 - z / 2;
      Q = Math.max(10, Math.min(Q, window.innerHeight - z - 10)), N.style.left = R + "px", N.style.top = Q + "px";
    }, S = () => {
      F2 || t || o || (w(), s(), N.classList.add("visible"));
    }, O = () => {
      N.classList.remove("visible");
    };
    v.addEventListener("mouseenter", () => {
      X && (window.clearTimeout(X), X = void 0), F = window.setTimeout(S, 200);
    }), v.addEventListener("mouseleave", () => {
      F && (window.clearTimeout(F), F = void 0), X = window.setTimeout(() => {
        O();
      }, 250);
    }), N.addEventListener("mouseenter", () => {
      X && (window.clearTimeout(X), X = void 0);
    }), N.addEventListener("mouseleave", () => {
      X = window.setTimeout(() => {
        O();
      }, 200);
    });
    const J = document.createElement("div");
    J.className = "hk-float-hint notranslate", J.translate = false, J.setAttribute("translate", "no"), document.body.appendChild(J);
    let i2, G, $ = !1;
    const g = () => {
      if ($) return;
      $ = !0, [
        { key: _("floatHintLeft"), desc: _("floatHintOpen") },
        { key: _("floatHintRight"), desc: _("floatHintAlign") }
      ].forEach((C) => {
        const z = document.createElement("div");
        z.className = "hk-float-hint-row";
        const P = document.createElement("span");
        P.className = "hk-float-hint-key", P.textContent = C.key;
        const j = document.createElement("span");
        j.className = "hk-float-hint-desc", j.textContent = C.desc, z.appendChild(P), z.appendChild(j), J.appendChild(z);
      });
    }, B = () => {
      if (!v) return;
      const m = v.getBoundingClientRect(), C = J.offsetWidth || 140, z = J.offsetHeight || 50, P = 10, j = f === "left", R = m.right + P + C < window.innerWidth, Q = m.left - P - C > 0;
      let l2;
      j && R ? l2 = m.right + P : !j && Q ? l2 = m.left - P - C : R ? l2 = m.right + P : l2 = m.left - P - C;
      let u2 = m.top + m.height / 2 - z / 2;
      u2 = Math.max(10, Math.min(u2, window.innerHeight - z - 10));
      if (N && N.classList.contains("visible")) {
        const nr = N.getBoundingClientRect();
        const ovX = l2 < nr.right + 4 && l2 + C > nr.left - 4;
        const ovY = u2 < nr.bottom + 4 && u2 + z > nr.top - 4;
        if (ovX && ovY) {
          l2 = Math.max(10, Math.min(nr.right - C, window.innerWidth - C - 10));
          u2 = nr.top - z - 8 >= 10 ? nr.top - z - 8 : Math.min(nr.bottom + 8, window.innerHeight - z - 10);
        }
      }
      J.style.left = l2 + "px", J.style.top = u2 + "px";
    }, K = () => {
      F2 || t || (g(), B(), J.classList.add("visible"));
    }, V = () => {
      J.classList.remove("visible");
    };
    K2 = () => {
      $ && (J.replaceChildren(), $ = !1, g(), B());
    }, v.addEventListener("mouseenter", () => {
      G && (window.clearTimeout(G), G = void 0), i2 = window.setTimeout(K, 350);
    }), v.addEventListener("mouseleave", () => {
      i2 && (window.clearTimeout(i2), i2 = void 0), G = window.setTimeout(() => {
        V();
      }, 150);
    });
    const Z = document.createElement("div");
    Z.className = "hk-align-popup notranslate", Z.translate = false, Z.setAttribute("translate", "no"), document.body.appendChild(Z);
    let a2 = !1;
    const _syncFontPresets = (value) => {
      Z.querySelectorAll(".hk-grp-font-preset").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(Number(btn.textContent) === Number(value)));
      });
    };
    const r2 = () => {
      if (a2) return;
      a2 = !0, [
        { title: _("basicAlignment"), buttons: xe, group: "basic" },
        { title: _("sizeAdjustment"), buttons: Ce, group: "size" },
        { title: _("flowAlignment"), buttons: we, group: "flow" }
      ].forEach((C) => {
        const z = document.createElement("div");
        z.className = "hk-align-popup-title", z.textContent = C.title, Z.appendChild(z), Z.appendChild(Z2(C.buttons, C.group));
      });
      const _grpDiv = document.createElement("div");
      _grpDiv.className = "hk-align-popup-divider", Z.appendChild(_grpDiv);
      const _grpTitle = document.createElement("div");
      _grpTitle.className = "hk-align-popup-title", _grpTitle.textContent = _("groupSection"), Z.appendChild(_grpTitle);
      const _grpActRow = document.createElement("div");
      _grpActRow.className = "hk-group-action-row";
      const _grpBtn = document.createElement("button");
      _grpBtn.type = "button", _grpBtn.className = "hk-create-group-btn", _grpBtn.dataset.alignmentType = "create-group";
      _grpBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/></svg><span class="hk-grp-label">' + _("createGroup") + '</span><span class="hk-grp-color-dot"></span>';
      _grpBtn.setAttribute("aria-label", _("createGroup"));
      const _grpDot = _grpBtn.querySelector(".hk-grp-color-dot");
      const _grpUpdatePreview = () => {
        const _hex = _colorClip ? (_colorClip.groupcolor || _colorClip.bgcolor || _colorClip.color || null) : (f2.length > 0 && f2[0] ? v2(f2[0]).groupcolor : null);
        if (_hex && _grpDot) { _grpDot.style.background = _hex; _grpDot.style.display = ""; }
        else if (_grpDot) { _grpDot.style.display = "none"; }
      };
      _grpUpdatePreview();
      _grpPreviewCbs.push(_grpUpdatePreview);
      _grpBtn.addEventListener("mouseenter", () => { Ge(_grpBtn, _("createGroup")); _grpUpdatePreview(); });
      _grpBtn.addEventListener("mouseleave", () => { ze(); });
      _grpBtn.addEventListener("click", () => {
        ze(), Y(), _hkCreateGroup();
      }), _grpActRow.appendChild(_grpBtn);
      const _fitGrpBtn = document.createElement("button");
      _fitGrpBtn.type = "button", _fitGrpBtn.className = "hk-create-group-btn hk-fit-group-btn";
      _fitGrpBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg><span>' + _("fitGroupShort") + '</span>';
      _fitGrpBtn.setAttribute("aria-label", _("fitGroup"));
      _fitGrpBtn.addEventListener("mouseenter", () => { Ge(_fitGrpBtn, _("fitGroup")); });
      _fitGrpBtn.addEventListener("mouseleave", () => { ze(); });
      _fitGrpBtn.addEventListener("click", () => {
        ze();
        const fitted = window.HkGroups && window.HkGroups.fitGroupToNodes ? window.HkGroups.fitGroupToNodes() : 0;
        k2(_(fitted > 0 ? "groupFitted" : (L2 && L2.length > 0 ? "groupFitEmpty" : "needSelectGroup")), fitted > 0 ? "success" : "warning");
      }), _grpActRow.appendChild(_fitGrpBtn), Z.appendChild(_grpActRow);
      // 整组静音/旁路（与面板同款行为：作用于选中的组，再点恢复）
      const _grpModeRow = document.createElement("div");
      _grpModeRow.className = "hk-group-mode-row";
      const _popupModeClick = (mode, okKey) => () => {
        const r = window.HkGroups && window.HkGroups.setGroupMode ? window.HkGroups.setGroupMode(mode) : -1;
        r === -1 ? k2(_("needSelectGroup"), "warning") : k2(_(r === 0 ? "groupModeRestored" : okKey), r === 0 ? "info" : "success");
      };
      const _pm = document.createElement("button");
      _pm.type = "button", _pm.className = "hk-group-mode-btn", _pm.textContent = _("muteGroup"), _pm.setAttribute("data-i18n", "muteGroup");
      _pm.title = _("muteGroup"), _pm.setAttribute("aria-label", _("muteGroup")), _pm.setAttribute("data-i18n-label", "muteGroup");
      _pm.disabled = !0;
      _pm.addEventListener("click", _popupModeClick(2, "groupModeMuted"));
      _grpModeRow.appendChild(_pm);
      const _pb = document.createElement("button");
      _pb.type = "button", _pb.className = "hk-group-mode-btn", _pb.textContent = _("bypassGroup"), _pb.setAttribute("data-i18n", "bypassGroup");
      _pb.title = _("bypassGroup"), _pb.setAttribute("aria-label", _("bypassGroup")), _pb.setAttribute("data-i18n-label", "bypassGroup");
      _pb.disabled = !0;
      _pb.addEventListener("click", _popupModeClick(4, "groupModeBypassed"));
      _grpModeRow.appendChild(_pb), Z.appendChild(_grpModeRow);
      const _fsRow = document.createElement("div");
      _fsRow.className = "hk-grp-font-row";
      const _fsLabel = document.createElement("span");
      _fsLabel.className = "hk-grp-font-label", _fsLabel.textContent = _("groupFontSize"), _fsLabel.setAttribute("data-i18n", "groupFontSize");
      const _fsSlider = document.createElement("input");
      _fsSlider.type = "range", _fsSlider.className = "hk-grp-font-slider", _fsSlider.min = "10", _fsSlider.max = "300", _fsSlider.step = "1";
      _fsSlider.value = (window.HkGroups && window.HkGroups.getGroupFontSize && window.HkGroups.getGroupFontSize()) || 20;
      const _fsVal = document.createElement("input");
      _fsVal.type = "number", _fsVal.className = "hk-grp-font-val", _fsVal.value = _fsSlider.value, _fsVal.min = "10", _fsVal.max = "300";
      _fsSlider.addEventListener("input", () => {
        _fsVal.value = _fsSlider.value;
        if (window.HkGroups && window.HkGroups.setGroupFontSize) {
          window.HkGroups.setGroupFontSize(parseInt(_fsSlider.value, 10));
        }
        _syncFontPresets(_fsSlider.value);
      });
      _fsVal.addEventListener("input", () => {
        let _n = parseInt(_fsVal.value, 10);
        if (isNaN(_n)) return;
        _n = Math.max(10, Math.min(300, _n));
        _fsSlider.value = _n;
        if (window.HkGroups && window.HkGroups.setGroupFontSize) {
          window.HkGroups.setGroupFontSize(_n);
        }
        _syncFontPresets(_n);
      });
      _fsVal.addEventListener("blur", () => {
        let _n = parseInt(_fsVal.value, 10);
        if (isNaN(_n)) _n = 20;
        _n = Math.max(10, Math.min(300, _n));
        _fsVal.value = _n;
      });
      _fsVal.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      _fsVal.addEventListener("pointerdown", (e) => { e.stopPropagation(); });
      _fsSlider.addEventListener("mouseenter", () => { Ge(_fsSlider, _("groupFontSize")); });
      _fsSlider.addEventListener("mouseleave", () => { ze(); });
      _fsSlider.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      _fsSlider.addEventListener("pointerdown", (e) => { e.stopPropagation(); });
      _fsRow.appendChild(_fsLabel), _fsRow.appendChild(_fsSlider), _fsRow.appendChild(_fsVal), Z.appendChild(_fsRow);
      const _presetKey = "hk-group-font-presets";
      let _presets = [20, 40, 60, 80, 100];
      try {
        const saved = JSON.parse(localStorage.getItem(_presetKey));
        if (Array.isArray(saved) && saved.length === 5 && saved.every((n) => Number.isInteger(n) && n >= 10 && n <= 300)) _presets = saved;
      } catch {}
      const _presetRow = document.createElement("div");
      _presetRow.className = "hk-grp-font-presets";
      _presetRow.addEventListener("mousedown", (e) => e.stopPropagation());
      _presetRow.addEventListener("pointerdown", (e) => e.stopPropagation());
      _presets.forEach((size, index) => {
        const btn = document.createElement("button");
        btn.type = "button", btn.className = "hk-grp-font-preset";
        const update = () => {
          btn.textContent = String(_presets[index]);
          btn.title = `${_("groupFontSize")} ${btn.textContent} · ${_("groupFontPresetHint")}`;
          btn.setAttribute("aria-label", btn.title);
          _syncFontPresets(_fsSlider.value);
        };
        btn.addEventListener("click", () => {
          _fsSlider.value = _presets[index];
          _fsSlider.dispatchEvent(new Event("input"));
        });
        const edit = (e) => {
          e.preventDefault(), e.stopPropagation();
          const input = document.createElement("input");
          input.type = "number", input.min = "10", input.max = "300", input.step = "1";
          input.className = "hk-grp-font-preset-input", input.value = _presets[index];
          input.setAttribute("aria-label", _("groupFontPresetHint"));
          let finished = false;
          const finish = (save) => {
            if (finished) return;
            finished = true;
            const n = Number(input.value);
            if (save && input.value.trim() && Number.isInteger(n) && n >= 10 && n <= 300) {
              _presets[index] = n;
              try { localStorage.setItem(_presetKey, JSON.stringify(_presets)); } catch {}
            }
            input.replaceWith(btn), update();
          };
          input.addEventListener("blur", () => finish(true));
          input.addEventListener("keydown", (event) => {
            event.stopPropagation();
            if (event.key === "Enter" || event.key === "Escape") {
              event.preventDefault(), finish(event.key === "Enter"), btn.focus();
            }
          });
          btn.replaceWith(input), input.focus(), input.select();
        };
        btn.addEventListener("contextmenu", edit);
        btn.addEventListener("keydown", (e) => { if (e.key === "F2") edit(e); });
        _presetRow.appendChild(btn), update();
      });
      Z.appendChild(_presetRow);
      const _presetHint = document.createElement("div");
      _presetHint.className = "hk-grp-font-preset-hint", _presetHint.textContent = _("groupFontPresetHint");
      _presetHint.setAttribute("data-i18n", "groupFontPresetHint"), Z.appendChild(_presetHint);
    }, h2 = () => {
      if (!v) return;
      const m = v.getBoundingClientRect(), C = 220, z = 12, P = m.right + z + C < window.innerWidth;
      let j;
      P ? (j = m.right + z, Z.classList.remove("left-side")) : (j = m.left - z - C, Z.classList.add("left-side"));
      const R = Z.offsetHeight || 280;
      let Q = m.top + m.height / 2 - R / 2;
      Q = Math.max(10, Math.min(Q, window.innerHeight - R - 10)), Z.style.left = j + "px", Z.style.top = Q + "px";
    }, r = () => {
      var R;
      const m = _curGraph(), z = (m ? Object.values(m._nodes || {}) : []).filter((Q) => Q && Q.is_selected), P = z.length > 1;
      Z.querySelectorAll(".hk-button").forEach((Q) => {
        const l2 = Q.dataset.alignmentType === "size-min";
        Q.disabled = l2 ? z.length < 1 : !P;
      });
      const _gBtn = Z.querySelector(".hk-create-group-btn");
      if (_gBtn) _gBtn.disabled = z.length < 1;
      // 整组静音/旁路跟随"是否有选中的组"
      const _grpSel = !!(m && Array.isArray(m._groups) && m._groups.some((Q) => Q && Q.selected));
      Z.querySelectorAll(".hk-group-mode-btn").forEach((Q) => { Q.disabled = !_grpSel; });
      const _fs = Z.querySelector(".hk-grp-font-slider");
      if (_fs && window.HkGroups && window.HkGroups.getGroupFontSize) {
        const _v2 = window.HkGroups.getGroupFontSize();
        _fs.value = _v2;
        const _fv = Z.querySelector(".hk-grp-font-val");
        if (_fv) _fv.value = _v2;
        _syncFontPresets(_v2);
      }
    }, L = () => {
      r2(), r(), h2(), N.classList.remove("visible"), F && (window.clearTimeout(F), F = void 0), Z.offsetWidth, requestAnimationFrame(() => {
        Z.classList.add("visible");
      });
    }, Y = () => {
      Z.classList.remove("visible"), ze();
      Z.querySelector(".hk-grp-font-preset-input")?.blur();
    };
    document.addEventListener("mousedown", (m) => {
      if (!Z.classList.contains("visible")) return;
      const C = m.target;
      C === Z || Z.contains(C) || v && (C === v || v.contains(C)) || Y();
    }, !0), document.addEventListener("keydown", (m) => {
      if (m.key === "Escape" && Z.classList.contains("visible")) {
        const _fsInp = Z.querySelector(".hk-grp-font-val");
        if (_fsInp && _fsInp === document.activeElement) { _fsInp.blur(); return; }
        Y();
      }
    }), Z.addEventListener("mouseleave", () => {
      if (Z.classList.contains("visible")) {
        if (Z.contains(document.activeElement) && document.activeElement.matches(".hk-grp-font-val, .hk-grp-font-preset-input")) return;
        Y();
      }
    });
  }
  function f0() {
    if (H) return;
    c0(), x2 = De(), T = document.createElement("div"), T.className = "hk-wrapper";
    const i = h0();
    i.id = "hk-icon-upload", document.body.appendChild(i), d0();
    let t = !1, o = 0, a = 0, l = 0, c = 0, _pRAF = 0;
    const p = (n, h) => {
      var E;
      try {
        (E = window.localStorage) == null || E.setItem("hk-position", JSON.stringify({ left: n, top: h }));
      } catch {
      }
    }, d = (n) => {
      if (!T) return;
      const h = n.target;
      if (h.closest("button") || h.closest("input") || h.closest("select"))
        return;
      t = !0, o = n.clientX, a = n.clientY;
      const E = T.getBoundingClientRect();
      l = E.left, c = E.top, T.style.cursor = "grabbing", n.preventDefault();
    }, u = (n) => {
      if (!t || !T) return;
      if (n.buttons !== void 0 && !(n.buttons & 1)) { y(); return; }
      if (_pRAF) return;
      const h = n.clientX - o, E = n.clientY - a;
      let q = l + h, b = c + E;
      const D = T.getBoundingClientRect();
      q = Math.max(10, Math.min(q, window.innerWidth - D.width - 10)), b = Math.max(10, Math.min(b, window.innerHeight - D.height - 10));
      _pRAF = requestAnimationFrame(() => {
        _pRAF = 0;
        if (!t || !T) return;
        T.style.left = q + "px", T.style.top = b + "px";
      });
    }, y = () => {
      if (!t || !T) return;
      t = !1, T.style.cursor = "default";
      const n = T.getBoundingClientRect();
      p(n.left, n.top);
    };
    H = document.createElement("div"), H.className = "hk-panel notranslate", H.translate = false, H.setAttribute("translate", "no"), H.setAttribute("role", "region"), H.setAttribute("aria-label", _("panelRegionLabel")), H.tabIndex = -1, H.addEventListener("mousemove", () => {
      if (D2) { D2 = !1; }
    }), H.addEventListener("dblclick", (n) => {
      const h = n.target;
      h.closest("button") || h.closest("input") || h.closest("select") || h.closest("label") || h.classList.contains("hk-color-chip") || h.closest(".hk-color-chip") || pe(!1);
    });
    const x = document.createElement("div");
    x.className = "hk-dblclose-hint notranslate", x.translate = false, x.setAttribute("translate", "no"), x.setAttribute("data-i18n", "dblclickClose"), x.textContent = _("dblclickClose"), document.body.appendChild(x);
    let hintShowT, hintHideT;
    const N = (n) => { const _el = n.closest ? n : (n.target || n); if (!_el || !_el.closest) return !1; return !!_el.closest(".hk-header"); }, X = (n) => {
      const h = n.target;
      !h || !N(h) || (hintHideT && (window.clearTimeout(hintHideT), hintHideT = void 0), hintShowT && window.clearTimeout(hintShowT), hintShowT = window.setTimeout(() => {
        hintShowT = void 0, x.style.transition = "none", x.classList.remove("visible"), x.offsetWidth, x.style.transition = "", x.textContent = _("dblclickClose");
        const E = x.offsetWidth || 120, q = x.offsetHeight || 24;
        let b = n.clientX + 12, D = n.clientY + 14;
        b = Math.max(6, Math.min(b, window.innerWidth - E - 6)), D = Math.max(6, Math.min(D, window.innerHeight - q - 6)), x.style.left = b + "px", x.style.top = D + "px", requestAnimationFrame(() => {
          x.classList.add("visible");
        });
      }, 500));
    }, F = () => {
      hintShowT && (window.clearTimeout(hintShowT), hintShowT = void 0), hintHideT && window.clearTimeout(hintHideT), hintHideT = window.setTimeout(() => {
        hintHideT = void 0, x.classList.remove("visible");
      }, 500);
    };
    H.addEventListener("mousemove", X), H.addEventListener("mouseleave", F);
    const f = document.createElement("div");
    f.className = "hk-content";
    const w = document.createElement("div");
    w.className = "hk-header", w.style.cursor = "move", w.addEventListener("mousedown", d), document.addEventListener("mousemove", u), document.addEventListener("mouseup", y);
    const s = document.createElement("div");
    s.className = "hk-header-title", s.style.pointerEvents = "none";
    const S = document.createElement("img");
    S.src = he, S.alt = "", S.draggable = !1, s.appendChild(S);
    const O = document.createElement("span");
    O.textContent = _("title"), O.setAttribute("data-i18n", "title"), s.appendChild(O), d2 = document.createElement("button"), d2.type = "button", d2.className = "hk-lang-toggle", d2.setAttribute("aria-label", _("switchLanguage")), d2.setAttribute("data-i18n-label", "switchLanguage"), d2.setAttribute("data-lang-label", _("langLabel")), d2.addEventListener("click", () => {
      x2 = x2 === "en" ? "zh" : "en", Te(x2), Ie();
    }), w.appendChild(s);
    const J = document.createElement("div");
    J.className = "hk-header-actions";
    const _vramBtn = document.createElement("button");
    _vramBtn.type = "button", _vramBtn.className = "hk-vram-btn", _vramBtn.innerHTML = '<span class="hk-vram-emoji">\u{1F9F9}</span>', _vramBtn.setAttribute("aria-label", _("clearVram")), _vramBtn.title = _("clearVram"), _vramBtn.setAttribute("data-i18n-label", "clearVram"), _vramBtn.addEventListener("click", () => {
      _vramBtn.classList.add("hk-vram-sweeping"), _freeVram(), setTimeout(() => _vramBtn.classList.remove("hk-vram-sweeping"), 900);
    }), J.appendChild(_vramBtn), J.appendChild(d2), w.appendChild(J);
    const i2 = document.createElement("div");
    i2.className = "hk-divider";
    const G = ke();
    G.classList.add("hk-section-primary"), G.appendChild(H2(_("basicAlignment"), "basicAlignment")), G.appendChild(Z2(xe, "basic")), G.appendChild(H2(_("sizeAdjustment"), "sizeAdjustment")), G.appendChild(Z2(Ce, "size")), G.appendChild(H2(_("flowAlignment"), "flowAlignment")), G.appendChild(Z2(we, "flow"));
    const _gapRow = document.createElement("div");
    _gapRow.className = "hk-spacing-row";
    const _gapLabel = document.createElement("span");
    _gapLabel.className = "hk-spacing-label", _gapLabel.textContent = _("alignGap"), _gapLabel.setAttribute("data-i18n", "alignGap");
    const _gapInput = document.createElement("input");
    _gapInput.type = "number", _gapInput.min = "0", _gapInput.max = "200", _gapInput.value = _alignGap, _gapInput.className = "hk-spacing-input", _gapInput.addEventListener("change", () => {
      const gapVal = parseInt(_gapInput.value);
      if (!isNaN(gapVal) && gapVal >= 0 && gapVal <= 200) {
        _alignGap = gapVal;
        try { localStorage.setItem("hk-align-gap", String(gapVal)); } catch {}
      } else {
        _gapInput.value = _alignGap;
      }
    }), _gapRow.appendChild(_gapLabel), _gapRow.appendChild(_gapInput);
    _hkUndoBtn = document.createElement("button");
    _hkUndoBtn.type = "button", _hkUndoBtn.className = "hk-undo-redo-btn", _hkUndoBtn.innerHTML = "\u21B6", _hkUndoBtn.title = _("undo"), _hkUndoBtn.setAttribute("aria-label", _("undo")), _hkUndoBtn.setAttribute("data-i18n-label", "undo"), _hkUndoBtn.disabled = !0, _hkUndoBtn.addEventListener("click", () => _hkUndo()), _gapRow.appendChild(_hkUndoBtn);
    _hkRedoBtn = document.createElement("button");
    _hkRedoBtn.type = "button", _hkRedoBtn.className = "hk-undo-redo-btn", _hkRedoBtn.innerHTML = "\u21B7", _hkRedoBtn.title = _("redo"), _hkRedoBtn.setAttribute("aria-label", _("redo")), _hkRedoBtn.setAttribute("data-i18n-label", "redo"), _hkRedoBtn.disabled = !0, _hkRedoBtn.addEventListener("click", () => _hkRedo()), _gapRow.appendChild(_hkRedoBtn);
    const _snapLabel = document.createElement("span");
    _snapLabel.className = "hk-spacing-label hk-snap-label", _snapLabel.textContent = _("snapDistance"), _snapLabel.setAttribute("data-i18n", "snapDistance");
    const _snapInput = document.createElement("input");
    _snapInput.id = "hk-snap-dist-input", _snapInput.type = "number", _snapInput.min = "4", _snapInput.max = "16", _snapInput.step = "1", _snapInput.className = "hk-spacing-input hk-snap-input";
    if (window.HkSnap) { _snapInput.value = window.HkSnap.getSnapDist(); }
    else { _snapInput.value = 8; }
    _snapInput.title = _("snapDistance"), _snapInput.setAttribute("aria-label", _("snapDistance")), _snapInput.setAttribute("data-i18n-label", "snapDistance");
    _snapInput.addEventListener("change", () => {
      const v = parseInt(_snapInput.value);
      if (!isNaN(v) && v >= 4 && v <= 16) {
        if (window.HkSnap) window.HkSnap.setSnapDist(v);
      } else {
        _snapInput.value = window.HkSnap ? window.HkSnap.getSnapDist() : 8;
      }
    }), _gapRow.appendChild(_snapLabel), _gapRow.appendChild(_snapInput), G.appendChild(_gapRow);
    const _groupRow = document.createElement("div");
    _groupRow.className = "hk-panel-group-row";
    _grpMuteBtn = document.createElement("button");
    _grpMuteBtn.type = "button", _grpMuteBtn.className = "hk-group-mode-btn", _grpMuteBtn.textContent = _("muteGroup"), _grpMuteBtn.setAttribute("data-i18n", "muteGroup");
    _grpMuteBtn.title = _("muteGroup"), _grpMuteBtn.setAttribute("aria-label", _("muteGroup")), _grpMuteBtn.setAttribute("data-i18n-label", "muteGroup");
    _grpMuteBtn.disabled = !0;
    _grpMuteBtn.addEventListener("click", () => {
      const r = window.HkGroups && window.HkGroups.setGroupMode ? window.HkGroups.setGroupMode(2) : -1;
      r === -1 ? k2(_("needSelectGroup"), "warning") : k2(_(r === 0 ? "groupModeRestored" : "groupModeMuted"), r === 0 ? "info" : "success");
    }), _groupRow.appendChild(_grpMuteBtn);
    _grpBypassBtn = document.createElement("button");
    _grpBypassBtn.type = "button", _grpBypassBtn.className = "hk-group-mode-btn", _grpBypassBtn.textContent = _("bypassGroup"), _grpBypassBtn.setAttribute("data-i18n", "bypassGroup");
    _grpBypassBtn.title = _("bypassGroup"), _grpBypassBtn.setAttribute("aria-label", _("bypassGroup")), _grpBypassBtn.setAttribute("data-i18n-label", "bypassGroup");
    _grpBypassBtn.disabled = !0;
    _grpBypassBtn.addEventListener("click", () => {
      const r = window.HkGroups && window.HkGroups.setGroupMode ? window.HkGroups.setGroupMode(4) : -1;
      r === -1 ? k2(_("needSelectGroup"), "warning") : k2(_(r === 0 ? "groupModeRestored" : "groupModeBypassed"), r === 0 ? "info" : "success");
    }), _groupRow.appendChild(_grpBypassBtn);
    G.appendChild(_groupRow);
    _loadCustomPalettes();
    const $ = ke(), g = H2(_("presetPalettes"), "presetPalettes");
    g.classList.add("hk-color-section-title"), $.appendChild(g);
    const B = document.createElement("div");
    B.className = "hk-palette-bar";
    const _selWrap = document.createElement("div");
    _selWrap.className = "hk-palette-select-wrap";
    const K = document.createElement("select");
    K.className = "hk-palette-select", K.hidden = !0, K.style.display = "none", K.tabIndex = -1, K.setAttribute("aria-hidden", "true"), _allPalettes().forEach((n, h) => {
      const E = document.createElement("option");
      E.value = String(h), E.textContent = `${h + 1}. ${N2(h)}`, K.appendChild(E);
    }), K.value = String(o2), K.addEventListener("change", () => {
      const n = parseInt(K.value);
      isNaN(n) || m(n);
    });
    const _selBtn = document.createElement("button");
    _selBtn.type = "button", _selBtn.className = "hk-palette-select-btn", _selBtn.setAttribute("aria-label", _("presetPalettes")), _selBtn.setAttribute("aria-haspopup", "listbox");
    const _selLbl = document.createElement("span");
    _selLbl.className = "hk-palette-select-label", _selLbl.textContent = `${o2 + 1}. ${N2(o2)}`;
    _selBtn.appendChild(_selLbl);
    let _palMenuClose = null;
    _selBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (_palMenuClose) { _palMenuClose(); return; }
      document.querySelectorAll(".hk-palette-menu").forEach((el) => el.remove());
      const menu = document.createElement("div");
      menu.className = "hk-palette-menu notranslate";
      menu.translate = false;
      menu.setAttribute("translate", "no");
      menu.setAttribute("role", "listbox");
      menu.style.setProperty("--hk-menu-opacity", String(Math.min(0.97, Oe() + 0.08)));
      _allPalettes().forEach((cols, idx) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "hk-palette-menu-item" + (idx === o2 ? " active" : "");
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", idx === o2 ? "true" : "false");
        const nameSpan = document.createElement("span");
        nameSpan.className = "hk-palette-menu-name";
        nameSpan.textContent = `${idx + 1}. ${N2(idx)}`;
        const dotsWrap = document.createElement("span");
        dotsWrap.className = "hk-palette-menu-swatches";
        const sample = cols.length >= 15 ? [cols[0], cols[3], cols[6], cols[9], cols[12]] : cols.slice(0, 5);
        sample.forEach((hx) => {
          const sw = document.createElement("i");
          sw.style.background = v2(hx).color;
          dotsWrap.appendChild(sw);
        });
        item.appendChild(nameSpan), item.appendChild(dotsWrap);
        item.addEventListener("click", (e2) => {
          e2.stopPropagation();
          closeMenu();
          m(idx);
        });
        menu.appendChild(item);
      });
      const menuFoot = document.createElement("div");
      menuFoot.className = "hk-palette-menu-foot";
      const expBtn = document.createElement("button");
      expBtn.type = "button", expBtn.className = "hk-palette-menu-io-btn", expBtn.textContent = "\u2197 " + _("exportConfig");
      expBtn.addEventListener("click", (e2) => {
        e2.stopPropagation();
        closeMenu();
        _downloadPluginConfig();
      });
      const impBtn = document.createElement("button");
      impBtn.type = "button", impBtn.className = "hk-palette-menu-io-btn", impBtn.textContent = "\u2199 " + _("importConfig");
      impBtn.addEventListener("click", (e2) => {
        e2.stopPropagation();
        closeMenu();
        _triggerConfigImport();
      });
      menuFoot.appendChild(expBtn), menuFoot.appendChild(impBtn), menu.appendChild(menuFoot);
      document.body.appendChild(menu);
      _selWrap.classList.add("open");
      const wr = _selWrap.getBoundingClientRect();
      const mw = Math.max(wr.width + 64, 224);
      menu.style.width = `${mw}px`;
      const mh = menu.offsetHeight || 260;
      let left = Math.min(wr.left, window.innerWidth - mw - 10);
      left = Math.max(10, left);
      let top = wr.bottom + 5;
      if (top + mh > window.innerHeight - 10 && wr.top - mh - 5 >= 10) top = wr.top - mh - 5;
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
      const onOut = (e2) => {
        if (!menu.contains(e2.target) && !_selWrap.contains(e2.target)) closeMenu();
      };
      const onEsc = (e2) => {
        if (e2.key === "Escape") { e2.preventDefault(); e2.stopImmediatePropagation(); closeMenu(); }
      };
      function closeMenu() {
        document.removeEventListener("pointerdown", onOut, true);
        document.removeEventListener("keydown", onEsc, true);
        menu.remove();
        _selWrap.classList.remove("open");
        _palMenuClose = null;
      }
      _palMenuClose = closeMenu;
      document.addEventListener("pointerdown", onOut, true);
      document.addEventListener("keydown", onEsc, true);
    });
    _selWrap.appendChild(K), _selWrap.appendChild(_selBtn), B.appendChild(_selWrap);
    const V = document.createElement("div");
    V.className = "hk-color-carousel";
    const n2 = document.createElement("button");
    n2.type = "button", n2.className = "hk-palette-arrow hk-palette-arrow-prev", n2.innerHTML = "&#9664;", V.appendChild(n2);
    const Z = document.createElement("span");
    Z.className = "palette-index-display", Z.textContent = `${o2 + 1}/${_paletteCount()}`, V.appendChild(Z);
    const a2 = document.createElement("button");
    a2.type = "button", a2.className = "hk-palette-arrow hk-palette-arrow-next", a2.innerHTML = "&#9654;", V.appendChild(a2);
    const s2 = document.createElement("button");
    s2.type = "button", s2.className = "hk-palette-random", s2.innerHTML = "&#127922;", s2.setAttribute("aria-label", _("randomColor")), s2.title = _("randomColor"), s2.setAttribute("data-i18n-label", "randomColor"), s2.addEventListener("click", () => {
      const hex = _randomNiceHex();
      oe(hex), Fe(hex);
    }), V.appendChild(s2);
    // 🎨 distinguishes "Save saved colors as a new palette" from 💾 "Save single color"
    const _savePalBtn = document.createElement("button");
    _savePalBtn.type = "button", _savePalBtn.className = "hk-palette-save-btn", _savePalBtn.innerHTML = "\u{1F3A8}", _savePalBtn.title = _("savePalette"), _savePalBtn.setAttribute("aria-label", _("savePalette")), _savePalBtn.setAttribute("data-i18n-label", "savePalette"), _savePalBtn.addEventListener("click", () => {
      if (!C2.length) { k2(_("noSavedColors"), "warning"); return; }
      _hkDialog({ message: _("paletteNamePrompt"), needInput: true, defaultValue: _("defaultPaletteName").replace("{n}", _customPalettes.length + 1), anchor: _savePalBtn, onOk: (_name) => {
        _customPalettes.push({ name: _name, colors: [...C2] });
        _saveCustomPalettes();
        _rebuildPaletteNav(K, h2, r, L, Y);
        m(_paletteCount() - 1);
        k2(_("paletteSaved") + " ✓", "success");
      } });
    }), V.appendChild(_savePalBtn);
    const _delPalBtn = document.createElement("button");
    _delPalBtn.type = "button", _delPalBtn.className = "hk-palette-delete-btn", _delPalBtn.innerHTML = "\u{1F5D1}\uFE0F", _delPalBtn.title = _("deletePalette"), _delPalBtn.setAttribute("aria-label", _("deletePalette")), _delPalBtn.setAttribute("data-i18n-label", "deletePalette"), _delPalBtn.style.display = "none", _delPalBtn.addEventListener("click", () => {
      if (!_isCustomPalette(o2)) return;
      const _idx = o2 - g2.length;
      _hkDialog({ message: _("confirmDeletePalette"), anchor: _delPalBtn, onOk: () => {
        _customPalettes.splice(_idx, 1), _saveCustomPalettes();
        o2 = 0, _rebuildPaletteNav(K, h2, r, L, Y), le(r2, 0), L(), Y();
        k2(_("paletteDeleted"), "info");
      } });
    }), V.appendChild(_delPalBtn), B.appendChild(V), $.appendChild(B);
    const r2 = document.createElement("div");
    r2.className = "hk-palette-grid", r2.setAttribute("role", "group");
    const h2 = document.createElement("div");
    h2.className = "hk-palette-dots", h2.setAttribute("role", "tablist");
    const r = [], L = () => {
      const n = _paletteCount(), h = (o2 - 1 + n) % n, E = (o2 + 1) % n;
      const _prevSetLbl = _("showColorSetOf").replace("{a}", h + 1).replace("{o}", n), _nextSetLbl = _("showColorSetOf").replace("{a}", E + 1).replace("{o}", n);
      n2.setAttribute("aria-label", _prevSetLbl), n2.title = _prevSetLbl, a2.setAttribute("aria-label", _nextSetLbl), a2.title = _nextSetLbl, Z.textContent = `${o2 + 1}/${n}`, K.value = String(o2), _selLbl.textContent = `${o2 + 1}. ${N2(o2)}`;
      _delPalBtn.style.display = _isCustomPalette(o2) ? "" : "none";
    }, Y = () => {
      r.forEach((n, h) => {
        const E = h === o2;
        n.classList.toggle("active", E), n.setAttribute("aria-selected", E ? "true" : "false");
      });
    }, M = (n) => {
      const h = _paletteCount();
      h && (o2 = (o2 + n + h) % h, le(r2, o2), L(), Y());
    }, m = (n) => {
      const h = _paletteCount();
      h && (o2 = (n % h + h) % h, le(r2, o2), L(), Y());
    };
    function _rebuildPaletteNav(_sel, _dots, _arr, _L, _Y) {
      if (_sel) {
        _sel.innerHTML = "";
        _allPalettes().forEach((n, h) => {
          const E = document.createElement("option");
          E.value = String(h), E.textContent = `${h + 1}. ${N2(h)}`, _sel.appendChild(E);
        });
        _sel.value = String(o2);
      }
      if (_dots) {
        _dots.innerHTML = "", _arr.length = 0;
        _allPalettes().forEach((n, h) => {
          const E = document.createElement("button");
          E.type = "button", E.className = "hk-palette-dot", E.setAttribute("role", "tab");
          const q = N2(h) || _("paletteFallback").replace("{n}", h + 1);
          E.setAttribute("aria-label", q), E.title = q, E.addEventListener("click", () => m(h)), _dots.appendChild(E), _arr.push(E);
        });
      }
      _L && _L(), _Y && _Y();
    }
    _allPalettes().forEach((n, h) => {
      const E = document.createElement("button");
      E.type = "button", E.className = "hk-palette-dot", E.setAttribute("role", "tab");
      const q = N2(h) || _("paletteFallback").replace("{n}", h + 1);
      E.setAttribute("aria-label", q), E.title = q, E.addEventListener("click", () => m(h)), h2.appendChild(E), r.push(E);
    }), n2.addEventListener("click", () => M(-1)), a2.addEventListener("click", () => M(1));
    _cUndoBtn = document.createElement("button");
    _cUndoBtn.type = "button", _cUndoBtn.className = "hk-undo-redo-btn", _cUndoBtn.innerHTML = "\u21B6", _cUndoBtn.title = _("colorUndo"), _cUndoBtn.setAttribute("aria-label", _("colorUndo")), _cUndoBtn.setAttribute("data-i18n-label", "colorUndo"), _cUndoBtn.disabled = !0, _cUndoBtn.addEventListener("click", () => _cUndo());
    _cRedoBtn = document.createElement("button");
    _cRedoBtn.type = "button", _cRedoBtn.className = "hk-undo-redo-btn", _cRedoBtn.innerHTML = "\u21B7", _cRedoBtn.title = _("colorRedo"), _cRedoBtn.setAttribute("aria-label", _("colorRedo")), _cRedoBtn.setAttribute("data-i18n-label", "colorRedo"), _cRedoBtn.disabled = !0, _cRedoBtn.addEventListener("click", () => _cRedo());
    const _dotsRow = document.createElement("div");
    _dotsRow.className = "hk-palette-dots-row";
    _dotsRow.appendChild(h2);
    _dotsRow.appendChild(_cUndoBtn);
    _dotsRow.appendChild(_cRedoBtn);
    $.appendChild(r2), $.appendChild(_dotsRow), le(r2, o2), L(), Y();
    const C = document.createElement("div");
    C.className = "hk-custom-inline";
    const z = document.createElement("div");
    z.className = "hk-custom-row-top";
    const P = document.createElement("span");
    P.className = "hk-custom-label", P.textContent = _("custom"), P.setAttribute("data-i18n", "custom"), z.appendChild(P), U = document.createElement("input"), U.type = "text", U.placeholder = "#RRGGBB", U.maxLength = 7, U.className = "hk-custom-hex", z.appendChild(U);
    const _tBtn = document.createElement("button");
    _tBtn.type = "button", _tBtn.className = "hk-dual-btn hk-dual-t", _tBtn.textContent = _("dualTLabel"), _tBtn.setAttribute("data-i18n", "dualTLabel"), _tBtn.title = _("titleColor"), _tBtn.setAttribute("aria-label", _("titleColor")), _tBtn.setAttribute("data-i18n-label", "titleColor"), _tBtn.addEventListener("click", () => { if (_dualLinked) return; _dualMode = "T", _tBtn.classList.add("active"), _bBtn.classList.remove("active"); if (_titleHex) Fe(_titleHex); }), z.appendChild(_tBtn);
    const _bBtn = document.createElement("button");
    _bBtn.type = "button", _bBtn.className = "hk-dual-btn hk-dual-b", _bBtn.textContent = _("dualBLabel"), _bBtn.setAttribute("data-i18n", "dualBLabel"), _bBtn.title = _("bodyColor"), _bBtn.setAttribute("aria-label", _("bodyColor")), _bBtn.setAttribute("data-i18n-label", "bodyColor"), _bBtn.addEventListener("click", () => { if (_dualLinked) return; _dualMode = "B", _bBtn.classList.add("active"), _tBtn.classList.remove("active"); if (_bodyHex) Fe(_bodyHex); }), z.appendChild(_bBtn);
    const _linkBtn = document.createElement("button");
    _linkBtn.type = "button", _linkBtn.className = "hk-dual-btn hk-dual-link active", _linkBtn.innerHTML = "\u{1F517}", _linkBtn.title = _("dualLink"), _linkBtn.setAttribute("aria-label", _("dualLink")), _linkBtn.setAttribute("data-i18n-label", "dualLink"), _linkBtn.addEventListener("click", () => {
      _dualLinked = !_dualLinked, _linkBtn.classList.toggle("active", _dualLinked);
      if (!_dualLinked) {
        const cur = p2(U == null ? void 0 : U.value) || "#295f94", o = v2(cur);
        _titleHex = o.color, _bodyHex = o.bgcolor;
      }
      _tBtn.classList.toggle("active", _dualMode === "T" && !_dualLinked), _bBtn.classList.toggle("active", _dualMode === "B" && !_dualLinked);
      const _activeHex = !_dualLinked ? (_dualMode === "T" ? _titleHex : _bodyHex) : (p2(U == null ? void 0 : U.value) || _bodyHex);
      if (_activeHex) Fe(_activeHex);
    }), z.appendChild(_linkBtn), C.appendChild(z);
    const j = document.createElement("div");
    j.className = "hk-custom-row-bottom", c2 = document.createElement("button"), c2.type = "button", c2.className = "hk-custom-preview", c2.setAttribute("data-label", _("colorPreview")), c2.setAttribute("aria-label", _("custom")), c2.title = _("custom"), c2.addEventListener("click", () => {
      _openSvPicker(c2, (hex) => { Fe(hex); if (!A.length && !L2.length) return; const q = _previewOpt(hex); W2(q), se(q); }, (hex) => { _2(); oe(hex, !0); });
    }), j.appendChild(c2);
    const _toolBar = document.createElement("div");
    _toolBar.className = "hk-custom-toolbar";
    const _pickBtn = document.createElement("button");
    _pickBtn.type = "button", _pickBtn.className = "hk-pick-btn", _pickBtn.innerHTML = "\u{1F4A7}", _pickBtn.title = _("pickColor"), _pickBtn.setAttribute("aria-label", _("pickColor")), _pickBtn.setAttribute("data-i18n-label", "pickColor"), _pickBtn.addEventListener("click", () => {
      if (!A.length && !L2.length) { k2(_("selectToApply"), "warning"); return; }
      let pickedTok = null;
      let pickedTitle = null;
      let pickedBody = null;
      for (const n of A) {
        const tc = n && n.color ? p2(n.color) : null;
        const bc = n && n.bgcolor ? p2(n.bgcolor) : null;
        if (tc && bc && tc !== bc) { pickedTitle = tc; pickedBody = bc; pickedTok = `${tc}|${bc}`; break; }
        if (bc || tc) { pickedTok = bc || tc; break; }
      }
      if (!pickedTok) {
        for (const g of L2) {
          const gc = g && g.color ? p2(g.color) : null;
          if (gc) { pickedTok = gc; break; }
        }
      }
      if (!pickedTok) { k2(_("noNodeColor"), "info"); return; }
      if (!_dualLinked && pickedTitle && pickedBody) {
        _titleHex = pickedTitle;
        _bodyHex = pickedBody;
      }
      Fe(pickedTok), o0(pickedTok), k2(_("pickColor") + " ✓", "success");
    }), _toolBar.appendChild(_pickBtn);
    const _eyeBtn = document.createElement("button");
    _eyeBtn.type = "button", _eyeBtn.className = "hk-pick-btn hk-eyedropper-btn", _eyeBtn.innerHTML = "\u{1F9EA}", _eyeBtn.title = _("eyedropper"), _eyeBtn.setAttribute("aria-label", _("eyedropper")), _eyeBtn.setAttribute("data-i18n-label", "eyedropper");
    if (window.EyeDropper) {
      _eyeBtn.addEventListener("click", async () => {
        try {
          const ed = new window.EyeDropper();
          const result = await ed.open();
          const hex = p2(result.sRGBHex);
          if (!hex) return;
          if (!_dualLinked) {
            if (_dualMode === "T") _titleHex = hex;
            else _bodyHex = hex;
          }
          const recTok = (!_dualLinked && _titleHex && _bodyHex) ? `${_titleHex}|${_bodyHex}` : hex;
          Fe(hex), o0(recTok), k2(_("eyedropper") + " \u2713", "success");
          if (A.length || L2.length) { oe(hex, !0); }
        } catch (e) {}
      });
    } else { _eyeBtn.style.display = "none"; }
    _toolBar.appendChild(_eyeBtn);
    const _copyBtn = document.createElement("button");
    _copyBtn.type = "button", _copyBtn.className = "hk-copy-btn", _copyBtn.innerHTML = "\u{1F4CB}", _copyBtn.title = _("copyColor"), _copyBtn.setAttribute("aria-label", _("copyColor")), _copyBtn.setAttribute("data-i18n-label", "copyColor");
    const _pasteBtn = document.createElement("button");
    _pasteBtn.type = "button", _pasteBtn.className = "hk-paste-btn", _pasteBtn.innerHTML = "\u{1F4E5}", _pasteBtn.title = _("pasteColor"), _pasteBtn.setAttribute("aria-label", _("pasteColor")), _pasteBtn.setAttribute("data-i18n-label", "pasteColor");
    _hkBindClipButtons(_copyBtn, _pasteBtn, !1), _toolBar.appendChild(_copyBtn), _toolBar.appendChild(_pasteBtn);
    _clipBtns.mainCopy = _copyBtn; _clipBtns.mainPaste = _pasteBtn; _updateClipUI();
    const _grpBtn2 = document.createElement("button");
    _grpBtn2.type = "button", _grpBtn2.className = "hk-pick-btn hk-quick-group-btn", _grpBtn2.innerHTML = "\u{1F5D2}\uFE0F", _grpBtn2.title = _("createGroup"), _grpBtn2.setAttribute("aria-label", _("createGroup")), _grpBtn2.setAttribute("data-i18n-label", "createGroup");
    const _grpDot2 = document.createElement("span");
    _grpDot2.className = "hk-grp-color-dot", _grpDot2.style.display = "none", _grpBtn2.appendChild(_grpDot2);
    const _grpUpdatePreview2 = () => {
      const _hex = _colorClip ? (_colorClip.groupcolor || _colorClip.bgcolor || _colorClip.color || null) : (f2.length > 0 && f2[0] ? v2(f2[0]).groupcolor : null);
      if (_hex) { _grpDot2.style.background = _hex; _grpDot2.style.display = ""; }
      else { _grpDot2.style.display = "none"; }
    };
    _grpUpdatePreview2();
    _grpPreviewCbs.push(_grpUpdatePreview2);
    _grpBtn2.addEventListener("click", () => {
      _hkCreateGroup();
    }), _toolBar.appendChild(_grpBtn2);
    const R = document.createElement("button");
    R.type = "button", R.className = "hk-custom-save hk-custom-save-icon", R.innerHTML = "\u{1F4BE}", R.title = _("saveAsTemplate"), R.setAttribute("aria-label", _("saveAsTemplate")), R.setAttribute("data-i18n-label", "saveAsTemplate"), _toolBar.appendChild(R), C.appendChild(j), C.appendChild(_toolBar), $.appendChild(C);
    const Q = H2(_("savedColors"), "savedColors");
    Q.classList.add("hk-color-section-title"), $.appendChild(Q);
    const _savedRow = document.createElement("div");
    _savedRow.className = "hk-saved-row";
    const _savedLeft = document.createElement("button");
    _savedLeft.type = "button", _savedLeft.className = "hk-saved-nav hk-saved-nav-prev", _savedLeft.innerHTML = "&#9664;", _savedLeft.title = _("prevSavedColors"), _savedLeft.setAttribute("aria-label", _("prevSavedColors")), _savedLeft.setAttribute("data-i18n-label", "prevSavedColors"), _savedLeft.addEventListener("click", () => {
      if (_savedPage > 0) { _savedPage--; Me(); _updateSavedNav(); }
    }), _savedRow.appendChild(_savedLeft);
    w2 = document.createElement("div"), w2.className = "hk-color-recent hk-saved-strip", Me(), _savedRow.appendChild(w2);
    const _savedRight = document.createElement("button");
    _savedRight.type = "button", _savedRight.className = "hk-saved-nav hk-saved-nav-next", _savedRight.innerHTML = "&#9654;", _savedRight.title = _("nextSavedColors"), _savedRight.setAttribute("aria-label", _("nextSavedColors")), _savedRight.setAttribute("data-i18n-label", "nextSavedColors"), _savedRight.addEventListener("click", () => {
      const _max = Math.max(0, Math.ceil(C2.length / 9) - 1);
      if (_savedPage < _max) { _savedPage++; Me(); _updateSavedNav(); }
    }), _savedRow.appendChild(_savedRight), $.appendChild(_savedRow);
    const _updateSavedNav = () => {
      const _max = Math.max(0, Math.ceil(C2.length / 9) - 1);
      _savedLeft.disabled = _savedPage === 0;
      _savedRight.disabled = _savedPage >= _max;
    };
    _updateSavedNav();
    const l2 = H2(_("recentColors"), "recentColors");
    l2.classList.add("hk-color-section-title"), $.appendChild(l2), M2 = document.createElement("div"), M2.className = "hk-color-recent", Se(), $.appendChild(M2);
    const u2 = f2[0] || Q2[0];
    Fe(u2);
    const j2 = (n, h) => {
      const E = p2(n);
      if (!E) return;
      _activeChipToken = null;
      if (h === "color" && U) U.value = E.toUpperCase();
      He(E);
      if (!A.length && !L2.length) return;
      const q = _previewOpt(E);
      W2(q), se(q);
    };
    U == null || U.addEventListener("input", () => j2(U.value, "text")), U == null || U.addEventListener("keydown", (n) => {
      n.key === "Enter" && (n.preventDefault(), Be(U.value));
    }), U == null || U.addEventListener("blur", () => _2());
    const m2 = () => {
      const rawIn = p2((U == null ? void 0 : U.value) || "");
      let tok = null;
      if (!_dualLinked && _titleHex && _bodyHex) tok = `${_titleHex}|${_bodyHex}`;
      else if (_activeChipToken && _splitChipVal(_activeChipToken)?.body === rawIn) tok = _activeChipToken;
      else tok = _normChipVal((U == null ? void 0 : U.value) || u2);
      tok && (r0(tok), R.classList.add("hk-save-flash"), window.setTimeout(() => R.classList.remove("hk-save-flash"), 350), _updateSavedNav());
    };
    R.addEventListener("click", m2), C.addEventListener("keydown", (n) => {
      (n.metaKey || n.ctrlKey) && n.key.toLowerCase() === "enter" && (n.preventDefault(), m2());
    }), f.appendChild(w), f.appendChild(i2), f.appendChild(G);
    const V2 = document.createElement("div");
    V2.className = "hk-divider", f.appendChild(V2), f.appendChild($), H.appendChild(f);
    const z2 = document.createElement("div");
    z2.className = "hk-opacity-bar";
    const B2 = document.createElement("span");
    B2.className = "hk-opacity-bar-label", B2.textContent = _("opacity"), B2.setAttribute("data-i18n", "opacity"), z2.appendChild(B2);
    const t2 = document.createElement("input");
    t2.type = "range", t2.className = "hk-opacity-slider", t2.min = "20", t2.max = "100", t2.step = "1", t2.value = String(Math.round(Oe() * 100)), t2.setAttribute("aria-label", _("opacity")), z2.appendChild(t2);
    const A2 = document.createElement("span");
    A2.className = "hk-opacity-value", A2.textContent = `${t2.value}%`, z2.appendChild(A2);
    const e = (n) => {
      const h = Math.max(0.2, Math.min(1, n / 100));
      H == null || H.style.setProperty("--hk-panel-opacity", String(h)), A2.textContent = `${Math.round(h * 100)}%`;
    };
    e(Number(t2.value)), t2.addEventListener("input", () => {
      const n = Number(t2.value);
      e(n), Re(n / 100);
    }), H.appendChild(z2), T.appendChild(H), document.body.appendChild(T), me(), S2();
    _syncConfigUI = () => {
      _gapInput.value = String(_alignGap);
      const opPct = Math.round(Oe() * 100);
      t2.value = String(opPct);
      e(opPct);
      if (window.HkSnap) _snapInput.value = String(window.HkSnap.getSnapDist());
      if (o2 >= _paletteCount()) o2 = 0;
      _rebuildPaletteNav(K, h2, r, L, Y);
      le(r2, o2);
      Me();
      _updateSavedNav();
      Se();
    };
  }
  let _syncConfigUI = null;
  function _buildConfigExport() {
    let grpPresets = null;
    try {
      const raw = localStorage.getItem("hk-group-font-presets");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 5 && parsed.every((n) => Number.isInteger(n) && n >= 10 && n <= 300)) {
          grpPresets = parsed;
        }
      }
    } catch {}
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      customPalettes: _customPalettes.map((p) => ({ name: p.name, colors: [...p.colors] })),
      savedColors: [...C2],
      recentColors: [...f2],
      alignGap: _alignGap,
      panelOpacity: Oe(),
      groupFontPresets: grpPresets,
      snapDist: window.HkSnap?.getSnapDist ? window.HkSnap.getSnapDist() : null,
      linkFocusConfig: window.HkLinkFocus?.getConfig ? window.HkLinkFocus.getConfig() : null
    };
  }
  function _applyConfigImport(raw) {
    let data = raw;
    if (typeof raw === "string") {
      try { data = JSON.parse(raw); } catch { return false; }
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return false;
    const knownKeys = ["customPalettes", "savedColors", "recentColors", "alignGap", "panelOpacity", "groupFontPresets", "snapDist", "linkFocusConfig"];
    if (!knownKeys.some((k) => k in data)) return false;

    if (Array.isArray(data.customPalettes)) {
      const byName = new Map(_customPalettes.map((p) => [p.name, p]));
      for (const item of data.customPalettes) {
        if (!item || typeof item !== "object" || typeof item.name !== "string") continue;
        const name = item.name.trim().slice(0, 48);
        if (!name || !Array.isArray(item.colors)) continue;
        const clean = item.colors.map((c) => _normChipVal(c)).filter(Boolean).slice(0, 25);
        if (!clean.length) continue;
        if (byName.has(name)) {
          byName.get(name).colors = clean;
        } else {
          const entry = { name, colors: clean };
          _customPalettes.push(entry);
          byName.set(name, entry);
        }
      }
      _saveCustomPalettes();
    }
    if (Array.isArray(data.savedColors)) {
      const cleanSaved = [];
      for (const c of data.savedColors) {
        const tok = _normChipVal(c);
        if (tok && !cleanSaved.includes(tok)) cleanSaved.push(tok);
      }
      C2 = cleanSaved.slice(0, ee);
      i0(C2);
    }
    if (Array.isArray(data.recentColors)) {
      const cleanRecent = [];
      for (const c of data.recentColors) {
        const tok = _normChipVal(c);
        if (tok && !cleanRecent.includes(tok)) cleanRecent.push(tok);
      }
      f2 = cleanRecent.slice(0, E2);
      e0(f2);
    }
    if (typeof data.alignGap === "number" && Number.isFinite(data.alignGap)) {
      _alignGap = Math.max(0, Math.min(200, Math.round(data.alignGap)));
      try { localStorage.setItem("hk-align-gap", String(_alignGap)); } catch {}
    }
    if (typeof data.panelOpacity === "number" && Number.isFinite(data.panelOpacity)) {
      Re(Math.max(0.2, Math.min(1, data.panelOpacity)));
    }
    if (Array.isArray(data.groupFontPresets) && data.groupFontPresets.length === 5 && data.groupFontPresets.every((n) => Number.isInteger(n) && n >= 10 && n <= 300)) {
      try { localStorage.setItem("hk-group-font-presets", JSON.stringify(data.groupFontPresets)); } catch {}
    }
    if (typeof data.snapDist === "number" && Number.isFinite(data.snapDist) && window.HkSnap?.setSnapDist) {
      window.HkSnap.setSnapDist(Math.max(4, Math.min(16, Math.round(data.snapDist))));
    }
    if (data.linkFocusConfig && typeof data.linkFocusConfig === "object" && window.HkLinkFocus?.setConfig) {
      window.HkLinkFocus.setConfig(data.linkFocusConfig);
    }
    if (typeof _syncConfigUI === "function") _syncConfigUI();
    return true;
  }
  function _downloadPluginConfig() {
    try {
      const payload = JSON.stringify(_buildConfigExport(), null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url, a.download = "majordomo-config.json", a.style.display = "none";
      document.body.appendChild(a), a.click(), a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      k2(_("configExported") + " ✓", "success");
    } catch {
      k2(_("configImportInvalid"), "error");
    }
  }
  function _triggerConfigImport() {
    const inp = document.createElement("input");
    inp.type = "file", inp.accept = ".json,application/json", inp.style.display = "none";
    inp.addEventListener("change", () => {
      const file = inp.files && inp.files[0];
      inp.remove();
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const ok = _applyConfigImport(String(reader.result || ""));
        k2(_(ok ? "configImported" : "configImportInvalid") + (ok ? " ✓" : ""), ok ? "success" : "error");
      };
      reader.onerror = () => k2(_("configImportInvalid"), "error");
      reader.readAsText(file);
    });
    document.body.appendChild(inp), inp.click();
  }
  window.HkMenuBridge.exportConfig = _buildConfigExport;
  window.HkMenuBridge.importConfig = _applyConfigImport;
  function _e(i) {
    var a;
    const minNeed = i === "size-min" ? 1 : (i === "distribute-h" || i === "distribute-v") ? 3 : 2;
    if (A.length < minNeed) return;
    X2();
    const t = (a = window.app) == null ? void 0 : a.canvas;
    if (!t) return;
    g0(i, A).forEach((l, c) => {
      if (l && A[c]) {
        const p = document.createElement("div");
        p.style.cssText = `
                    position: fixed;
                    background: rgba(139, 195, 243, 0.16);
                    border: 1.5px dashed rgba(139, 195, 243, 0.82);
                    border-radius: 8px;
                    box-shadow: 0 0 14px rgba(139, 195, 243, 0.22), inset 0 0 10px rgba(139, 195, 243, 0.08);
                    z-index: 999;
                    pointer-events: none;
                    transition: all 0.2s ease;
                `;
        // 预览框按"完整视觉边界"画（标题条含在内），与真实节点渲染一致——
        // 否则预览框之间显示的缝隙比落地后大（预览有缝、落地粘死）
        const _th = _nodeTitleH(), d = (l.x + t.ds.offset[0]) * t.ds.scale, u = (l.y - _th + t.ds.offset[1]) * t.ds.scale, x = t.canvas.getBoundingClientRect();
        const f = x.left + d, w = x.top + u, s = l.width * t.ds.scale, S = (l.height + _th) * t.ds.scale;
        p.style.left = f + "px", p.style.top = w + "px", p.style.width = s + "px", p.style.height = S + "px", document.body.appendChild(p), J2.push(p);
      }
    });
  }
  function X2() {
    J2.forEach((i) => {
      i.parentNode && i.parentNode.removeChild(i);
    }), J2 = [];
  }
  let _alignGap = 30;
  // 子图时代：app.graph 恒为根图，进入子图后只有 app.canvas.graph 跟随视图
  // （Pixaroma 同款实测结论）。选中节点/组、撤销成员校验都必须读"当前所见图"，
  // 否则在子图内对齐/吸附/分组整批失灵。仅作读取回退，不修改任何根图状态。
  const _curGraph = () => (window.app && window.app.canvas && window.app.canvas.graph) || (window.app && window.app.graph) || null;
  // 读侧与写侧（UI 验证 0-200）对称：只验 >=0 会放行 localStorage 里的超大值，
  // 流式排列把节点摊到几十亿像素外且只能手改输入框恢复（A5）
  try { const _g = parseInt(localStorage.getItem("hk-align-gap")); !isNaN(_g) && _g >= 0 && _g <= 200 && (_alignGap = _g); } catch {}
  // node.pos[1] 是节点主体顶边，标题条画在其上方且不计入 node.size（新前端实测
  // boundingRect=[pos.x, pos.y-30, w, size.h+30]）。垂直堆叠只按主体高度步进时，
  // 下一行标题会反向吃掉 _alignGap 的间距——默认 30 时视觉间隙恰好归零（节点粘在一起），
  // 而预览框不含标题仍显示有缝，造成"预览有缝、落地粘死"。与 group.js 组边界算法同一约定。
  const _nodeTitleH = () => (window.LiteGraph && window.LiteGraph.NODE_TITLE_HEIGHT) || 30;
  let _hkUndoBtn = null, _hkRedoBtn = null;
  let _grpMuteBtn = null, _grpBypassBtn = null;
  let _hkUndoStack = [], _hkRedoStack = [];
  const _HK_MAX_UNDO = 50;
  function _hkSnapshot(nodes) {
    // Element-level finiteness, not just truthiness: a malformed node (pos=[]
    // / size=[] from a broken workflow or plugin) would snapshot
    // [undefined, undefined] and Alt+U writes them back into the real node
    // (renders NaN, serializes to null) — clamp each element to 0 instead (A3)
    const fin = (v) => (Number.isFinite(v) ? v : 0);
    return nodes.filter(n => n && n.pos).map(n => ({
      node: n,
      pos: [fin(n.pos[0]), fin(n.pos[1])],
      size: n.size ? [fin(n.size[0]), fin(n.size[1])] : null
    }));
  }
  function _hkRestore(snapshot) {
    const graph = _curGraph();
    snapshot.forEach(s => {
      // Skip nodes no longer in the current graph (undo stack survives
      // workflow loads / node deletions) — same guard as _cRestore
      // 新前端的 node.pos 是 Float64Array 视图：元素写入只改缓存不改模型，
      // 会被前端下次同步打回；必须整组赋值走 setter 才是持久写（旧前端是普通属性，同样兼容）
      if (s.node && graph && graph._nodes && graph._nodes.includes(s.node)) {
        s.node.pos = [s.pos[0], s.pos[1]];
        if (typeof s.node.x == "number") s.node.x = s.pos[0];
        if (typeof s.node.y == "number") s.node.y = s.pos[1];
        if (s.size) {
          // size 与 pos 同为 Float64Array 视图：逐元素写只改视图缓存会被前端打回，
          // 必须整组赋值走 setter（旧前端普通属性赋值同样兼容）——与上面 pos 同改（F1）
          s.node.size = [s.size[0], s.size[1]];
        }
      }
    });
  }
  function _hkPushUndo(snapshot) {
    _hkUndoStack.push(snapshot);
    if (_hkUndoStack.length > _HK_MAX_UNDO) _hkUndoStack.shift();
    _hkRedoStack = [];
    _hkUpdateUndoRedoBtns();
  }
  function _hkUndo() {
    if (!_hkUndoStack.length) { k2(_("noUndo"), "info"); return; }
    const prev = _hkUndoStack.pop();
    const curr = _hkSnapshot(prev.map(s => s.node));
    _hkRedoStack.push(curr);
    _hkRestore(prev);
    _hkRefreshCanvas();
    _hkUpdateUndoRedoBtns();
  }
  function _hkRedo() {
    if (!_hkRedoStack.length) { k2(_("noRedo"), "info"); return; }
    const next = _hkRedoStack.pop();
    const curr = _hkSnapshot(next.map(s => s.node));
    _hkUndoStack.push(curr);
    _hkRestore(next);
    _hkRefreshCanvas();
    _hkUpdateUndoRedoBtns();
  }
  function _hkRefreshCanvas() {
    try {
      const c = (window.app?.canvas) ?? null;
      if (c?.setDirtyCanvas) c.setDirtyCanvas(!0, !0);
      else if (window.app?.graph?.setDirtyCanvas) window.app.graph.setDirtyCanvas(!0, !0);
      else if (c) c.draw(!0, !0);
    } catch {}
  }
  function _hkUpdateUndoRedoBtns() {
    if (_hkUndoBtn) _hkUndoBtn.disabled = _hkUndoStack.length === 0;
    if (_hkRedoBtn) _hkRedoBtn.disabled = _hkRedoStack.length === 0;
  }
  let _cUndoStack = [], _cRedoStack = [];
  let _cUndoBtn = null, _cRedoBtn = null;
  function _cPushUndo(nodes, groups) {
    const snap = { nodes: nodes.map(n => ({ n, color: n.color, bgcolor: n.bgcolor, groupcolor: n.groupcolor, textcolor: n.textcolor })), groups: groups.map(g => ({ g, color: g.color })) };
    _cPushSnapshot(snap);
  }
  function _cPushSnapshot(snap) {
    _cUndoStack.push(snap);
    if (_cUndoStack.length > 50) _cUndoStack.shift();
    _cRedoStack = [];
    _cUpdateUndoRedo();
  }
  function _cRestore(snap) {
    const graph = _curGraph();
    snap.nodes.forEach(s => {
      if (s.n && graph && graph._nodes && graph._nodes.includes(s.n)) {
        s.n.color = s.color; s.n.bgcolor = s.bgcolor; s.n.groupcolor = s.groupcolor; s.n.textcolor = s.textcolor;
      }
    });
    snap.groups.forEach(s => {
      if (s.g && graph && graph._groups && graph._groups.includes(s.g)) {
        s.g.color = s.color;
      }
    });
  }
  function _cUndo() {
    if (!_cUndoStack.length) { k2(_("noColorUndo"), "info"); return; }
    const prev = _cUndoStack.pop();
    // Redo baseline = the nodes THIS operation changed (taken from prev),
    // holding their current post-change colors — not the current selection,
    // which may have been cleared since (A8, mirrors _hkUndo)
    const curr = { nodes: prev.nodes.map(s => ({ n: s.n, color: s.n.color, bgcolor: s.n.bgcolor, groupcolor: s.n.groupcolor, textcolor: s.n.textcolor })), groups: prev.groups.map(s => ({ g: s.g, color: s.g.color })) };
    _cRedoStack.push(curr);
    _cRestore(prev);
    _hkRefreshCanvas();
    _cUpdateUndoRedo();
  }
  function _cRedo() {
    if (!_cRedoStack.length) { k2(_("noColorRedo"), "info"); return; }
    const next = _cRedoStack.pop();
    const curr = { nodes: next.nodes.map(s => ({ n: s.n, color: s.n.color, bgcolor: s.n.bgcolor, groupcolor: s.n.groupcolor, textcolor: s.n.textcolor })), groups: next.groups.map(s => ({ g: s.g, color: s.g.color })) };
    _cUndoStack.push(curr);
    _cRestore(next);
    _hkRefreshCanvas();
    _cUpdateUndoRedo();
  }
  function _cUpdateUndoRedo() {
    if (_cUndoBtn) _cUndoBtn.disabled = _cUndoStack.length === 0;
    if (_cRedoBtn) _cRedoBtn.disabled = _cRedoStack.length === 0;
  }
  function g0(i, t) {
    if (t.length < 1 || (t.length < 2 && i !== "size-min")) return [];
    const o = [], a = _mn(t.map((d) => d.pos[0])), l = _mx(t.map((d) => d.pos[0] + _ns(d).width)), c = _mn(t.map((d) => d.pos[1])), p = _mx(t.map((d) => d.pos[1] + _ns(d).height));
    switch (i) {
      case "left":
        const d = [...t].sort((e, n) => e.pos[1] - n.pos[1]);
        let u = d[0].pos[1];
        const y = /* @__PURE__ */ new Map();
        d.forEach((e) => {
          let n = 100, h = 150, _sz = _ns(e); n = _sz.height, h = _sz.width, y.set(e, {
            x: a,
            y: u,
            width: h,
            height: n
          }), u += n + _nodeTitleH() + _alignGap;
        }), t.forEach((e) => {
          o.push(y.get(e));
        });
        break;
      case "right":
        const x = [...t].sort((e, n) => e.pos[1] - n.pos[1]);
        let k = x[0].pos[1];
        const N = /* @__PURE__ */ new Map();
        x.forEach((e) => {
          let n = 100, h = 150, _sz = _ns(e); n = _sz.height, h = _sz.width, N.set(e, {
            x: l - h,
            y: k,
            width: h,
            height: n
          }), k += n + _nodeTitleH() + _alignGap;
        }), t.forEach((e) => {
          o.push(N.get(e));
        });
        break;
      case "top":
        const X = [...t].sort((e, n) => e.pos[0] - n.pos[0]);
        let F = X[0].pos[0];
        const f = /* @__PURE__ */ new Map();
        X.forEach((e) => {
          let n = 100, h = 150, _sz = _ns(e); n = _sz.height, h = _sz.width, f.set(e, {
            x: F,
            y: c,
            width: h,
            height: n
          }), F += h + _alignGap;
        }), t.forEach((e) => {
          o.push(f.get(e));
        });
        break;
      case "bottom":
        const w = [...t].sort((e, n) => e.pos[0] - n.pos[0]);
        let s = a;
        const S = /* @__PURE__ */ new Map();
        w.forEach((e) => {
          let n = 100, h = 150, _sz = _ns(e); n = _sz.height, h = _sz.width, S.set(e, {
            x: s,
            y: p - n,
            width: h,
            height: n
          }), s += h + _alignGap;
        }), t.forEach((e) => {
          o.push(S.get(e));
        });
        break;
      case "height-center":
        const O = _mn(t.map((e) => e.pos[0])), J = _mx(t.map((e) => e.pos[0] + _ns(e).width)), i2 = (O + J) / 2, G = [...t].sort((e, n) => e.pos[1] - n.pos[1]);
        let $ = G[0].pos[1];
        const g = /* @__PURE__ */ new Map();
        G.forEach((e) => {
          let n = 150, h = 100, _sz = _ns(e); n = _sz.width, h = _sz.height, g.set(e, {
            x: i2 - n / 2,
            y: $,
            width: n,
            height: h
          }), $ += h + _nodeTitleH() + _alignGap;
        }), t.forEach((e) => {
          o.push(g.get(e));
        });
        break;
      case "width-center":
        const B = _mn(t.map((e) => e.pos[1])), K = _mx(t.map((e) => e.pos[1] + _ns(e).height)), V = (B + K) / 2, n2 = [...t].sort((e, n) => e.pos[0] - n.pos[0]);
        let Z = n2[0].pos[0];
        const a2 = /* @__PURE__ */ new Map();
        n2.forEach((e) => {
          let n = 150, h = 100, _sz = _ns(e); n = _sz.width, h = _sz.height, a2.set(e, {
            x: Z,
            y: V - h / 2,
            width: n,
            height: h
          }), Z += n + _alignGap;
        }), t.forEach((e) => {
          o.push(a2.get(e));
        });
        break;
      case "horizontal-flow":
        const r2 = t.filter((e) => {
          if (!e) return !1;
          const n = e.pos || e.position || typeof e.x == "number" && typeof e.y == "number", h = e.size || e.width || e.height || typeof e.width == "number" && typeof e.height == "number";
          return !!n && !!h;
        });
        if (r2.length < 2) break;
        const h2 = _mn(r2.map((e) => e.pos && (Array.isArray(e.pos) || e.pos.length !== void 0) ? e.pos[0] : e.position && (Array.isArray(e.position) || e.position.length !== void 0) ? e.position[0] : typeof e.x == "number" ? e.x : 0)), r = _mn(r2.map((e) => e.pos && (Array.isArray(e.pos) || e.pos.length !== void 0) ? e.pos[1] : e.position && (Array.isArray(e.position) || e.position.length !== void 0) ? e.position[1] : typeof e.y == "number" ? e.y : 0)), L = r2.map((e) => {
          const _s = _ns(e);
          return {
            id: e.id,
            inputs: e.inputs,
            outputs: e.outputs,
            pos: e.pos ? [...e.pos] : [e.x || 0, e.y || 0],
            _calculatedSize: [_s.width, _s.height]
          };
        }), Y = q2(L), M = G2(L, Y), m = _alignGap, C = _alignGap, z = 0, P = {};
        L.forEach((e) => {
          var n;
          if (e && e.id != null) {
            const h = ((n = M[e.id]) == null ? void 0 : n.level) ?? 0;
            P[h] || (P[h] = []), P[h].push(e);
          }
        });
        const j = /* @__PURE__ */ new Map();
        Object.entries(P).forEach(([e, n]) => {
          const h = parseInt(e);
          if (n && n.length > 0) {
            n.sort((b, D) => {
              const s2 = b && b.id != null && M[b.id] ? M[b.id].order : 0, I = D && D.id != null && M[D.id] ? M[D.id].order : 0;
              return s2 - I;
            });
            let E = h2;
            if (h > 0)
              for (let b = 0; b < h; b++) {
                const D = P[b] || [], s2 = _mx(D.map(
                  (I) => I && I._calculatedSize && I._calculatedSize[0] ? I._calculatedSize[0] : 150
                ));
                E += s2 + m + z;
              }
            let q = r;
            n.forEach((b) => {
              b && b._calculatedSize && (j.set(b.id, {
                x: E,
                y: q,
                width: b._calculatedSize[0],
                height: b._calculatedSize[1]
              }), q += b._calculatedSize[1] + _nodeTitleH() + C);
            });
          }
        }), t.forEach((e) => {
          const n = j.get(e.id);
          n && o.push(n);
        });
        break;
      case "vertical-flow":
        const R = t.filter((e) => {
          if (!e) return !1;
          const n = e.pos || e.position || typeof e.x == "number" && typeof e.y == "number", h = e.size || e.width || e.height || typeof e.width == "number" && typeof e.height == "number";
          return !!n && !!h;
        });
        if (R.length < 2) break;
        const Q = _mn(R.map((e) => e.pos && (Array.isArray(e.pos) || e.pos.length !== void 0) ? e.pos[0] : e.position && (Array.isArray(e.position) || e.position.length !== void 0) ? e.position[0] : typeof e.x == "number" ? e.x : 0)), l2 = _mn(R.map((e) => e.pos && (Array.isArray(e.pos) || e.pos.length !== void 0) ? e.pos[1] : e.position && (Array.isArray(e.position) || e.position.length !== void 0) ? e.position[1] : typeof e.y == "number" ? e.y : 0)), u2 = R.map((e) => {
          const _s = _ns(e);
          return {
            id: e.id,
            inputs: e.inputs,
            outputs: e.outputs,
            pos: e.pos ? [...e.pos] : [e.x || 0, e.y || 0],
            _calculatedSize: [_s.width, _s.height]
          };
        }), j2 = q2(u2), m2 = G2(u2, j2), V2 = _alignGap, z2 = _alignGap, B2 = 0, t2 = {};
        u2.forEach((e) => {
          var n;
          if (e && e.id != null) {
            const h = ((n = m2[e.id]) == null ? void 0 : n.level) ?? 0;
            t2[h] || (t2[h] = []), t2[h].push(e);
          }
        });
        const A2 = /* @__PURE__ */ new Map();
        Object.entries(t2).forEach(([e, n]) => {
          const h = parseInt(e);
          if (n && n.length > 0) {
            n.sort((b, D) => {
              const s2 = b && b.id != null && m2[b.id] ? m2[b.id].order : 0, I = D && D.id != null && m2[D.id] ? m2[D.id].order : 0;
              return s2 - I;
            });
            let E = l2;
            if (h > 0)
              for (let b = 0; b < h; b++) {
                const D = t2[b] || [], s2 = _mx(D.map(
                  (I) => I && I._calculatedSize && I._calculatedSize[1] ? I._calculatedSize[1] : 100
                ));
                E += s2 + _nodeTitleH() + V2 + B2;
              }
            let q = Q;
            n.forEach((b) => {
              b && b._calculatedSize && (A2.set(b.id, {
                x: q,
                y: E,
                width: b._calculatedSize[0],
                height: b._calculatedSize[1]
              }), q += b._calculatedSize[0] + z2);
            });
          }
        }), t.forEach((e) => {
          const n = A2.get(e.id);
          n && o.push(n);
        });
        break;
      case "distribute-h": {
        if (t.length < 3) break;
        const dhTh = _nodeTitleH();
        const dhItems = t.map((e) => {
          const sz = _ns(e);
          return { n: e, x1: e.pos[0], x2: e.pos[0] + sz.width, w: sz.width, y1: e.pos[1] - dhTh, y2: e.pos[1] + sz.height, bodyH: sz.height };
        }).sort((a, b) => a.x1 - b.x1 || a.y1 - b.y1);
        const cols = [];
        dhItems.forEach((it) => {
          let bestCol = null, bestOv = 0;
          cols.forEach((col) => {
            const yCollides = col.items.some((m) => it.y1 < m.y2 && it.y2 > m.y1);
            if (yCollides) return;
            const ov = Math.min(it.x2, col.maxX) - Math.max(it.x1, col.minX);
            const minW = Math.min(it.w, col.maxX - col.minX);
            if (ov >= 0.35 * minW && ov > bestOv) { bestOv = ov; bestCol = col; }
          });
          if (bestCol) {
            bestCol.items.push(it);
            bestCol.minX = Math.min(bestCol.minX, it.x1);
            bestCol.maxX = Math.max(bestCol.maxX, it.x2);
          } else {
            cols.push({ items: [it], minX: it.x1, maxX: it.x2 });
          }
        });
        const dhGroups = cols.length >= 2
          ? cols.sort((a, b) => a.minX - b.minX)
          : dhItems.map((it) => ({ items: [it], minX: it.x1, maxX: it.x2 }));
        const dhFirst = dhGroups[0];
        const dhLast = dhGroups[dhGroups.length - 1];
        const dhSpan = dhLast.maxX - dhFirst.minX;
        const dhSumW = dhGroups.reduce((acc, c) => acc + (c.maxX - c.minX), 0);
        const dhMinGap = Math.max(0, _alignGap);
        const dhRawGap = (dhSpan - dhSumW) / (dhGroups.length - 1);
        const dhKeepLast = dhRawGap >= dhMinGap;
        const dhGap = dhKeepLast ? dhRawGap : dhMinGap;
        const dhMap = new Map();
        let dhCur = dhFirst.minX;
        dhGroups.forEach((col, ci) => {
          const tgtX = ci === 0 ? dhFirst.minX : (ci === dhGroups.length - 1 && dhKeepLast ? dhLast.minX : dhCur);
          const dx = tgtX - col.minX;
          col.items.forEach((it) => {
            dhMap.set(it.n, { x: it.x1 + dx, y: it.n.pos[1], width: it.w, height: it.bodyH });
          });
          dhCur = tgtX + (col.maxX - col.minX) + dhGap;
        });
        t.forEach((e) => { o.push(dhMap.get(e)); });
        break;
      }
      case "distribute-v": {
        if (t.length < 3) break;
        const dvTh = _nodeTitleH();
        const dvMinGap = Math.max(0, _alignGap);
        const dvItems = t.map((e) => {
          const sz = _ns(e);
          return { n: e, x1: e.pos[0], x2: e.pos[0] + sz.width, w: sz.width, y1: e.pos[1] - dvTh, y2: e.pos[1] + sz.height, h: sz.height + dvTh, bodyH: sz.height };
        }).sort((a, b) => a.x1 - b.x1 || a.y1 - b.y1);
        // Group nodes sharing horizontal overlap into vertical columns so a tall node in
        // another column (e.g. KSampler) never flings neighboring columns' nodes far below.
        const vCols = [];
        dvItems.forEach((it) => {
          let bestCol = null, bestOv = 0;
          vCols.forEach((col) => {
            const ov = Math.min(it.x2, col.maxX) - Math.max(it.x1, col.minX);
            const minW = Math.min(it.w, col.maxX - col.minX);
            if (ov >= 0.35 * minW && ov > bestOv) { bestOv = ov; bestCol = col; }
          });
          if (bestCol) {
            bestCol.items.push(it);
            bestCol.minX = Math.min(bestCol.minX, it.x1);
            bestCol.maxX = Math.max(bestCol.maxX, it.x2);
          } else {
            vCols.push({ items: [it], minX: it.x1, maxX: it.x2 });
          }
        });
        const maxColSize = vCols.reduce((mx, c) => (c.items.length > mx ? c.items.length : mx), 0);
        const dvMap = new Map();
        const distList = (list) => {
          const sorted = [...list].sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);
          if (sorted.length === 1) {
            const it = sorted[0];
            dvMap.set(it.n, { x: it.x1, y: it.n.pos[1], width: it.w, height: it.bodyH });
            return;
          }
          const first = sorted[0], last = sorted[sorted.length - 1];
          const span = last.y2 - first.y1;
          const sumH = sorted.reduce((acc, it) => acc + it.h, 0);
          const rawGap = (span - sumH) / (sorted.length - 1);
          const keepLast = rawGap >= dvMinGap;
          const gap = keepLast ? rawGap : dvMinGap;
          let curTop = first.y1;
          sorted.forEach((it, idx) => {
            const tgtTop = idx === 0 ? first.y1 : (idx === sorted.length - 1 && keepLast ? last.y1 : curTop);
            dvMap.set(it.n, { x: it.x1, y: tgtTop + dvTh, width: it.w, height: it.bodyH });
            curTop = tgtTop + it.h + gap;
          });
        };
        if (vCols.length === 1 || maxColSize === 1) {
          distList(dvItems);
        } else {
          vCols.forEach((col) => distList(col.items));
        }
        t.forEach((e) => { o.push(dvMap.get(e)); });
        // Cross-column vertical collision safety pass for ragged partially-overlapping X edges
        if (o.length >= 2) {
          const ordY = o.map((_, idx) => idx).sort((ia, ib) => o[ia].y - o[ib].y || o[ia].x - o[ib].x);
          for (let pass = 0; pass < 6; pass++) {
            let moved = false;
            for (let aIdx = 0; aIdx < ordY.length; aIdx++) {
              const ra = o[ordY[aIdx]];
              const ax1 = ra.x, ax2 = ra.x + ra.width;
              for (let bIdx = aIdx + 1; bIdx < ordY.length; bIdx++) {
                const rb = o[ordY[bIdx]];
                const bx1 = rb.x, bx2 = rb.x + rb.width;
                if (ax1 < bx2 && ax2 > bx1) {
                  const needY = ra.y + ra.height + dvTh + dvMinGap;
                  if (rb.y < needY - 0.01) { rb.y = needY; moved = true; }
                }
              }
            }
            if (!moved) break;
          }
        }
        break;
      }
      case "width-max":
      case "width-min":
      case "height-max":
      case "height-min":
      case "size-max":
      case "size-min":
        t.forEach((e) => {
          let n = 150, h = 100, _sz = _ns(e); n = _sz.width, h = _sz.height;
          let E = n, q = h;
          if (i === "width-max" || i === "size-max")
            E = _mx(t.map((b) => _ns(b).width));
          else if (i === "width-min")
            E = _mn(t.map((b) => _ns(b).width));
          else if (i === "size-min") {
            const b = T2.get(e) || e.computeSize;
            if (b)
              try {
                const D = b.call(e);
                D && D.length >= 2 && D[0] !== void 0 && D[1] !== void 0 && Number.isFinite(D[0]) && Number.isFinite(D[1]) ? (E = Math.max(1, D[0]), q = Math.max(1, D[1])) : typeof D == "number" && Number.isFinite(D) ? (E = n, q = Math.max(1, D)) : (E = n, q = h);
              } catch {
                E = n, q = h;
              }
          }
          if (i === "height-max" || i === "size-max")
            q = _mx(t.map((b) => _ns(b).height));
          else if (i === "height-min") {
            const b = _mn(t.map((I) => _ns(I).height)), D = T2.get(e) || e.computeSize;
            let s2 = null;
            if (D)
              try {
                const I = D.call(e);
                I && I.length >= 2 && I[1] !== void 0 && Number.isFinite(I[1]) ? s2 = Math.max(1, I[1]) : typeof I == "number" && Number.isFinite(I) && (s2 = Math.max(1, I));
              } catch {
              }
            q = s2 && s2 > b ? s2 : b;
          }
          o.push({
            x: e.pos[0],
            y: e.pos[1],
            width: E,
            height: q
          });
        });
        if (o.length >= 2) {
          const szGap = Math.max(0, _alignGap);
          const szTh = _nodeTitleH();
          const doX = i === "width-max" || i === "width-min" || i === "size-max" || i === "size-min";
          const doY = i === "height-max" || i === "height-min" || i === "size-max" || i === "size-min";
          const ordX = o.map((_, idx) => idx).sort((ia, ib) => o[ia].x - o[ib].x || o[ia].y - o[ib].y);
          const ordY = o.map((_, idx) => idx).sort((ia, ib) => o[ia].y - o[ib].y || o[ia].x - o[ib].x);
          for (let pass = 0; pass < 8; pass++) {
            let moved = false;
            if (doX) {
              for (let aIdx = 0; aIdx < ordX.length; aIdx++) {
                const ra = o[ordX[aIdx]];
                const ay1 = ra.y - szTh, ay2 = ra.y + ra.height;
                for (let bIdx = aIdx + 1; bIdx < ordX.length; bIdx++) {
                  const rb = o[ordX[bIdx]];
                  const by1 = rb.y - szTh, by2 = rb.y + rb.height;
                  if (ay1 < by2 && ay2 > by1) {
                    const needX = ra.x + ra.width + szGap;
                    if (rb.x < needX - 0.01) { rb.x = needX; moved = true; }
                  }
                }
              }
            }
            if (doY) {
              for (let aIdx = 0; aIdx < ordY.length; aIdx++) {
                const ra = o[ordY[aIdx]];
                const ax1 = ra.x, ax2 = ra.x + ra.width;
                for (let bIdx = aIdx + 1; bIdx < ordY.length; bIdx++) {
                  const rb = o[ordY[bIdx]];
                  const bx1 = rb.x, bx2 = rb.x + rb.width;
                  if (ax1 < bx2 && ax2 > bx1) {
                    const needY = ra.y + ra.height + szTh + szGap;
                    if (rb.y < needY - 0.01) { rb.y = needY; moved = true; }
                  }
                }
              }
            }
            if (!moved) break;
          }
        }
        break;
    }
    return o;
  }
  function $2() {
    var c;
    if (!((c = window.app) != null && c.graph)) return;
    const i = _curGraph();
    A = Object.values(i._nodes || {}).filter((p) => p && p.is_selected), L2 = (Array.isArray(i._groups) ? i._groups : []).filter((p) => p && p.selected);
    A.forEach((p) => {
      if (!T2.has(p) && typeof p.computeSize == "function") { T2.set(p, p.computeSize.bind(p)); }
    });
    const a = A.length > 1;
    a || X2(), T && T.classList.toggle("hk-has-selection", a);
    const _btnDisabled = (p) => {
      const ty = p.dataset.alignmentType;
      if (ty === "size-min") return A.length < 1;
      if (ty === "distribute-h" || ty === "distribute-v") return A.length < 3;
      return !a;
    };
    const l = H == null ? void 0 : H.querySelectorAll(".hk-button");
    l == null || l.forEach((p) => { p.disabled = _btnDisabled(p); });
    const ap = document.querySelector(".hk-align-popup");
    ap && ap.classList.contains("visible") && ap.querySelectorAll(".hk-button").forEach((p) => {
      p.disabled = _btnDisabled(p);
    });
    // 组操作按钮跟随"是否有选中的组"（L2）
    const _grpOk = L2 && L2.length > 0;
    if (_grpMuteBtn) _grpMuteBtn.disabled = !_grpOk;
    if (_grpBypassBtn) _grpBypassBtn.disabled = !_grpOk;
    const _fitBtn = ap ? ap.querySelector(".hk-fit-group-btn") : null;
    if (_fitBtn) _fitBtn.disabled = !_grpOk;
  }
  function q2(i) {
    const t = {}, o = i.filter((a) => a && a.id !== void 0 && a.id !== null);
    return o.forEach((a) => {
      // Read-only: never write the key back onto the node — _flowAlignment
      // passes REAL graph nodes here, and id 0 is a valid litegraph id (A1)
      const l = a.id;
      t[l] = { inputs: [], outputs: [] }, a.inputs && Array.isArray(a.inputs) && a.inputs.forEach((c, p) => {
        c && c.link !== null && c.link !== void 0 && t[l].inputs.push({
          index: p,
          link: c.link,
          sourceNode: b0(c.link, o)
        });
      }), a.outputs && Array.isArray(a.outputs) && a.outputs.forEach((c, p) => {
        c && c.links && Array.isArray(c.links) && c.links.length > 0 && c.links.forEach((d) => {
          const u = m0(d, o);
          u && t[l].outputs.push({
            index: p,
            link: d,
            targetNode: u
          });
        });
      });
    }), t;
  }
  function b0(i, t) {
    for (const o of t)
      if (o && o.outputs && Array.isArray(o.outputs)) {
        for (const a of o.outputs)
          if (a && a.links && Array.isArray(a.links) && a.links.includes(i))
            return o;
      }
    return null;
  }
  function m0(i, t) {
    for (const o of t)
      if (o && o.inputs && Array.isArray(o.inputs)) {
        for (const a of o.inputs)
          if (a && a.link === i)
            return o;
      }
    return null;
  }
  function G2(i, t) {
    const o = {}, l = i.filter((u) => u && u.id != null), _lv = {}, _busy = /* @__PURE__ */ new Set();
    // Longest-path layering (L4): BFS shortest-path put cross-joined nodes in the
    // wrong column. level(n) = 1 + max(level of inputs); back-edges (cycles) are
    // ignored via the _busy guard. ponytail: recursion depth = longest chain, so a
    // straight chain of ~8k+ nodes would overflow the stack — switch to an
    // iterative topo order if that ever matters.
    const _level = (u) => {
      if (u == null || u.id == null) return -1;
      if (_lv[u.id] != null) return _lv[u.id];
      if (_busy.has(u.id)) return -1;
      _busy.add(u.id);
      let v = 0;
      const y = t[u.id] && t[u.id].inputs;
      if (y && y.length) for (const x of y) {
        if (!x || !x.sourceNode) continue;
        const s = _level(x.sourceNode);
        s >= 0 && s + 1 > v && (v = s + 1);
      }
      return _busy.delete(u.id), _lv[u.id] = v, v;
    };
    l.forEach((u) => {
      o[u.id] = { level: _level(u), order: 0 };
    });
    const d = {};
    return l.forEach((u) => {
      const y = o[u.id];
      y && (d[y.level] || (d[y.level] = []), d[y.level].push(u));
    }), Object.entries(d).forEach(([u, y]) => {
      y && y.length > 0 && (y.sort((x, k) => {
        const N = x && x.pos && x.pos[1] ? x.pos[1] : 0, X = k && k.pos && k.pos[1] ? k.pos[1] : 0;
        return N - X;
      }), y.forEach((x, k) => {
        x && x.id != null && o[x.id] && (o[x.id].order = k);
      }));
    }), o;
  }
  function y2(i) {
    var t, o, a, l, c;
    if ((i === "distribute-h" || i === "distribute-v") && A.length < 3) {
      k2(_("needThreeNodes"), "warning");
      return;
    }
    if (A.length < 1 || A.length < 2 && i !== "size-min") {
      k2(_("needTwoNodes"), "warning");
      return;
    }
    const _posAligns = ["left", "right", "top", "bottom", "height-center", "width-center", "distribute-h", "distribute-v"];
    if (_posAligns.includes(i)) {
      try {
        // 坐标非有限的节点（pos=[]、NaN/Infinity——坏工作流/坏插件）会让 g0 的
        // Math.min 基线传染成 NaN，整批对齐在写回守卫处静默失效：入口剔除。
        // g0 输出与传入列表按索引对应，写回与快照都用同一 valid 列表（A3）
        const valid = A.filter((n) => n && n.pos && Number.isFinite(n.pos[0]) && Number.isFinite(n.pos[1]));
        const positions = g0(i, valid);
        if (positions && positions.length > 0) {
          const _snap = _hkSnapshot(valid);
          positions.forEach((pos, idx) => {
            const node = valid[idx];
            // One NaN coordinate (e.g. a node with broken pos in the batch)
            // must not poison the others — skip that node only (A2)
            if (pos && node && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
              node.pos = [pos.x, pos.y], typeof node.x == "number" && (node.x = pos.x), typeof node.y == "number" && (node.y = pos.y);
            }
          });
          _hkPushUndo(_snap);
          try {
            (o = (t = window.app) == null ? void 0 : t.canvas) != null && o.setDirtyCanvas ? window.app.canvas.setDirtyCanvas(!0, !0) : (l = (a = window.app) == null ? void 0 : a.graph) != null && l.setDirtyCanvas ? window.app.graph.setDirtyCanvas(!0, !0) : (c = window.app) != null && c.canvas && window.app.canvas.draw(!0, !0);
          } catch {
          }
        }
      } catch {
        k2(_("errorAlign"), "error");
      }
      return;
    }
    if (i === "horizontal-flow") { x0(); return; }
    if (i === "vertical-flow") { C0(); return; }
    try {
      const valid = A.filter((n) => n && n.pos && Number.isFinite(n.pos[0]) && Number.isFinite(n.pos[1]));
      const results = g0(i, valid);
      if (results && results.length > 0) {
        const _snap = _hkSnapshot(valid);
        results.forEach((res, idx) => {
          const r = valid[idx];
          if (!r || !res) return;
          if (r.size && Number.isFinite(res.width) && Number.isFinite(res.height)) {
            r.size = [res.width, res.height];
          }
          if (Number.isFinite(res.x) && Number.isFinite(res.y)) {
            r.pos = [res.x, res.y], typeof r.x == "number" && (r.x = res.x), typeof r.y == "number" && (r.y = res.y);
          }
        });
        _hkPushUndo(_snap);
        try {
          (o = (t = window.app) == null ? void 0 : t.canvas) != null && o.setDirtyCanvas ? window.app.canvas.setDirtyCanvas(!0, !0) : (l = (a = window.app) == null ? void 0 : a.graph) != null && l.setDirtyCanvas ? window.app.graph.setDirtyCanvas(!0, !0) : (c = window.app) != null && c.canvas && window.app.canvas.draw(!0, !0);
        } catch {
        }
      }
    } catch {
      k2(_("errorAlign"), "error");
    }
  }
  function _flowAlignment(dir) {
    var i, t, o, a, l;
    const isH = dir === "horizontal";
    try {
      const c = A.filter((s) => {
        if (!s) return !1;
        const S = s.pos || s.position || typeof s.x == "number" && typeof s.y == "number", O = s.size || s.width || s.height || typeof s.width == "number" && typeof s.height == "number";
        // 坐标必须是有限数值：一个 NaN/Infinity/undefined 元素（坏节点、pos=[]）
        // 会经下面 Math.min 传染全批并整组写回 —— 比照 y2 路径的单节点跳过防护（F3）
        const px = s.pos ? s.pos[0] : s.position ? s.position[0] : s.x;
        const py = s.pos ? s.pos[1] : s.position ? s.position[1] : s.y;
        return !!S && !!O && Number.isFinite(px) && Number.isFinite(py);
      });
      if (c.length < 2) {
        k2(_("notEnoughNodes").replace("{valid}", c.length).replace("{total}", A.length), "warning");
        return;
      }
      const p = _mn(c.map((s) => s.pos && (Array.isArray(s.pos) || s.pos.length !== void 0) ? s.pos[0] : s.position && (Array.isArray(s.position) || s.position.length !== void 0) ? s.position[0] : typeof s.x == "number" ? s.x : 0)), d = _mn(c.map((s) => s.pos && (Array.isArray(s.pos) || s.pos.length !== void 0) ? s.pos[1] : s.position && (Array.isArray(s.position) || s.position.length !== void 0) ? s.position[1] : typeof s.y == "number" ? s.y : 0)), u = p, y = d;
      c.forEach((s) => {
        s.pos || (s.position && Array.isArray(s.position) ? s.pos = s.position : typeof s.x == "number" && typeof s.y == "number" ? s.pos = [s.x, s.y] : s.pos = [0, 0]), s._calculatedSize = (_sz2 => [_sz2.width, _sz2.height])(_ns(s)), _arrLike(s.pos) || (s.pos = [0, 0]);
      });
      const x = q2(c), k = G2(c, x), gap = _alignGap, f = 0, w = {};
      c.forEach((s) => {
        var S;
        if (s && s.id != null) {
          const O = ((S = k[s.id]) == null ? void 0 : S.level) ?? 0;
          w[O] || (w[O] = []), w[O].push(s);
        }
      });
      const _snap = _hkSnapshot(c);
      Object.entries(w).forEach(([s, S]) => {
        const O = parseInt(s);
        if (S && S.length > 0) {
          S.sort((g, B) => {
            const K = g && g.id != null && k[g.id] ? k[g.id].order : 0, V = B && B.id != null && k[B.id] ? k[B.id].order : 0;
            return K - V;
          });
          let G = isH ? u : y;
          if (O > 0)
            for (let g = 0; g < O; g++) {
              const B = w[g] || [], K = _mx(B.map(
                (V) => V && V._calculatedSize && V._calculatedSize[isH ? 0 : 1] ? V._calculatedSize[isH ? 0 : 1] : (isH ? 150 : 100)
              ));
              G += K + (isH ? 0 : _nodeTitleH()) + gap + f;
            }
          let $ = isH ? y : u;
          S.forEach((g) => {
            if (g && g.pos && g._calculatedSize) {
            if (isH) {
              g.pos = [G, $], $ += g._calculatedSize[1] + _nodeTitleH() + gap;
            } else {
              g.pos = [$, G], $ += g._calculatedSize[0] + gap;
            }
              typeof g.x == "number" && (g.x = g.pos[0]), typeof g.y == "number" && (g.y = g.pos[1]);
            }
          });
        }
      });
      _hkPushUndo(_snap);
      try {
        (t = (i = window.app) == null ? void 0 : i.canvas) != null && t.setDirtyCanvas ? window.app.canvas.setDirtyCanvas(!0, !0) : (a = (o = window.app) == null ? void 0 : o.graph) != null && a.setDirtyCanvas ? window.app.graph.setDirtyCanvas(!0, !0) : (l = window.app) != null && l.canvas && window.app.canvas.draw(!0, !0);
      } catch {
      }
    } catch {
      k2(isH ? _("errorHFlow") : _("errorVFlow"), "error");
    }
  }
  function x0() { _flowAlignment("horizontal"); }
  function C0() { _flowAlignment("vertical"); }
  let _veInitialized = !1;
  let _selTimer = 0;
  function _scheduleSelFallback(delay) {
    if (_selTimer) clearTimeout(_selTimer);
    _selTimer = setTimeout(_selFallback, delay);
  }
  function _selFallback() {
    _selTimer = 0;
    if (F2) {
      $2();
      _scheduleSelFallback(300);
    } else {
      _scheduleSelFallback(1000);
    }
  }
  function Ve() {
    var i;
    if (!((i = window.app) != null && i.canvas)) {
      setTimeout(Ve, 100);
      return;
    }
    if (_veInitialized || !window.app.canvas.canvas) return;
    _veInitialized = !0;
    window.app.canvas.canvas.addEventListener("click", () => {
      requestAnimationFrame($2);
    });
    window.app.canvas.canvas.addEventListener("mouseup", () => {
      requestAnimationFrame($2);
    });
    document.addEventListener("keydown", (t) => {
      (t.ctrlKey || t.metaKey) && requestAnimationFrame($2);
    });
    _scheduleSelFallback(F2 ? 300 : 1000);
  }
  function _getShortcutSetting(id, fallback) {
    try {
      const v = V0.ui?.settings?.getSettingValue?.(id);
      if (typeof v === "string") return v;
    } catch {}
    return fallback;
  }
  function w0(i) {
    if (hasOpenExternalModal(i.target)) return;
    if (i.key === "Escape") {
      F2 && (i.preventDefault(), l0());
      return;
    }
    const _el = i.target;
    if (_el && (_el.tagName === "INPUT" || _el.tagName === "TEXTAREA" || _el.isContentEditable)) return;
    if (F2) {
      if (matchShortcut(i, _getShortcutSetting(SETTING_SHORTCUT_REDO, DEFAULT_SHORTCUT_REDO), DEFAULT_SHORTCUT_REDO)) {
        if (_hkRedoStack.length > 0) i.preventDefault(), _hkRedo();
        return;
      }
      if (matchShortcut(i, _getShortcutSetting(SETTING_SHORTCUT_UNDO, DEFAULT_SHORTCUT_UNDO), DEFAULT_SHORTCUT_UNDO)) {
        if (_hkUndoStack.length > 0) i.preventDefault(), _hkUndo();
        return;
      }
    }
    if (!i.repeat && matchShortcut(i, _getShortcutSetting(SETTING_SHORTCUT_PANEL, DEFAULT_SHORTCUT_PANEL), DEFAULT_SHORTCUT_PANEL)) {
      i.preventDefault(), pe();
    }
  }
  f0(), Ve(), document.addEventListener("keydown", w0);
}
const e2 = {
  active: !1,
  colorOption: null,
  nodes: /* @__PURE__ */ new Map(),
  groups: /* @__PURE__ */ new Map()
};

// Drag-to-snap alignment guides — self-contained module, loaded asynchronously
// so any failure inside snap.js can never block the main Node Alignment panel.
import("./snap.js").then(() => {
  // The panel (and its snap-distance input) is built before snap.js finishes
  // loading, so the input may still show the default 8 — backfill the real
  // saved value once window.HkSnap exists (skip if the user is already editing)
  const _si = document.getElementById("hk-snap-dist-input");
  if (_si && window.HkSnap && document.activeElement !== _si) _si.value = window.HkSnap.getSnapDist();
}).catch(() => console.warn("[Node Alignment] snap module failed to load"));
import("./color_picker.js").catch(() => console.warn("[Node Alignment] color_picker module failed to load"));
import("./link_focus.js").catch(() => console.warn("[Node Alignment] link_focus module failed to load"));
import("./group.js").catch(() => console.warn("[Node Alignment] group module failed to load"));
