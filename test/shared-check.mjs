// 公共工具模块自检（node test/shared-check.mjs）
// 直接导入 js/shared.js，覆盖：语言检测优先级、外部弹窗可见性/豁免隔离、
// 快捷键解析/匹配/macOS KeyCode 回退/空串禁用与格式化。
import assert from "node:assert/strict";
import {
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
} from "../js/shared.js";

// 1) parseLocaleTag
assert.equal(parseLocaleTag('"zh-CN"'), "zh-cn");
assert.equal(parseLocaleTag("  EN-US "), "en-us");
assert.equal(parseLocaleTag("auto"), "");
assert.equal(parseLocaleTag("system"), "");
assert.equal(parseLocaleTag("default"), "");
assert.equal(parseLocaleTag(null), "");

// 2) detectLocale priority: HkMenuBridge -> hk-lang -> Comfy.Locale -> AGL.Locale -> navigator
{
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  try {
    let manualCalled = false;
    globalThis.document = { documentElement: { lang: "en" } };
    globalThis.window = {
      HkMenuBridge: { lang: () => "zh" },
      localStorage: { getItem: () => null },
      navigator: { language: "en-US" },
    };
    assert.equal(detectLocale(), "zh", "优先读取 HkMenuBridge.lang()");

    // skipBridge falls back to localStorage hk-lang
    globalThis.window.localStorage = { getItem: (k) => (k === "hk-lang" ? "en" : null) };
    assert.equal(
      detectLocale({ skipBridge: true, onManual: () => { manualCalled = true; } }),
      "en"
    );
    assert.equal(manualCalled, true, "读取到手动 hk-lang 应回调 onManual");

    // Comfy.Locale when no hk-lang override
    globalThis.window.HkMenuBridge = null;
    globalThis.window.localStorage = { getItem: () => null };
    const fakeApp = { ui: { settings: { getSettingValue: (k) => (k === "Comfy.Locale" ? "zh-CN" : null) } } };
    assert.equal(detectLocale({ app: fakeApp }), "zh", "未设 hk-lang 时应识别 Comfy.Locale=zh-CN");

    // Fallback to navigator.language
    const enApp = { ui: { settings: { getSettingValue: () => "auto" } } };
    globalThis.window.navigator = { language: "zh-TW" };
    assert.equal(detectLocale({ app: enApp }), "zh", "Comfy.Locale=auto 时应回退 navigator.language");
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
}

// 3) Modal visibility & isolation (ignores hidden .comfy-modal & own .hk-* UI)
{
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  try {
    const mkModal = ({ display = "block", w = 400, h = 300, own = false, hidden = false } = {}) => ({
      hidden,
      style: { display },
      getAttribute: () => null,
      closest: (sel) => (own && sel.includes(".hk-panel") ? {} : null),
      getBoundingClientRect: () => ({ width: w, height: h }),
    });
    globalThis.window = { getComputedStyle: (el) => ({ display: el.style.display, visibility: "visible" }) };

    const hiddenComfyModal = mkModal({ display: "none", w: 0, h: 0 });
    const visibleMaskEditor = mkModal({ display: "flex", w: 900, h: 600 });
    const ownPanel = mkModal({ own: true });

    assert.equal(isVisibleExternalModalEl(hiddenComfyModal), false, "隐藏的 .comfy-modal 不得误判为打开弹窗");
    assert.equal(isVisibleExternalModalEl(ownPanel), false, "插件自身 .hk-panel 不得误判为外部弹窗");
    assert.equal(isVisibleExternalModalEl(visibleMaskEditor), true, "可见外部弹窗必须被识别");

    globalThis.document = { querySelectorAll: () => [hiddenComfyModal] };
    assert.equal(hasOpenExternalModal(null), false);

    globalThis.document = { querySelectorAll: () => [hiddenComfyModal, visibleMaskEditor] };
    assert.equal(hasOpenExternalModal(null), true);

    assert.ok(HK_UI_SELECTOR.includes(".hk-palette-menu"));
    assert.ok(HK_MODAL_SELECTOR.includes(".comfy-modal"));
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
}

// 4) Shortcut parsing, matching, macOS Option-key fallback, disable & formatting
{
  assert.deepEqual(parseShortcut("Alt+V"), { alt: true, ctrl: false, meta: false, shift: false, key: "v" });
  assert.deepEqual(parseShortcut("Alt+Shift+U"), { alt: true, ctrl: false, meta: false, shift: true, key: "u" });
  assert.deepEqual(parseShortcut("Ctrl + Space"), { alt: false, ctrl: true, meta: false, shift: false, key: " " });
  assert.equal(parseShortcut(""), null, "空字符串代表禁用快捷键");
  assert.equal(parseShortcut("off"), null, "'off' 代表禁用快捷键");
  assert.equal(parseShortcut("Alt+Shift"), undefined, "纯修饰键无主键应视为无效");
  assert.equal(isShortcutDisabled(""), true);

  // Standard match
  assert.equal(
    matchShortcut({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: "l" }, "Alt+L", "Alt+L"),
    true
  );
  // Shift mismatch
  assert.equal(
    matchShortcut({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: true, key: "l" }, "Alt+L", "Alt+L"),
    false
  );
  // macOS Option+V produces "√" in event.key, while event.code is "KeyV"
  assert.equal(
    matchShortcut({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: "√", code: "KeyV" }, "Alt+V", "Alt+V"),
    true,
    "macOS Option+V 产出符号字符时应通过 event.code 回退命中"
  );
  // Disabled shortcut never matches even with fallback
  assert.equal(
    matchShortcut({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: "v" }, "", "Alt+V"),
    false,
    "明确置空禁用后不得回退到默认快捷键"
  );
  // Invalid syntax safely falls back to default
  assert.equal(
    matchShortcut({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: "v" }, "Alt+??+??", "Alt+V"),
    true,
    "语法损坏的配置应安全回退默认快捷键"
  );
  // Custom binding works
  assert.equal(
    matchShortcut({ altKey: false, ctrlKey: true, metaKey: false, shiftKey: true, key: "K" }, "Ctrl+Shift+K", "Alt+L"),
    true
  );

  // Formatting
  assert.equal(formatShortcut("alt+l", "Alt+L"), "Alt + L");
  assert.equal(formatShortcut("ctrl+shift+u", "Alt+Shift+U"), "Ctrl + Shift + U");
  assert.equal(formatShortcut("", "Alt+L"), "");

  // 5) Keyboard event -> shortcut recorder formatting + recording guard
  assert.equal(formatEventToShortcut({ altKey: true, key: "Alt", code: "AltLeft" }), null, "单按修饰键不应提前提交");
  assert.equal(formatEventToShortcut({ altKey: true, key: "˚", code: "KeyK" }), "Alt+K", "macOS Option+K 应通过 event.code 录成 Alt+K");
  assert.equal(formatEventToShortcut({ ctrlKey: true, shiftKey: true, key: "U", code: "KeyU" }), "Ctrl+Shift+U");
  assert.equal(formatEventToShortcut({ altKey: true, key: " ", code: "Space" }), "Alt+Space");
  assert.equal(formatEventToShortcut({ key: "F2", code: "F2" }), "F2");
  assert.equal(typeof createShortcutRecorderSettingType("Alt+V"), "function");

  const prevWin = globalThis.window;
  try {
    globalThis.window = { __hkRecordingShortcut: true };
    assert.equal(
      matchShortcut({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: "l" }, "Alt+L", "Alt+L"),
      false,
      "录制快捷键期间必须屏蔽后台热键触发"
    );
  } finally {
    globalThis.window = prevWin;
  }
}

console.log("shared-check: all assertions passed");
