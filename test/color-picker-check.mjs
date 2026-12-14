// 一体化取色器自检（node test/color-picker-check.mjs）
// 直接加载 js/color_picker.js 真实代码，验证 HEX/RGB/HSV 转换精度、
// 输入校验、边界裁剪以及 open/close/cancel 回调生命周期。
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const src = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "js", "color_picker.js"),
  "utf8"
);
const sharedSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "js", "shared.js"),
  "utf8"
).replace(/^export\s+/gm, "");

function createHarness() {
  const fakeWindow = { innerWidth: 1920, innerHeight: 1080 };
  const fakeDocument = {
    getElementById: () => null,
    querySelector: () => null,
    head: { appendChild() {} },
    body: { appendChild() {} },
    addEventListener() {},
    removeEventListener() {},
    createElement: () => ({
      style: { setProperty() {} },
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {},
      appendChild() {},
      getContext: () => ({
        clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, stroke() {},
        createLinearGradient: () => ({ addColorStop() {} }),
      }),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 140 }),
      contains: () => false,
      remove() {},
    }),
  };

  const body = src.replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "");
  const exported = new Function(
    "window", "document", "localStorage", "setTimeout",
    sharedSrc + "\n" + body + "\nreturn { parseHex, rgbToHex, hexToRgb, hsvToRgb, rgbToHsv, hsvToHex, hexToHsv, clampByte, openPicker, closePicker };"
  )(fakeWindow, fakeDocument, { getItem: () => "zh" }, () => 0);

  return { fakeWindow, ...exported };
}

const h = createHarness();

// 1) parseHex normalization (3-char, 6-char, missing #, invalid)
assert.equal(h.parseHex("#0ef"), "#00EEFF");
assert.equal(h.parseHex("ff6b6b"), "#FF6B6B");
assert.equal(h.parseHex("  #8bc3f3 "), "#8BC3F3");
assert.equal(h.parseHex("#12345"), null);
assert.equal(h.parseHex("not-a-color"), null);

// 2) clampByte & rgbToHex
assert.equal(h.rgbToHex(-10, 229, 999), "#00E5FF");
assert.deepEqual(h.hexToRgb("#00E5FF"), { r: 0, g: 229, b: 255 });

// 3) HSV <-> RGB <-> HEX round-trip across primary & vivid colors
for (const sample of ["#FF0000", "#00FF00", "#0000FF", "#00E5FF", "#FF6B6B", "#FFD166", "#8BC3F3", "#FFFFFF", "#000000"]) {
  const hsv = h.hexToHsv(sample);
  const back = h.hsvToHex(hsv.h, hsv.s, hsv.v);
  const a = h.hexToRgb(sample);
  const b = h.hexToRgb(back);
  assert.ok(
    Math.abs(a.r - b.r) <= 2 && Math.abs(a.g - b.g) <= 2 && Math.abs(a.b - b.b) <= 2,
    `${sample} round-trip 偏差过大: ${back}`
  );
}

// 4) Negative & >360 hue wrap-around safety
assert.equal(h.hsvToHex(360, 1, 1), "#FF0000");
assert.equal(h.hsvToHex(-60, 1, 1), "#FF00FF");

// 5) Lifecycle: same-anchor toggle, pending preview cancel, silent close, and onClose
{
  let canceled = 0, closed = 0, lastChanged = null;
  const fakeAnchor = { getBoundingClientRect: () => ({ left: 10, right: 30, top: 10, bottom: 30 }), contains: () => false };

  // Open without dragging -> close should NOT trigger onCancel, only onClose
  h.openPicker({
    anchorEl: fakeAnchor,
    color: "#00E5FF",
    onChange: (hex) => { lastChanged = hex; },
    onCancel: () => { canceled++; },
    onClose: () => { closed++; },
  });
  assert.equal(h.fakeWindow.HkColorPicker.isOpen(), true);
  // Clicking the exact same anchor toggles closed
  h.openPicker({ anchorEl: fakeAnchor, color: "#00E5FF" });
  assert.equal(h.fakeWindow.HkColorPicker.isOpen(), false, "再次点击同一锚点应切换关闭取色器");
  assert.equal(canceled, 0, "未拖动预览直接关闭不应误触发 onCancel");
  assert.equal(closed, 1, "关闭时必须回调 onClose 清理编辑态");

  // Silent close skips onCancel even when open
  h.openPicker({
    anchorEl: fakeAnchor,
    color: "#FF6B6B",
    onCancel: () => { canceled++; },
    onClose: () => { closed++; },
  });
  h.closePicker({ silent: true });
  assert.equal(canceled, 0, "silent 关闭不得触发 onCancel");
  assert.equal(closed, 2);
  assert.equal(lastChanged, null);
}

console.log("color-picker-check: all assertions passed");
