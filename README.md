# JAE

JAE (Jaeger Adaptive Engine) is a private local-first AI desktop app built with Tauri.

## Focus
- Native Windows desktop app delivery through Tauri and MSI.
- Local inference and local data by default.
- Native Tauri IPC with a private Python stdio bridge; JAE does not expose an application web server or self-hosted API.
- GitHub as the source/release/update pipeline for the app code.

## Requirements
- Windows 10/11
- Python 3.12+
- Node.js 20+
- npm

## Quick Start
1. Run `scripts/install.ps1`
2. Run `scripts/run-desktop.ps1`

## Hard Purge Workspace
Run `scripts/clean-workspace.ps1` to remove local generated artifacts and runtime leftovers:
- removes local virtual env and node modules
- removes build output and cache folders
- removes local backup snapshot files
- purges local `data/` contents while preserving `data/.gitkeep`

## Development
1. Run `scripts/dev.ps1`
2. Use the Tauri desktop window for development
3. Tauri manages the local Python bridge automatically; it communicates over standard input/output with no listening application port.
4. The Vite development server is pinned to `127.0.0.1:5173` only to load development assets into Tauri's WebView. It is not an API or self-hosted JAE service.
5. `scripts/dev.ps1` launches one clean dev session and exits when you close it.
6. Use `scripts/dev.ps1 -RestartOnCrash` only if you intentionally want auto-restart behavior.

## Local AI In VS Code
- JAE uses the local Ollama service at `http://127.0.0.1:11434` and does not require a paid API key.
- The configured coding model is `qwen2.5-coder:3b`.
- Verify the model with `ollama list`.
- Verify generation with `ollama run qwen2.5-coder:3b "Reply with runtime-ok"`.
- For a VS Code AI extension that supports Ollama, select provider `Ollama`, endpoint `http://127.0.0.1:11434`, and model `qwen2.5-coder:3b`.
- JAE's own native desktop app uses the same local model through its private Python bridge.

## Build MSI (local)
1. Run `scripts/build-tauri-msi.ps1`
2. MSI output path: `frontend/src-tauri/target/release/bundle/msi/`

## Release to the Public
JAE is distributed through GitHub Releases as a Windows MSI.

Release checklist:
1. Confirm `VERSION`, `frontend/src-tauri/tauri.conf.json`, `frontend/src-tauri/Cargo.toml`, and `frontend/package.json` all carry the same version number.
2. Add a changelog entry for the version in `CHANGELOG.md` (these notes become the GitHub Release body).
3. Commit and push to `main`, then tag: `git tag v0.3.0 && git push origin v0.3.0`.
4. The `Build Tauri MSI` workflow verifies the tag matches `VERSION`, runs backend tests, builds the MSI on Windows, and publishes a GitHub Release with the MSI attached.
5. Confirm the release appears under the repository's Releases page with the MSI downloadable.

Users install by downloading the MSI from the latest release, running it, and launching JAE from the Start menu. Model downloads and voice/research features are opt-in and disabled by default per the EULA.

## Monetization (JAE Pro)
JAE is free for everyone; optional Pro features (internet research, model choice, portable USB storage, backup export, supporter badge) are unlocked by offline license keys signed with Ed25519. No license server exists and the app never phones home.

One-time setup on the owner machine:
1. Generate the signing keys: `.venv\Scripts\python.exe scripts\license-tools\generate-keys.py`
2. Paste the printed `PUBLIC_KEY_B64` value into `backend/licensing/public_key.py`.
3. Keep `secrets/jae-license-private-key.pem` safe and backed up. The `secrets/` folder is git-ignored and never ships in the MSI.

Selling a license (suggested channel: your existing Ko-fi at ko-fi.com/Jaethetech):
1. Customer pays on Ko-fi; you receive the order notification.
2. Mint the key: `.venv\Scripts\python.exe scripts\license-tools\mint-license.py --owner "Customer Name" --tier PRO --note "Ko-fi order #1234"`
3. Send the printed key string to the customer.
4. The customer pastes it into JAE's License page; verification happens locally against the embedded public key.

Every minted key is recorded in `secrets/licenses/ledger.csv` with a saved copy of the key text.

### Suggested pricing for a $2,500/month target
| Product | Price | Sales needed / month |
|---|---|---|
| JAE Pro (lifetime) | $39 | ~65 sales |
| JAE Pro (annual) | $19/yr | ~130 sales |
| Mixed (40 lifetime + 50 annual) | - | ~90 orders (~3/day) |

Ko-fi's fee is ~5% on shop sales, so roughly 95% of revenue is retained. Pair the License page with a Ko-fi "shop item" and a supporters wall (already built into the app) for social proof. The free edition stays fully usable so word of mouth keeps the top of the funnel wide.

## GitHub Update Pipeline
- CI validation: `.github/workflows/ci.yml`
- Hourly health validation: `.github/workflows/hourly-health-check.yml`
- Windows MSI release build: `.github/workflows/build-tauri-msi.yml`
- Local validated push helper: `scripts/sync-validate-push.ps1`

Use for validated updates:
`scripts/sync-validate-push.ps1 -CommitMessage "feat: app update"`

## Script Set (Kept)
- `scripts/clean-workspace.ps1`
- `scripts/install.ps1`
- `scripts/dev.ps1`
- `scripts/run-desktop.ps1`
- `scripts/build-backend-runtime.ps1`
- `scripts/build-tauri-msi.ps1`
- `scripts/sync-validate-push.ps1`

## Notes
- Model manifest: `config/models.yaml`
- Supporters config: `config/supporters.json`
- Runtime data remains local and is not used as a cloud inference backend.
- Downloaded GGUF weights live in the per-user app-data `runtime/data/models` folder, not in the MSI or Program Files; Models shows folder, disk usage, download progress, and uninstall actions.
- Model downloads are opt-in per model and checksum-verified; voice/research remain user-controlled.
- The app is native-only: the WebView calls Tauri commands, which use a private local Python process without network binding.
