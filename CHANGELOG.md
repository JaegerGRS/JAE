# Changelog

## 0.3.0 - 2026-09-28
- Introduced JAE Pro licensing: offline Ed25519-signed license keys with a License page for activation, Free/Pro feature gating (internet research, model choice, portable USB storage, backup export, supporter badge), and owner-side key minting tools under scripts/license-tools.
- Wired the Ko-fi supporter URL from config into the supporters endpoint.
- Aligned release version to 0.3.0 across the desktop app, backend package, and Tauri bundle metadata.
- Fixed the model manifest to point at real HuggingFace model repositories with verified SHA256 checksums, enabling working model downloads with integrity validation.
- Hardened the Tauri content security policy: self-origin assets only, inline styles for theming, GitHub avatars for the supporters page, and WebView IPC without any application network surface.
- Upgraded the tag-triggered release workflow to verify the tag against VERSION, run backend tests, build the Windows MSI, and publish it to a public GitHub Release with changelog notes.
- Added a proprietary LICENSE file surfaced alongside the EULA for public distribution.
- Expanded documentation with a public shipping guide covering prerequisites, release tagging, and post-install steps.

## 0.2.3 - 2026-09-08
- Refined the Chat experience with an image-inspired JAE studio layout that keeps real model routing, streaming, and voice flows in place.
- Added a live right-side operational panel for system readiness and task-based model suggestions.
- Strengthened JAE branding and explicit Tauri desktop runtime messaging in the app shell.
- Reduced repository clutter to a focused script/workflow set for app delivery and GitHub updates.
- Simplified docs and update metadata to align with the Tauri desktop shipping path.

## 0.1.0 - 2026-09-08
- Initial Milestone 1 foundation.
- FastAPI backend with hardware detection, tier selection, model manifest loading, model selection, health/system/models/settings/chat APIs, and SSE streaming.
- React + TypeScript frontend with Chat/System/Models/Backup/Settings MVP pages.
- SQLite schema and local persistence.
- Windows scripts for install/dev/start/stop/restart/status/diagnose/update/restore.
- Initial tests for core backend modules.

## 0.2.0 - 2026-09-08
- Encrypted backup service (create, verify, restore) and backup API endpoints.
- Model download manager with progress tracking, cancellation, and checksum validation.
- Dashboard integration for backup controls and model file download workflow.
- Unit tests for backup roundtrip and model download integrity.
- Signed backup metadata (HMAC-SHA256) validation.
- Encrypted backup export endpoint and dashboard export action.

## 0.2.1 - 2026-09-08
- Added configurable model download queue with max concurrency control.
- Added persistent download job state and interrupted-job recovery markers.
- Added model download jobs API endpoint and dashboard job history table.
- Added backend tests for queueing and state recovery behavior.

## 0.2.2 - 2026-09-08
- Completed full linked app shell for all major control panel sections.
- Unified product branding as JAE AI across app surfaces.
- Fixed CORS for preview and dev frontend ports.
- Replaced deprecated FastAPI startup/shutdown event hooks with lifespan.
- Replaced datetime.utcnow defaults with timezone-aware UTC timestamps.
- Applied high-contrast black-and-white dark theme with subtle white accents for night use.
