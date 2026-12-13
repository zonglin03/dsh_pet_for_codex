import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { installUi } from '../dsh-ui.mjs';

const root = process.env.CODEX_PET_DSH_ROOT || path.join(process.env.APPDATA || '', 'npm/node_modules/dsh-pet');
const backup = fileURLToPath(new URL('../backups/dsh-pet-0.4.14/', import.meta.url));
const desktop = 'runtime/electron-helper/';
const files = [desktop + 'sprite/menu.js', desktop + 'sprite/input.js', 'lib/standalone.js'];

test('0.4.14 Codex menu, settings, keyboard shortcut and restore', {
  skip: !fs.existsSync(path.join(root, 'package.json')) && 'Install dsh-pet 0.4.14 or set CODEX_PET_DSH_ROOT',
}, async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pet-menu-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const saved = path.join(tmp, 'originals');
  const read = file => fs.readFileSync(path.join(tmp, file), 'utf8');
  for (const file of ['package.json', desktop + 'shared-core.js', ...files]) {
    const src = path.join(fs.existsSync(path.join(backup, file)) ? backup : root, file);
    fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true });
    fs.copyFileSync(src, path.join(tmp, file));
  }
  const original = files.map(read);
  assert.equal(installUi(tmp, false, saved), true);
  assert.equal(installUi(tmp, false, saved), false);

  const clicks = [];
  let tree;
  class PetSprite {}
  const context = vm.createContext({ PetSprite, window: { __dshPetDebug: {} },
    isOpenShortcut: e => e.ctrlKey, OPEN_SHORTCUT_HINT: 'Ctrl', BASE: '/pet' });
  vm.runInContext(read(desktop + 'shared-core.js'), context);
  context.S = { ...context.PetShared, buildMenuTree: () => [], buildMemeBranch: () => null,
    mountContextMenu: options => { tree = options.tree; return {}; },
    postAction: async (url, body) => clicks.push([url, body.owner, body.label, body.pet]),
  };
  vm.runInContext(read(files[0]), context);
  vm.runInContext(read(files[1]), context);
  const labels = ['打开 Codex', '查看剩余用量', 'Codex 控制台'];
  const pet = Object.assign(new PetSprite(), {
    pet: { id: 'main' }, animations: {}, dragState: {},
    menuItems: [...labels, '桌宠设置'].map(label => ({ label, owner: 'Codex 用量' }))
      .concat({ label: labels[0], owner: 'other' }),
    stopThrow() {}, stopMove() {}, setInteractive() {}, syncInputBusy() {}, inputBusy() {},
    visibleClampRect() {}, syncInputRegions() {}, showChatFromMenu() { this.chat = true; },
  });
  await pet.openContextMenu(0, 0);
  assert.deepEqual(Array.from(tree.slice(0, 3), x => x.label), labels);
  assert.deepEqual(Array.from(tree.at(-1).children, x => x.owner), ['Codex 用量', 'other']);
  assert.ok(tree.some(x => x.action === 'todo'));
  for (const item of tree.slice(0, 3)) pet.onMenuAction(item);
  pet.onMenuAction(tree.find(x => x.label === '询问 Codex'));
  assert.equal(pet.chat, true);
  pet.onClick({ ctrlKey: true });
  assert.deepEqual(clicks, [...labels, labels[0]].map(label => ['/pet/menu/click', 'Codex 用量', label, 'main']));

  const host = read(files[2]);
  const html = host.slice(host.indexOf('const settingsPage ='), host.indexOf('</body></html>'));
  assert.match(html, /id="codex-console"/);
  assert.doesNotMatch(html, /deepseek|service-host|balance-btn|apiKey/i);
  const scripts = host.slice(host.indexOf('function aiScript()'), host.indexOf('const settingsPage ='));
  const code = vm.runInNewContext(scripts + '\n[aiScript(), bootScript(), globalsScript(), petCardScript()].join("\\n")');
  new vm.Script(code);
  assert.doesNotMatch(code, /wireAiPanel|populateAi|pet-balance|\/balance\/providers/);
  assert.match(code, /'POST', '\/menu\/click'/);
  fs.appendFileSync(path.join(tmp, files[2]), '// external edit');
  assert.throws(() => installUi(tmp, true, saved), /local edits/);
  assert.notEqual(read(files[0]), original[0]);
  fs.writeFileSync(path.join(tmp, files[2]), host);
  assert.equal(installUi(tmp, true, saved), true);
  assert.deepEqual(files.map(read), original);
});
