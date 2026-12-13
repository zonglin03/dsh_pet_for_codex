import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatContent } from '../chat-input.mjs';

test('upstream image messages retain text and attached image for Codex',()=>{
  const image='data:image/png;base64,aGVsbG8=';
  assert.deepEqual(parseChatContent([{type:'text',text:'看看图片'},{type:'image_url',image_url:{url:image}}]),{text:'看看图片',images:[image]});
  assert.deepEqual(parseChatContent('任务\n\n[配图] 回复结尾可选附一张表情包说明'),{text:'任务',images:[]});
  assert.throws(()=>parseChatContent([{type:'image_url',image_url:{url:'file:///private'}}]),/图片/);
});
