#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(go env GOOS)/$(go env GOARCH)" != darwin/arm64 ]]; then
  echo "Build on an Apple Silicon Mac with the native Go toolchain." >&2
  exit 1
fi
out="${VAULT_BUILD_DIR:-build}"
stage="$(mktemp -d /private/tmp/vault-desktop-build.XXXXXXXX)"
app="$stage/Vault Desktop.app"
mac="$app/Contents"
win="$out/windows-x64"
bundle="$stage/shared"
skill="skills/vault-desktop"
mkdir -p "$mac/MacOS" "$mac/Resources" "$win" "$bundle/scripts" "$bundle/examples" \
  "$bundle/$skill/agents" "$bundle/$skill/references" "$bundle/ui"
cp -X LICENSE THIRD_PARTY_NOTICES.txt "$bundle/"
cp -X ui/LOGO-SOURCES.txt "$bundle/ui/"
cp -X scripts/install-skill.py "$bundle/scripts/"
cp -X examples/check_key.py "$bundle/examples/"
cp -X "$skill/SKILL.md" "$bundle/$skill/"
cp -X "$skill/agents/openai.yaml" "$bundle/$skill/agents/"
cp -X "$skill/references/propose.md" "$bundle/$skill/references/"
cp -X Info.plist "$mac/"
cp -X Vault.icns "$mac/Resources/"
export COPYFILE_DISABLE=1
go build -trimpath -buildvcs=false -ldflags="-s -w" -o "$out/vault-agent" ./cmd/vault-agent
cp -X "$out/vault-agent" "$out/vault"
digest=$(shasum -a 256 "$out/vault" | cut -d' ' -f1)
go build -trimpath -buildvcs=false -tags desktop,production -ldflags="-s -w -X main.agentDigest=$digest" -o "$mac/MacOS/VaultDesktop" .
codesign --force --sign - "$app"
codesign --verify --strict "$app"
maczip="Vault-Desktop-macOS-arm64.zip"
winzip="Vault-Desktop-Windows-x64.zip"
(cd "$stage" && zip -Xqr "$maczip" 'Vault Desktop.app')
(cd "$out" && zip -Xq "$stage/$maczip" vault-agent vault)
printf 'Verified macOS app in %s\n' "$stage"

export GOOS=windows GOARCH=amd64 CGO_ENABLED=0
go build -trimpath -buildvcs=false -ldflags="-s -w" -o "$win/vault-agent.exe" ./cmd/vault-agent
cp -X "$win/vault-agent.exe" "$win/vault.exe"
digest=$(shasum -a 256 "$win/vault.exe" | cut -d' ' -f1)
go build -trimpath -buildvcs=false -tags desktop,production -ldflags="-H windowsgui -s -w -X main.agentDigest=$digest" -o "$win/VaultDesktop.exe" .
(cd "$win" && zip -Xq "$stage/$winzip" VaultDesktop.exe vault-agent.exe vault.exe)
for archive in "$maczip" "$winzip"; do
  (cd "$bundle" && zip -Xqr "$stage/$archive" LICENSE THIRD_PARTY_NOTICES.txt ui skills scripts examples)
  cp -X "$stage/$archive" "$out/"
done
(cd "$out" && shasum -a 256 "$maczip" "$winzip" > SHA256SUMS)
