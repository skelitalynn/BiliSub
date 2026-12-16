// BiliSub background service worker
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'download') {
    chrome.downloads.download({
      url: msg.url,
      filename: msg.filename,
      saveAs: false,
    });
  }
});

// Only retry public subtitle files on hosts already declared in manifest.json.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.action !== 'fetchSubtitle') return;
  (async () => {
    const url = new URL(msg.url);
    if (!['https://aisubtitle.hdslb.com', 'https://subtitle.bilibili.com'].includes(url.origin)) {
      throw new Error('无法识别字幕地址');
    }
    const response = await fetch(url.href, { credentials: 'omit', redirect: 'error' });
    if (!response.ok) throw new Error(`字幕下载失败（HTTP ${response.status}），请刷新后重试`);
    const data = await response.json();
    reply({ body: data.body });
  })().catch(error => reply({ error: error.message }));
  return true;
});
