# API Key Vault

**Give a local command access to an API key without pasting it into a chat or writing it to a project file.**

Keep credentials on your computer, find them by provider and project, and review what your coding agent wants to run. The desktop app, CLI and optional Codex Skill work together without a Vault account or a hosted service.

[Download v0.1.9](https://github.com/jieyefriic/api-key-vault/releases/tag/v0.1.9) · [Install the Skill](#install-the-codex-skill) · [Security](SECURITY.md) · [简体中文](README.zh-CN.md)

![English desktop view showing the provider rail, project filters and a masked development key](docs/images/vault.png)

## Download

**Developer preview. Windows has not been tested.** Start with disposable test credentials. Keep an encrypted backup before upgrading.

| Platform | Desktop and CLI | Status |
| --- | --- | --- |
| macOS 13+ · Apple Silicon | [Download ZIP](https://github.com/jieyefriic/api-key-vault/releases/download/v0.1.9/Vault-Desktop-macOS-arm64.zip) | Ad hoc signed, not notarized. Gatekeeper may block launch. |
| Windows x64 | [Download experimental ZIP](https://github.com/jieyefriic/api-key-vault/releases/download/v0.1.9/Vault-Desktop-Windows-x64.zip) | **Untested.** Cross-compiled, unsigned. Requires WebView2. |

Download [SHA256SUMS](https://github.com/jieyefriic/api-key-vault/releases/download/v0.1.9/SHA256SUMS) and compare your ZIP’s SHA-256 digest before opening it. On macOS use `shasum -a 256 Vault-Desktop-macOS-arm64.zip`. On Windows use `Get-FileHash .\Vault-Desktop-Windows-x64.zip`. If you prefer to build locally, see [Build from source](#build-from-source).

## Try it in two minutes

1. Extract the ZIP. On macOS, move **Vault Desktop.app** to Applications and open it. On Windows the app is **VaultDesktop.exe**. Create a local passphrase of at least 12 characters.
2. Choose **New credential**. Select **DeepSeek** and **API Key**, name it **Chat completions**, and set the project to **Atlas** and environment to **Development**. Enter a dummy value and save.
3. Leave the app unlocked. Open a terminal in the extracted folder and run the commands below with Python 3. The [demo](examples/check_key.py) checks for a variable, prints only whether it is present and makes no network requests.

```sh
./vault-agent --help
./vault-agent run --provider deepseek --project Atlas --env dev --label "Chat completions" -- python3 examples/check_key.py
```

On Windows, use `.\vault-agent.exe` and `python` if that is how Python 3 is installed.

Review the program, arguments, working directory and field in the desktop prompt. Choose **Just once** and **Allow**. The demo should print `DEEPSEEK_API_KEY is available to this process.` Your parent shell stays unchanged.

![Vault showing a one-time request for a local Python application](docs/images/approval.png)

The approved program and its children can read, print or forward the key. Review their code and dependencies first. Vault passes through command output, so an agent can see anything the program prints.

## Install the Codex Skill

The [Skill](skills/vault-desktop/SKILL.md) teaches Codex how to select a credential, request approval and run a trusted command. It can also propose a new credential for you to review. Installing it grants no vault access.

From the extracted ZIP or a checkout of this repository, run **one command**. Python 3 is the only requirement for this offline installer.

```sh
python3 scripts/install-skill.py
```

On Windows use `py -3 scripts/install-skill.py`. The installer copies only the Skill into `$CODEX_HOME/skills/vault-desktop` (default `~/.codex/skills/vault-desktop`) and refuses to overwrite an existing copy.

<details>
<summary>Install directly from GitHub with the Codex skill installer</summary>

In Codex, ask the built-in installer to fetch the versioned directory.

```text
$skill-installer install https://github.com/jieyefriic/api-key-vault/tree/v0.1.9/skills/vault-desktop
```

Or use the built-in installer from a macOS terminal.

```sh
python3 "${CODEX_HOME:-$HOME/.codex}/skills/.system/skill-installer/scripts/install-skill-from-github.py" --repo jieyefriic/api-key-vault --ref v0.1.9 --path skills/vault-desktop
```

</details>

Put the **matching** `vault-agent` executable in a directory on your agent’s PATH, or tell Codex its full path. Restart Codex and try this in a project you trust.

> Use $vault-desktop to run `python3 app.py --mode dev` with the Atlas development key named Chat completions from DeepSeek. Let me approve it in Vault. Keep the key out of chat and logs.

## Everyday workflows

| Find the right key | Add a credential |
| :--- | :--- |
| <img src="docs/images/quick.png" alt="Quick lookup filtered to DeepSeek" width="380"> | <img src="docs/images/add.png" alt="Creating a credential with the environment menu open" width="610"> |
| Open Quick search from the menu bar or tray. Click a provider icon, choose an environment and copy the selected field. | Keep dev, test, staging and production separate. Open the provider’s key page, console or docs from the editor. |

- **351 providers plus Custom.** Browse AI, cloud, developer tools, finance, research and more. The [catalog](ui/catalog.js) and [management links](ui/provider-links.js) are bundled locally. Provider links open in your browser on demand.
- **Six credential types.** Store API keys, tokens, access key pairs, OAuth client credentials, logins and PEM certificate/private key pairs. PEM import checks the key pair and shows expiry. It does not establish certificate trust.
- **Six interface languages.** English, 简体中文, 繁體中文, 日本語, 한국어 and Español. Switch from the lock screen, main window or compact view.
- **Keyboard shortcuts.** Use ⌘ on macOS or Ctrl on Windows with K to search, N to add, Shift+C to copy a selected single value and L to lock.

All screenshots use fictional records in the English UI.

## CLI reference

`vault-agent` and `vault` in the same ZIP are identical. Use `vault-agent` to avoid collisions with HashiCorp Vault. Check that `vault-agent --help` starts with **Vault Desktop**. The app verifies the CLI binary, so update both together.

```sh
vault-agent list --provider deepseek --project Atlas --env dev
vault-agent run --provider deepseek --project Atlas --env dev --label "Chat completions" -- python3 app.py --mode dev
vault-agent run --id "$CREDENTIAL_ID" --field API_KEY --as SERVICE_TOKEN -- node app.js
```

| Command | What happens |
| --- | --- |
| `list` | Returns matching metadata as JSON. No values or preview fragments. A session grant covers all active metadata for the current directory. |
| `run` | Requires a unique match. Injects one field into the launched process. Use an ID from `list` for ambiguous matches, `--field` for multi-field records and `--as` to override the variable name. |
| `propose` | Reads a [JSON proposal](skills/vault-desktop/references/propose.md) from standard input. A new entry appears only after you accept it in Agent inbox. Existing entries are untouched. |
| `get` | **Prints plaintext.** Requires separate approval every time. Keep this out of agent workflows. |

Use **Agent access** to revoke grants. Session grants end on lock. Persistent run grants are stored locally and excluded from backups. Locking or revoking access cannot withdraw a value from an already running process.

If a request fails, unlock the app, check the CLI and desktop came from the same ZIP, and verify that the agent can use local IPC as the same OS user. Requests time out after two minutes. Check for side effects before retrying.

## Storage and recovery

![Vault Desktop lock screen with illustrative provider icons](docs/images/lock.png)

The vault combines your passphrase with a device key protected by macOS Keychain or Windows DPAPI. Credential values and metadata are encrypted together. Vault has no account recovery service. The target program handles its own API requests. Vault does not proxy traffic or track usage and balances.

Use **Back up vault** with a separate passphrase of at least 16 characters. Keep a copy off the device and test restoring into an empty vault. Backups include archived credentials and exclude pending proposals, grants and the device key. Losing the passphrase or device key without a usable backup can make the vault unrecoverable.

Read [Security and limitations](SECURITY.md) before using real credentials. This preview has not undergone an independent security audit.

## Build from source

Use an Apple Silicon Mac with Go 1.26.1 and Xcode Command Line Tools. The build signs the Mac app locally, cross-compiles Windows x64 and writes both ZIPs and checksums to `build/`. It does not register a login item or install the app.

```sh
go test -race -tags desktop,production ./...
go vet -tags desktop,production ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go vet -tags desktop,production ./...
bash build.sh
(cd build && shasum -a 256 -c SHA256SUMS)
```

With Playwright for Node.js and Chrome available, run `node ui-test.cjs` for the UI suite or `node ui-test.cjs --screenshots` to regenerate the English screenshots with mock data.

## Roadmap

- Validate Windows on real hardware, including DPAPI, WebView2, the tray, clipboard and sleep/resume.
- Improve distribution with signed releases, macOS notarization and clearer upgrade checks.
- Expand provider coverage and improve approval review for projects with many keys.
- Explore a separate Linux server edition with its own storage and access model.

These are plans. This release focuses on local development. To contribute, open an issue with your OS, version and a minimal example using dummy data. Use [private reporting](SECURITY.md#report-a-vulnerability) for security issues.

## License

[MIT](LICENSE) © 2026 jieyefriic. See [third-party notices](THIRD_PARTY_NOTICES.txt) and [icon sources](ui/LOGO-SOURCES.txt). Provider names and marks belong to their respective owners.
