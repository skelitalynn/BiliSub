const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const crypto = require('node:crypto');
const source = fs.readFileSync(require.resolve('../content.js'), 'utf8');

function extract(player, exclusive = true) {
  let listener;
  const urls = [];
  const fetch = async (url, options) => {
    urls.push(url);
    let data;
    if (url.includes('/view?')) {
      data = { aid: 117649254189187, cid: 43775101636, title: '测试', owner: { name: 'UP' }, is_upower_exclusive: exclusive };
    } else if (url.endsWith('/nav')) {
      data = { wbi_img: { img_url: 'a'.repeat(32), sub_url: 'a'.repeat(32) } };
    } else if (url.includes('/player/')) {
      const params = new URL(url).searchParams;
      const signature = params.get('w_rid');
      params.delete('w_rid');
      assert.equal(signature, crypto.createHash('md5').update(params.toString() + 'a'.repeat(32)).digest('hex'));
      assert.equal(options.credentials, 'include');
      data = player;
    } else {
      assert.equal(options.credentials, 'omit');
      return { ok: true, json: async () => ({ body: [{ content: '第一行' }, { content: '第二行' }] }) };
    }
    return { json: async () => ({ code: 0, data }) };
  };
  vm.runInNewContext(source, {
    window: { addEventListener() {} }, history: {}, location: {}, setInterval() {},
    chrome: { runtime: { onMessage: { addListener(fn) { listener = fn; } } } },
    URL, URLSearchParams, fetch
  });
  return new Promise(resolve => listener({ action: 'extract', bvid: 'BV1ruyxzMEss' }, null,
    result => resolve({ ...result, urls })));
}

test('充电视频要求登录时不误报无字幕', async () => {
  const result = await extract({ need_login_subtitle: true, subtitle: { subtitles: [] } });
  assert.match(result.error, /登录有充电观看权限/);
  assert.equal(result.urls.length, 3);
});

test('已登录但没有返回字幕轨道', async () => {
  assert.match((await extract({ login_mid: 123 })).error, /完整版/);
  assert.match((await extract({ login_mid: 123 }, false)).error, /未返回字幕轨道/);
});

test('跳过空地址，保留可用中文字幕的完整链接', async () => {
  const result = await extract({ subtitle: { subtitles: [
    { lan: 'ai-zh', subtitle_url: '' },
    { lan: 'en', subtitle_url: '//aisubtitle.hdslb.com/en' },
    { lan: 'zh-CN', subtitle_url: '//aisubtitle.hdslb.com/zh?key=sample' }
  ] } });
  assert.equal(result.urls.at(-1), 'https://aisubtitle.hdslb.com/zh?key=sample');
  assert.equal(result.txt, '第一行\n第二行');
});
