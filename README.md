# 星幕 V2 · Codex Starveil

给 Windows 版 Codex 换一张壁纸，让界面自动跟随壁纸取色，也可以自己搭配主题色。三套原创主题附可编辑的 SVG 和绘图源码。**不需要登录就能离线试用外观。**

**[下载 Windows x64 一键安装包](https://github.com/Waser750/Codex-Starveil/releases/latest/download/Codex-Starveil-Setup-x64.exe)** · [安装与卸载](#在桌面端启用) · [版本与校验值](https://github.com/Waser750/Codex-Starveil/releases/latest) · [源码与离线预览 ZIP](https://github.com/Waser750/Codex-Starveil/archive/refs/heads/main.zip) · [单独取壁纸](#三套原创壁纸)

安装包已带 Python 和依赖。双击后点 **同意并安装**，桌面会多出一个 **Codex 星幕** 图标。使用前请从托盘完全退出原来的 Codex。

![潮汐的离线预览，青色极光与湖面倒影，深色侧栏和输入框](docs/fjord.png)

**2.5.0** 新增「我的主题」。一张壁纸可以另存多个构图，每个主题都能独立调整外观。更新了 Dot 和「更多」菜单相关页面，修复了 Windows 侧栏旁露出的壁纸亮角。

**旧版可直接更新，无需卸载。** 先点「保存外观」，再从托盘完全退出 Codex。请继续使用同一 Windows 用户和 Codex 配置。

## 先试一试

把[源码与离线预览 ZIP](https://github.com/Waser750/Codex-Starveil/archive/refs/heads/main.zip) **完整解压**，用新版 Chrome 或 Edge 打开 `preview.html`。点击右上角的 **调节外观** 切换主题，或按 **Ctrl + Alt + B**。点击顶栏的 **演示动效**，可连续查看会话切换、输入框、加号菜单和分屏的展开与收起。

预览页使用虚构的观星对话和示例文件。可以在底部试写、滚动查看代码块，也能在顶栏切换到文件、摘要、终端等模拟页面。预览无需安装 Python、Node.js 或 Codex，不会提交消息。配图均来自这个离线页面，客户端的实际布局取决于版本和窗口大小。

## 三套原创壁纸

每套都提供 1920 × 1200 的 WebP 和可缩放的 SVG。只想用作桌面壁纸时，打开图片链接后点击 GitHub 的 **Download raw file** 即可。

| 主题 | 画面与排版 | 壁纸 | 绘图源码 |
| --- | --- | --- | --- |
| **潮汐** · 默认 | 青色极光、群山与湖面，较宽的深蓝阅读区 | [WebP](wallpapers/fjord/wall.webp) · [SVG](wallpapers/fjord/wall.svg) | [paint.cjs](wallpapers/fjord/paint.cjs) |
| **松烟** | 暖白纸面、落日与远山，黑字宋体，窄栏阅读 | [WebP](wallpapers/ink/wall.webp) · [SVG](wallpapers/ink/wall.svg) | [paint.cjs](wallpapers/ink/paint.cjs) |
| **星轨** | 紫褐夜空、行星环与金色轨道，暖色强调 | [WebP](wallpapers/orbit/wall.webp) · [SVG](wallpapers/orbit/wall.svg) | [paint.cjs](wallpapers/orbit/paint.cjs) |

![松烟的离线预览，水墨远山、松树与暖色日轮](docs/ink.png)

![星轨的离线预览，暗紫星图和带光环的行星](docs/orbit.png)

另有一个「自定」位置，初始使用程序绘制的[夜空](default.jpg)。四个位置都可以换上自己的图片。

## 我的主题

按 **Ctrl + Alt + B** 打开星幕。选择当前喜欢的外观，再用以下任一方式创建主题。

- **我的主题 → ＋ 新建**。输入名称，复制当前壁纸、选框和外观。切入副本后可单独更换壁纸。
- **更换壁纸 → 另存为新主题**。也可以点已有图片的缩略图，重新框选后另存。新主题自动命名，原来的图和构图都保留。点「应用壁纸」则会修改当前主题。

点 **管理**，用 ↑ ↓ 排序，或改名、删除自定义主题。删除需再次确认。删除当前自定义主题会切回所基于的内置主题。点 **保存外观** 记住列表、选中项和设置。「上次保存」恢复上一份完整记录。每份壁纸可能同时保存原图和裁切图，请留意本机存储空间。

![管理自定义主题的缩略图、顺序和名称](docs/library.png)

旧版无法编辑自定义主题。降级后重新保存或清除记录会覆盖新版主题列表。

## 裁切壁纸与自动明暗

按 **Ctrl + Alt + B**，选一个主题，再点 **更换壁纸**。在左侧拖动选框、调整四角或用滚轮缩放。可选当前窗口比例、16∶9 或自由比例。右侧会用当前字体和主题色预览会话，点 **整窗预览** 可以放大查看。

![在潮汐主题中导入松烟壁纸，按选框自动使用浅色和黑字](docs/crop.png)

- **外观模式** 控制文字和界面的明暗。「主题默认」沿用原有配色逻辑。「自动」优先考虑正文区域，同时参考侧栏与输入框。明暗混合的图片在裁切或改变窗口比例后可能切换模式。选「浅色」或「深色」可固定模式。
- **正文区域底纹** 仅在调整图片时显示。使用自动、浅色或深色模式时，底纹可关闭、自动或手动设置。自动底纹按需提亮或压暗阅读区。手动时可调强度，色调可自动匹配或自行指定。面板中的参考对比度依据局部取样估算，细小纹理仍可能影响阅读。
- **文字颜色** 可在主面板为各主题的浅色、深色模式分别设置正文和辅助文字。想让按钮和卡片也从图片取色，请另选「主题色 → 壁纸取色」。想保留原字体，可单独选择字体。
- 点 **应用壁纸** 查看效果，再点 **保存外观** 持久保存。自定义图片会保留原图，点缩略图即可重新框选。裁切后还会保存一份显示用图片，可能占用更多本地空间。取消编辑会保留原来的画面。

## 自定义主题色

按 **Ctrl + Alt + B**，在「主题色」一栏选择模式。四个主题都有自己的配色记录。首次使用和从旧版升级时，默认沿用每套主题的原色。

| 壁纸取色 · 松烟 | 手动调色 · 潮汐 |
| --- | --- |
| ![从松烟壁纸提取主色](docs/auto.png) | ![手动指定主色与四个分项的颜色](docs/manual.png) |

- **壁纸取色** 会在本机从图片中提取主色。换图后自动更新，直接点「以此微调」可复制当前主色到手动模式，同时重置该主题之前的手动分项。完全透明或无法读取的图片会沿用原色。
- **手动** 可以点色块打开取色器，选一个快捷色，或输入六位色值（如 `#71D6C5`）并按回车。展开「分项调色」可分别设置侧栏、输入框、消息气泡和卡片。「分项跟随主色」会解除本主题的四项单独设置。
- **原色** 只恢复原始配色，保留当前壁纸、字体、模糊度、透明度和上次手动调色的记录。需要跨重启生效时，记得点 **保存外观**。

小色条依次展示实际使用的强调色、侧栏、输入框、气泡和卡片底色。为保证文字清晰，星幕可能调整显示色的明暗，同时保留输入值。透明部分还会叠加壁纸。深色模式下若启用了「侧栏和输入框仅压暗」，这两处优先使用黑色底层，取消勾选即可看到调色效果。

## 在桌面端启用

> [!WARNING]
> 星幕是非官方工具。启动器会为本次新开的 Codex 启用本机调试端口，并在主页面执行 `sky.js`。即使只监听 `127.0.0.1` 的随机端口，本机其他程序也可能通过它读取页面内容或控制客户端。请只在可信的个人设备上运行，把解压目录放在其他人无法写入的位置，仅使用审阅过的代码。**完全退出客户端才会关闭调试端口**，切回原始外观或暂停热重载都不会关闭它。若不接受这项风险，可以只用壁纸或离线预览。

### Windows 一键安装

需要 Windows 10 / 11 x64 和已安装、登录的 Microsoft Store 版 Codex。请使用标准客户端数据目录。星幕不提供 Codex 本体、账号或模型服务。

1. 在 [GitHub Releases](https://github.com/Waser750/Codex-Starveil/releases/latest) 下载 **[Codex-Starveil-Setup-x64.exe](https://github.com/Waser750/Codex-Starveil/releases/latest/download/Codex-Starveil-Setup-x64.exe)**。安装包未做代码签名，Windows 可能提示未知发布者。可用下方命令对照同页的 `.sha256` 文件。若校验不一致，请勿运行。
2. 双击安装包，阅读使用提示并点 **同意并安装**。安装仅针对当前用户，无需管理员权限或额外下载。文件位于 `%LOCALAPPDATA%\Programs\Codex-Starveil`。系统 Python、PATH、开机自启和官方快捷方式均保持原样。
3. 保存工作，从托盘**完全退出**正在运行的 Codex，双击桌面 **Codex 星幕**。按 **Ctrl + Alt + B** 调节外观，再点「保存外观」。如果已有 Codex 窗口，快捷方式只尝试唤回该窗口，不在运行中的官方窗口里加载星幕。
4. **卸载回退** 时，从托盘完全退出 Codex，在开始菜单搜索 **卸载星幕，恢复原版**，点击「卸载」。也可从 Windows「设置 → 应用 → 已安装的应用」卸载 **Codex 星幕**。以后用官方入口启动。卸载保留聊天和客户端内保存的星幕设置。若要一并删除自选壁纸和偏好，请在卸载前按下方说明清除记录。

**升级时无需卸载旧版。** 先按 Ctrl + Alt + B 点「保存外观」，从系统托盘完全退出 Codex。未保存的临时更改不会跨重启保留。

- **从 v2.2.0 至 v2.2.3 升级**，直接运行上方新版安装包，点击「同意并更新」。完成后仍从原来的桌面快捷方式启动。
- **从 v2.3.0 起**，在 Windows 开始菜单搜索「检查星幕更新」。点击后将查询本项目 GitHub 最新正式版，发现新版就自动下载并核对 SHA-256，校验通过后打开安装器。点击「同意并更新」即可。不会定时检查、上传壁纸或强退 Codex。v2.3.1 起遇到 GitHub API 限流会改用官方发布页和同版本校验文件。连接失败时可直接下载离线包。
- 原位升级保留已保存的自选图片、各主题配色、字体、模糊度、透明度、动效和上次保存记录。请使用同一 Windows 用户及 Codex 配置。安装器不会读写客户端存储。
- 旧安装文件被手改、文件被占用或版本不受支持时，更新会停止。请保留手改内容并核对安装目录，避免直接覆盖。源码版可继续独立使用。

```powershell
Get-FileHash .\Codex-Starveil-Setup-x64.exe -Algorithm SHA256
```

### 从源码运行（可选）

此方式需要自行安装 [Python 3.10 或更新版本](https://www.python.org/downloads/windows/)。两个入口均根据 Windows 注册的包查找 `OpenAI.Codex_2p2nqsd0c76g0` 下的 `app/ChatGPT.exe`。

1. 打开解压后的文件夹，在其中打开 PowerShell。首次使用时执行下面的命令。如系统仅提供 `py`，将第一行的 `python` 换成 `py -3`。

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\start.cmd --check
   ```

2. 预检只检查依赖、资源和安装位置。请先保存工作，从托盘菜单完全退出 Codex，然后双击 **`start.cmd`**。以后使用星幕时仍从这里启动。检测到已有实例时，启动器会停止，不会接管或关闭现有窗口。
3. 在客户端内按 **Ctrl + Alt + B**，选好主题后点 **保存外观**。按 **Esc** 收起面板。星幕使用系统已安装的字体，找不到指定字体时会回退。

桌面样式按 Windows 客户端 **26.1218.14179.0** 的页面结构适配。安装与卸载经过隔离测试，启动器经过本机只读预检与模拟测试，未在已登录的真实客户端上完整试跑。商店更新、企业策略、启动进程或页面结构变化都可能导致无法加载。若启动失败但客户端已经打开，请先完全退出，再从官方入口启动。

## 调整外观

**会话侧线** 默认关闭，四个内置主题共用开关，自定义主题各自保存。按 **Ctrl + Alt + B**，勾选「会话侧线」，再点「保存外观」。开启后，当前会话左侧常驻一条跟随主题色的圆角线，悬停其他会话时仍有短线反馈。关闭后恢复原有悬停效果。

设置页的归档列表、吸顶栏和按钮使用主题配色，外观页的嵌套卡片共用一条分隔线。

星幕缩小了长会话输入、开合菜单和滚动加载消息时需要重新计算样式的范围。鼠标快速滑过侧栏时，每帧只定位最后悬停的会话，键盘切换焦点仍会即时更新。模型菜单中的推理强度滑轨在悬停和键盘聚焦时保持圆角。

选择对话文字时，选区和操作浮条会随主题配色。模型切换等会话提示的两侧采用 1px 分隔线，颜色及透明度与提示文字一致。窄窗口仍按客户端的布局隐藏分隔线。

- **壁纸** 支持 JPG、PNG、WebP 和 AVIF，单张上限 25 MiB。可以调整壁纸模糊、不透明度和正文遮罩。遇到花纹复杂的图片，建议先增加正文遮罩。
- **侧栏与输入框** 可以分别调节不透明度。取消「输入框模糊跟随壁纸」后，能单独控制输入框背后的模糊。深色界面还可以选择仅压暗。
- **文字与布局** 每个主题单独记住字体、壁纸、滑块和宽版布局。字体作用于侧栏、消息和输入文字，代码保留等宽排版。
- **动效** 有柔和、利落、关闭三档，内置主题共用，自定义主题各自保存。支持系统的减少动态效果偏好。菜单、分屏、设置、表格和代码卡片也会随主题切换。

星幕把保存的设置和自选图片存入本机 IndexedDB，保留当前和上一次保存的记录。预览页与客户端分开存储。星幕本身不上传壁纸，不需要额外密钥，不改变 Codex 自身的联网行为。请勿把敏感图片提交到自己的仓库。

## 恢复原样

| 想做什么 | 操作 |
| --- | --- |
| 只还原主题配色 | 选「原色」并点「保存外观」 |
| 临时查看原生界面 | 点「原始外观」，再按 Ctrl + Alt + B 可重新启用 |
| 撤回一次保存 | 点「上次保存」，在两次保存的外观之间切换 |
| 重置当前主题 | 点「恢复默认」，需要保留时再点「保存外观」 |
| 删除全部内置和自定义主题的本地设置与图片 | 4 秒内连点两次「清除记录」。若也使用过预览页，请在预览页单独清除 |
| 停用星幕 | 完全退出 Codex，改从官方入口启动。无需替换或修复安装文件 |
| 卸载安装版 | 完全退出 Codex，在开始菜单运行「卸载星幕，恢复原版」 |

## 开发与验证

仓库随附构建好的 `sky.js`。只使用桌面版或离线预览时无需构建。开发时使用 Python 3.10+ 和 Node.js 20.9+，建议 Node.js 24。[Windows 安装包构建、组件来源与隔离验收](windows/README.md)另有说明。

- `src/skin.js` 负责主题、渲染、动效和设置面板。`src/*.css` 负责客户端各区域的样式。
- `wallpapers/<主题>/theme.css` 第一组规则定义调色板。`build.py` 将调色板、样式和 WebP 打包，语法检查通过后才替换 `sky.js`。
- `start.py` 校验新进程、启动参数、端口归属和主页面。加载后只监视同目录的 `sky.js` 与 `default.jpg`。在目录中新建空文件 `hot.off` 暂停热重载，移走该文件后恢复。修改源文件后执行 `python build.py`。离线预览需手动刷新。
- `preview.html`、`simulator.*` 和 `demo.js` 提供独立的模拟界面。

在仓库根目录运行。启动器单元测试需要已安装前面的 Python 依赖。

```powershell
python build.py --check
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -p "test_*.py" -v
npm install
npx playwright install chromium
npm test
```

若本机已有 Chrome，可以将环境变量 `CHROME_PATH` 指向可执行文件，跳过 Playwright 浏览器安装。`npm run screenshots` 运行预览与配色测试并重绘本页截图。`npm test` 还覆盖自定义主题的增删排序、Dot 消息悬停工具栏、窗口边角、长会话的组合输入、菜单开合、侧栏悬停、滑轨圆角、四个主题的分隔线、文本选区、浮条悬停、热替换、纯色对比度、换图跟色、分项调节及跨主题保存和恢复。

要重新生成壁纸，可先改对应的 `paint.cjs`，再运行以下命令。它们会覆盖仓库内的图片和构建产物。SVG 使用固定随机种子，WebP 像素和压缩结果可能随 Chromium 与图像库版本略有差异。

```powershell
npm run paint
npm run render
python build.py
```

## 许可与致谢

星幕的代码、原创壁纸和绘图源码采用 [MIT 许可证](LICENSE)。Windows 安装包内的第三方运行时及依赖按各自的许可分发，详见安装目录的 `Licenses.txt` 和 `runtime/THIRD_PARTY.txt`。视觉灵感来自 [Dream Skin](https://github.com/Waser750/dsh-dream-skin)。本项目独立开发，与 OpenAI 无隶属关系。Codex 客户端、第三方字体与商标的权利归各自权利人所有。

---

**English** · Starveil is an unofficial wallpaper and theme tool for Codex on Windows. The [Windows x64 installer](https://github.com/Waser750/Codex-Starveil/releases/latest/download/Codex-Starveil-Setup-x64.exe) includes a private Python runtime. Quit Codex fully, then use the new desktop shortcut. Remove Starveil via Windows Settings → Apps. The launcher enables local debugging, which may expose your session to other software on your machine. Only use it on a trusted device and quit Codex fully to close the port. For a standalone preview, extract the [ZIP](https://github.com/Waser750/Codex-Starveil/archive/refs/heads/main.zip) and open `preview.html` in Chrome or Edge.
