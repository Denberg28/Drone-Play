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

## 2. QA Gate Status (`v0.11.0-mvp` — Drone Build, branch `feat/v0.11-obstacle-aware-fpv-routing`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html` 33.58 kB, CSS 43.21 kB, JS 837.62 kB / 212.77 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`Drone Build`, `versionCode 13`, `0.11.0-mvp`, local SHA-256 `be086f3d24022e566d397547a99bafb0daaa21bc68ef4a2714d7c373da22e34b`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `virtualMspFc.test.ts`, `levels.test.ts`, `wireRouter3D.test.ts`) | **PASS** | simulator tested | **32/32 tests passed** including deterministic 3D geometric collision assertions proving zero FC/ESC PCB piercing, zero standoff clipping, XT60-below-FC separation, and zero foreign component penetration across all 13-part Master Reference wires in both Spread & Stack. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`, `MspBridgeServerTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only WebView allowlist and `MspBridgeServer` RFC 6455 WebSocket + raw TCP MSP relay. |
| C — Regression | `v0.10.0-mvp` → `v0.11.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 12 → 13); all Betaflight Studio, Live MSP Bridge, UT136B+, Exam, and progression flows preserved. |
| D — Integration | Browser 3D WebGL visual QA (`390×844` Portrait — Close Rear-Side 3/4 Stack Wire Clearance & Symmetrical Brand Logo) | **PASS** | simulator tested | 0 console/page errors; visually verified in `final_step_231.png`: clean open inter-board air cavity, ESC↔FC ribbon looping behind FC without piercing ESC or FC, flat XT60 + 1000µF Cap leads routed cleanly below FC with zero overlap, parallel ELRS bundle, and crisp symmetrical HUD logo. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.11.0-mvp` Stack routing & unclipped launcher icon) | **BLOCKED** | not tested on `v0.11.0-mvp` (`v0.10.0-mvp` tested by user on Android phone) | Verify `v0.11.0-mvp` on physical Android handset (unclipped launcher/installer icon + Stack wire angles) before stable release. |
| F — Delivery | Versioned Debug APK (`0.11.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.11.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
