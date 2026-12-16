# BiliSub

Chrome Manifest V3 扩展。通过 B 站当前账号可访问的字幕轨道下载 TXT，优先选择 AI 中文字幕，其次选择其他中文字幕。支持单个视频、全部选集、合集、收藏夹和个人主页。

## 安装与使用

1. 在 Chrome 打开 `chrome://extensions/`，开启开发者模式。
2. 点击「加载已解压的扩展程序」，选择含有 manifest.json 的仓库根目录。已安装的用户更新文件后点击扩展卡片上的重新加载按钮。
3. 在同一浏览器登录 B 站，打开或刷新[测试视频 BV1ruyxzMEss](https://www.bilibili.com/video/BV1ruyxzMEss/)。
4. 点击浏览器工具栏的 BiliSub 图标，在浮动面板点击「下载当前视频字幕」。多 P 视频如需全部分集，请点击「下载全部选集字幕」。

## 充电视频

请先确认当前账号可以播放完整版。插件使用当前浏览器的登录状态请求 B 站播放器接口，无需手动提供密码或 Cookie。下载后，面板会显示实际选中的字幕语言和条数。

如果面板提示登录，请登录后刷新视频页重试。如果已能观看完整版但播放器没有返回字幕，请检查播放器的 CC 菜单。插件只下载已有字幕，不做语音转写，也无法从画面中识别压制字幕。

## 开发验证

运行 `node --test` 检查弹窗通信、播放器签名、登录提示和字幕选择。

安装 Python Playwright 和 Chromium 后，运行 `python3 tests/browser.py`。测试在临时浏览器配置中加载本地扩展，检查当前分集、全部分集、跨域字幕文件下载、批量重名和空结果处理。测试使用模拟响应，不代表真实账号的权限或字幕可用性。

## License

MIT

## Windows 单视频测试

便携包适用于 Windows x64。完整解压到可写文件夹，双击 Start.cmd，在新开的 Edge 或 Chrome 窗口登录有观看权限的 B 站账号。程序每 5 秒检查一次登录状态，最多等 10 分钟。登录后自动读取 BV1ruyxzMEss 的字幕并将带时间戳的 TXT 保存到 Start.cmd 所在目录。程序结束时会关闭临时浏览器，不会将登录信息写入项目文件。

从源码运行时，在仓库根目录使用 Node.js 22 执行 `npm install --no-save --package-lock=false playwright-core@1.60.0`，然后双击 Start.cmd。便携包另附 Windows x64 版 Node.js 22.24.0 和 playwright-core 1.60.0。
