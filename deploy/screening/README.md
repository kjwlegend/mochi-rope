# 团子飞索 · 在线放映厅

[借墙起飞](https://mochi.kjwlabs.com/promo/#wallride) · [三井三星](https://mochi.kjwlabs.com/promo/#three-stars) · [此路不通？](https://mochi.kjwlabs.com/promo/#rebound) · [游戏原声与实机对比](https://mochi.kjwlabs.com/promo/#music)

游戏由项目根目录的 Dockerfile 构建。它仅使用 public/music 中带循环保护段的 MP3。放映厅是独立静态站点，使用完整 MP3 在线试听，WAV 供单曲下载。视频和音频均等到点击播放才开始传输。直接解压离线包即可打开 index.html，播放器会自动使用内含的 MP4 与 WAV。

在线播放默认选用 1080p / 60 fps。浏览器启用了省流量模式、报告慢速网络，或高清播放持续停滞时，自动档会选用 540p / 60 fps。手动指定画质后保持该档位。MP4 下载始终是原版高清成片。

## 从公开发行包重建

使用 Python 3.10 以上与带 libx264 的 FFmpeg。将[发行页](https://github.com/kjwlegend/mochi-rope/releases/tag/rush-2026.12.15)上的 Player、Films、OST 三个 ZIP 放进 exports，保留原文件名。在项目根目录执行以下命令，目标目录需要为空。

```sh
python3 deploy/screening/prepare.py web --out exports/site/promo
```

将 exports/site 作为静态根目录。生产环境只需给游戏所在域名添加独立的 /promo/ 路径。参考 [location.conf](location.conf) 设置该路径，支持 HTTP Range、分段跳转，以及 MP4、MP3、WAV 的正确媒体类型。覆盖站点时先检查配置和文件摘要，再原子切换到新目录。无须调整游戏服务或数据卷。

## 浏览器回归

安装 Playwright 及其浏览器后，在项目根目录执行。单独安装的 Playwright 可用 PLAYWRIGHT_PATH 指向其 index.mjs。每个命令可在最后追加 chromium、webkit 或 firefox 只检查一个引擎。

```sh
node deploy/screening/check.mjs https://mochi.kjwlabs.com/promo/
node deploy/screening/check.mjs exports/unpacked/index.html
npm run build
node tools/rush/tracks/check-browser.mjs
```

脚本会检查横竖屏、直达链接、章节跳转、自动连播、盲听与揭晓、整曲和实机混音切换。游戏循环测试使用临时本地数据，不向公网提交成绩。
