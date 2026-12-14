# Releases

> Bilingual release notes (English / 中文) — click a version to jump.

| Version | Date | Highlights |
|---------|------|------------|
| [v1.0.6](#v106--2026-12-14) | 2026-12-14 | 12 high-contrast duotone palettes; frosted palette dropdown & JSON backup; even distribution & size-spacing guard; press-to-record shortcuts; 95% icon slimming & BFS cache; Registry auto-publish |
| [v1.0.5](#v105--2026-12-13) | 2026-12-13 | Fix: MaskEditor & modal overlays no longer fling selected nodes when snap is ON; event/rAF/shortcut isolation & CI checks |
| [v1.0.4](#v104--2026-12-11) | 2026-12-11 | Colored link focus & dimming; native link style switcher; unified frosted color picker; group title font presets restored |
| [v1.0.3](#v103--2026-10-24) | 2026-10-24 | Group mute/bypass buttons; right-click color copy/paste; snap toggle in panel header; drop position no longer pulled back to grid; subgraph support |
| [v1.0.2](#v102--2026-10-01) | 2026-10-01 | New-frontend compatibility: alignment & undo reliable again; snap/group fixes; color panel fixes; Alt+U shortcut |
| [v1.0.1](#v101--2026-09-12) | 2026-09-12 | Fix: save-color button label matched behavior; zh close-hint aligned; snap tooltip refreshes after language switch; removed unused locales/ |
| [v1](#v1--2026-07-28) | 2026-07-28 | Initial release: alignment panel, 14 palettes, dual-track color, drag-to-snap, quick group, font slider |

---

## v1.0.6 — 2026-12-14

### 🇬🇧 English

- **🎨 12 high-contrast duotone palettes (180 swatches) & wide random colors** — rebuilt preset palettes with 12 distinct themes (*Workflow Pro, Cyber Dark, Duotone Clash, Candy Macaron*, etc.), first-class `"#title|#body"` duotone persistence across Recent / Saved / Custom palettes, automatic dark slot labels on bright pastel nodes (`lum >= 0.56`), and wider aesthetic random rolls.
- **🧊 Frosted dropdown, JSON config backup & Link Focus popover polish** — replaced native `<select>` with a frosted 5-dot preview dropdown featuring **Export / Import JSON** backup; unified ice-blue frosted toasts; refined Link Focus side popover (grouped cards, sliding toggle switch, pure-text tabs & native link styles, color-dot presets, theme-proof `↺` reset, dynamic hotkey badge); zero-TextNode `EN / 中` and `HEX / RGB` badges immune to browser/JS translators plus automatic locale detection.
- **📐 Even distribution, zero-overlap sizing & Fit Group** — added 2D column-aware **Distribute Horizontally / Vertically**; unified all 6 size-adjustment previews & actions with automatic collision spacing (`>= Spacing`) so enlarged nodes never pile onto neighbors; restored `horizontal-flow` / `vertical-flow` preview boxes on modern LiteGraph prototype-getter `id` nodes; added **Fit group to nodes** (right-click group menu & align popup) with collapsed-node bounds support.
- **⌨️ Press-key-to-record shortcuts (`Settings → ComfyUI-Majordomo`)** — all 5 shortcuts (`Alt+V`, `Alt+S`, `Alt+L`, `Alt+U`, `Alt+Shift+U`) now use click-and-press keycap recorders (`Esc` cancel, `Backspace` disable, `× / ↺` buttons, macOS Option-key support).
- **⚡ Bug fixes, performance & Registry auto-publish** — fixed `💧` duotone color pick, `🧪` dual-track eyedropper, and right-edge float-hint overlap; shrunk `js/icons.js` by 95% (668 KB → 33 KB) and `icons/panel.svg` by 97%; replaced 60Hz idle `rAF` selection polling with 300ms timers; added `prepareFrame` topology cache for smooth Link Focus flow animations; extracted `js/shared.js`, pruned >14 MB of orphan/heavy docs with fresh bilingual covers & GIFs, and added `.github/workflows/publish.yml` for Comfy Registry auto-publishing.

### 🇨🇳 中文

- **🎨 12 套高反差双色调色板（180 色）与宽域随机配色** — 全面重制预设调色板（含工作流职能三阶、暗夜霓虹、撞色大师、糖果马卡龙等），原生打通 `#title|#body` 双色保存与复用，高亮浅彩节点自动切深色槽位文字，随机配色放宽至全明度区间。
- **🧊 毛玻璃调色板菜单、JSON 备份与连线浮窗打磨** — 告别系统原生灰下拉框与双箭头，内置 5 色点预览与 **JSON 导出 / 导入配置**；全局 Toast 统一冰蓝毛玻璃质感；连线聚焦浮窗升级分组卡片、滑动开关、纯文本标签与线型切换及耐主题覆写重置按钮；自动跟随 ComfyUI / 浏览器语言并内置零 TextNode 防翻译插件护盾。
- **📐 等距分布、尺寸调整防挤压堆叠与一键贴合分组** — 新增 2D 列感知**水平 / 垂直等距分布**；全部 6 项尺寸调整与预览统一收口，放大时自动维持设定间距不堆叠；修复新版 LiteGraph 原型 getter `id` 导致流式排列预览框消失的问题；新增**贴合组内节点**并兼容折叠节点尺寸。
- **⌨️ 按键录制快捷键（`设置 → ComfyUI-Majordomo`）** — 全部 5 项快捷键升级为点击按下即录入的按键盒控件（`Esc` 取消、`Backspace` 禁用、带清除与恢复默认按钮）。
- **⚡ 缺陷修复、极致瘦身与 Comfy Registry 自动发布** — 修复双色吸色、T/B 吸管双轨与浮动提示遮挡；`js/icons.js` 瘦身 95%（668 KB → 33 KB），移除 60Hz 空转轮询，为连线流动动画新增 `prepareFrame` 轻缓存；抽取 `js/shared.js`，清理 >14 MB 冗余旧图并重制 1280×620 实机双语封面与演示动图，接入 `.github/workflows/publish.yml` 自动推 Comfy Registry。

---

## v1.0.5 — 2026-12-13

### 🇬🇧 English

- **🧲 Fixed MaskEditor & Layer-2 modal drags moving selected nodes (`js/snap.js`)** — painting masks in ComfyUI's native MaskEditor (or dragging inside modals, foreign canvases, DOM widgets, canvas number widgets, or plugin popovers) while drag-to-snap (`Alt+S`) is enabled no longer phantom-drags or teleports selected nodes on the background canvas. Added graph-surface start validation (with Shadow DOM `composedPath()` support) and removed the zero-movement `selected_nodes[0]` fallback.
- **⏱️ Reliable drop cleanup, cancelable `rAF` & multi-pointer safety** — capture-phase `pointerup` + macrotask retirement ensures drag sessions and `snapToGrid` guards clean up reliably even when `LGraphCanvas` calls `stopPropagation()`; deduplicated cancelable `requestAnimationFrame` writes prevent stale frames from pulling nodes back after leaving snap range, changing multi-selection, pressing `Shift`, or `Ctrl`-dragging a group frame without its children; `WeakSet` prevents duplicate `snapToGrid` wrapping across subgraphs.
- **⌨️ Modal-aware shortcuts & hover-peek isolation** — visible ComfyUI modals no longer have `Escape` swallowed or background `Alt+U / V / L / S` triggered underneath them (while ignoring hidden `display: none` `.comfy-modal` placeholders); pressing `Enter` on **Cancel** in mini-dialogs now cancels safely; Link Focus hover-peek no longer resurrects stale `graph_mouse` / `node_over` highlights behind modals.

### 🇨🇳 中文

- **🧲 修复遮罩编辑器等第二层弹窗涂抹导致底层选中节点乱飞（`js/snap.js`）** — 开启拖拽吸附（`Alt+S`）后，在原生 `MaskEditor` 遮罩弹窗、设置/管理器弹窗、3D/画板等非主画布 `<canvas>`、节点输入控件、画布原生数值条及插件侧边浮窗/取色器内涂抹或拖动滑条时，底层处于选中态的节点不再跟随鼠标位移乱跑。新增图表面正白名单（支持 `composedPath()`）并移除无真实位移时的 `selected_nodes[0]` 盲猜兜底。
- **⏱️ 松手清理、可取消异步帧与多指/修饰键稳健性** — 捕获阶段 `pointerup` 配合宏任务收尾，彻底解决上游画布停止冒泡导致旧吸附会话与网格守卫残留的问题；单槽可取消 `requestAnimationFrame` 杜绝脱离吸附区、切换多选、按 `Shift` 旁路或按 `Ctrl` 仅拖组框时的残留帧回拉；子图切换不再重复包装 `snapToGrid`，多指针操作互不串扰。
- **⌨️ 弹窗态快捷键与悬停透视隔离** — 外部可见弹窗打开时自动放行 `Escape` 并暂停后台 `Alt+U / V / L / S`（自动忽略前端常驻隐藏的 `.comfy-modal`）；迷你确认框在「取消」按钮上按回车安全关闭；连线聚焦「点击 + 悬停透视」在进入弹窗或移出窗口后不再通过旧 `graph_mouse` / `node_over` 复活底层高亮。

---

## v1.0.4 — 2026-12-11

### 🇬🇧 English

- **🌈 Colored link focus (`Alt+L`)** — off by default with zero overhead when disabled. Selecting nodes or groups highlights each logical wire in a distinct high-contrast color (bypassing ComfyUI's all-white highlight) while dimming unrelated links and nodes; supports groups, subgraphs, Reroute pass-through, direction/depth filters, and optional **Click + Hover** peek.
- **🧭 Side quick settings & native link styles** — click **▾** beside the header button or right-click the icon for a two-tab side popover (*Rules / Effects*) anchored outside the panel and synced to panel opacity; switch ComfyUI's built-in link render modes (*Spline / Straight / Linear / Hidden*), static arrows or flow animation, wire boost, hollow slot halos, peer-node frames, 4 color presets with per-swatch editing, and the bottom-right corner pill (*Always / When ON / Hide*).
- **🎨 Unified frosted color picker** — shared SV + rainbow hue picker with HEX / RGB input switching and eyedropper support for both the main panel's custom colors and link-focus swatches, replacing the native browser color popup.
- **🔤 Group title font presets restored** — group title resizing expands upward without shifting nodes; customizable **20 / 40 / 60 / 80 / 100** presets (right-click or **F2** to edit) and white default group titles restored.

### 🇨🇳 中文

- **🌈 连线彩色聚焦（`Alt+L`）** — 默认关闭、关闭时零渲染开销。选中节点或分组后，每条逻辑连线分配独立高对比彩色（彻底解决 ComfyUI 选中全白分不清走向的问题），无关连线与节点自动压暗；支持分组、子图、Reroute 穿透、方向/跳数过滤及「点击 + 悬停透视」。
- **🧭 侧边快捷浮窗与系统连线样式切换** — 点击标题栏 `▾` 或右键图标在主面板外侧展开「规则 / 效果自定义」双标签浮窗（透明度与滑条质感同步主面板），支持一键切换 ComfyUI 原生连线样式（曲线 / 直角 / 直线 / 隐藏）、高对比多点箭头或流动动画、线宽加粗、镂空槽位光环、对端发光外框、4 套彩线预设与色块自定义，以及右下角快捷按钮三态显示（始终常驻 / 仅开启显示 / 隐藏）。
- **🎨 一体化共享毛玻璃取色器** — 主面板自定义调色与连线聚焦彩线色块共用同一套毛玻璃 SV + 彩虹色相取色器，支持 HEX / RGB 切换与屏幕吸管，告别浏览器原生取色弹窗。
- **🔤 分组字号预设恢复** — 组标题向上伸缩不移动组内节点，恢复 **20 / 40 / 60 / 80 / 100** 可自定义字号快捷按钮（右键或 **F2** 编辑）及默认白色标题。

---

## v1.0.3 — 2026-10-24

### 🇬🇧 English

- **🎛️ Group-wide mute / bypass** — select a group and hit **Mute group** / **Bypass group** (in the panel or the floating popup) to switch every contained node at once; click again to restore. Pinned nodes are skipped.
- **🎨 Color copy / paste from the right-click menu** — copy colors from any node or group and paste onto another; the clipboard is shared across nodes and groups (pasting a node's two colors onto a group picks the more saturated one), multi-selection paints in one go with a count badge, and **Reset color** returns to theme colors.
- **🧲 Aligned positions no longer snap back** — with the frontend's "Always snap to grid" enabled, releasing a drag used to pull aligned nodes back onto the grid. During a snap session the plugin now owns the drop-time grid snap; grid snapping for new nodes and workflow loads is untouched.
- **🧬 Subgraph support** — alignment, snapping, grouping, group font size and the color menus now operate on the subgraph you are viewing instead of silently doing nothing.
- **🛠 Group creation fix** — on newer frontends creating a group from a selection could collapse into an empty 20×48 shell; it now always wraps the selection correctly.
- **💬 Toasts no longer stack** — rapid actions (mute toggling, Alt+U with an empty undo stack) show a single up-to-date notice instead of piling up.
- **🧲 Snap toggle moved into the panel header** — beside the VRAM / language buttons instead of occupying ComfyUI's top toolbar; also visible on older frontends. Alt+S and Shift-bypass unchanged.
- **📐 Guide lines are 2px dashed** — much easier to see; width is screen-space and stays constant across zoom levels.
- **💾 Palette naming / delete dialog** — Electron shells don't implement window.prompt and silently reject window.confirm, so those buttons did nothing; they now use a small in-panel dialog (Enter to confirm, Esc to cancel, click outside to close) that never covers the panel or its avatar.

### 🇨🇳 中文

- **🎛️ 整组静音/旁路** — 选中组后点面板或浮窗弹窗里的「整组静音 / 整组旁路」，一次切换组内全部节点；再点一次恢复，钉住的节点自动跳过。
- **🎨 右键颜色复制/粘贴/重置** — 右键节点或组即可复制颜色、粘贴给别的节点/组；剪贴板在节点与组之间跨类型共享（节点的双色粘到组上自动取更饱和的一方），多选时整批上色并带数量标注，「重置颜色」恢复主题默认。
- **🧲 对齐结果不再被网格拽回** — 前端开启「总是吸附到网格」时，拖拽松手的一瞬间节点会被吸回网格、刚对齐的位置直接飞掉。现在吸附会话期间由插件接管松手时的网格吸附；新增节点、载入工作流等场景行为原样保留。
- **🧬 子图支持** — 进入子图后，对齐、吸附、分组、组字号与颜色菜单都落在当前所见的子图上正常工作（此前会静默失灵）。
- **🛠 创建分组修复** — 新版前端下从选区建组可能塌成 20×48 的空壳；现在任何情况下都能正确包裹选区。
- **💬 提示不再叠罗汉** — 快速连续操作（整组切换、Alt+U 空撤等）只显示一条最新的提示。
- **🧲 吸附开关移入面板标题栏** — 与清显存/语言按钮并列，不再占用 ComfyUI 顶部工具栏；旧版前端也能显示。Alt+S 与 Shift 临时绕过语义不变。
- **📐 对齐引导线改 2px 虚线** — 明显更醒目；线宽按屏幕像素绘制，缩放不影响粗细。
- **💾 调色板命名/删除改用对话框** — Electron 壳不实现 window.prompt、静默拒绝 window.confirm，此前两个按钮点了没反应；现为面板内小对话框（Enter 确认、Esc 取消、点外部关闭），且不遮挡面板与头像。

## v1.0.2 — 2026-10-01

### 🇬🇧 English

- **🧬 Full compatibility with the new ComfyUI frontend** — Position and size changes now go through the channel the new frontend accepts: flow layout no longer resets nodes back to origin, undo/redo are exact, all six size-match commands stick instead of springing back, and group font size behaves again.
- **🧲 Better snapping** — Dragging a group now carries link reroute points and sub-groups along and leaves pinned nodes in place; with duplicate-id or malformed nodes in a graph (hand-edited workflows, misbehaving plugins), snapping no longer teleports unrelated nodes or stops working; resizing a node no longer makes it jump.
- **📐 More reliable alignment & layout** — Flow layout uses longest-path layering, so cross-connected structures land in the right columns; size matching uses live sizes; one bad-coordinate node can no longer wipe the whole selection's positions; selecting 100k+ nodes no longer fails silently.
- **🎨 Color panel fixes** — Canceling the color picker (Esc / click outside) restores the original color; hover preview no longer gets stuck; Enter in the hex box now commits; "Create group" painting is undoable; a corrupted custom palette no longer crashes the panel and can be deleted; group titles auto-switch to white on dark colors.
- **⌨️ Shortcut change** — Alignment undo/redo moved to **Alt+U / Alt+Shift+U**: no longer hijacks Ctrl+Z (ComfyUI's own undo) and avoids GPU-overlay hotkeys.
- **🌐 Misc** — Language switch refreshes all tooltips immediately; "Match minimum" renamed to "Shrink each to its minimum size" to match what it does; panel position is now remembered.

### 🇨🇳 中文

- **🧬 全面适配新版 ComfyUI 前端** — 位置与尺寸改动改走新版前端认可的通道：流式排列不再把节点重置回原点、撤销/重做精确还原、六种尺寸统一的结果不再被打回、组字体大小恢复正常。
- **🧲 吸附更稳** — 拖动分组时连线拐弯点、嵌套子组正确跟随，钉住的节点不再被拖走；图中存在重复 id 或畸形节点时（手改工作流、第三方插件造成），吸附不再搬走无辜节点、不再整体失效；缩放节点不再被误判成拖动而瞬移。
- **📐 对齐与排列更可靠** — 流式排列改用最长路径分层，跨接结构不再排错列；尺寸匹配按实时尺寸计算；一个坏坐标节点不再写坏整批节点位置；十万级节点全选操作不再静默失效。
- **🎨 颜色面板修复** — 取色器取消（Esc / 点外部）恢复原色；悬停预览不再卡死；hex 输入框回车提交生效；「创建分组」的批量染色可撤销；损坏的自定义调色板不再导致崩溃且可删除；深色组的标题自动换白字，看得清。
- **⌨️ 快捷键更新** — 对齐撤销/重做改用 **Alt+U / Alt+Shift+U**：不再抢占 Ctrl+Z（ComfyUI 自身的撤销），也避开显卡 overlay 热键。
- **🌐 其他** — 切换语言后所有提示立即刷新；「匹配最小」更名为「各自收紧到最小尺寸」以符合实际行为；面板位置记忆生效。

---

## v1.0.1 — 2026-09-12

### 🇬🇧 English

- **🔧 Label fix** — The 💾 button in the color panel saves the current color to your saved list; its label is back to "Save color" (it briefly said "Save as palette", which was misleading — real palette creation is the separate "Save 25 colors as palette" action).
- **🌐 Copy consistency** — Chinese close-hint unified to "双击关闭", matching the English "Double-click to close" (double-click anywhere on the panel outside controls closes it).
- **🖱️ Snap tooltip** — The toolbar snap button's tooltip now refreshes on hover, so switching EN/中文 in the panel takes effect immediately without reloading the page.

### 🇨🇳 中文

- **🔧 文案修正** — 颜色面板中的 💾 按钮功能是把当前颜色存入「已保存」列表，文案改回「保存颜色」（此前短暂显示为「保存为调色板」，易与真正的「将最近保存的25个颜色保存为调色板」功能混淆）。
- **🌐 中英对齐** — 中文关闭提示统一为「双击关闭」，与英文 "Double-click to close" 一致（双击面板任意非控件区域即可关闭）。
- **🖱️ 吸附提示** — 工具栏吸附按钮的提示文字改为悬停时刷新，在面板中切换中/英文后立即生效，无需刷新页面。
- **🧹 清理** — 移除从未被读取的 `locales/` 目录，界面文案唯一来源为 `main.js` 内置字典。

---

## v1 — 2026-07-28

### 🇬🇧 English

#### ✨ What's New

**Major Features:**

- **🎯 Node Alignment Panel** — One-stop ComfyUI node organization tool with alignment, resizing, flow layout, and color management
- **📏 14 Alignment Modes** — Edge align (left/right/top/bottom), center align (horizontal/vertical), size normalize (width/height/overall max/min), flow layout (horizontal/vertical) with adjustable gap
- **🎨 14 Professional Palettes** — Each with 25 colors (5 families × 5 lightness levels), optimized for dark backgrounds
- **💾 Custom Palettes** — Save your color collections as named palettes (unlimited), stored locally
- **🎨 Dual-Track Color Mode** — Independently edit title (T) and body (B) colors with a link toggle (🔗)
- **🎯 SV + Hue Picker** — Inline saturation/value picker with hue strip for precise color selection
- **📋 Copy / Paste Color** — Copy a node's full color scheme and paste it to other nodes or groups
- **🧪 EyeDropper** — Screen-wide color picking via browser native EyeDropper API
- **🔤 Smart Text Color** — Node title and slot label text automatically switches between pure white and black based on brightness
- **↶↷ Dual Undo/Redo Stacks** — Independent stacks for alignment (50 steps) and color operations (50 steps)
- **⚡ Free VRAM/RAM Button** — One-click memory release with sweep animation + Toast feedback
- **🖱️ Floating Button** — Freely draggable, supports hover quick popup and right-click align popup
- **🎨 Quick Color Popup** — Hover floating button 200ms for recent colors panel with live preview
- **📦 Quick Group** — Create native LGraphGroup wrapping selected nodes with auto-color
- **🔤 Group Font-Size Slider** — Font-size slider (10–300px) in align popup with real-time preview
- **📏 Drag-to-Snap Alignment** — Drag nodes/groups to snap to nearby edges and centers with blue guide lines
- **⌨️ Keyboard Shortcuts** — `Alt+V` toggle panel, `Alt+S` toggle snap, `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Y` redo, `Escape` close
- **📢 Toast Notifications** — Top-right slide-in, 4 types (info/success/warning/error)
- **🔮 Opacity Control** — Panel opacity slider (20%-100%), real-time adjustment
- **🌐 Full i18n** — All messages support EN/CN switching
- **♿ Accessibility** — All buttons have `aria-label`, alignment buttons support keyboard focus

#### 🔧 Technical

- **Modular architecture** — Core logic (`main.js`), styles (`panel_style.js`), snap (`snap.js`), group (`group.js`) as independent modules
- **Async loading** — Snap and group modules load asynchronously, failure never blocks the main panel
- **Compatibility** — Works with both Legacy and Vue / Nodes 2.0 canvas
- **Group font fix** — Patches `LGraphGroup` to restore `font_size` behavior on ComfyUI v20.3+
- **Performance** — Reduced polling when panel closed, zero overhead when snap disabled

---

### 🇨🇳 中文

#### ✨ 新特性

**主要功能：**

- **🎯 节点对齐面板** — 一站式 ComfyUI 节点整理工具，提供对齐、尺寸统一、流式排列、颜色管理等全方位功能
- **📏 14 种对齐模式** — 边缘对齐（左/右/上/下）、居中对齐（水平/垂直）、尺寸统一（宽/高/整体最大最小）、流式排列（水平/垂直），间距可调
- **🎨 14 套专业调色板** — 每套 25 色（5 色系 × 5 明度等级），针对深色背景优化
- **💾 自定义调色板** — 将颜色集合保存为命名调色板（数量不限），本地存储
- **🎨 双轨配色模式** — 标题色（T）和正文色（B）可独立编辑，带联动开关（🔗）
- **🎯 SV + 色相拾色器** — 内联饱和度/明度拾色器 + 色相条，精确选色
- **📋 复制/粘贴颜色** — 复制节点的完整配色方案，粘贴到其他节点或组
- **🧪 屏幕取色滴管** — 使用浏览器原生 EyeDropper API 拾取屏幕上任意位置的颜色
- **🔤 智能文字颜色** — 节点标题和接口标签文字根据标题栏亮度自动切换为纯白或纯黑
- **↶↷ 双栈撤销/重做** — 对齐操作和颜色操作各有独立的撤销栈（各 50 步）
- **⚡ 清理显存/内存按钮** — 标题栏一键释放 VRAM/RAM，含脉冲动画 + Toast 反馈
- **🖱️ 浮动按钮** — 可自由拖拽到屏幕任意位置，支持悬停快捷弹窗和右键对齐弹窗
- **🎨 快捷颜色弹窗** — 悬停浮动按钮 200ms 弹出最近使用颜色面板，支持实时预览
- **📦 快速打组** — 对齐弹窗新增「创建分组」按钮，自动包裹选中节点并应用颜色
- **🔤 组标题字体滑动条** — 右键对齐弹窗底部新增字体大小滑动条（范围 10–300px），实时预览
- **📏 拖拽吸附对齐** — 拖拽节点或组时自动吸附到其他元素的边缘和中心，画布上实时绘制蓝色引导线
- **⌨️ 完整键盘快捷键** — `Alt+V` 开关面板、`Alt+S` 开关吸附、`Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Y` 重做、`Escape` 关闭
- **📢 Toast 通知系统** — 右上角滑入式提示，支持 4 种类型
- **🔮 透明度控制** — 面板透明度滑块（20%-100%），实时调节并持久化
- **🌐 完整 i18n** — 所有提示消息支持中英文切换
- **♿ 无障碍支持** — 所有按钮均设置 `aria-label`，对齐按钮支持键盘 focus 触发画布预览

#### 🔧 技术细节

- **模块化架构** — 核心逻辑（`main.js`）、样式定义（`panel_style.js`）、拖拽吸附（`snap.js`）、快速打组（`group.js`）独立模块
- **异步加载** — 吸附和打组模块异步加载，加载失败不影响主面板
- **兼容性** — 兼容 Legacy 和 Vue / Nodes 2.0 画布
- **组标题字体修复** — Patch `LGraphGroup` 恢复 ComfyUI v20.3+ 之前的 `font_size` 行为
- **性能优化** — 面板关闭时降低轮询频率，吸附关闭时零开销（仅一次布尔读取）

---

### 📦 Download & Install

```bash
cd ComfyUI/custom_nodes/
git clone https://github.com/3ALLBUY14/ComfyUI-Majordomo.git
```

Restart ComfyUI and enjoy!

---

## 📋 Detailed Changelog

For the complete commit-level history, see [CHANGES_LOG.md](./CHANGES_LOG.md).

## 📄 License

MIT License
