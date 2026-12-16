# Requirements & Progress Tracker

Living specification for **Redragon Web Controller**. Updated as requirements evolve, hardware behavior is verified, and features are implemented.

**Status Legend:**
* `[ ]` Planned
* `[~]` In Progress
* `[x]` Done
* `[-]` Deferred / Out of Scope

---

## 1. Platform, Stack & Hosting

* `[x]` **R1.1 — 100% Client-Side Static App:** Zero backend services, zero native installers, zero companion daemons. Builds to static HTML/CSS/JS suitable for self-hosting (GitHub Pages, Cloudflare Pages, Nginx/Caddy, or `localhost`).
* `[x]` **R1.2 — Vanilla TypeScript + HTML + CSS:** No UI framework runtime (no React/Vue/Angular); Vite + TypeScript used strictly for type-safe compilation, modular bundling, and local dev server.
* `[x]` **R1.3 — WebHID Support Detection:** Detect `navigator.hid` availability on load and show a clear, actionable message if opened in an unsupported browser (Firefox/Safari), non-HTTPS context, or policy-blocked environment.
* `[x]` **R1.4 — Multi-Keyboard Driver Architecture:** Clean driver & layout separation (`src/drivers/sinowealth-k631`, `src/drivers/evision-k530`, `src/layouts/k631-65.ts`, `src/layouts/k530-60.ts`) powering a shared UI.
* `[ ]` **R1.5 — Offline / PWA Support (Nice-to-Have):** Optional service worker / web manifest so the static site can be cached offline after first load.

---

## 2. Safety & Hardware Diagnostics

* `[x]` **R2.1 — Strictly Safe HID Operations:** Never send bootloader, ISP, or firmware-flashing commands. Only interact with lighting/configuration reports.
* `[x]` **R2.2 — Read-Modify-Write Flash Persistence:** Before writing to persistent onboard flash (e.g., SinoWealth Report `0x06`), read the current page, verify expected headers/lengths, mutate only known lighting bytes, and preserve all unrelated bytes (keymaps, macros, calibration).
* `[x]` **R2.3 — Raw Flash Backup & Restore:** Snapshot the keyboard's initial flash settings page in memory upon connect, with an option to download the raw backup file before making persistent changes.
* `[x]` **R2.4 — Built-in HID Inspector & Debug Drawer:** Read-only UI panel showing connected `HIDDevice` metadata, all `collections` (usagePage, usage, input/output/feature report IDs and byte lengths), and a toggleable hex packet log. Essential for verifying K631 descriptors and onboarding the K530W-RGB.

---

## 3. Phase 1 — Core Hardware RGB Control (`Castor Pro K631RGB-PRO-BRW`)

* `[x]` **R3.1 — Identify Hardware USB/HID Topology:** Confirmed `VID 0x258A / PID 0x0049 (REV_0109)`, `MI_00` boot keyboard, `MI_01` vendor-defined collections `Col03/Col05/Col06/Col08` on `Usage Page 0xFF00 / Usage 0x0001`.
* `[x]` **R3.2 — WebHID Connection Flow:** Prompt user with `navigator.hid.requestDevice()` filtered to supported keyboards, open the device, auto-reconnect previously granted devices via `navigator.hid.getDevices()`, and handle physical unplug (`disconnect`) cleanly.
* `[x]` **R3.3 — Live Descriptor & Read Verification:** Verified in Chromium WebHID on live Castor Pro: 5 collections (`Col #2`: Feature `0x05` 5B, `Col #3`: Feature `0x06` 1031B, `Col #4`: Feature `0x08` 381B). Implemented 2-step `0x05 -> 0x06` mailbox read handshake.
* `[x]` **R3.4 — Built-in Hardware RGB Effects:** Verified on live hardware — all 20 onboard effects, 7-color firmware palette + Multicolour, brightness (0..4), and speed (0..4).
* `[x]` **R3.5 — Onboard Persistence:** Verified on live hardware including USB power cycle (`0xC600` read-modify-write with `5A A5` check and byte-for-byte read-back verification).
* `[x]` **R3.6 — Sync UI With Current Keyboard State:** Verified on live hardware — automatic sync on connect + manual "Sync From Board".
* `[ ]` **R3.7 — 2.4 GHz Dongle Check (Exploratory):** Test whether the K631 Pro's 2.4 GHz USB receiver exposes a compatible VID:PID and feature reports, and document/support if viable.

---

## 4. Phase 2 — Interactive Per-Key RGB & Presets

* `[x]` **R4.1 — Visual 65% Keyboard Renderer (K631 Pro):** Accurate, interactive 68-key Castor Pro layout (`src/layouts/k631-65.ts` + `src/ui/keyboard-view.ts`), reflecting live key colors via direct CSS variable updates.
* `[x]` **R4.2 — Per-Key Painting Tools:**
  * Click to paint a single key; click-and-drag to brush across keys; right-click to erase.
  * Multi-select helpers (All, WASD, Arrows, Numbers, Modifiers, Clear).
  * Color picker with hex display, 12 quick swatches, Eraser, and Eyedropper.
  * Non-destructive **0%–100% brightness slider (10% increments)** via RGB channel scaling on both keyboards (persisted in presets), while Hardware Effects retains each chip's native 5-step hardware brightness (`0–4`).
  * Undo / Redo for painting edits.
* `[x]` **R4.3 — Persistent Onboard Custom Per-Key Profile:** Verified on live hardware including USB power cycle — 24-bit planar RGB flash write (`0xCC00`/`0xD000`) + Self-Define activation (`0xC600`) with read-back verification.
* `[x]` **R4.4 — Live Direct Mode (Volatile Buffer):** Verified on live hardware — throttled live streaming to Report `0x08` (`0A 7A 01` + 126 RGB slots) with zero flash wear.
* `[x]` **R4.5 — Preset Management:**
  * Save, load, and delete named lighting presets in `localStorage` (plus 3 built-in starter presets).
  * Export presets to `.json` and import `.json` presets.

---

## 5. Phase 3 — Additional Keyboards (`Draconic K530W-RGB` & `Kumara K552RGB-1`)

* `[x]` **R5.1 — Draconic Live Hardware Discovery:** Verified `Draconic` via Windows PnP: `VID 0x0C45 / PID 0x5004 (REV_0114)`, `MI_00` boot keyboard, `MI_01 / Col04` vendor-defined collection on `Usage Page 0xFF1C / Usage 0x0092`.
* `[x]` **R5.2 — Stock-Firmware EVision/Sonix Driver:** Verified on live hardware — EVision Report `0x04` Output/Input driver (`0x01`/`0x02`/`0x05`/`0x06`/`0x10`/`0x11`) with 19 hardware modes, 24-bit color, direction, rainbow, and per-key Custom Mode (`0x14`), preserving Bluetooth.
* `[x]` **R5.3 — Visual 60% Keyboard Layout (K530W-RGB):** Verified all 61 keys on live hardware (`src/layouts/k530-60.ts`, including bottom-row indices `105, 106, 107, 111, 114, 115, 117, 118`).
* `[x]` **R5.4 — Shared UI Parity:** Verified on live hardware across Hardware Effects, Per-Key Studio (with 10%-step brightness scaling), Presets, and Inspector tabs.
* `[x]` **R5.5 — Kumara (`K552RGB-1`) Descriptor Discovery:** Verified via live WebHID Inspector JSON: `VID 0x0C45 / PID 0x5004` (`productName: "USB DEVICE"`), `Usage Page 0xFF1C / Usage 0x0092`, Report `0x04` (63B Output + 63B Input) — identical EVision protocol to Draconic.
* `[~]` **R5.6 — Visual 87-Key TKL Layout & Auto-Detection (K552RGB-1):** Implemented 87-key TKL layout (`src/layouts/k552-tkl.ts`, verified against OpenRGB `matrix_map` & SonixQMK `k552/rev2/config_led.c`), `productName` auto-detection, one-click EVision layout switcher, and starter presets — ready for live test on brother's Kumara.

---

## 6. Deferred / Out of Scope

* `[-]` **D1 — Macros & Macro Recording:** Explicitly deferred; focus is RGB lighting control.
* `[-]` **D2 — Key Remapping & Fn-Layer Editing:** Deferred (higher protocol complexity and risk of misconfiguring keymaps; can be revisited later if desired).
* `[-]` **D3 — Firmware Flashing / Bootloader Access:** Permanently out of scope to eliminate bricking risk.
* `[-]` **D4 — Bluetooth Configuration:** Not supported due to OS/hardware HID restrictions over BLE.

---

## 7. Hardware Verification & Decision Log

| Date | Item | Status / Finding |
| :--- | :--- | :--- |
| 2026-12-16 | Transport API | Selected **WebHID** over WebUSB (zero driver install, no admin needed, preserves typing). |
| 2026-12-16 | Frontend Stack | Selected **Vanilla TypeScript + HTML + CSS** (built with Vite into static assets). |
| 2026-12-16 | Scope | Committed to **Phase 1 (Hardware RGB)** + **Phase 2 (Per-Key & Presets)** for Castor Pro first, then **Phase 3 (Draconic K530W-RGB)**. Macros deferred. |
| 2026-12-16 | Castor Pro (`K631RGB-PRO-BRW`) PnP Inspection | Confirmed `VID_258A&PID_0049&REV_0109`, SinoWealth 8051; `MI_01` exposes 4 vendor-defined collections (`Col03/05/06/08`) on `UP:FF00 / U:0001`. |
| 2026-12-16 | Castor Pro WebHID Descriptor Check | **Verified live in Chromium:** `Col #0` Consumer (`0x02`, 2B input), `Col #1` Vendor (`0x03`, 3B input), `Col #2` Vendor (`0x05`, 5B feature — SET mailbox), `Col #3` Vendor (`0x06`, 1031B feature — 1 KB page transfer), `Col #4` Vendor (`0x08`, 381B feature — SET volatile LED frame). |
| 2026-12-16 | Castor Pro Live RGB Write & Power-Cycle Test | **Verified live:** Windows WebHID `0x83` settings read returns 262B (`06 83 C6 ...`); fixed parser to handle 262B & 1032B replies. Live Direct Mode (`0x08`), Hardware Effects (`0xC600`), and Persistent Per-Key (`0xCC00`/`0xD000`) all work and survive USB unplug/replug. |
| 2026-12-16 | Draconic (`K530W-RGB`) Live RGB & Per-Key Test | **Verified live:** Hardware modes (19 effects, 24-bit RGB, direction, rainbow) and all 61 per-key LEDs work on stock firmware (`Space=111, RAlt=114, Fn1=115, Fn2=117, RCtrl=118`). Added 0–100% (10% step) non-destructive per-key brightness slider for both keyboards. |
| 2026-12-16 | UI Typography & Toast Polish | Bundled self-hosted `Chakra Petch` (headings), `Public Sans` (UI), and `IBM Plex Mono` (mono/hex) via Fontsource; replaced inline banner with floating bottom-right toast stack (zero layout shift). |
| 2026-12-16 | Kumara (`K552RGB-1`) WebHID Discovery | **Verified via Inspector JSON:** `0x0C45:0x5004` (`"USB DEVICE"`), `UP 0xFF1C / U 0x0092`, Report `0x04` 63B Output/Input — identical EVision protocol to Draconic. Added 87-key TKL layout (`k552-tkl.ts`), auto-detect, and EVision layout switcher. |
