import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const version = '0.4.14';
// Verify the npm originals before touching the global installation.
const originals = {
  'runtime/electron-helper/sprite/menu.js': 'f83c999bef686c76c70af814efde9a0f52c35c384dd4b27ec0cf2404c973d1f2',
  'runtime/electron-helper/sprite/input.js': 'd3067252429933a002edc792979869d7d64d1a64e7b9374581998a4381bc5aec',
  'lib/standalone.js': 'e0b49f66984fd4fb09adaa9f8feb759b5b2321cd814241a7751388fabc9249fe',
};

function replace(source, pattern, replacement) {
  const result = source.replace(pattern, () => replacement);
  if (result === source) throw new Error('Missing dsh-pet UI anchor: ' + String(pattern).slice(0, 90));
  return result;
}

function patchMenu(source) {
  // Use upstream action IDs so a user's custom menu order still works.
  source = replace(source, /const OPEN_LABEL = .*?;/, `const codexActions = new Map([
  ['open-site', '打开 Codex'],
  ['show-balance', '查看剩余用量'],
  ['balance-list', 'Codex 控制台'],
]);`);
  source = replace(source, /    const providers = await S\.fetchBalanceProviders[\s\S]*?(?=      \/\/ 「查询天气」)/, `    const tools = [
      ...Array.from(codexActions, ([action, label]) => ({
        action, label, hint: action === 'open-site' ? OPEN_SHORTCUT_HINT : undefined,
      })),
`);
  source = replace(source, 'label: S.MENU_LABELS.chat', "label: '询问 Codex'");
  source = replace(source, 'S.buildMoreBranch(this.menuItems)', `S.buildMoreBranch(this.menuItems.filter(item =>
      item.owner !== 'Codex 用量' || !Array.from(codexActions.values()).includes(item.label)
    ))`);
  source = replace(source, "    if (leaf.action === 'third-party') {", `    if (codexActions.has(leaf.action)) {
      leaf = { action: 'third-party', owner: 'Codex 用量', label: codexActions.get(leaf.action) };
    }
    if (leaf.action === 'third-party') {`);
  source = replace(source, /    if \(leaf.action === 'open-site'\)[\s\S]*?(?=    if \(leaf.action === 'show-environment'\))/, '');
  return replace(source, /  \/\/ 「查看余额」菜单：[\s\S]*?(?=  \/\/ 「查询天气」菜单：)/, '');
}

function patchSettings(source) {
  // Keep the authenticated settings endpoint for the installer. The visible panel
  // exposes no provider keys, model switcher or arbitrary gateway address.
  source = replace(source, /<form id="settings"[\s\S]*?<\/form>/, `<div class="card">
<div class="cardHead"><h2 class="cardTitle">Codex</h2></div>
<p class="cardHint">对话使用本机已登录的 Codex。请在 Codex 控制台查看完整回复、处理审批或切换会话。</p>
<div class="testRow"><button type="button" class="btn primary" id="codex-console">Codex 控制台</button>
<button type="button" class="btn" id="codex-usage">查看剩余用量</button></div>
<p class="status" id="status" role="status" aria-live="polite">正在读取本机设置…</p></div>`);
  source = replace(source, /let protocolSelect = null;[\s\S]*?(?=function selectTab\(name\))/, '');
  source = replace(source, /  mountServiceSelect\(\);\s*mountProtocolSelect\(\);\s*wireAiPanel\(\);/, `  for (const id of ['codex-console', 'codex-usage']) {
    const button = byId(id);
    button.addEventListener('click', async () => {
      button.disabled = true;
      const status = byId('status');
      try {
        const result = await callApi('POST', '/menu/click', {
          owner: 'Codex 用量', label: button.textContent, pet: 'main',
        });
        if (!result?.delivered) throw new Error('Codex 桥接未连接，请运行 start.cmd。');
        setStatus(status, id === 'codex-usage' ? '请在桌宠气泡查看用量。' : '已请求打开 Codex 控制台。', 'ok');
      } catch (error) { setStatus(status, error.message, 'error'); }
      finally { button.disabled = false; }
    });
  }`);
  source = replace(source, /    populateAi\(await aiRequest\('GET'\)\);[\s\S]*?setStatus\(status, '设置只在本机保存。'\);/, `    const data = await aiRequest('GET');
    const profile = data.profiles?.custom;
    const ready = data.service === 'custom' && profile?.model === 'codex-local'
      && profile.baseUrl.startsWith('http://127.0.0.1:') && data.savedKeys?.includes('CUSTOM_API_KEY');
    setStatus(status, ready ? '已配置本机 Codex 网关' : '请运行 install.cmd 接入 Codex。', ready ? 'ok' : 'error');`);
  source = replace(source, /modelPickerScript\(\),\s*aiScript\(\),/, 'aiScript(),');
  source = replace(source, /const AI_TEST_URL =[\s\S]*?(?=async function aiRequest)/, '');
  source = replace(source, /\/\*\* 按 id 取服务商条目[\s\S]*?(?=`;)/, '');
  source = replace(source, '模型与接入方式在「AI 服务商」页配置；这里管对话保留多少上下文。', '设置桌宠向 Codex 发送的对话上下文。');
  source = replace(source, 'voiceCard, balanceCard, fontCard', 'voiceCard, fontCard');
  source = replace(source, /function balanceCard\(\)[\s\S]*?(?=function fontCard\(\))/, '');
  source = replace(source, /    toggleRow\('pet-balance'.*\n/, '');
  source = replace(source, /  try \{\s*const body = await callApi\('GET', '\/balance\/providers'\);[\s\S]*?\n  \}\n/, '');
  // A custom gateway has no provider wallet. Leave reminder/whisper timers intact.
  source = replace(source, /\ttick\(\);(?=\s*return \(\) => \{[^}]+\};\s*\}, "dsh-pet: balance poll")/, '\t// Codex usage is requested manually.');
  source = replace(source, 'body.providers.flatMap((group) =>', "body.providers.filter(group => group.name !== 'DeepSeek').flatMap((group) =>");
  return replace(source, 'state.speechProviders = body.providers;', "state.speechProviders = body.providers.filter(item => item.id !== 'deepseek');");
}

export function patchUi(file, source) {
  if (file.endsWith('/menu.js')) return patchMenu(source);
  if (file.endsWith('/input.js')) {
    return replace(source, /if \(S\.chooseOpenAction\(OPEN_TARGET\)[\s\S]*?window\.petBridge\.openDshSite\(ORIGIN\);/,
      "this.onMenuAction({ action: 'open-site' });");
  }
  if (file === 'lib/standalone.js') return patchSettings(source);
  throw new Error('Unknown UI file: ' + file);
}

export function installUi(pluginRoot, restore = false, backupDir = path.join(root, 'backups', 'dsh-pet-' + version)) {
  const pkg = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'package.json'), 'utf8'));
  if (pkg.name !== 'dsh-pet' || pkg.version !== version) throw new Error('Expected dsh-pet ' + version);
  const plans = [];
  for (const [file, hash] of Object.entries(originals)) {
    const target = path.join(pluginRoot, file);
    const backup = path.join(backupDir, file);
    const before = fs.readFileSync(target, 'utf8');
    const saved = fs.existsSync(backup);
    const original = saved ? fs.readFileSync(backup, 'utf8') : before;
    if (createHash('sha256').update(original).digest('hex') !== hash) throw new Error('Unexpected original: ' + file);
    const patched = patchUi(file, original);
    if (before !== original && before !== patched) throw new Error('Refusing to replace local edits: ' + file);
    const after = restore ? original : patched;
    if (before === after) continue;
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: after, windowsHide: true });
    plans.push({ target, backup, before, after, saved });
  }
  for (const plan of plans) {
    if (plan.saved) continue;
    fs.mkdirSync(path.dirname(plan.backup), { recursive: true });
    fs.copyFileSync(plan.target, plan.backup, fs.constants.COPYFILE_EXCL);
  }
  const changed = [];
  try {
    for (const plan of plans) {
      changed.push(plan);
      fs.writeFileSync(plan.target, plan.after);
    }
  } catch (error) {
    for (const plan of changed) fs.writeFileSync(plan.target, plan.before);
    throw error;
  }
  return plans.length > 0;
}

export function restoreUi(pluginRoot) {
  const { version } = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'package.json'), 'utf8'));
  if (version === '0.4.14') return installUi(pluginRoot, true);
  const files = version === '0.4.11' ? ['runtime/electron-helper/sprite/menu.js', 'runtime/electron-helper/sprite/input.js']
    : version === '0.3.8' ? ['runtime/electron-helper/sprite.js'] : [];
  for (const file of files) {
    let backup = path.join(root, 'backups', `dsh-pet-${version}`, file);
    if (version === '0.3.8' && !fs.existsSync(backup)) backup = path.join(root, 'backups', 'sprite.js.original');
    if (fs.existsSync(backup)) fs.copyFileSync(backup, path.join(pluginRoot, file));
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, pluginRoot] = process.argv.slice(2);
  if (!pluginRoot || !['--restore', '--install'].includes(mode)) throw new Error('Usage: node dsh-ui.mjs --install|--restore <dsh-pet root>');
  if (mode === '--restore') restoreUi(pluginRoot);
  else if (installUi(pluginRoot)) console.log('Codex menus installed. Restart dsh-pet to refresh the settings page.');
}
