const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const popup = fs.readFileSync(require.resolve('../popup.js'), 'utf8');

async function runPopup(failures) {
  const calls = [];
  const tag = {};
  const chrome = {
    tabs: {
      query: async () => [{ id: 1, url: 'https://www.bilibili.com/video/BV1ruyxzMEss/' }],
      sendMessage: async () => {
        calls.push('toggle');
        if (failures-- > 0) throw new Error('No receiver');
      }
    },
    scripting: { executeScript: async () => calls.push('inject') }
  };
  await vm.runInNewContext(popup, {
    chrome, document: { getElementById: () => tag }, window: { close: () => calls.push('close') }
  });
  return { calls, tag };
}

test('已打开的标签页没有脚本时重新注入并等待浮窗响应', async () => {
  const manifest = require('../manifest.json');
  assert.ok(manifest.permissions.includes('activeTab'));
  assert.deepEqual((await runPopup(0)).calls, ['toggle', 'close']);
  assert.deepEqual((await runPopup(1)).calls, ['toggle', 'inject', 'toggle', 'close']);
});

test('再次通信失败时保留弹窗，提示刷新', async () => {
  const { calls, tag } = await runPopup(2);
  assert.ok(!calls.includes('close'));
  assert.match(tag.textContent, /刷新/);
});
