# API Key Vault · 0.1.9 开发预览

[English](README.md) · [下载桌面端和 CLI](https://github.com/jieyefriic/api-key-vault/releases/tag/v0.1.9) · [安全说明](SECURITY.md) · [MIT 开源许可](LICENSE)

**Windows 尚未测试。** 仅完成 x64 交叉编译和静态检查。macOS 版本适用于 Apple Silicon 和 macOS 13 以上系统，使用临时签名，未经公证，系统可能拦截。首次体验请用测试数据，升级前请先制作加密备份。

![凭据管理，英文界面和虚构示例](docs/images/vault.png)

桌面应用名称为 Vault Desktop。

macOS Apple Silicon 和 Windows x64 的本地开发凭据库。Go 核心、Wails 系统 WebView 和内嵌静态资源共用同一份代码。系统凭据、菜单栏、托盘和剪贴板分别适配。无需账号，应用不启动 HTTP 服务，不上传凭据，也没有远程恢复接口。

## 开始使用

1. 从发布页下载并核对 SHA256SUMS 后，从对应 ZIP 解压桌面应用及同一包内的 vault、vault-agent。两者是同一份 CLI，任选一个加入 PATH。若已有同名程序，使用 vault-agent 或指定完整路径，避免覆盖。Mac 版使用本地临时签名，未公证。Windows 使用 WebView2，程序未做代码签名。
2. 首次启动创建本机库，设置至少 12 个字符的本地口令。可先用模拟条目体验。不要把口令保存在此库内。
3. 用「新建凭据」选择供应商、类型、名称、项目和环境。默认 Custom。编辑时凭据字段留空可保留原值。备注和标签解锁后可见，请勿在这些字段中填写秘密。
4. 用「导入旧版」手动选择旧库 vault.json。macOS 旧版默认位置为 ~/Library/Application Support/API Key Vault/data/vault.json。不要选 Desktop 中的历史副本。仅导入 keys 及关联的项目名，保留原供应商 ID、标签、备注和 dev/prod。旧单值按 API Key 导入，同一供应商、环境和项目下值相同会被跳过。不会修改原文件或自动合并 AK/SK。历史用量、旧项目的颜色及空项目、用户自建供应商的图像和独立服务接口未迁移。旧版仍可独立运行，双方数据不自动同步。
5. 录入后选择「加密备份」，需要再次验证本地口令并设置独立的备份口令，至少 16 个字符。在另一台机器上新建空库后可选「从备份恢复」。备份包含已归档凭据，不含待审批申请，也不含原设备密钥。备份安全依赖独立口令。没有备份时，遗失系统密钥或本地口令会导致无法恢复。升级开发签名版本前请保留原库和经过验证的备份。

解锁后，主窗口、快速查找与详情会显示 API Key 的前 4 位和后 4 位，中间固定显示四个圆点。仅对至少 16 位、完全由非空白可打印 ASCII 字符组成的 API Key 提供预览。归档、待审核申请及其他凭据类型不显示片段。预览由本机后端临时生成，不写入备份或 Agent 列表。编辑器和保存反馈遵循系统的减少动态效果设置。

主窗口与快速查找都在凭据列表左边提供供应商图标列。点图标按供应商查找，再点一次或点最上方的四格图标取消供应商筛选。悬停显示名称和当前范围内的数量。图标顺序固定，按更新日期或名称排序只影响列表。点图标会清空搜索词，如果当前环境、项目条件下没有匹配项，会依次放宽这两个条件。供应商下拉菜单可与搜索条件组合使用。筛选后新建凭据会默认使用当前供应商。

在锁定页、主窗口或快速窗口点击语言按钮，可切换简体中文、繁體中文、English、日本語、한국어、Español。偏好写入本机应用数据目录的 language 文件，界面、托盘菜单及应用提供的文件选择提示跟随切换。已有凭据、项目、备注与 Agent 接口字段保持原样。

快速窗口里单值凭据可直接复制，多个字段先选字段。Cmd / Ctrl + Shift + C 复制已选单值凭据。Cmd / Ctrl + K 搜索，Cmd / Ctrl + N 新建，Cmd / Ctrl + L 锁定。菜单栏或托盘的「快速查找」打开 560 点宽的视图，展开按钮返回主管理窗口。关闭窗口锁定并隐藏，使用托盘退出。无操作五分钟自动锁定。复制后 30 秒尝试清理未被替换的剪贴板内容，第三方剪贴板工具可能另存副本。

供应商目录包含 351 个品牌和服务与 Custom。新建凭据时可点击「分类」浏览各行业，或直接搜索品牌、分类、别名和组合词，例如「彭博」「IBKR」「金融 量化」「文献 DOI」。新建、编辑和详情页提供「管理密钥」「控制台」或「官方文档」入口。悬停可查看目标地址，点击才在系统浏览器中打开。网址来自内置的 [链接目录](ui/provider-links.js)，不会拼接口令、Key、项目名称或凭据内容。部分平台需要先登录、选择项目或切换地区。自托管服务提供官方文档，Custom 和未识别的供应商不显示链接。CLI 的 --provider 使用 ui/catalog.js 的稳定 ID，例如 jimeng、kling、fal。已有条目的 ID 保持不变。

## 一条命令安装 Codex Skill

在解压后的目录或仓库根目录运行以下命令。Windows 可用 `py -3 scripts/install-skill.py`。

```sh
python3 scripts/install-skill.py
```

安装器只将 Skill 写到 `$CODEX_HOME/skills/vault-desktop`，默认在 `~/.codex/skills/vault-desktop`。不联网，不覆盖已有文件。将配套的 vault-agent 放在 Codex 可访问的 PATH 目录，或告知它完整路径。重启 Codex 后即可使用。例如在可信项目中输入以下内容。

> 用 $vault-desktop 运行 python3 app.py，选择 Atlas 项目开发环境的 DeepSeek 凭据 Chat completions，授权由我确认。不要输出密钥。

[Vault Desktop Skill](skills/vault-desktop/SKILL.md) 与命令行配套使用。项目目录和独立 ZIP 均不会让 Agent 自动加载。用 vault run 运行可信程序是默认路径。新增申请格式见 [propose 参考](skills/vault-desktop/references/propose.md)。Skill 不要求上报用量，不代替桌面审批，也不修改 Agent 权限。

## Agent 查找、授权与使用

启动配套的桌面应用并解锁。用以下命令查询可用凭据、选择并运行本机程序。

```sh
vault list --provider deepseek
vault run --provider deepseek --env dev -- python3 app.py
vault run --id "$CREDENTIAL_ID" --as OPENAI_API_KEY -- python3 app.py
```

第三条命令中的 CREDENTIAL_ID 是列表返回的非秘密 ID。list 输出 JSON，包含 ID、供应商、名称、项目、环境、类型与字段名。可使用 --id、--provider、--project、--env 和 --label 组合筛选。run 和 get 须至少指定 ID 或供应商。只接受唯一匹配的未归档凭据。多字段凭据用 --field 指定单个字段，如 ACCESS_KEY_ID。每次只传一个字段。

默认使用 run。以 DeepSeek 的 API_KEY 字段为例，程序从 DEEPSEEK_API_KEY 读取。默认变量名由大写供应商标识和字段名拼接，连字符转下划线，amazonwebservices 缩写为 AWS。--as 可以指定目标程序期望的变量名。CLI 直接启动指定程序，透传标准输入、输出、错误和正常退出码。网络请求由目标程序发出，Vault 不代理流量，不收集余额、用量或历史。原终端和父进程不会新增这个变量。不要将秘密放入命令参数。

桌面审批会显示请求的工作目录、程序、参数、凭据和变量名。默认仅本次。会话授权在锁定时结束，长期授权保存在本机加密库，备份不含授权。两种重复运行授权都绑定字段、变量名、工作目录、程序和命令指纹。程序、参数、部分直接传入的小文件或环境的变化可能触发再次审批。list 的会话授权允许当前工作目录查询所有未归档凭据的元数据。打开主窗口左下角「Agent 授权」可按凭据或全部撤销，编辑和归档会移除该条的运行授权。锁定或撤销不会收回已经传给运行中程序的值。

程序及其子进程能读取、输出和转发注入的值。只给可信目录和程序授权。授权不会验证 Agent 本人身份，也不会检查所有依赖、脚本内容或运行中传入的指令。请勿给交互式解释器、通用 Shell、不可信脚本、会打印环境或接受任意代码的命令长期授权。需要直接输出明文时才使用 `vault get --id ID`，会单独逐次确认，标准输出可能被调用方、终端或日志记录。Agent 默认不要使用 get。

macOS 通过库目录中的 agent.sock 通信，Windows 通过当前用户的本地命名管道通信。桌面端检查配套 CLI 文件的摘要。构建时请使用 build.sh 同时打包两端。请勿单独替换一个二进制文件。授权请求最多等待 2 分钟，锁定时会唤起窗口，解锁后重新执行命令。如果在终端正常但在 Agent 中提示无法连接，核对 Agent 的沙盒是否允许本机 IPC。必要时授权该次具体命令，避免给任意 vault run 命令永久放开沙盒。不能连接时不要尝试读取库文件或回退到明文。

![授权示例](docs/images/approval.png)

## Agent 新增申请

已初始化的库可以在锁定时收件。桌面程序与 CLI 需运行于同一系统用户。使用标准输入向 vault-agent propose 传递单个 UTF-8 JSON 对象，Windows 的程序名为 vault-agent.exe。不要把真实值贴到对话、命令参数或明文文件里。下面的脚本直接从已有环境变量读取，标准输出只有申请状态和编号。

```python
import json, os, subprocess

cli = "vault-agent.exe" if os.name == "nt" else "vault-agent"
request = {
    "Provider": "deepseek", "Kind": "api", "Env": "dev",
    "Project": "Example", "Label": "Local development",
    "Fields": [{"Name": "API_KEY", "Value": os.environ["DEEPSEEK_API_KEY"]}]
}
subprocess.run([str(cli), "propose"], input=json.dumps(request).encode(), check=True)
```

收到 pending 后在「Agent 收件箱」核对申请编号前 16 位、项目、环境、字段和名称，确认后才会写入。收件箱使用 ML-KEM-768 和 AES-GCM 封装每个请求。任何有本机写权限的进程都可能提出申请，发送者未经认证，公钥来自本机库头。此接口只支持新增，不会读取、更新、删除已有值，也不向命令或 Agent 注入秘密。按内容摘要标识请求，已处理的同一密文不能再次通过。每次最多显示 100 条有效申请。

| Kind | Fields 中的 Name，按顺序 |
|---|---|
| api | API_KEY |
| token | TOKEN |
| pair | ACCESS_KEY_ID, SECRET_ACCESS_KEY |
| oauth | CLIENT_ID, CLIENT_SECRET |
| login | USERNAME, PASSWORD |
| pem | CERTIFICATE, PRIVATE_KEY |

Env 允许 dev、test、staging、prod。Provider 使用 ui/catalog.js 的键。字段上限为 256 KiB，申请上限为 1 MiB。PEM 接受 X.509 证书及与其配对的未加口令的 RSA、ECDSA 或 Ed25519 私钥。检查密钥配对和展示到期日，不验证 CA 信任链。手动导出会产生明文文件，只能保存到新文件。

## macOS 旧版首次迁移

自 0.1.1 起支持在尚无本机库时使用已安装的 VaultDesktop 可执行文件运行 --migrate-legacy。仅从原应用的 Application Support 数据目录读取，保留项目关联、项目备注、凭据备注和原有时间信息。程序重新读回密文后按条目比较，--verify-legacy 可以在首次设置口令之前再次核对。不会输出明文，也不会覆盖已有库。旧版用量历史和未关联凭据的空项目不在迁移范围。

迁移后、首次设置口令前，库仅由本机 Keychain 中的随机密钥保护。菜单栏选择「打开 Vault Desktop」，设置至少 12 个字符的口令，并通过 macOS 机主身份验证。设置成功后按常规格式重新加密，Agent 收件箱开始可用。无需再手动导入。验证凭据并建立独立的加密备份后，再决定如何处理旧版明文文件和历史备份。

--login 启动时隐藏主窗口并保持锁定。登录启动配置独立于应用打包，默认构建不会注册启动项。

## 存储和边界

- macOS 将随机设备密钥保存在非同步 Keychain 条目中，库目录为 ~/Library/Application Support/Vault Desktop。Windows 使用当前用户的 DPAPI 封装设备密钥，库目录为 %LOCALAPPDATA%\Vault Desktop。
- vault.v1 的口令使用 Argon2id，参数为 64 MiB、3 次迭代、2 路并行，配合设备密钥经 HMAC-SHA256 生成 AES-256-GCM 密钥。文件头作为关联数据。库内凭据和元数据整体加密，文件大小上限 64 MiB。保存前比对已打开文件的摘要。写入使用同目录临时文件。请使用本地 APFS 或 NTFS 目录。
- 收件箱加密与证书本身的算法无关。系统用户会话被控制、恶意软件、已解锁时的内存读取、旧文件回滚、备份泄露以及第三方剪贴板历史均不在防护承诺内。应用未完成独立安全审计。
- 352 个独立图标随应用本地打包，含 Custom。0.1.5 新增 103 个 Simple Icons 图标，29 个品牌及 Custom 使用 Vault 自绘标识。新增资源的来源和许可见 [LOGO-SOURCES.txt](ui/LOGO-SOURCES.txt)。品牌商标归各自权利人所有，部分早期图标来源记录不完整，MIT 许可不授予第三方商标或图像权利。

## 构建与验证

在 Apple Silicon Mac 上使用 Go 1.26.1 和 Xcode 命令行工具。执行 bash build.sh 会在本地临时目录签名，build 下生成 macOS arm64、Windows x64 压缩包及 SHA256SUMS。脚本不安装应用或启用开机启动。

```sh
go test -race -tags desktop,production ./...
go vet -tags desktop,production ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go vet -tags desktop,production ./...
bash build.sh
(cd build && shasum -a 256 -c SHA256SUMS)
```

可选 UI 测试使用本机 Playwright 和 Chrome，运行 node ui-test.cjs。只用虚构数据。Windows 真机仍需运行 go test -tags desktop,production ./...，检查 DPAPI、WebView2、剪贴板、休眠锁定和托盘行为。

## 后续计划

优先验证 Windows 实机的 DPAPI、托盘、剪贴板和休眠恢复，完善安装包签名、macOS 公证和升级流程。继续补充供应商与多项目授权管理。Linux 服务器版另行设计，当前版本只面向本地开发。
