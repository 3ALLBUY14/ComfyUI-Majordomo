<div align="center">

<img src="https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/icons/panel.svg" alt="ComfyUI-Majordomo Logo" width="80" height="80">

# ComfyUI-Majordomo

节点对齐面板 · 把零散的节点，整理成清晰的工作流。

</div>

![让工作流一目了然：对齐、排列、配色与分组功能示意，支持 16 种整理工具、12 套高反差双色调色板和中英双语](https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/readme-cover.svg)

<p align="center">
  <a href="https://github.com/3ALLBUY14/ComfyUI-Majordomo/blob/main/README.md"><strong>EN English</strong></a> ·
  <a href="#安装"><strong>安装</strong></a> ·
  <a href="#开始使用">上手</a> ·
  <a href="#功能演示">演示</a> ·
  <a href="#快捷键">快捷键</a> ·
  <a href="#常见问题">问答</a>
</p>

### 70 秒，看节点从凌乱到有序

https://github.com/user-attachments/assets/a43d4258-d1d8-4aea-849d-d5f282dc1b70

<details>
<summary>查看整理前后对比</summary>

![同一组节点整理前后的布局示意](https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/readme-overview.svg)

功能示意图，实际界面与操作见下方演示。

</details>

<br>

## 安装

在 ComfyUI 的 `custom_nodes` 文件夹中打开终端，执行：

```bash
git clone https://github.com/3ALLBUY14/ComfyUI-Majordomo.git
```

> **重启 ComfyUI，再刷新网页。** 画布右下角出现圆形浮动按钮，即可使用。

<details>
<summary>没有 Git？手动下载安装</summary>

在[仓库页面](https://github.com/3ALLBUY14/ComfyUI-Majordomo)选择 **Code → Download ZIP**，解压后把插件文件夹放进 `ComfyUI/custom_nodes/`。

确认 `__init__.py` 就在插件文件夹里，没有多套一层目录，然后重启 ComfyUI 并刷新网页。

</details>

<br>

## 开始使用

1. **选中节点**：对齐和排列通常需要至少 2 个节点；配色可用于单个节点或分组。
2. **打开面板**：左键点击圆形浮动按钮，或按 **Alt + V**。
3. **预览并应用**：鼠标移到对齐按钮上，查看蓝色虚线预览，点击后应用。

无需往工作流里添加新节点。浮动按钮可拖到顺手的位置。

<p align="center">
  <img src="https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/panel-cn.png" alt="浮动按钮入口与快捷颜色弹窗：左键打开面板，右键打开对齐工具" width="460"><br>
  <sub>左键：完整面板　·　右键：对齐工具　·　悬停：快捷配色</sub>
</p>

<br>

## 功能演示

### 对齐与排列

一键对齐节点的边缘或中心；按连接关系横向或纵向流式排列（间距可调），也支持固定首尾的**水平 / 垂直等距分布**（至少 3 个节点）。

<p align="center">
  <img src="https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/alignment-cn.gif" alt="节点对齐操作演示" width="840">
</p>

> **拖拽也能自动对齐：** 打开面板标题栏的吸附开关，或按 **Alt + S**。拖动时按住 **Shift**，可临时关闭插件吸附。

### 统一大小

把选中节点调成相同的宽度或高度，也可以用“各自收紧到最小尺寸”去掉多余空白。收紧尺寸也支持单个节点。

<details>
<summary><strong>查看演示</strong> · 尺寸调整</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/size-alignment-cn.gif" alt="统一节点宽度和高度的操作演示" width="840">
</p>

</details>

### 节点配色

选中节点或分组，再点击色块。内置 **12 套高反差双色预设调色板**（覆盖工作流职能、暗夜霓虹、撞色大师、糖果马卡龙等），也能自定义或解绑分别设置标题与正文颜色。

- **先试色**：快捷颜色弹窗中，悬停色块预览，移开还原，点击才应用。
- **统一取色**：点击预览块打开毛玻璃取色器，支持 HEX / RGB 切换、屏幕吸管与节点双色吸取。
- **复用配色**：右键节点或分组，即可复制、粘贴或重置颜色。
- **保存与备份**：常用色可存为自定义调色板；调色板下拉菜单底部支持 **JSON 导出 / 导入配置**，换机不丢。

<details>
<summary><strong>查看演示</strong> · 节点配色</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/color-cn.gif" alt="为节点与分组应用配色的操作演示" width="840">
</p>

</details>

### 连线彩色聚焦

点标题栏连线按钮或按 **Alt + L** 开启（默认关闭）。选中节点或分组后，关联连线各自高亮为彩色，无关连线与节点自动压暗，一眼看清走向。

- **灵活查线**：支持分组、子图与 Reroute 穿透，可按输入/输出方向与跳数过滤，也支持悬停透视。
- **快捷设置**：点按钮旁的 **▾** 或右键图标展开侧边浮窗，切换方向箭头、流动动画与系统连线样式（曲线 / 直角 / 直线 / 隐藏）。
- **效果自定义**：支持调节线宽、槽位光环、对端发光外框、压暗透明度，以及 4 套彩线预设与色块自定义。

<details>
<summary><strong>查看演示</strong> · 连线彩色聚焦与一体化取色器</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/link-focus-cn.gif" alt="选中节点连线彩色聚焦、流动箭头、直角样式切换与侧边设置操作演示" width="840">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/3ALLBUY14/ComfyUI-Majordomo/main/doc/link-focus-panel-cn.png" alt="主面板、连线聚焦效果自定义浮窗与一体化毛玻璃取色器并列展示" width="840">
</p>

</details>

### 分组与其他工具

| 工具 | 怎么用 |
| --- | --- |
| **快速分组与贴合** | 选中节点后点击“创建分组”自动包好选区；组内节点拖乱后，右键分组或在对齐弹窗点“贴合节点”即可重新紧贴边框，组标题字号也能调整。 |
| **整组暂停 / 跳过** | 点击组标题选中分组，再点“整组静音”或“整组旁路”；再点恢复，钉住的节点会被跳过。 |
| **顺手小工具** | 自动跟随 ComfyUI / 浏览器语言并可手动切换，标题栏支持清理显存和内存；面板可拖动、调节透明度，子图内也能继续整理。 |

组标题提供 **20 / 40 / 60 / 80 / 100** 字号快捷按钮，右键或按 **F2** 可自定义，修改预设不会立即应用。调整字号时标题向上伸缩，组内节点位置保持不变；组标题默认使用白字。

<br>

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| <kbd>Alt</kbd> + <kbd>V</kbd> | 打开 / 关闭主面板 |
| <kbd>Alt</kbd> + <kbd>S</kbd> | 开启 / 关闭拖拽吸附 |
| 拖动时按住 <kbd>Shift</kbd> | 临时关闭插件吸附 |
| <kbd>Alt</kbd> + <kbd>L</kbd> | 开启 / 关闭连线彩色聚焦 |
| <kbd>Alt</kbd> + <kbd>U</kbd> | 撤销对齐、尺寸或排列操作 |
| <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>U</kbd> | 重做对齐、尺寸或排列操作 |
| <kbd>Esc</kbd> | 逐层关闭取色器、连线设置浮窗、主面板或快捷对齐弹窗 |

对齐撤销 / 重做快捷键需在主面板打开时使用。**颜色请用配色区的撤销 / 重做按钮**；Ctrl / Cmd + Z 仍用于 ComfyUI 自身的撤销。以上快捷键均可在 ComfyUI 设置（**ComfyUI-Majordomo → Shortcuts**）中自定义修改或留空禁用。

<br>

## 常见问题

<details>
<summary>安装后找不到入口？</summary>

先重启 ComfyUI，再刷新页面，并尝试 **Alt + V**。若仍未出现，检查插件是否位于 `ComfyUI/custom_nodes/ComfyUI-Majordomo/`，以及启动日志中是否有插件加载错误。

更新后仍显示旧界面，可尝试强制刷新：Windows / Linux 按 **Ctrl + F5**，macOS 按 **Cmd + Shift + R**。

</details>

<details>
<summary>为什么有些按钮点不了？</summary>

大多数对齐、尺寸统一和流式排列功能需要至少 2 个节点；“等距分布”需要至少 3 个节点；“各自收紧到最小尺寸”可以用于单个节点。整组静音 / 旁路或贴合节点需要先点击组标题选中分组。

</details>

<details>
<summary>如何恢复颜色？</summary>

想撤回上色，使用配色区的撤销按钮；想恢复主题默认色，右键节点或分组，选择重置颜色。

</details>

<details>
<summary>颜色和设置会保存吗？</summary>

常用颜色、自定义调色板、连线彩色聚焦偏好、面板位置和透明度保存在当前浏览器 / ComfyUI 设置中；可在调色板下拉菜单底部一键 **导出 / 导入 JSON 配置**，换浏览器或清缓存也能秒恢复。

节点和分组的配色会随工作流保存，修改后记得保存工作流。

</details>

---

<p align="center">
  <a href="https://github.com/3ALLBUY14/ComfyUI-Majordomo/blob/main/CHANGES_LOG.md">更新记录</a> ·
  <a href="https://github.com/3ALLBUY14/ComfyUI-Majordomo/issues">反馈问题</a> ·
  <a href="https://github.com/3ALLBUY14/ComfyUI-Majordomo/blob/main/LICENSE">MIT License</a>
</p>
