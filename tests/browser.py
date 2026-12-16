"""Run with python3 tests/browser.py after installing Playwright and Chromium."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = str(Path(__file__).resolve().parents[1])
VIDEO = 'https://www.bilibili.com/video/BV1ruyxzMEss/'
requests = []
allow_cors = True
has_tracks = True


def respond(route):
    url = urlsplit(route.request.url)
    if url.hostname in ('www.bilibili.com', 'space.bilibili.com'):
        return route.fulfill(content_type='text/html', body='<html><body>test</body></html>')
    headers = {'Access-Control-Allow-Origin': route.request.headers.get('origin', '*'),
               'Access-Control-Allow-Credentials': 'true'}
    if url.hostname == 'aisubtitle.hdslb.com':
        return route.fulfill(json={'body': [{'content': '字幕' + url.path}]},
                             headers=headers if allow_cors else {'Access-Control-Allow-Origin': 'https://example.org'})
    requests.append(url.path)
    if url.path.endswith('/view'):
        data = {'aid': 123, 'cid': 11, 'title': '测试', 'owner': {'name': 'UP'},
                'pages': [{'page': 1, 'cid': 11}, {'page': 2, 'cid': 22}],
                'is_upower_exclusive': True}
    elif url.path.endswith('/nav'):
        data = {'wbi_img': {'img_url': 'a'*32, 'sub_url': 'b'*32}}
    elif '/player/' in url.path:
        cid = parse_qs(url.query)['cid'][0]
        tracks = [{'lan': 'ai-zh', 'subtitle_url': '//aisubtitle.hdslb.com/' + cid}]
        data = {'login_mid': 123, 'is_upower_play': True,
                'subtitle': {'subtitles': tracks if has_tracks else []}}
    elif url.path.endswith('/resource/list'):
        data = {'medias': [{'bvid': bv, 'title': '<测试>'} for bv in ('BV1ruyxzMEss', 'BV17x411w7KC')]}
    else:
        return route.abort()
    route.fulfill(json={'code': 0, 'data': data}, headers=headers)


with sync_playwright() as playwright, TemporaryDirectory() as profile:
    context = playwright.chromium.launch_persistent_context(
        profile, channel='chromium', headless=True,
        args=['--disable-extensions-except=' + ROOT, '--load-extension=' + ROOT])
    context.route('**/*', respond)
    worker = context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker')
    page = context.new_page()
    page.set_default_timeout(4000)
    page.on('pageerror', lambda error: print('Page error:', error))

    def open_panel(url):
        page.goto(url)
        worker.evaluate("""async () => {
          const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
          return chrome.tabs.sendMessage(tab.id, {action: 'togglePanel'});
        }""")
        page.locator('.bilisub-panel').wait_for()

    open_panel(VIDEO + '?p=2')
    button = page.locator('.bilisub-panel-primary')
    with page.expect_download() as download:
        button.click()
    assert download.value.suggested_filename.endswith('_P2.txt')
    assert download.value.path().read_text() == '字幕/22'
    requests.clear()
    parts = []
    def collect(download):
        parts.append(download)
    page.on('download', collect)
    page.locator('.bilisub-panel-batch').click()
    page.locator('.bilisub-panel-log div').nth(1).wait_for()
    if len(parts) < 2:
        page.wait_for_event('download')
    page.remove_listener('download', collect)
    assert sorted(d.path().read_text() for d in parts) == ['字幕/11', '字幕/22']
    assert requests.count('/x/web-interface/view') == 1
    allow_cors = False
    with page.expect_download() as download:
        button.click()
    assert download.value.path().read_text() == '字幕/22'
    allow_cors = True
    open_panel('https://space.bilibili.com/123/favlist?fid=123')
    assert page.locator('.bilisub-panel-list span').first.inner_text() == '<测试>'
    batch = page.locator('.bilisub-panel-batch')
    with page.expect_download() as download:
        batch.click()
    with ZipFile(download.value.path()) as archive:
        assert len(archive.namelist()) == 2
    has_tracks = False
    downloads = []
    page.on('download', lambda d: downloads.append(d))
    batch.click()
    page.locator('.bilisub-panel-log').get_by_text('没有可下载的字幕', exact=False).wait_for()
    assert not downloads
    context.close()
    print('Browser checks passed')
