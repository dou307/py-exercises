# Python 练习站

线上地址为 <https://dou307.github.io/py-exercises/>。无需启动服务就能自动批改全部 265 道理论题、参加理论模考、写代码、保存草稿、查看样例与已有参考解并自评。自评不计 AC。

要使用真机判题、Obsidian 笔记和 AI 助教，在当前目录打开 PowerShell 并运行 `.\scripts\start.ps1`，然后刷新线上页面。页面会直接探测这台电脑的 `http://127.0.0.1:8767/api/status`，超时为 1.5 秒。浏览器询问本地网络访问权限时，仅在信任该来源的情况下允许并刷新。也可直接打开 `http://127.0.0.1:8767/app/` 使用同源模式。服务仅监听回环地址，在启动窗口按 Ctrl+C 停止。

如需登录 Windows 时自动启动，执行 `.\scripts\install-autostart.ps1`。执行 `.\scripts\uninstall-autostart.ps1` 可取消自启，已运行的服务仍需单独停止。

## GitHub Pages 发布

以当前目录作为 `dou307/py-exercises` 的仓库根目录，在仓库 Settings → Pages 中将发布来源设为 GitHub Actions。推送到 `main` 会触发验证和部署，也可以在 Actions 中选择“验证并发布 Python 练习站”并点击 Run workflow。工作流使用 Python 3.12 和 Node 22，依次检查脚本、运行全量测试、构建并上传 `dist/`。

本地执行 `python -X utf8 scripts/build_pages.py` 可单独生成发布包。入口自动跳转到 `app/`。发布包仅包含网页、KaTeX 及字体、两份题库 JSON 和入口文件，不含 `offline.js`、本机笔记、执行器和原始导出。扫描发现绝对路径、常见邮箱或 GitHub、PTA 令牌时会中止构建，只报告文件、行号和类别。

**发布前请核对题库内容。** 发布包保留题面、参考答案、解析及 18 道题的历史作答信息，包括原错误答案和扣分记录。隐私扫描不会删除这些字段。公开仓库中的源码和离线包也可被访问。请确认这些内容可以公开，勿提交笔记、私有导出或凭据。

## 常用操作

- 在“题集”中选择 16 套本学期原卷或浙大版公开题集。列表记住筛选条件，刷题目录沿用进入时的顺序。历史扣分题可在答题页展开原答和原因。
- 判断题用 T/F，单选题用选项字母，右键排除，Enter 提交。填空按原样比对，包括空格、标点和类型表示。程序填空以已通过的写法作为标准，其他等价写法可能判错。
- 编辑器支持 Tab、Shift+Tab、自动缩进、Ctrl+Enter 自测和 Ctrl+Shift+Enter 提交。函数题只写函数定义。自测和判题使用相同的裁判程序。输出只统一 CRLF 和 LF，并容许末尾一个换行。仅通过本站测试不能保证通过 PTA 隐藏测试。
- 源码目录中的 `app/index.html` 可直接打开进行离线练习和自评。浏览器按来源保存草稿、答题记录和考试，文件模式、Pages、localhost 和 127.0.0.1 的存储各自独立。
- 实验卷 50 分钟，每题 10 分，累计已 AC 的题。理论卷 70 分钟，12 判断、15 单选、6 填空和 2 程序填空，每题 2 分。自定义卷每题 2 分。理论答案自动保存，程序必须提交才计分。倒计时按本机时钟计算，到时交卷，关闭页面后下次打开会继续计时或结算。考试期间请只开一个答题标签页。
- 章节掌握度按最近作答结果统计。正确率和 AC 率按提交次数统计，首页 AC 数按曾通过的唯一题计。倒计时日期为 2026 年 12 月 24 日与 2027 年 1 月 12 日。

## 本机服务和权限

**只运行自己信任的代码。** 执行器以当前 Windows 用户身份运行，可以访问该用户的文件和网络。独立临时目录、Python `-I`、最小环境、作业对象和时间限制不能代替虚拟机或低权限账户。不要开放到公网。白名单信任整个 `https://dou307.github.io` 来源，该域名下其他项目也可以请求运行代码和读取笔记。只在信任该域名下所有页面时启动服务或启用自启。

- 每个测试点单独执行，超时 3 秒，标准输出及错误各最多 64 KiB。Windows 作业对象限制为单进程和 384 MiB 进程内存。临时目录位于 `work/`，完成时自动移除。
- POST 需使用本机同源或上述 Pages 来源和 `application/json`。图片还需提供匹配的 Referer。只开放 `/app/`、`/data/` 与限定的 API。后端从启动时加载的题库判题，重建后重启生效。
- 笔记默认按仓库相对位置定位到 Obsidian 的 `1大三秋冬\python` 目录。可以使用 `PY_NOTES_DIR` 或 ` .\scripts\start.ps1 -NotesDir '笔记目录' ` 覆盖。只读取该目录下的 Markdown 和允许的位图附件。接口为 `/api/notes/status`、`list`、`file?name=`、`section?file=&title=`、`search?q=`、`asset?path=`。
- AI 按需将题面、选项、当前代码、最近运行反馈和提问发送到本机 `127.0.0.1:3425/v1/chat/completions`，模型为 `auto/gpt-6-luna`。该服务由用户自行管理，可能进一步调用远端服务。站点不转发浏览器凭据，也不会自动提交笔记。测试用受控 SSE 上游验证代理，未调用真实模型。

## 数据来源和复核

`data/questions.json` 保存 383 道唯一题。`data/catalog.json` 保存章节、笔记映射和原始题序。原卷 327 题次去重后 304 题，浙大版共 95 题，跨源合并 16 题。保留题意相同但样例不同的两组样例。两道回文字符串因输入处理和输出约定不同而分开。章节优先使用本学期考点，浙大版筛选保留原教材章节。第 8 章只有 3 道对象与编程范式概念题。

265 道客观题逐题编写解析，标准答案优先使用导出的 PTA 满分答卷。7 道扣分题及练习 10 的 11 道未答题按题面推导并用本机 Python 验证，`verified_by_python` 表示本地复核。练习 10 第 2-4 选 B，按“始终关闭”的语义重构为 try/finally，单独在末尾调用 close 无法覆盖读取失败。原题没有官方答案可供核对。

118 道独立上机题全部有测试数据。69 道含实跑参考解和思路，覆盖本学期全部 39 道、浙大版 46 道，交叠 16 道。其他 49 道只做样例判题。无输入的固定输出题增加一次无输入复测。原始 JSON 没有图片文件，第二周的正弦公式由满分表达式还原，图的字典表示按题中文字展示出边，浙大版第 2 章第 2 题保留两组样例并提示原图缺失。

《统计英文字母》按英文字符、首次出现顺序及逐行键值对重写，没有采用末次误交代码。《文具店结算》按公开样例抹零，《银行取款》按年末取款先计息，列表输入采用 literal_eval 改善空列表和输入安全性。所有替代代码标明本地验证。保留题面裁判程序原有的 eval，仅用于个人可信输入。

## 重建与测试

从站点根目录执行以下 PowerShell 命令。运行测试前先停止手动启动的练习站，测试需要独占 8767 端口。

```powershell
python -m compileall -q scripts tests
Get-ChildItem app -Filter *.js | ForEach-Object {
    node --check $_.FullName
    if ($LASTEXITCODE -ne 0) { throw $_.FullName }
}
python -X utf8 -m unittest discover -s tests -p "test_*.py" -v
python -X utf8 scripts/build_pages.py
```

无需原始导出即可测试和发布。只有存在 `..\work\pta\course_sets.json` 时才额外执行原始导出比对。两种环境都检查完整题库、实跑 149 道客观题和 153 个参考解测试点，并测试接口、访问控制和发布包。

安装 Python Playwright 和 Chrome 后，可选运行 `python -X utf8 tests\smoke_pages.py`，在临时浏览器中模拟 Pages 子路径，连接真实回环服务和临时笔记，验证联网与自评模式。另有 `python -X utf8 tests\smoke_ui.py`，用于本机站点，截图写入 `work/`。

如需从原始导出重建题库，运行 `python -X utf8 scripts\build_dataset.py`，它会读取 `..\work\pta\course_sets.json` 和 `..\work\pta\zju_textbook_coding.json`。`scripts/theory.txt`、`coding_tips.txt`、`solutions.py` 的定位键为原卷和题目在导出中的零基下标。为防止题序变化导致答案错位，构建校验两个文件的指纹，数据更新后需要先检查映射。只有通过 `verify_bank.py` 的客观题运行检查和全部参考解判题才会写入新数据。前端通过原生 ES 模块加载，编辑模块后运行 `python scripts\build_offline.py` 刷新离线包。离线打包器按显式模块顺序合并，要求导入语句各占一行。

笔记 Markdown 解析和检索改编自本机 CN 练习站。KaTeX 和本地字体来自同一项目的离线资源。无 CDN 请求。
