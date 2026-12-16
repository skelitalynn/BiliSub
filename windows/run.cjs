const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { setTimeout: sleep } = require('node:timers/promises');

const bvid = 'BV1ruyxzMEss';
const video = 'https://www.bilibili.com/video/' + bvid + '/';
const api = 'https://api.bilibili.com';

// Run the project's single-video handler without installing the extension.
function extract(fetch) {
  let handler;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8'), {
    window: { addEventListener() {} }, history: {}, location: {}, setInterval() {},
    chrome: { runtime: { onMessage: { addListener(fn) { handler = fn; } },
      sendMessage: async () => ({ error: '请检查字幕服务器连接' }) } },
    URL, URLSearchParams, fetch
  });
  return new Promise(resolve => handler({ action: 'extract', bvid }, null, resolve));
}

function makeFetch(context, anonymous) {
  return async (url, options = {}) => {
    const authenticated = new URL(url).origin === api && options.credentials === 'include';
    const client = authenticated ? context.request : anonymous;
    let response;
    try {
      response = await client.get(url, {
        headers: { Referer: video }, maxRedirects: 0, timeout: 20000
      });
    } catch {
      throw new Error('无法连接 B 站，请检查网络后重试。');
    }
    return { ok: response.ok(), status: response.status(), json: () => response.json() };
  };
}

async function run(page, fetch, directory, pause = sleep) {
  console.log('请在新窗口用有充电观看权限的账号登录 B 站，程序会自动检测登录。');
  await page.goto('https://passport.bilibili.com/login?gourl=' + encodeURIComponent(video),
    { waitUntil: 'commit' });
  const deadline = Date.now() + 10 * 60 * 1000;
  while (true) {
    await pause(5000);
    if (page.isClosed()) throw new Error('登录窗口已关闭。');
    if (Date.now() > deadline) throw new Error('等待登录超时，请重新运行。');
    const response = await fetch(api + '/x/web-interface/nav', { credentials: 'include' });
    if (!response.ok) throw new Error('登录检查失败，HTTP ' + response.status);
    const nav = await response.json();
    if (nav.data?.isLogin) break;
    if (nav.code !== -101) throw new Error('登录检查失败，B 站返回 ' + nav.code);
  }
  console.log('已登录，正在读取 ' + bvid + ' 的字幕…');
  const result = await extract(fetch);
  if (result.error) throw new Error(result.error);
  const file = path.join(directory, bvid + '-' + Date.now() + '.txt');
  fs.writeFileSync(file, '\uFEFF' + result.txt.replace(/\n/g, '\r\n'), { flag: 'wx' });
  console.log(result.title, result.track, result.count + ' 条\n已保存到 ' + file);
  return file;
}

async function main() {
  const { chromium, request } = require('playwright-core');
  let browser;
  for (const channel of ['msedge', 'chrome']) {
    try {
      browser = await chromium.launch({ channel, headless: false, chromiumSandbox: true });
      break;
    } catch { /* Try the other installed browser. */ }
  }
  if (!browser) throw new Error('无法启动浏览器，请确认已安装 Edge 或 Chrome。');
  try {
    const context = await browser.newContext();
    const anonymous = await request.newContext();
    try {
      await run(await context.newPage(), makeFetch(context, anonymous), path.resolve(__dirname, '..'));
    } finally {
      await anonymous.dispose();
    }
  } finally {
    await browser.close();
  }
}

if (require.main === module) main().catch(error => {
  console.error('未保存字幕。' + error.message.split('\n')[0]);
  process.exitCode = 1;
});
module.exports = { run, makeFetch };
