const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { run, makeFetch } = require('../windows/run.cjs');

test('Windows runner waits for login and downloads subtitles anonymously', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilisub-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const page = { goto: url => assert.equal(new URL(url).hostname, 'passport.bilibili.com'), isClosed: () => false };
  const reply = json => ({ ok: () => true, status: () => 200, json: async () => json });
  let checks = 0;
  const context = { request: { async get(url) {
    assert.equal(new URL(url).hostname, 'api.bilibili.com');
    if (url.endsWith('/nav')) {
      if (!checks++) return reply({ code: -101 });
      return reply({ code: 0, data: { isLogin: true, wbi_img: { img_url: 'a'.repeat(32), sub_url: 'b'.repeat(32) } } });
    }
    if (url.includes('/view?')) return reply({ code: 0, data: { aid: 1, cid: 2, title: '测试' } });
    return reply({ code: 0, data: { subtitle: { subtitles: [
      { lan: 'ai-zh', subtitle_url: '//aisubtitle.hdslb.com/test' }
    ] } } });
  } } };
  const anonymous = { get(url) {
    assert.equal(url, 'https://aisubtitle.hdslb.com/test');
    return reply({ body: [{ content: '第一行' }, { content: '第二行' }] });
  } };
  const file = await run(page, makeFetch(context, anonymous), dir, async () => {});
  assert.equal(fs.readFileSync(file, 'utf8'), '\uFEFF第一行\r\n第二行');
  assert.equal(checks, 3);
});
