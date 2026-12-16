const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const crypto = require('node:crypto');
const source = fs.readFileSync(require.resolve('../content.js'), 'utf8');

function extract(player, exclusive = true, viewResponse) {
  let listener;
  const urls = [];
  const fetch = async (url, options) => {
    urls.push(url);
    let data;
    if (url.includes('/view?')) {
      if (viewResponse) return viewResponse;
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
    return { ok: true, json: async () => ({ code: 0, data }) };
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

test('视频接口被拒绝或返回网页时提示具体阶段', async () => {
  const denied = await extract({}, true, { ok: false, status: 412 });
  assert.match(denied.error, /视频信息.*HTTP 412/);
  assert.equal(denied.urls.length, 1);
  const html = await extract({}, true, { ok: true, json: async () => JSON.parse('<html>') });
  assert.match(html.error, /视频信息未返回有效数据/);
});

test('充电视频优先下载播放器返回的 AI 中文字幕，不向字幕服务器发送登录信息', async () => {
  const result = await extract({
    login_mid: 123, is_upower_exclusive: true, is_upower_play: true,
    subtitle: { subtitles: [
      { lan: 'zh-CN', subtitle_url: '//subtitle.bilibili.com/zh' },
      { lan: 'ai-zh', subtitle_url: '//aisubtitle.hdslb.com/ai?key=sample' }
    ] }
  });
  assert.equal(result.urls.at(-1), 'https://aisubtitle.hdslb.com/ai?key=sample');
  assert.equal(result.track, 'AI 中文字幕');
  assert.equal(result.txt, '第一行\n第二行');
  assert.equal(result.count, 2);
  assert.equal(result.urls.length, 4);
});

test('已登录时区分充电权限未确认和字幕缺失', async () => {
  const player = { login_mid: 123, need_login_subtitle: true, is_upower_exclusive: true, is_upower_play: false };
  assert.match((await extract(player, false)).error, /未确认充电观看权限/);
  player.is_upower_play = true;
  assert.match((await extract(player)).error, /未返回字幕轨道/);
  player.subtitle = { subtitles: [{ lan: 'ai-zh', subtitle_url: '' }] };
  assert.match((await extract(player)).error, /缺少下载地址/);
});

test('只有普通话识别标记时不推断已存在字幕', async () => {
  const result = await extract({ login_mid: 0, need_login_subtitle: true, asr_language: 'cmn', is_upower_play: false });
  assert.match(result.error, /登录有充电观看权限/);
  assert.equal(result.urls.length, 3);
});
