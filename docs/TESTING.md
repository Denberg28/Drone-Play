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

## 2. QA Gate Status (`v0.6.0-mvp` — Drone Build, branch `feat/v0.5.1-corner-pads-motor-rev-ui-polish`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 176.92 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`Drone Build`, `versionCode 8`, `0.6.0-mvp`, local SHA-256 `f6f52e33f2d2b104208aee0e7690c79a45f950fe97e67c97c3d9e2d2cd86f0d9`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | **20/20 tests passed** covering all 61 SpeedyBee F405 V4 pads (including all 12 corner `G`/`5V`/`D1–D4` triplet pads beside all 4 M3 screw holes), 3-phase motor reversal parity (straight/cyclic vs. any 2 wires swapped), ESC `T`/`C`, RC Transmitter exercises, 14 tiered exercises, 18 Bench Shop items, and Master Reference Sample. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.5.0-mvp` → `v0.6.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 7 → 8); existing level IDs & offline `localStorage` state remain 100% compatible. |
| D — Integration | Browser 3D WebGL visual check (`390×844` Portrait Sandbox Top + Modals) | **PASS** | simulator tested | 0 console/page errors; visually verified Dark Blue (`#0F2A52`) & White theme, inline minimalist Drone Build emblem, Blueprint White 3D mat, all 12 corner `G`/`5V`/`D1–D4` triplet pads, symmetrical 2-row top ribbon, 3-strip bottom thumb dock, full-height `36px` single-row scrollable modal filter tabs, and zero side clipping across all 4 motors + `CW`/`CCW` rings in `390×844` Top view. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.6.0-mvp`) | **BLOCKED** | not tested on `v0.6.0-mvp` (previous builds ran on user's Android phone) | Re-verify `v0.6.0-mvp` on physical handset using checklist below before stable release. |
| F — Delivery | Versioned Debug APK (`0.6.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.6.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
