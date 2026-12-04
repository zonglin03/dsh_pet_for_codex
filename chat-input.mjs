export function parseChatContent(content) {
  const parts = typeof content === 'string' ? [{type:'text',text:content}] : content;
  if (!Array.isArray(parts)) throw new Error('无效的桌宠对话内容。');
  const text = parts.filter(p=>p.type==='text').map(p=>p.text||'').join('\n').split('\n\n[配图] 回复结尾可选附一张表情包')[0];
  const images = parts.filter(p=>p.type==='image_url').map(p=>typeof p.image_url==='string'?p.image_url:p.image_url?.url);
  if (images.some(url=>typeof url!=='string'||!/^data:image\/(?:png|jpeg|webp|gif);base64,/.test(url))) throw new Error('图片需要使用本机上传的图片数据。');
  return {text,images};
}
