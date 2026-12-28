# 构建 Windows x64 安装包

普通用户直接从 [Releases](https://github.com/Waser750/Codex-Starveil/releases/latest) 下载安装包。下面的步骤供维护者复现构建和运行测试。

## 工具与输入

- Windows x64、Python 3.10 以上、Node.js 20.9 以上、[NSIS 3.13 Unicode](https://nsis.sourceforge.io/Download)。此版使用官方 [NSIS 便携包](https://downloads.sourceforge.net/project/nsis/NSIS%203/3.13/nsis-3.13.zip)，SHA-256 为 `ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8`。使用自带的 zlib 压缩模块及标准插件。
- [runtime.py](runtime.py) 锁定 CPython 3.14.11 Windows x64 嵌入发行版、psutil 7.2.2 和 websocket-client 1.9.2 的官方地址、文件长度、SHA-256 与许可哈希。构建不读取本机 site-packages。运行时使用私有 `python314._pth`，只添加程序目录以导入 `start.py`。
- 桌面图标为原创。需要重绘时，按仓库 README 安装开发依赖，再运行 `node windows/icon.cjs`。
- [installer.nsi](installer.nsi) 只写入当前用户的独立目录、桌面和开始菜单，以及当前用户的 Windows 卸载记录。不安装服务、不配置自启。无控制台快捷方式使用 `runtime/pythonw.exe` 运行 [launch.pyw](launch.pyw)，并复用源码版的启动与热更新逻辑。

## 生成与测试

在仓库根目录打开 PowerShell。把 `$nsis` 改成编译器的实际路径。构建脚本会校验现有的 `sky.js`。首次构建需从 Python 官方站与 PyPI 下载固定版本的依赖，以后可加 `--offline` 只使用已验证的缓存。

```powershell
$nsis = "C:\Program Files (x86)\NSIS\Bin\makensis.exe"
python -I -B -X utf8 windows/build_installer.py --makensis $nsis --cache build/cache --dest dist
python -I -B -X utf8 windows/build_installer.py --makensis $nsis --cache build/cache --dest dist --offline --test
python -I -B -X utf8 tests/windows_install.py --dist dist
```

测试脚本只执行自行编译的 `Starveil-TestOnly.exe`，该构建将桌面、开始菜单和安装位置替换为测试目录，编译时排除注册表写入。脚本检查两版载荷清单一致、无需外部 Python、安装文件、中文路径、快捷方式参数、重复安装、冲突保护和卸载回退。测试不会启动 Codex。发布时只上传 `Codex-Starveil-Setup-x64.exe` 及其 `.sha256` 文件。

安装版可以在命令行运行以下只读预检，退出码为 0 表示通过。`--self-test` 只检查依赖和本地资源，`--check` 还检查受支持的客户端安装位置。

```powershell
$dir = Join-Path $env:LOCALAPPDATA 'Programs\Codex-Starveil'
& "$dir\runtime\python.exe" -I -B -X utf8 "$dir\launch.pyw" --check
$LASTEXITCODE
```

## 回退范围

卸载使用构建时生成的文件清单，按项删除程序文件，仅移除空目录。[links.nsh](links.nsh) 对比快捷方式的本地目标与参数。用户另存的文件或改指其他程序的快捷方式会保留。自定义壁纸、偏好与聊天数据位于客户端内，卸载程序不访问这些数据。若需清空壁纸和配色记录，卸载前请先在星幕面板中连续点击两次「清除记录」。

安装包包含 [星幕许可](../LICENSE)、[安装条款](terms.txt) 与各运行时组件的许可原文。第三方代码仍受各自条款约束。

## 原位升级与回归

开始菜单的「检查星幕更新」通过 update.pyw 按需读取 GitHub 最新正式版，校验仓库、版本、下载地址、文件大小和摘要后交给 Windows 打开，并保留网络来源标记。遇到 API 限流（403 或 429）时，从 GitHub 最新发布页获取固定版本标签，再获取该版本的校验文件，限制下载大小并验证 SHA-256。下载放在系统临时目录，安装仍由用户确认。分发信任依赖本项目 GitHub 账户和 HTTPS，安装包未做代码签名。

新版安装器在独立临时目录释放运行时并自检。upgrade.py 核对已知版本的完整文件清单，逐项替换变更文件，保留个人文件与原快捷方式。普通写入失败会尝试恢复，断电或强制结束进程无法保证自动恢复。升级前请先退出 Codex。

维护新版本时，将上版安装清单以 json.dumps(manifest, sort_keys=True) 序列化，计算 UTF-8 字节的 SHA-256，核对 upgrade.py 的 BASES。若更改文件集合，还须更新历史版文件清单处理和卸载测试。

只对本地编译的两份 --test 包执行以下命令，旧版与新版各使用独立输出目录。

```powershell
python -I -B -X utf8 tests/windows_upgrade.py --old ../old-dist --dist dist --faults
```

另可将 STARVEIL_OLD_BUNDLE 指向可信旧版 sky.js，执行 node tests/colors.cjs，在同一离线来源中保存旧版壁纸和外观记录，并用新版重新加载和验证。
