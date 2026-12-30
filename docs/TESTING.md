# Testing & QA Evidence — Drone Play

Aligned with `AGENTS.md` QA gates (A–F). Evidence labels distinguish **reviewed**, **build verified**, **simulator tested**, and **hardware tested**.

## 1. Automated Verification Commands

```bash
# Web TypeScript typecheck, electrical/game unit tests, and offline production bundle
cd web && npm ci && npm run typecheck && npm test && npm run build

# Sync offline bundle into Android assets
./scripts/sync-web-to-android.sh

# Android JVM unit tests and Debug APK assembly
cd android && gradle testDebugUnitTest assembleDebug --no-daemon
```

## 2. QA Gate Status (`v0.3.1-mvp`, branch `feat/flush-pads-authentic-f405v4`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 158.43 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`versionCode 5`, `0.3.1-mvp`, local SHA-256 `dbc445727b0245ea6a0df0e7f281d12ed503baa0a72f59a8080fa74761bc23bc`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | 11/11 tests passed including flush PCB pad height assertions (`y <= size.y/2 + 0.01`), photo-audited SpeedyBee F405 V4 pad positions, and 1:1 FC-to-ESC 8-pin header alignment. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.3.0-mvp` → `v0.3.1-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 4 → 5); offline `localStorage` state compatible. |
| D — Integration | Browser 3D WebGL visual check (`390×844` angled Spread + zoomed Top view) | **PASS** | simulator tested | Zero console/page errors; verified wafer-thin flush ENIG gold pads never block PCB text at oblique angles, all 4 F405 V4 pad rows + 8-pin JST-SH (`T C M4 M3 M2 M1 V G`), BLS 55A ESC (`T C S4 S3 S2 S1 + -`, `M1–M4`, `BAT-`/`BAT+`), and unclipped `"STM32F405"` / `"SpeedyBee"` / `"F405 V4"` / `"55A · 4in1 · SpeedyBee"` silkscreens. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.3.1-mvp`) | **BLOCKED** | not tested on `v0.3.1-mvp` (previous `v0.3.0-mvp` ran on user's Android phone) | Re-verify `v0.3.1-mvp` on physical handset using checklist below before stable release. |
| F — Delivery | Versioned Debug APK (`0.3.1-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.3.1-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

## 3. Physical Android Smartphone Validation Procedure (Gate E — Required Before Stable Release)

1. **Install in Airplane Mode:**
   - Install `app-debug.apk` on an Android 8.0+ (API 26–35) smartphone via `adb install -r app-debug.apk`.
   - Enable **Airplane Mode** (Wi-Fi & Mobile Data OFF) and launch **Drone Play**.
   - **Pass criterion:** App launches directly into the 3D ESD workbench with zero blank screen, zero network prompts, and crisp pad labels.
2. **Touch Wiring & Haptics:**
   - In Level 1, tap `LIPO+` → `BAT+`, `LIPO-` → `BAT-`, `ESC VBAT` → `FC VBAT`, `ESC GND` → `FC GND`.
   - Confirm tactile vibration ticks on pad tap/solder, smooth 1-finger orbit and 2-finger pinch zoom.
3. **Fault & Safety Habit Verification:**
   - Intentionally wire `BAT+` → `BAT-`, run **Continuity** (confirm alarm beep + failure banner), keep **Smoke Stopper ON**, tap **POWER ON** (confirm safe trip + fault haptic), then test **Smoke Stopper OFF** (confirm 3D sparks/smoke plume), cut the short, and complete Level 1 with 3★ (`+125 coins`).
4. **Offline Persistence & Lifecycle:**
   - Purchase a Bench Shop item, rotate the phone between portrait and landscape (confirm session does not reset), background the app for 10 seconds, resume, and force-close/relaunch (confirm coins, unlocked Level 2, and equipped cosmetic persist offline).
