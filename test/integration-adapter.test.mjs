import test from 'node:test';
import assert from 'node:assert/strict';
import { patchRenderer, uiPaths } from '../dsh-ui.mjs';
import { parseChatContent } from '../chat-input.mjs';

// Menu excerpts reflect the upstream 0.4.11 contract (MIT, PC2005-cloud/dsh-pet).
const menu = `label: OPEN_LABEL[OPEN_TARGET],
{ label: S.MENU_LABELS['show-balance'], action: 'show-balance' },
{ label: S.MENU_LABELS.chat, action: 'chat' },
if (leaf.action === 'open-site') {
      if (window.petBridge) window.petBridge.openDshSite(ORIGIN);
      return;
    }
S.postAction(BALANCE_URL + '?pet=' + encodeURIComponent(this.pet.id) + '&surface=desktop');
S.buildMoreBranch(this.menuItems);`;
test('modular menus keep upstream items and route Codex actions once after reinstall',()=>{
  const source = menu + "\n{label:'查询天气',action:'show-environment'};";
  const result = patchRenderer('menu.js',source,'0.4.11');
  assert.match(result,/label: '打开 Codex'/);
  assert.match(result,/label: '查看剩余用量'/);
  assert.match(result,/label: '询问 Codex'/);
  assert.match(result,/查询天气/);
  assert.doesNotMatch(result,/openDshSite|S\.postAction\(BALANCE_URL/);
  assert.equal(patchRenderer('menu.js',result,'0.4.11'),result);
  assert.throws(()=>patchRenderer('menu.js','changed upstream format','0.4.11'),/Unknown/);
  assert.throws(()=>uiPaths('0.5.0'),/Unsupported/);
});
test('upstream image messages retain text and attached image for Codex',()=>{
  const image='data:image/png;base64,aGVsbG8=';
  assert.deepEqual(parseChatContent([{type:'text',text:'看看图片'},{type:'image_url',image_url:{url:image}}]),{text:'看看图片',images:[image]});
  assert.deepEqual(parseChatContent('任务\n\n[配图] 回复结尾可选附一张表情包说明'),{text:'任务',images:[]});
  assert.throws(()=>parseChatContent([{type:'image_url',image_url:{url:'file:///private'}}]),/图片/);
});
