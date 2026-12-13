---
name: vault-desktop
description: Use the local Vault Desktop CLI on macOS or Windows when the user wants to find an API key, run a trusted program with a stored credential, or propose adding one to Vault Desktop. 适用于用本机 Vault 的 Key 运行程序、查找凭据或申请新增。 Excludes HashiCorp Vault.
---

# Vault Desktop

Prefer `vault-agent run` for authenticated commands. Keep the value out of the conversation, shell arguments, files, and logs. A credential approval covers only the credential. Respect the user's scope for network calls, costs, and changes.

## Select and run

1. Check `vault-agent --help` for “Vault Desktop” before using it. If only the alias `vault` is available, verify that `vault --help` identifies Vault Desktop before substituting it. Never use a different product with the same name. Windows uses the corresponding .exe. Never install, upgrade, or change PATH just to resolve a mismatch.
2. Work in the intended project directory. Inspect the target program, its destination and expected environment variable. Avoid commands that dump the environment, trace headers, echo secrets or forward them to an unintended endpoint.
3. If the selector is known, run directly. Otherwise narrow the metadata query, for example `vault-agent list --provider deepseek --env dev`. JSON entries have ID, Provider, Label, Project, Env, Kind and Fields. Use exact saved project and label spelling. If multiple entries still fit, ask which one to use. Never silently substitute production for development.
4. Run the trusted entry point after `--`. For example, `vault-agent run --provider deepseek --env dev -- python3 app.py` sets DEEPSEEK_API_KEY for the child. To select by ID and override the variable, use `vault-agent run --id ID --as SERVICE_TOKEN -- node app.js`, replacing ID with the selected ID. Use the program's actual variable. A multi-field entry needs an explicit `--field` from Fields. One invocation supplies one field. If the program needs more, explain the limitation instead of extracting extra values.
5. Let the user approve in the desktop window. Use the narrowest grant that meets the request. Do not click approval controls for them. Report the outcome without reproducing sensitive output.

## Boundaries and recovery

- Locked vault: ask the user to unlock locally. Retry after unlock. Never ask for the passphrase. If approval was denied or timed out, stop. If the child may have performed a billable or mutating action, verify the result before retrying.
- Connection unavailable: check the matching desktop version, same OS user, and local IPC access. If a sandbox blocks the connection, request permission only for the specific command through the host's approval mechanism. Do not weaken the sandbox or read vault files.
- `vault-agent get` writes plaintext to stdout. Never use it as a workaround or to inspect a secret in agent output. If the user needs the literal value, direct them to Copy in Vault Desktop.
- To add a new credential at the user's request, prefer the desktop form. For automation, see [the proposal format](references/propose.md). No existing entry is updated by a proposal.
