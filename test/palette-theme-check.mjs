// 12 套高反差 5×3 调色板（含显式双色撞色、深/中/浅大跨度与浅彩马卡龙）及冰蓝面板自检（node test/palette-theme-check.mjs）
import { readFileSync, statSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mainSrc = readFileSync(join(root, "js", "main.js"), "utf8");
const cssSrc = readFileSync(join(root, "js", "panel_style.js"), "utf8");

function extractBlock(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `Missing marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

const paletteCode = extractBlock(mainSrc, "const g2 = [", "const _CUSTOM_PALETTE_KEY");
const mathCode1 = extractBlock(mainSrc, "function Ae(i) {", "function Je() {");
const mathCode2 = extractBlock(mainSrc, "function Ne(i, t, o, a = 6) {", "// ── Dual-track color option builder ──");

const { g2, ye, re, v2, _normChipVal, _splitChipVal, _randomNiceHex } = new Function(`
  ${paletteCode}
  ${mathCode1}
  ${mathCode2}
  return { g2, ye, re, v2, _normChipVal, _splitChipVal, _randomNiceHex };
`)();

// 1) 12 high-contrast palettes × 15 chips (5×3 = 180 swatches) supporting both single hex and explicit "title|body" duotones
assert.equal(g2.length, 12, "预设调色板应为 12 套");
assert.equal(ye.en.length, 12, "英文调色板名称数量应为 12");
assert.equal(ye.zh.length, 12, "中文调色板名称数量应为 12");

let totalSwatches = 0;
let duotoneCount = 0;
for (let pi = 0; pi < g2.length; pi++) {
  const pal = g2[pi];
  assert.equal(pal.length, 15, `第 ${pi + 1} 套调色板应为 15 色（5×3）`);
  for (const entry of pal) {
    const norm = _normChipVal(entry);
    assert.ok(norm, `无效色块条目: ${entry}`);
    const pair = _splitChipVal(norm);
    const opt = v2(norm);
    assert.match(opt.color, /^#[0-9a-f]{6}$/, "顶栏色应为有效十六进制");
    assert.match(opt.bgcolor, /^#[0-9a-f]{6}$/, "正文底色应为有效十六进制");
    assert.match(opt.groupcolor, /^#[0-9a-f]{6}$/, "分组色应为有效十六进制");
    assert.ok(opt.textcolor === "#FFFFFF" || opt.textcolor === "#000000");

    if (pair) {
      duotoneCount++;
      assert.equal(opt.color, pair.title, "显式双色顶栏应精确保留");
      assert.equal(opt.bgcolor, pair.body, "显式双色底色应精确保留");
      assert.notEqual(opt.color, opt.bgcolor, "显式双色顶栏与底色不应相同");
    } else {
      const bodyHsl = re(opt.bgcolor);
      const hdrHsl = re(opt.color);
      assert.ok(Math.abs(hdrHsl.l - bodyHsl.l) >= 0.12, `单色衍生顶栏 ${opt.color} 与底色 ${opt.bgcolor} 应保持明显对比`);
    }
    totalSwatches++;
  }
}
assert.equal(totalSwatches, 180);
assert.ok(duotoneCount >= 100, "应包含丰富的显式双色/撞色与深浅分层条目");

// 1b) Anti-monotony structural guarantees across marquee themes
{
  // Theme 1 (Workflow Pro): spans deep (<=0.25) to airy pastel (>=0.68) across 3 tiers
  const p1Lums = g2[0].map((e) => re(v2(e).bgcolor).l);
  assert.ok(Math.min(...p1Lums) <= 0.25 && Math.max(...p1Lums) >= 0.68, "第 1 套工作流职能应横跨深邃/鲜明/浅彩三大明度阶梯");
  // Theme 2 (Cyber Dark): 15 unique neon header colors over dark obsidian bodies
  const p2Headers = new Set(g2[1].map((e) => v2(e).color));
  assert.equal(p2Headers.size, 15, "第 2 套暗夜霓虹应包含 15 种互不重复的霓虹顶栏色");
  assert.ok(g2[1].every((e) => re(v2(e).bgcolor).l <= 0.20), "第 2 套暗夜霓虹底色应保持深邃暗黑系");
  // Theme 3 (Duotone Clash): 15 unique duotone clashes
  assert.equal(new Set(g2[2]).size, 15, "第 3 套撞色大师应包含 15 组互不重复撞色");
  // Theme 4 (Candy Macaron): 15 true bright pastel bodies (L >= 0.65)
  assert.ok(g2[3].every((e) => re(v2(e).bgcolor).l >= 0.65), "第 4 套糖果马卡龙应为真正的高明度粉嫩浅彩");
}

// 2) Wide aesthetic random rolls (S: 18%–82%, L: 22%–76%): covers dark, Morandi & bright pastel while avoiding near-black/harsh neon white
let sawDarkOrMid = 0, sawBrightPastel = 0;
for (let i = 0; i < 400; i++) {
  const hex = _randomNiceHex();
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  const hsl = re(hex);
  assert.ok(hsl && hsl.l >= 0.20 && hsl.l <= 0.78, `宽域随机色明度应在 0.20..0.78, 实际 ${hsl?.l}`);
  assert.ok(hsl && hsl.s >= 0.15 && hsl.s <= 0.85, `宽域随机色饱和度应在 0.15..0.85, 实际 ${hsl?.s}`);
  if (hsl.l < 0.45) sawDarkOrMid++;
  if (hsl.l >= 0.58) sawBrightPastel++;
  const opt = v2(hex);
  const hdrL = re(opt.color).l;
  assert.ok(Math.abs(hdrL - hsl.l) >= 0.10, `随机色标题栏与正文需保持清晰明度对比 (hdrL=${hdrL}, bodyL=${hsl.l})`);
}
assert.ok(sawDarkOrMid > 20 && sawBrightPastel > 20, "400 次随机应同时覆盖深暗/中等与明亮马卡龙区间");

// 3) Ice-blue shell, pagination dots, differentiated 🎨 vs 💾 emojis & zero raw #222/#444 inline boxes
assert.ok(mainSrc.includes("\\u{1F3A8}"), "存为新调色板按钮应使用 🎨 图标区分");
assert.ok(mainSrc.includes("\\u{1F4BE}"), "保存当前单色按钮应保留 💾 图标");
assert.ok(mainSrc.includes("hk-palette-dots"), "底部圆点翻页指示器应保留");
assert.ok(mainSrc.includes("palette-index-display"), "1/N 页码胶囊应保留");
assert.equal(mainSrc.includes("background:#222"), false, "不应残留硬编码 #222 内联控件样式");
assert.equal(mainSrc.includes("border:1px solid #444"), false, "不应残留硬编码 #444 内联边框");
assert.ok(cssSrc.includes("--hk-accent: #8BC3F3"), "应保留原版冰蓝微光主色");
assert.ok(cssSrc.includes(".hk-subtitle::before"), "应保留小标题前的冰蓝小竖条");
assert.ok(cssSrc.includes("@keyframes hk-float-breath"), "应保留悬浮球呼吸发光动效");
assert.ok(cssSrc.includes("var(--hk-chip-title, #555) 28%"), "预设色块应采用 28%:72% 微缩节点卡片黄金分割");
assert.ok(cssSrc.includes("border: 1.5px solid transparent"), "预设色块应采用无白边透明边框");
assert.ok(cssSrc.includes(".hk-palette-select-wrap::after"), "调色板下拉框应使用单箭头伪元素包裹容器杜绝双箭头");
assert.ok(cssSrc.includes(".hk-toast {"), "全局提示框应升级为冰蓝毛玻璃 Toast");
assert.ok(mainSrc.includes('dualTLabel: "T"'), "双轨标题色按钮应保持简洁 T 字母");
assert.ok(mainSrc.includes('dualBLabel: "B"'), "双轨正文色按钮应保持简洁 B 字母");
assert.ok(mainSrc.includes('defaultPaletteName: "我的调色板 {n}"'), "中文下保存调色板默认名应中文化");
assert.ok(mainSrc.includes("hk-lang-change"), "切换语言应向所有子模块广播 hk-lang-change 实时同步事件");

// 4) v1.0.6 fixes, perf guards, asset slimming & new capabilities
assert.ok(mainSrc.includes("pickedTok = `${tc}|${bc}`"), "💧 节点吸色应完整保留双色标题+正文 token");
assert.ok(mainSrc.includes("if (A.length || L2.length) { oe(hex, !0); }"), "🧪 屏幕吸管应遵循 T/B 独立双轨模式");
assert.equal(mainSrc.includes("requestAnimationFrame(_selFallback)"), false, "不得再使用 60Hz requestAnimationFrame 空转轮询选区");
assert.equal(mainSrc.includes("hk-sv-picker"), false, "废弃的旧版画布取色器死代码应已清理");
assert.equal(cssSrc.includes(".hk-sv-picker"), false, "废弃的旧版取色器样式应已清理");
assert.ok(mainSrc.includes("_buildConfigExport") && mainSrc.includes("_applyConfigImport"), "应具备配置 JSON 导出与导入清洗能力");
assert.ok(mainSrc.includes('case "distribute-h"') && mainSrc.includes('case "distribute-v"'), "应具备水平/垂直等距分布模式");
assert.ok(mainSrc.includes("fitGroupToNodes"), "应接入分组重贴合节点入口");

const iconsJsBytes = statSync(join(root, "js", "icons.js")).size;
const panelSvgBytes = statSync(join(root, "icons", "panel.svg")).size;
assert.ok(iconsJsBytes < 45 * 1024, `js/icons.js 瘦身后应 < 45 KB，当前 ${(iconsJsBytes / 1024).toFixed(1)} KB`);
assert.ok(panelSvgBytes < 35 * 1024, `icons/panel.svg 瘦身后应 < 35 KB，当前 ${(panelSvgBytes / 1024).toFixed(1)} KB`);

console.log("palette-theme-check: all assertions passed (12 high-contrast palettes, 180 swatches + duotone clashes + v1.0.6 guards).");
