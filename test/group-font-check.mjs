// node test/group-font-check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class Group {
  constructor(fontSize = 20) {
    this.font_size = fontSize;
    this._bounding = new Float32Array([100, 400, 600, 500]);
    this._pos = this._bounding.subarray(0, 2);
    this._size = this._bounding.subarray(2);
    this.selected = true;
  }
  configure(data) { this._bounding.set(data.bounding); }
  serialize() { return { bounding: [...this._bounding] }; }
}
const graph = { _groups: [], _nodes: [] };
let redraws = 0;
const window = {
  LiteGraph: { LGraphGroup: Group, GROUP_TEXT_SIZE: 20 },
  app: { graph, canvas: { graph, setDirty() { redraws++; } } },
};
const sharedSource = readFileSync(new URL('../js/shared.js', import.meta.url), 'utf8').replace(/^export\s+/gm, '');
const source = readFileSync(new URL('../js/group.js', import.meta.url), 'utf8')
  .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, '')
  .replace(/^export .*;$/m, '');
vm.runInNewContext(sharedSource + '\n' + source, { window, console });
const { setGroupFontSize, fitGroupToNodes } = window.HkGroups;
const group = new Group();
const other = new Group(30);
other.selected = false;
const node = { pos: [120, 470], size: [200, 100], is_selected: true, group };
group.id = 1;
other.id = 2;
graph._groups = [group, other];
graph._nodes = [node];
const initial = [...group._bounding];
const headerBottom = group._pos[1] + group.titleHeight;
const bottom = group._pos[1] + group._size[1];
function checkAnchors(g, header, lower) {
  assert.ok(Math.abs(g._pos[1] + g.titleHeight - header) < 0.001);
  assert.ok(Math.abs(g._pos[1] + g._size[1] - lower) < 0.001);
  assert.equal(g._pos[0], 100);
  assert.equal(g._size[0], 600);
  assert.deepEqual(node.pos, [120, 470]);
}

// 连续放大/缩小（含极值）不侵入内容、不移动节点，也不累积布局漂移。
for (const size of [94, 300, 8, 20, 94, 20]) {
  setGroupFontSize(size);
  checkAnchors(group, headerBottom, bottom);
}
group._bounding.forEach((value, i) => assert.ok(Math.abs(value - initial[i]) < 0.001));
assert.equal(other.font_size, 30, '未选中组不受影响');
assert.equal(redraws, 6);

// 无组选中时按所选节点定位；无节点选中时，分别保留每个组自己的锚点。
group.selected = false;
setGroupFontSize(40);
checkAnchors(group, headerBottom, bottom);
assert.equal(other.font_size, 30);
node.is_selected = false;
const otherHeader = other._pos[1] + other.titleHeight;
setGroupFontSize(94);
checkAnchors(group, headerBottom, bottom);
checkAnchors(other, otherHeader, 900);

// 保存/加载保留补偿后的边界和字号；加载本身不再位移。
const saved = group.serialize();
const restored = new Group();
restored.configure(saved);
assert.equal(restored.font_size, 94);
assert.deepEqual([...restored._bounding], saved.bounding);
checkAnchors(restored, headerBottom, bottom);

// 非法输入不改变几何；子图优先于根图。
const before = [...group._bounding];
setGroupFontSize(NaN);
assert.deepEqual([...group._bounding], before);
window.app.canvas.graph = { _groups: [restored], _nodes: [] };
setGroupFontSize(20);
checkAnchors(restored, headerBottom, bottom);
assert.equal(group.font_size, 94);

// fitGroupToNodes：紧贴组内节点、保留字号/颜色且不移动节点；空组安全跳过。
{
  const fitGrp = new Group(30);
  fitGrp.id = 99;
  fitGrp.title = 'Prompt Block';
  fitGrp.color = '#3b82f6';
  fitGrp._bounding = new Float32Array([0, 0, 1200, 900]);
  fitGrp._pos = fitGrp._bounding.subarray(0, 2);
  fitGrp._size = fitGrp._bounding.subarray(2);
  fitGrp.selected = true;
  const n1 = { pos: [200, 260], size: [180, 100] };
  const n2 = { pos: [440, 320], size: [220, 140] };
  const emptyGrp = new Group(20);
  emptyGrp.id = 100;
  emptyGrp._bounding = new Float32Array([1500, 1500, 300, 200]);
  emptyGrp._pos = emptyGrp._bounding.subarray(0, 2);
  emptyGrp._size = emptyGrp._bounding.subarray(2);
  emptyGrp.selected = true;
  window.app.canvas.graph = { _groups: [fitGrp, emptyGrp], _nodes: [n1, n2] };

  const count = fitGroupToNodes();
  assert.equal(count, 1, '仅包含节点的分组应被重算贴合，空组应跳过');
  // Expected: minX=200, minY=260-30=230, maxX=660, maxY=460; pad=10, titleH=30*1.4=42
  assert.equal(fitGrp._pos[0], 190, '分组左边界应紧贴 minX - PAD');
  assert.equal(fitGrp._pos[1], 230 - 10 - 42, '分组顶边界应留出 PAD + titleHeight');
  assert.equal(fitGrp._size[0], (660 - 200) + 20, '分组宽度应紧贴节点宽 + 2*PAD');
  assert.equal(fitGrp._size[1], (460 - 230) + 20 + 42, '分组高度应紧贴节点高 + 2*PAD + titleHeight');
  assert.equal(fitGrp.font_size, 30, '重算贴合不得改动原字号');
  assert.equal(fitGrp.color, '#3b82f6', '重算贴合不得改动原颜色');
  assert.deepEqual(n1.pos, [200, 260], '节点位置不得移动');
  assert.deepEqual(n2.pos, [440, 320], '节点位置不得移动');
  assert.deepEqual([...emptyGrp._bounding], [1500, 1500, 300, 200], '空组边界必须保持不变');
}

console.log('Group font anchor & fitGroupToNodes checks passed');
