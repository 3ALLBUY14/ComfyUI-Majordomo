// =============================================================================
// Node Alignment Shared Utilities — locale, modal isolation, shortcut parsing
//
// Zero-dependency ESM module shared across main.js, snap.js, link_focus.js,
// color_picker.js and group.js. Also attached to window.HkShared as a fallback.
// =============================================================================

export const HK_UI_SELECTOR =
  '.hk-wrapper, .hk-panel, .hk-floating-btn, .hk-quick-color-popup, ' +
  '.hk-align-popup, .hk-float-hint, .hk-align-btn-hint, .hk-dblclose-hint, ' +
  '.hk-cp-pop, .hk-lf-popover, .hk-lf-tip, .hk-lf-badge, .hk-lf-toast, .hk-toast, ' +
  '.hk-palette-menu, .hk-mini-dialog, .hk-custom-toolbar';

export const HK_MODAL_SELECTOR =
  'dialog[open], [role="dialog"], [aria-modal="true"], .comfy-modal, .p-dialog, .p-dialog-mask';

export function parseLocaleTag(raw) {
  if (typeof raw !== "string") return "";
  const s = raw.replace(/^["']+|["']+$/g, "").trim().toLowerCase();
  return (!s || s === "auto" || s === "system" || s === "default") ? "" : s;
}

export function detectLocale(opts = {}) {
  if (!opts.skipBridge) {
    try {
      if (typeof window !== "undefined" && window.HkMenuBridge && typeof window.HkMenuBridge.lang === "function") {
        return window.HkMenuBridge.lang() === "zh" ? "zh" : "en";
      }
    } catch {}
  }
  try {
    const ls = (typeof window !== "undefined" && window.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
    const saved = ls?.getItem?.("hk-lang");
    if (saved === "zh" || saved === "en") {
      if (typeof opts.onManual === "function") opts.onManual(saved);
      return saved;
    }
  } catch {}

  const cands = [];
  const appRef = opts.app || (typeof window !== "undefined" ? window.app : null);
  const ls = (typeof window !== "undefined" && window.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
  try { cands.push(appRef?.ui?.settings?.getSettingValue?.("Comfy.Locale")); } catch {}
  try { cands.push(appRef?.ui?.settings?.getSettingValue?.("AGL.Locale")); } catch {}
  try { cands.push(ls?.getItem?.("Comfy.Settings.Comfy.Locale")); } catch {}
  try { cands.push(ls?.getItem?.("AGL.Locale")); } catch {}
  try { cands.push((typeof window !== "undefined" && window.navigator?.language) || (typeof navigator !== "undefined" ? navigator.language : "")); } catch {}
  try { cands.push(typeof document !== "undefined" ? document?.documentElement?.lang : ""); } catch {}

  for (const raw of cands) {
    const loc = parseLocaleTag(raw);
    if (loc) return loc.startsWith("zh") ? "zh" : "en";
  }
  return "en";
}

export function isVisibleExternalModalEl(m, opts = {}) {
  if (!m) return false;
  const ownSel = opts.ownSel || HK_UI_SELECTOR;
  const excludeEl = opts.excludeEl || null;
  if (excludeEl && excludeEl.contains?.(m)) return false;
  if (m.closest?.(ownSel)) return false;
  if (m.hidden || m.getAttribute?.("aria-hidden") === "true") return false;
  if (m.style?.display === "none" || m.style?.visibility === "hidden") return false;
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const cs = window.getComputedStyle(m);
    if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
  }
  if (typeof m.getBoundingClientRect === "function") {
    const r = m.getBoundingClientRect();
    if (r && r.width === 0 && r.height === 0) return false;
  }
  return true;
}

export function hasOpenExternalModal(target, opts = {}) {
  const ownSel = opts.ownSel || HK_UI_SELECTOR;
  const targetModalSel = opts.targetModalSel || HK_MODAL_SELECTOR;
  const queryModalSel = opts.queryModalSel || HK_MODAL_SELECTOR;
  const excludeEl = opts.excludeEl || null;
  if (target) {
    if (excludeEl && excludeEl.contains?.(target)) return false;
    if (target.closest?.(ownSel)) return false;
    const hit = target.closest?.(targetModalSel);
    if (hit && isVisibleExternalModalEl(hit, opts)) return true;
  }
  const list = typeof document !== "undefined" ? document.querySelectorAll?.(queryModalSel) : null;
  if (list) {
    for (const m of list) {
      if (isVisibleExternalModalEl(m, opts)) return true;
    }
  }
  return false;
}

const _DISABLED_SHORTCUT_TOKENS = new Set(["", "none", "off", "disabled", "false"]);

export function isShortcutDisabled(spec) {
  if (spec === null) return true;
  if (typeof spec !== "string") return false;
  return _DISABLED_SHORTCUT_TOKENS.has(spec.trim().toLowerCase());
}

export function parseShortcut(spec) {
  if (typeof spec !== "string") return undefined;
  const trimmed = spec.trim();
  if (!trimmed || _DISABLED_SHORTCUT_TOKENS.has(trimmed.toLowerCase())) return null;

  const parts = trimmed.split("+").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return undefined;

  let alt = false, ctrl = false, meta = false, shift = false;
  let key = null;

  for (const raw of parts) {
    const tok = raw.toLowerCase();
    if (tok === "alt" || tok === "option" || tok === "opt") { alt = true; continue; }
    if (tok === "ctrl" || tok === "control") { ctrl = true; continue; }
    if (tok === "meta" || tok === "cmd" || tok === "command" || tok === "super" || tok === "win") { meta = true; continue; }
    if (tok === "shift") { shift = true; continue; }
    if (key !== null) return undefined; // multiple non-modifier keys
    if (tok === "space" || tok === "spacebar") key = " ";
    else if (tok === "esc") key = "escape";
    else key = tok;
  }

  if (!key) return undefined;
  return { alt, ctrl, meta, shift, key };
}

export function matchShortcut(event, spec, fallbackSpec = "") {
  if (!event || typeof event !== "object") return false;
  if (typeof window !== "undefined" && window.__hkRecordingShortcut) return false;
  if (isShortcutDisabled(spec)) return false;
  let parsed = parseShortcut(spec);
  if (parsed === undefined) parsed = parseShortcut(fallbackSpec);
  if (!parsed) return false;

  if (
    !!event.altKey !== parsed.alt ||
    !!event.ctrlKey !== parsed.ctrl ||
    !!event.metaKey !== parsed.meta ||
    !!event.shiftKey !== parsed.shift
  ) {
    return false;
  }

  const evKey = typeof event.key === "string" ? event.key.toLowerCase() : "";
  if (evKey === parsed.key) return true;

  // macOS Option/Alt produces dead/symbol characters in event.key (e.g. Alt+V -> "√")
  if (parsed.key.length === 1 && typeof event.code === "string") {
    const k = parsed.key;
    if (k >= "a" && k <= "z" && event.code === "Key" + k.toUpperCase()) return true;
    if (k >= "0" && k <= "9" && event.code === "Digit" + k) return true;
  }
  return false;
}

export function formatShortcut(spec, fallbackSpec = "") {
  if (isShortcutDisabled(spec)) return "";
  let parsed = parseShortcut(spec);
  if (parsed === undefined) parsed = parseShortcut(fallbackSpec);
  if (!parsed) return "";

  const out = [];
  if (parsed.ctrl) out.push("Ctrl");
  if (parsed.alt) out.push("Alt");
  if (parsed.shift) out.push("Shift");
  if (parsed.meta) out.push("Meta");
  const k = parsed.key === " "
    ? "Space"
    : parsed.key.length === 1
      ? parsed.key.toUpperCase()
      : parsed.key.charAt(0).toUpperCase() + parsed.key.slice(1);
  out.push(k);
  return out.join(" + ");
}

const _MODIFIER_ONLY_KEYS = new Set(["alt", "control", "ctrl", "shift", "meta", "os", "altgraph"]);

export function formatEventToShortcut(event) {
  if (!event || typeof event !== "object") return null;
  const rawKey = typeof event.key === "string" ? event.key : "";
  const lowKey = rawKey.toLowerCase();
  if (_MODIFIER_ONLY_KEYS.has(lowKey)) return null;

  let mainKey = "";
  const code = typeof event.code === "string" ? event.code : "";
  if (/^Key([A-Z])$/.test(code)) {
    mainKey = code.slice(3);
  } else if (/^Digit([0-9])$/.test(code)) {
    mainKey = code.slice(5);
  } else if (/^F([1-9]|1[0-2])$/i.test(rawKey)) {
    mainKey = rawKey.toUpperCase();
  } else if (rawKey === " " || code === "Space") {
    mainKey = "Space";
  } else if (rawKey.length === 1) {
    mainKey = rawKey.toUpperCase();
  } else if (rawKey && rawKey !== "Unidentified" && rawKey !== "Dead" && rawKey !== "Process") {
    mainKey = rawKey.charAt(0).toUpperCase() + rawKey.slice(1);
  }
  if (!mainKey) return null;

  const parts = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  if (event.metaKey) parts.push("Meta");
  parts.push(mainKey);
  return parts.join("+");
}

function _injectShortcutRecorderCSS() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById("hk-shortcut-recorder-css")) return;
  const st = document.createElement("style");
  st.id = "hk-shortcut-recorder-css";
  st.textContent = `
    .hk-keyrec-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .hk-keyrec-btn {
      min-width: 148px;
      height: 32px;
      padding: 0 12px;
      border-radius: 7px;
      border: 1px solid rgba(139, 195, 243, 0.28);
      background: rgba(24, 27, 36, 0.88);
      color: #EBF4FF;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.03em;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease, color 0.15s ease;
    }
    .hk-keyrec-btn:hover {
      border-color: rgba(139, 195, 243, 0.65);
      background: rgba(34, 42, 58, 0.94);
    }
    .hk-keyrec-btn.is-empty {
      color: rgba(220, 232, 248, 0.45);
      font-family: inherit;
      font-weight: 500;
    }
    .hk-keyrec-btn.is-recording {
      border-color: #8BC3F3;
      background: rgba(139, 195, 243, 0.18);
      color: #FFFFFF;
      box-shadow: 0 0 0 2px rgba(139, 195, 243, 0.28), 0 0 14px rgba(139, 195, 243, 0.25);
    }
    .hk-keyrec-act {
      width: 28px;
      height: 32px;
      padding: 0;
      border-radius: 7px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(24, 27, 36, 0.72);
      color: rgba(225, 236, 248, 0.72);
      font-size: 13px;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: all 0.14s ease;
    }
    .hk-keyrec-act:hover:not(:disabled) {
      border-color: rgba(139, 195, 243, 0.55);
      background: rgba(139, 195, 243, 0.16);
      color: #FFFFFF;
    }
    .hk-keyrec-act:disabled {
      opacity: 0.3;
      cursor: default;
    }
  `;
  document.head.appendChild(st);
}

export function createShortcutRecorderSettingType(defaultValue) {
  return function renderShortcutRecorder(name, setter, value) {
    _injectShortcutRecorderCSS();
    const wrap = document.createElement("div");
    wrap.className = "hk-keyrec-wrap notranslate";
    wrap.translate = false;
    wrap.setAttribute?.("translate", "no");

    let curVal = typeof value === "string" ? value : (defaultValue || "");
    let recording = false;

    const recBtn = document.createElement("button");
    recBtn.type = "button";
    recBtn.className = "hk-keyrec-btn";

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "hk-keyrec-act";
    clearBtn.textContent = "×";

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "hk-keyrec-act";
    resetBtn.textContent = "↺";

    const syncUI = (previewText = null) => {
      const zh = detectLocale() === "zh";
      clearBtn.title = zh ? "禁用此快捷键" : "Disable shortcut";
      resetBtn.title = zh ? `恢复默认 (${defaultValue})` : `Reset default (${defaultValue})`;
      if (recording) {
        recBtn.classList.add("is-recording");
        recBtn.classList.remove("is-empty");
        recBtn.textContent = previewText || (zh ? "请按快捷键…" : "Press keys…");
        recBtn.title = zh ? "按下任意组合键录入，Esc 取消，Backspace 禁用" : "Press key combo, Esc to cancel, Backspace to disable";
      } else {
        recBtn.classList.remove("is-recording");
        const disp = formatShortcut(curVal, "");
        if (disp) {
          recBtn.classList.remove("is-empty");
          recBtn.textContent = disp;
        } else {
          recBtn.classList.add("is-empty");
          recBtn.textContent = zh ? "已禁用（点击录入）" : "Disabled (click)";
        }
        recBtn.title = zh ? "点击后按下快捷键修改" : "Click then press keys to change";
      }
      clearBtn.disabled = !curVal;
      const normCur = formatShortcut(curVal, "");
      const normDef = formatShortcut(defaultValue, "");
      resetBtn.disabled = normCur === normDef;
    };

    const stopRecording = () => {
      if (!recording) return;
      recording = false;
      if (typeof window !== "undefined") window.__hkRecordingShortcut = false;
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("pointerdown", onOutside, true);
      syncUI();
    };

    const commit = (nextVal) => {
      curVal = nextVal;
      stopRecording();
      try { setter(curVal); } catch {}
      syncUI();
    };

    const onKeyDown = (e) => {
      if (!recording) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();

      if (e.key === "Escape" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        stopRecording();
        return;
      }
      if ((e.key === "Backspace" || e.key === "Delete") && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        commit("");
        return;
      }
      const combo = formatEventToShortcut(e);
      if (combo) {
        commit(combo);
        return;
      }
      // Show live modifier preview while user holds Alt / Ctrl / Shift / Meta
      const mods = [];
      if (e.ctrlKey) mods.push("Ctrl");
      if (e.altKey) mods.push("Alt");
      if (e.shiftKey) mods.push("Shift");
      if (e.metaKey) mods.push("Meta");
      if (mods.length) syncUI(mods.join(" + ") + " + …");
    };

    const onKeyUp = (e) => {
      if (!recording) return;
      const mods = [];
      if (e.ctrlKey) mods.push("Ctrl");
      if (e.altKey) mods.push("Alt");
      if (e.shiftKey) mods.push("Shift");
      if (e.metaKey) mods.push("Meta");
      syncUI(mods.length ? mods.join(" + ") + " + …" : null);
    };

    const onOutside = (e) => {
      if (!wrap.contains(e.target)) stopRecording();
    };

    recBtn.addEventListener("click", () => {
      if (recording) { stopRecording(); return; }
      recording = true;
      if (typeof window !== "undefined") window.__hkRecordingShortcut = true;
      syncUI();
      document.addEventListener("keydown", onKeyDown, true);
      document.addEventListener("keyup", onKeyUp, true);
      document.addEventListener("pointerdown", onOutside, true);
    });

    clearBtn.addEventListener("click", () => commit(""));
    resetBtn.addEventListener("click", () => commit(defaultValue || ""));

    wrap.appendChild(recBtn);
    wrap.appendChild(clearBtn);
    wrap.appendChild(resetBtn);
    syncUI();
    return wrap;
  };
}

if (typeof window !== "undefined") {
  window.HkShared = Object.assign(window.HkShared || {}, {
    HK_UI_SELECTOR,
    HK_MODAL_SELECTOR,
    parseLocaleTag,
    detectLocale,
    isVisibleExternalModalEl,
    hasOpenExternalModal,
    isShortcutDisabled,
    parseShortcut,
    matchShortcut,
    formatShortcut,
    formatEventToShortcut,
    createShortcutRecorderSettingType,
  });
}
