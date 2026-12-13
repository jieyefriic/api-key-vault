# Security and limitations

## Report a vulnerability

Please use [GitHub private vulnerability reporting](https://github.com/jieyefriic/api-key-vault/security/advisories/new). Include the version, OS, expected behavior, impact and steps using fictional data. Keep real credentials, passphrases, vault files, backups, unredacted screenshots and command output out of reports, including private ones. If a live key was exposed, revoke it with its provider.

## What this preview protects

API Key Vault is a local development tool. It has not undergone an independent security audit. **The Windows build has not been tested on Windows.** Use disposable credentials for evaluation.

- **Storage.** The [vault](internal/vault/store.go) derives key material from the local passphrase with Argon2id (64 MiB, three iterations, parallelism two), combines it with a random device key using HMAC-SHA256 and encrypts credential records and metadata with AES-256-GCM. The header is authenticated. File size and timestamps remain visible.
- **Device key.** The macOS implementation uses a non-synchronizing Keychain item. Windows wraps the key with current-user DPAPI. Vault files live in `~/Library/Application Support/Vault Desktop` or `%LOCALAPPDATA%\Vault Desktop`. Keep this directory local. Copying it alone is insufficient for recovery.
- **Backups.** [Encrypted exports](internal/vault/backup.go) depend on the separate backup passphrase. Protect that passphrase independently. Restore into an empty vault. The optional legacy macOS migration has a temporary device-only state until owner verification and passphrase setup. Imported plaintext files remain on disk.
- **Local transport.** The app uses a Unix domain socket on macOS or a named pipe on Windows. The desktop checks the CLI executable digest against the build. This does not authenticate the person or agent running it. There is no Vault HTTP listener.
- **Approvals.** Prefer one-time grants. Reusable run grants match the credential, field, variable, directory, program and [command fingerprint](internal/bridge/protocol.go). Changes in a dependency, runtime input or external service can change behavior without changing the fingerprint. Avoid persistent grants for shells, interpreters accepting arbitrary input and programs from untrusted directories.
- **Inbox.** [Proposals](internal/vault/agent.go) use ML-KEM-768 and AES-GCM. Local processes can submit them while the initialized vault is locked. The sender is unauthenticated. Verify the request ID, source and fields before accepting. This mechanism does not upgrade the cryptography of any stored API key or certificate.

## Limits

An approved program receives a plaintext field in its environment. Descendants can inherit it. Terminal output, logs and crash reports can expose values. The CLI forwards program output without redaction. Never pass credentials as command arguments. Revocation affects future requests only.

The desktop locks after five idle minutes. While unlocked, eligible API keys show four characters at each end. Copying puts plaintext on the clipboard. The app attempts to clear unchanged content after 30 seconds. Clipboard managers can keep their own copies. PEM export creates plaintext files.

The design assumes a trusted OS account, app, CLI, project and dependencies. It cannot protect against malware controlling that account, reading unlocked memory, replacing programs or rolling back local files. A checksum published alongside an archive can detect corrupted downloads. It does not establish publisher identity.
