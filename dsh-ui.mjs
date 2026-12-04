import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const click = label => `S.postAction(BASE + '/menu/click', { owner: 'Codex 用量', label: '${label}', pet: this.pet.id })`;
const open = `${click('打开 Codex')}.catch(() => {});`;
function replace(source, before, after) {
  if (source.includes(after)) return source;
  if (!source.includes(before)) throw new Error(`Unknown dsh-pet UI anchor: ${before.slice(0, 70)}`);
  return source.replace(before, after);
}
export function patchRenderer(file, source, version) {
  if (version === '0.4.11') {
    if (file.endsWith('menu.js')) {
      source = replace(source, 'label: OPEN_LABEL[OPEN_TARGET],', "label: '打开 Codex',");
      source = replace(source, "label: S.MENU_LABELS['show-balance']", "label: '查看剩余用量'");
      source = replace(source, 'label: S.MENU_LABELS.chat', "label: '询问 Codex'");
      const opening = /if \(leaf\.action === 'open-site'\) \{[\s\S]*?\n      return;\n    \}/;
      if (!opening.test(source)) throw new Error('Unknown dsh-pet open-site handler');
      source = source.replace(opening, `if (leaf.action === 'open-site') {\n      ${open}\n      return;\n    }`);
      source = replace(source, "S.postAction(BALANCE_URL + '?pet=' + encodeURIComponent(this.pet.id) + '&surface=desktop')", click('查看剩余用量'));
      source = replace(source, 'S.buildMoreBranch(this.menuItems)', "S.buildMoreBranch(this.menuItems.filter(item => !['打开 Codex', '查看剩余用量'].includes(item.label)))");
    } else {
      const before = /if \(S\.chooseOpenAction\(OPEN_TARGET\) === 'reveal'\) \{\s*if \(window\.petBridge\) window\.petBridge\.focusDshHost\(config\.revealScheme\);\s*\} else if \(window\.petBridge\) window\.petBridge\.openDshSite\(ORIGIN\);/;
      if (before.test(source)) source = source.replace(before, "this.onMenuAction({ action: 'open-site' });");
      else if (!source.includes("this.onMenuAction({ action: 'open-site' });")) throw new Error('Unknown dsh-pet shortcut handler');
    }
  } else if (version === '0.3.8') {
    source = replace(source, "tools.push({ label: '查看余额', action: 'show-balance' });", "tools.push({ label: '查看剩余用量', action: 'show-balance' });");
    source = replace(source, 'S.postAction(BALANCE_URL)', click('查看剩余用量'));
    source = source.replace("label: 'Codex 控制台',", "label: '打开 Codex',");
    source = replace(source, "label: OPEN_TARGET === 'desktop' ? '打开软件' : '打开网站',", "label: '打开 Codex',");
    source = replace(source, "{ label: '对话', action: 'chat' }", "{ label: '询问 Codex', action: 'chat' }");
    source = source.replaceAll("if (window.petBridge) window.petBridge.openDshSite(ORIGIN);", open);
    source = source.replaceAll(`${click('Codex 控制台')}.catch(() => {});`, open);
    source = source.replace("S.buildMoreBranch(this.menuItems.filter(item => item.label !== '打开 Codex' && item.label !== '查看剩余用量'))", 'S.buildMoreBranch(this.menuItems)');
    source = replace(source, 'S.buildMoreBranch(this.menuItems)', "S.buildMoreBranch(this.menuItems.filter(item => !['打开 Codex', '查看剩余用量'].includes(item.label)))");
  } else throw new Error(`Unsupported dsh-pet version: ${version}`);
  return source;
}
export function uiPaths(version) {
  if (version === '0.4.11') return ['runtime/electron-helper/sprite/menu.js', 'runtime/electron-helper/sprite/input.js'];
  if (version === '0.3.8') return ['runtime/electron-helper/sprite.js'];
  throw new Error(`Unsupported dsh-pet version: ${version}`);
}
export function installUi(pluginRoot) {
  const { version } = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'package.json'), 'utf8'));
  const plans = uiPaths(version).map(file => {
    const target = path.join(pluginRoot, file);
    const before = fs.readFileSync(target, 'utf8');
    return { file, target, before, after: patchRenderer(file, before, version) };
  });
  for (const plan of plans) {
    if (plan.before === plan.after) continue;
    const backup = path.join(root, 'backups', `dsh-pet-${version}`, plan.file);
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    if (!fs.existsSync(backup)) {
      const legacy = path.join(root, 'backups', 'sprite.js.original');
      fs.writeFileSync(backup, version === '0.3.8' && fs.existsSync(legacy) ? fs.readFileSync(legacy) : plan.before);
    }
    fs.writeFileSync(plan.target, plan.after);
  }
  return plans.some(plan => plan.before !== plan.after);
}
export function restoreUi(pluginRoot) {
  const { version } = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'package.json'), 'utf8'));
  for (const file of uiPaths(version)) {
    let backup = path.join(root, 'backups', `dsh-pet-${version}`, file);
    if (version === '0.3.8' && !fs.existsSync(backup)) backup = path.join(root, 'backups', 'sprite.js.original');
    if (fs.existsSync(backup)) fs.copyFileSync(backup, path.join(pluginRoot, file));
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== '--restore' || !process.argv[3]) throw new Error('Usage: node dsh-ui.mjs --restore <dsh-pet root>');
  restoreUi(process.argv[3]);
}
