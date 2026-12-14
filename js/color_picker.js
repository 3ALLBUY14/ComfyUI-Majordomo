// =============================================================================
// Node Alignment Unified Color Picker — frosted-glass SV + Hue + HEX/RGB picker
//
// Shared self-contained component used by both the main Node Alignment panel
// (custom color preview) and the Link Focus popover (palette swatch editor).
// Replaces browser-native <input type="color"> and the minimal legacy SV box
// with one cohesive UI matching .hk-panel's frosted dark glass and slider feel.
// =============================================================================

import { detectLocale, hasOpenExternalModal } from "./shared.js";

const BRAND = "#8BC3F3";

const EYEDROPPER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg>`;

// ── Pure color math helpers ──────────────────────────────────────────────────

function clampByte(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, n));
}

function parseHex(str) {
  if (typeof str !== "string") return null;
  let s = str.trim();
  if (!s) return null;
  if (s.startsWith("#")) s = s.slice(1);
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  }
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return "#" + s.toUpperCase();
}

function rgbToHex(r, g, b) {
  const h = (n) => clampByte(n).toString(16).padStart(2, "0");
  return ("#" + h(r) + h(g) + h(b)).toUpperCase();
}

function hexToRgb(hex) {
  const norm = parseHex(hex);
  if (!norm) return null;
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

function hsvToRgb(h, s, v) {
  const hh = ((Number(h) % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(1, Number(s) || 0));
  const vv = Math.max(0, Math.min(1, Number(v) || 0));
  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;
  let r = 0, g = 0, b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function rgbToHsv(r, g, b) {
  const rn = clampByte(r) / 255;
  const gn = clampByte(g) / 255;
  const bn = clampByte(b) / 255;
  const mx = Math.max(rn, gn, bn);
  const mn = Math.min(rn, gn, bn);
  const d = mx - mn;
  let h = 0;
  if (d !== 0) {
    if (mx === rn) h = ((gn - bn) / d) % 6;
    else if (mx === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return { h, s: mx === 0 ? 0 : d / mx, v: mx };
}

function hsvToHex(h, s, v) {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

function hexToHsv(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return { h: 200, s: 0.7, v: 0.9 };
  return rgbToHsv(rgb.r, rgb.g, rgb.b);
}

// ── UI styles (matches .hk-panel glass, recessed trays & glowing thumb) ──────

function cpLang() {
  return detectLocale();
}

function readPanelOpacity() {
  const panel = document.querySelector?.(".hk-panel");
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

function injectPickerCSS() {
  if (document.getElementById("hk-color-picker-css")) return;
  const style = document.createElement("style");
  style.id = "hk-color-picker-css";
  style.textContent = `
    .hk-cp-pop {
      --hk-cp-opacity: 0.85;
      position: fixed;
      z-index: 100020;
      width: 238px;
      padding: 10px;
      border-radius: var(--hk-radius-xl, 14px);
      background: rgba(20, 22, 28, var(--hk-cp-opacity));
      border: 1px solid rgba(139, 195, 243, 0.34);
      box-shadow:
        0 18px 44px rgba(0, 0, 0, 0.62),
        0 0 20px rgba(139, 195, 243, 0.08),
        0 0 0 1px rgba(255, 255, 255, 0.04) inset,
        0 1px 0 rgba(255, 255, 255, 0.08) inset;
      backdrop-filter: blur(22px) saturate(1.25);
      -webkit-backdrop-filter: blur(22px) saturate(1.25);
      color: #F0F7FF;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      user-select: none;
      box-sizing: border-box;
      overflow: hidden;
      animation: hk-cp-enter 0.18s cubic-bezier(0.22, 0.61, 0.36, 1) both;
    }
    @keyframes hk-cp-enter {
      0% { opacity: 0; transform: translateY(4px) scale(0.96); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    .hk-cp-pop::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 1px;
      background: linear-gradient(90deg, transparent 0%, rgba(139, 195, 243, 0.28) 20%, rgba(139, 195, 243, 0.62) 50%, rgba(139, 195, 243, 0.28) 80%, transparent 100%);
      pointer-events: none;
    }
    .hk-cp-sv-wrap {
      position: relative;
      width: 100%;
      height: 140px;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.14);
      cursor: crosshair;
      touch-action: none;
    }
    .hk-cp-sv-canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
    .hk-cp-mid {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 9px;
      padding: 6px 8px;
      border-radius: 8px;
      background: linear-gradient(180deg, rgba(28, 31, 40, 0.86) 0%, rgba(18, 20, 26, 0.94) 100%);
      border: 1px solid rgba(139, 195, 243, 0.18);
    }
    .hk-cp-eye {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      border: 1px solid rgba(139, 195, 243, 0.22);
      background: rgba(139, 195, 243, 0.1);
      color: #D2E3F5;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      flex-shrink: 0;
      transition: all 0.15s ease;
    }
    .hk-cp-eye:hover {
      background: rgba(139, 195, 243, 0.26);
      border-color: rgba(139, 195, 243, 0.55);
      color: #FFFFFF;
    }
    .hk-cp-dot {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.85);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
      flex-shrink: 0;
      box-sizing: border-box;
    }
    .hk-cp-hue {
      flex: 1;
      min-width: 0;
      -webkit-appearance: none;
      appearance: none;
      height: 8px;
      border-radius: 999px;
      background: linear-gradient(
        90deg,
        #FF0000 0%,
        #FFFF00 17%,
        #00FF00 33%,
        #00FFFF 50%,
        #0000FF 67%,
        #FF00FF 83%,
        #FF0000 100%
      );
      outline: none;
      cursor: pointer;
      border: 1px solid rgba(255, 255, 255, 0.16);
    }
    .hk-cp-hue::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--hk-cp-hue-color, ${BRAND});
      border: 2px solid rgba(255, 255, 255, 0.94);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55), 0 0 6px rgba(139, 195, 243, 0.45);
      cursor: pointer;
      transition: transform 0.12s ease;
    }
    .hk-cp-hue::-webkit-slider-thumb:hover { transform: scale(1.18); }
    .hk-cp-hue:active::-webkit-slider-thumb { transform: scale(1.3); }
    .hk-cp-hue::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--hk-cp-hue-color, ${BRAND});
      border: 2px solid rgba(255, 255, 255, 0.94);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55), 0 0 6px rgba(139, 195, 243, 0.45);
      cursor: pointer;
      transition: transform 0.12s ease;
    }
    .hk-cp-foot {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
      padding: 5px 6px;
      border-radius: 8px;
      background: linear-gradient(180deg, rgba(28, 31, 40, 0.86) 0%, rgba(18, 20, 26, 0.94) 100%);
      border: 1px solid rgba(139, 195, 243, 0.18);
    }
    .hk-cp-inputs {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .hk-cp-hex {
      width: 100%;
      box-sizing: border-box;
      background: rgba(8, 10, 15, 0.7);
      border: 1px solid rgba(139, 195, 243, 0.25);
      border-radius: 5px;
      padding: 4px 7px;
      color: #F0F7FF;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-align: center;
      outline: none;
    }
    .hk-cp-hex:focus,
    .hk-cp-rgb-in:focus {
      border-color: ${BRAND};
      box-shadow: 0 0 0 2px rgba(139, 195, 243, 0.2);
    }
    .hk-cp-rgb-wrap {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      width: 100%;
    }
    .hk-cp-rgb-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }
    .hk-cp-rgb-in {
      width: 100%;
      box-sizing: border-box;
      background: rgba(8, 10, 15, 0.7);
      border: 1px solid rgba(139, 195, 243, 0.25);
      border-radius: 5px;
      padding: 3px 2px;
      color: #F0F7FF;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 11px;
      font-weight: 600;
      text-align: center;
      outline: none;
      -moz-appearance: textfield;
    }
    .hk-cp-rgb-in::-webkit-inner-spin-button,
    .hk-cp-rgb-in::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .hk-cp-rgb-lbl {
      font-size: 9px;
      font-weight: 600;
      color: #9DD2FF;
      letter-spacing: 0.04em;
    }
    .hk-cp-mode {
      border: 1px solid rgba(139, 195, 243, 0.28);
      background: rgba(139, 195, 243, 0.14);
      color: #E6F0FA;
      border-radius: 5px;
      padding: 4px 7px;
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
      transition: all 0.15s ease;
    }
    .hk-cp-mode::after {
      content: attr(data-mode-label);
    }
    .hk-cp-mode:hover {
      background: rgba(139, 195, 243, 0.28);
      border-color: rgba(139, 195, 243, 0.55);
      color: #FFFFFF;
    }
  `;
  document.head.appendChild(style);
}

// ── Singleton floating picker controller ─────────────────────────────────────

let _active = null;
let _inputMode = "hex"; // "hex" | "rgb" (persisted across opens in session)

function closePicker(opts = {}) {
  if (!_active) return;
  const cur = _active;
  _active = null;
  document.removeEventListener("pointerdown", cur.onOutside, true);
  document.removeEventListener("keydown", cur.onKeydown, true);
  if (cur.el.parentNode) cur.el.remove();
  if (cur.hasPendingPreview && !opts.silent && typeof cur.onCancel === "function") {
    try { cur.onCancel(); } catch {}
  }
  if (typeof cur.onClose === "function") {
    try { cur.onClose(); } catch {}
  }
}

function positionPicker(pop, anchorEl) {
  const pw = pop.offsetWidth || 238;
  const ph = pop.offsetHeight || 242;
  const margin = 10;
  const gap = 10;
  const ar = anchorEl?.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
  const hostBox = anchorEl?.closest?.(".hk-lf-popover, .hk-panel") || null;
  const hr = hostBox?.getBoundingClientRect ? hostBox.getBoundingClientRect() : null;

  let left;
  let top;
  if (hr) {
    // Open cleanly outside the host popover/panel so controls stay unobstructed
    if (hr.right + gap + pw <= window.innerWidth - margin) {
      left = hr.right + gap;
    } else if (hr.left - gap - pw >= margin) {
      left = hr.left - gap - pw;
    } else {
      left = ar ? ar.left : margin;
    }
    const anchorTop = ar ? ar.top - 40 : hr.top;
    top = Math.max(margin, Math.min(anchorTop, window.innerHeight - ph - margin));
  } else {
    left = ar ? ar.left : margin;
    top = ar ? ar.bottom + 8 : margin;
    if (left + pw > window.innerWidth - margin) left = window.innerWidth - pw - margin;
    if (left < margin) left = margin;
    if (top + ph > window.innerHeight - margin) {
      top = ar ? ar.top - ph - 8 : window.innerHeight - ph - margin;
    }
    if (top < margin) top = margin;
  }
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function openPicker({ anchorEl, color, onChange, onCommit, onCancel, onClose } = {}) {
  if (_active && anchorEl && _active.anchorEl === anchorEl) {
    closePicker();
    return;
  }
  closePicker();
  injectPickerCSS();

  const initHex = parseHex(color) || "#8BC3F3";
  const hsv = hexToHsv(initHex);
  let curH = hsv.h;
  let curS = hsv.s;
  let curV = hsv.v;

  const pop = document.createElement("div");
  pop.className = "hk-cp-pop notranslate";
  pop.translate = false;
  pop.setAttribute?.("translate", "no");
  pop.style.setProperty("--hk-cp-opacity", String(readPanelOpacity()));

  // Top: 2D SV Canvas
  const svWrap = document.createElement("div");
  svWrap.className = "hk-cp-sv-wrap";
  const cv = document.createElement("canvas");
  cv.className = "hk-cp-sv-canvas";
  const W = 216, H = 140;
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  svWrap.appendChild(cv);
  pop.appendChild(svWrap);

  // Middle: Eyedropper + Preview Dot + Rainbow Hue Slider
  const mid = document.createElement("div");
  mid.className = "hk-cp-mid";

  let eyeBtn = null;
  if (typeof window.EyeDropper === "function") {
    eyeBtn = document.createElement("button");
    eyeBtn.type = "button";
    eyeBtn.className = "hk-cp-eye";
    eyeBtn.innerHTML = EYEDROPPER_SVG;
    eyeBtn.title = cpLang() === "zh" ? "屏幕吸管取色" : "Eyedropper";
    eyeBtn.addEventListener("click", async () => {
      try {
        const ed = new window.EyeDropper();
        const res = await ed.open();
        const hex = parseHex(res?.sRGBHex);
        if (!hex) return;
        const next = hexToHsv(hex);
        curH = next.h; curS = next.s; curV = next.v;
        syncAll(true);
      } catch {}
    });
    mid.appendChild(eyeBtn);
  }

  const dot = document.createElement("span");
  dot.className = "hk-cp-dot";
  mid.appendChild(dot);

  const hueRange = document.createElement("input");
  hueRange.type = "range";
  hueRange.min = "0";
  hueRange.max = "360";
  hueRange.step = "1";
  hueRange.value = String(Math.round(curH));
  hueRange.className = "hk-cp-hue";
  mid.appendChild(hueRange);
  pop.appendChild(mid);

  // Bottom: HEX / RGB switchable inputs
  const foot = document.createElement("div");
  foot.className = "hk-cp-foot";
  const inputsWrap = document.createElement("div");
  inputsWrap.className = "hk-cp-inputs";
  const modeBtn = document.createElement("button");
  modeBtn.type = "button";
  modeBtn.className = "hk-cp-mode";
  foot.appendChild(inputsWrap);
  foot.appendChild(modeBtn);
  pop.appendChild(foot);

  let hexInput = null;
  let rgbInputs = null;

  function drawSv() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = hsvToHex(curH, 1, 1);
    ctx.fillRect(0, 0, W, H);

    const sg = ctx.createLinearGradient(0, 0, W, 0);
    sg.addColorStop(0, "#FFFFFF");
    sg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);

    const vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "#000000");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    const sx = curS * W;
    const sy = (1 - curV) * H;
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,0,0,0.8)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  function renderInputs() {
    inputsWrap.innerHTML = "";
    const curHex = hsvToHex(curH, curS, curV);
    const { r, g, b } = hsvToRgb(curH, curS, curV);
    const modeLbl = _inputMode === "hex" ? "HEX" : "RGB";
    modeBtn.textContent = "";
    modeBtn.setAttribute?.("data-mode-label", modeLbl);
    modeBtn.setAttribute?.("aria-label", modeLbl);
    modeBtn.title = cpLang() === "zh" ? "切换 HEX / RGB" : "Switch HEX / RGB";

    if (_inputMode === "hex") {
      rgbInputs = null;
      hexInput = document.createElement("input");
      hexInput.type = "text";
      hexInput.maxLength = 7;
      hexInput.className = "hk-cp-hex";
      hexInput.value = curHex;
      hexInput.addEventListener("input", () => {
        const parsed = parseHex(hexInput.value);
        if (!parsed) return;
        const next = hexToHsv(parsed);
        curH = next.h; curS = next.s; curV = next.v;
        syncAll(false, true);
      });
      hexInput.addEventListener("change", () => {
        const parsed = parseHex(hexInput.value);
        if (!parsed) {
          hexInput.value = hsvToHex(curH, curS, curV);
          return;
        }
        const next = hexToHsv(parsed);
        curH = next.h; curS = next.s; curV = next.v;
        syncAll(true);
      });
      hexInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          const parsed = parseHex(hexInput.value);
          if (parsed) {
            const next = hexToHsv(parsed);
            curH = next.h; curS = next.s; curV = next.v;
            syncAll(true);
            closePicker({ silent: true });
          }
        }
      });
      inputsWrap.appendChild(hexInput);
    } else {
      hexInput = null;
      const wrap = document.createElement("div");
      wrap.className = "hk-cp-rgb-wrap";
      const channels = [
        { k: "r", lbl: "R", val: r },
        { k: "g", lbl: "G", val: g },
        { k: "b", lbl: "B", val: b },
      ];
      rgbInputs = {};
      for (const ch of channels) {
        const col = document.createElement("div");
        col.className = "hk-cp-rgb-col";
        const inp = document.createElement("input");
        inp.type = "number";
        inp.min = "0";
        inp.max = "255";
        inp.className = "hk-cp-rgb-in";
        inp.value = String(ch.val);
        const onRgb = (commit) => {
          const nr = clampByte(rgbInputs.r.value);
          const ng = clampByte(rgbInputs.g.value);
          const nb = clampByte(rgbInputs.b.value);
          const next = rgbToHsv(nr, ng, nb);
          if (next.s > 0) curH = next.h;
          curS = next.s;
          curV = next.v;
          syncAll(commit, true);
        };
        inp.addEventListener("input", () => onRgb(false));
        inp.addEventListener("change", () => onRgb(true));
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            onRgb(true);
            closePicker({ silent: true });
          }
        });
        const lbl = document.createElement("span");
        lbl.className = "hk-cp-rgb-lbl";
        lbl.textContent = ch.lbl;
        col.appendChild(inp);
        col.appendChild(lbl);
        wrap.appendChild(col);
        rgbInputs[ch.k] = inp;
      }
      inputsWrap.appendChild(wrap);
    }
  }

  function syncAll(commit = false, keepInputFocus = false) {
    const hex = hsvToHex(curH, curS, curV);
    const { r, g, b } = hsvToRgb(curH, curS, curV);
    drawSv();
    dot.style.background = hex;
    hueRange.value = String(Math.round(curH));
    hueRange.style.setProperty("--hk-cp-hue-color", hsvToHex(curH, 1, 1));

    if (!keepInputFocus) {
      if (hexInput) hexInput.value = hex;
      if (rgbInputs) {
        rgbInputs.r.value = String(r);
        rgbInputs.g.value = String(g);
        rgbInputs.b.value = String(b);
      }
    }

    if (typeof onChange === "function") {
      if (_active && _active.el === pop) _active.hasPendingPreview = !commit;
      try { onChange(hex); } catch {}
    }
    if (commit) {
      if (_active && _active.el === pop) _active.hasPendingPreview = false;
      if (typeof onCommit === "function") {
        try { onCommit(hex); } catch {}
      }
    }
  }

  // SV pointer drag
  let draggingSv = false;
  const updateSvFromPointer = (e) => {
    const rect = cv.getBoundingClientRect();
    curS = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    curV = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    syncAll(false);
  };
  cv.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    draggingSv = true;
    try { cv.setPointerCapture(e.pointerId); } catch {}
    updateSvFromPointer(e);
  });
  cv.addEventListener("pointermove", (e) => {
    if (draggingSv) updateSvFromPointer(e);
  });
  cv.addEventListener("pointerup", () => {
    if (!draggingSv) return;
    draggingSv = false;
    syncAll(true);
  });
  cv.addEventListener("pointercancel", () => {
    if (!draggingSv) return;
    draggingSv = false;
    closePicker();
  });

  // Hue slider drag
  hueRange.addEventListener("input", () => {
    curH = Number(hueRange.value);
    syncAll(false);
  });
  hueRange.addEventListener("change", () => {
    curH = Number(hueRange.value);
    syncAll(true);
  });

  // HEX <-> RGB mode switch
  modeBtn.addEventListener("click", () => {
    _inputMode = _inputMode === "hex" ? "rgb" : "hex";
    renderInputs();
  });

  const onOutside = (e) => {
    if (pop.contains(e.target)) return;
    if (anchorEl && anchorEl.contains && anchorEl.contains(e.target)) return;
    closePicker();
  };
  const onKeydown = (e) => {
    if (e.key === "Escape") {
      const inOtherModal = hasOpenExternalModal(e.target, { excludeEl: pop });
      closePicker();
      if (!inOtherModal) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
  };

  const refreshLang = () => {
    const zh = cpLang() === "zh";
    if (eyeBtn) eyeBtn.title = zh ? "屏幕吸管取色" : "Eyedropper";
    modeBtn.title = zh ? "切换 HEX / RGB" : "Switch HEX / RGB";
  };
  document.body.appendChild(pop);
  _active = { el: pop, anchorEl, hasPendingPreview: false, onOutside, onKeydown, onCancel, onClose, refreshLang };
  renderInputs();
  drawSv();
  dot.style.background = initHex;
  hueRange.style.setProperty("--hk-cp-hue-color", hsvToHex(curH, 1, 1));
  positionPicker(pop, anchorEl);

  setTimeout(() => {
    if (_active && _active.el === pop) {
      document.addEventListener("pointerdown", onOutside, true);
      document.addEventListener("keydown", onKeydown, true);
    }
  }, 0);
}

window.addEventListener?.("hk-lang-change", () => {
  if (_active && typeof _active.refreshLang === "function") _active.refreshLang();
});

window.HkColorPicker = {
  open: openPicker,
  close: closePicker,
  isOpen: () => !!_active,
  getAnchor: () => _active?.anchorEl || null,
  contains: (node) => !!(_active && _active.el.contains(node)),
  syncOpacity: (op) => {
    if (_active && Number.isFinite(Number(op))) {
      _active.el.style.setProperty("--hk-cp-opacity", String(Math.max(0.2, Math.min(1, Number(op)))));
    }
  },
};
