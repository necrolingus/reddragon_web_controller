# Redragon Web Controller

A **100% client-side, zero-install, self-hostable** web application for controlling RGB lighting on Redragon mechanical keyboards directly from a browser using the **WebHID API**.

Built so you never need to install proprietary Windows-only vendor software (especially useful on locked-down work laptops, Linux, macOS, or quick adjustments on any machine).

> See [requirements.md](./requirements.md) for the live requirements checklist, phased roadmap, and verification log.

---

## Supported & Planned Keyboards

| Model | Layout | MCU / Chipset | USB VID:PID | Protocol Family | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Redragon Castor Pro** (`K631RGB-PRO-BRW`) | 65% (68 keys) | SinoWealth 8051 | `0x258A:0x0049` *(verified)* | SinoWealth HID Feature Reports (`0x05`/`0x06`/`0x08`) | Verified Live |
| **Redragon Draconic** (`K530W-RGB`) | 60% (61 keys) | EVision VS11K09A-1 / Sonix SN32F248B | `0x0C45:0x5004` *(verified)* | EVision / Sonix Stock HID (`0x04` Output/Input) | Verified Live |
| **Redragon Kumara** (`K552RGB-1`) | TKL (87 keys) | EVision / Sonix SN32 | `0x0C45:0x5004` *(verified)* | EVision / Sonix Stock HID (`0x04` Output/Input) | Ready for Live Test |

Because these two keyboards use completely different microcontrollers and binary protocols, the app is designed around a **pluggable keyboard driver architecture**, making it straightforward to add more Redragon models over time.

---

## Why WebHID (and Not WebUSB)?

* **No driver replacement / no admin rights:** WebUSB on Windows requires replacing the standard HID driver with WinUSB (e.g., via Zadig), which needs admin privileges and breaks normal typing. **WebHID** communicates through the OS's native HID driver (`hidclass.sys` on Windows) exclusively on vendor-defined HID collections (`Usage Page 0xFF00`+), leaving standard keyboard input (`Usage Page 0x01 / Usage 0x06`) completely untouched.
* **100% static client-side:** No backend server, no native companion daemon, no Electron wrapper.

### Browser, OS & Connectivity Requirements

* **Supported Browsers:** Chromium-based desktop browsers (Google Chrome, Microsoft Edge, Brave, Opera). Firefox and Safari do not support WebHID.
* **Secure Context Required:** WebHID is only exposed over `https://` or `http://localhost` (opening `index.html` directly via `file://` will not expose `navigator.hid`).
* **Wired USB Connection:** WebHID works over a direct wired USB-C connection. Bluetooth does not expose the proprietary HID configuration reports. *(2.4 GHz RF dongle support for the K631 Pro is TBD and may use a different PID or restrict feature reports.)*
* **Windows & macOS:** Works out of the box with no extra setup.
* **Linux:** Requires a `udev` rule granting user access to the keyboard's `hidraw` node, e.g.:
  ```udev
  # SinoWealth (Castor Pro K631 Pro)
  SUBSYSTEM=="hidraw", ATTRS{idVendor}=="258a", ATTRS{idProduct}=="0049", MODE="0660", TAG+="uaccess"
  ```
* **Enterprise / Work Laptops:** Corporate browser policies (`DefaultWebHidGuardSetting`) can disable WebHID. Even if blocked on a work machine, configuring the keyboard's **onboard memory** from any personal machine persists the lighting across PCs and wireless modes.

---

## Hardware & Protocol Technical Reference

### 1. Redragon Castor Pro (`K631RGB-PRO-BRW`)

#### Verified USB / HID Topology (Windows PnP)
Captured directly from a connected `K631RGB-PRO-BRW`:
* **USB ID:** `VID_258A&PID_0049&REV_0109` (`Gaming Keyboard`)
* **Interface 0 (`MI_00`):** Standard Boot Keyboard (`UP:0001 / U:0006`) — remains bound to Windows keyboard input.
* **Interface 1 (`MI_01`):** Composite HID interface with 8 top-level collections:
  * `Col01`: System Control (`UP:0001 / U:0080`)
  * `Col02`: Consumer Control (`UP:000C / U:0001`)
  * `Col03`: **Vendor-Defined (`UP:FF00 / U:0001`)**
  * `Col04`: NKRO Keyboard (`UP:0001 / U:0006`)
  * `Col05`: **Vendor-Defined (`UP:FF00 / U:0001`)**
  * `Col06`: **Vendor-Defined (`UP:FF00 / U:0001`)**
  * `Col07`: Mouse (`UP:0001 / U:0002`)
  * `Col08`: **Vendor-Defined (`UP:FF00 / U:0001`)**

> **Chromium on Windows Note:** Since Chrome 89, Chromium aggregates top-level collections belonging to the same USB interface (`MI_01`) into a single `HIDDevice` object, automatically blocking protected system collections (`0x0001/0x0006`, `0x0001/0x0002`) while exposing the `0xFF00` vendor-defined collections and their feature reports.

#### SinoWealth `258A:0049` Feature Report Protocol
Documented by community reverse-engineering efforts (e.g., the `k631` Linux/OpenRGB suite and SinoWealth utilities). Exact descriptor sizes and page byte offsets will be confirmed live via the built-in HID Inspector before writing to flash.

| Report ID | Direction / Type | Expected Size* | Purpose |
| :--- | :--- | :--- | :--- |
| `0x05` | Feature Report | ~5 bytes | Short control commands (e.g., select/request a specific flash page or state) |
| `0x06` | Feature Report | ~1031 bytes | Read/write 1 KB persistent onboard flash configuration page (hardware RGB modes, brightness, speed, direction, colors, profiles, custom static per-key map) |
| `0x08` | Feature Report | ~381 bytes | Volatile live per-key LED frame buffer (~126 RGB slots) for Direct Mode streaming without flash wear |

*\*Note on WebHID sizing: In `device.sendFeatureReport(reportId, data)`, the `reportId` is passed as the first argument and **must not** be prepended to `data`. Payload byte lengths must match the exact report size declared in `device.collections`.*

#### Safety Guardrails (Critical for SinoWealth MCUs)
SinoWealth 8051 microcontrollers also expose low-level firmware/bootloader flash paths that can brick a keyboard if written improperly. This project enforces strict safety rules:
1. **No firmware flashing or bootloader commands** — ever. Only lighting/config reports (`0x05`, `0x06`, `0x08`) are implemented.
2. **Read-Modify-Write for Flash (`0x06`):** Always read the existing 1 KB page from the device, validate its structure/magic bytes, modify only known lighting offsets, and write back.
3. **Automatic Backup:** Snapshot the raw initial flash page in memory (and allow downloading it as a `.bin`/`.json` backup) before any first write.
4. **Flash Wear Protection:** Live color dragging and animated previews use volatile Direct Mode (`0x08`) or local UI preview, committing to flash (`0x06`) only when explicitly applied/debounced.

---

### 2. Redragon Draconic (`K530W-RGB`) & Kumara (`K552RGB-1`)

#### Verified USB / HID Topology
Both boards share the stock EVision / Sonix `0x0C45:0x5004` protocol on **`Usage Page 0xFF1C / Usage 0x0092`** (Report `0x04`, 63-byte Output & Input payloads):
* **Draconic (`K530W-RGB`):** `VID_0C45&PID_5004` (`productName: "Draconic"`), 61-key 60% ANSI layout (bottom-row LEDs: `105, 106, 107, 111, 114, 115, 117, 118`).
* **Kumara (`K552RGB-1`):** `VID_0C45&PID_5004` (`productName: "USB DEVICE"`), 87-key TKL ANSI layout (`Esc=0`, `F1..F12=1..12`, `PrtSc/ScrLk/Pause=14..16`, `Space=108, RAlt=109, Fn=110, Menu=111, RCtrl=113, Up=99, Left/Down/Right=119..121`).
* **Auto-Detection + Manual Switcher:** The app distinguishes `Draconic` vs `Kumara` via `productName` and also offers a one-click **EVision Layout** toggle (`Draconic 60%` | `Kumara K552 TKL`) when any `0x0C45:0x5004` board is connected.
* **Protocol:** Stock EVision / Sonix 64-byte HID Output/Input Reports on **Report ID `0x04`** with 16-bit LE checksum (referenced in OpenRGB's `EVisionKeyboardController` and `dokutan/rgb_keyboard`).
  * Supports **19 built-in hardware effects** with **full 24-bit RGB color**, Rainbow/Random toggle, Left/Right direction, Brightness (`0–4`), and Speed (`0–4`), auto-saved onboard.
  * Supports **24-bit Custom Per-Key RGB** (`0x11` write / `0x10` read, Custom Mode `0x14`) with non-destructive 10%-step brightness scaling.
  * **No custom firmware required:** Preserves Bluetooth on the Draconic and eliminates flashing risk.
  * **No volatile Direct Mode:** Unlike the Castor Pro's RAM-only Report `0x08`, EVision's `0x11` writes directly to onboard Custom memory, so per-key changes are applied explicitly on Save to avoid unnecessary flash wear.

---

## Tech Stack & Architecture

### Why Vanilla TypeScript + HTML + CSS (via Vite)?
* **Zero feature loss vs. React:** Everything needed for this app — interactive keyboard layout rendering, click-and-drag key painting, color pickers, live sliders, preset import/export, `localStorage` persistence, and PWA offline caching — maps cleanly to standard DOM APIs, CSS custom properties, and modular TypeScript.
* **Better fit for hardware/RGB UI:** Updating 68+ individual keycap LED colors at 30–60 FPS via direct element references / CSS variables avoids Virtual DOM diffing overhead.
* **Zero runtime framework dependencies & tiny bundle:** Vite is used purely at dev/build time for TypeScript compilation, dev server (`localhost` for WebHID), and bundling into a clean static `dist/` folder.

### Planned Project Structure

```text
reddragon_web_controller/
├── index.html                  # App shell
├── readme.md                   # Technical documentation (this file)
├── requirements.md             # Living requirements & progress tracker
├── src/
│   ├── main.ts                 # Entry point & app bootstrap
│   ├── core/
│   │   ├── hid-manager.ts      # WebHID connection lifecycle, permission & disconnect handling
│   │   ├── driver.ts           # Unified KeyboardDriver interface & capability flags
│   │   ├── registry.ts         # Auto-detects VID:PID -> matching driver
│   │   └── state.ts            # Simple reactive pub/sub app store
│   ├── drivers/
│   │   ├── sinowealth-k631/    # Castor Pro K631RGB-PRO-BRW protocol, packet codec, LED map
│   │   └── evision-k530/       # Draconic K530W-RGB protocol, packet codec, LED map (Phase 3)
│   ├── layouts/
│   │   ├── k631-65.json        # 68-key physical geometry (x, y, width, label, ledIndex)
│   │   └── k530-60.json        # 61-key physical geometry (Phase 3)
│   ├── ui/
│   │   ├── keyboard-view.ts    # Interactive visual keyboard + click/drag per-key painter
│   │   ├── effects-panel.ts    # Hardware RGB modes, brightness, speed, direction, color
│   │   ├── presets-panel.ts    # LocalStorage presets + JSON import/export
│   │   └── hid-inspector.ts    # Read-only HID descriptor viewer & packet debug log
│   └── styles/
│       └── main.css            # Modern dark UI styling & responsive layout
└── package.json                # Vite + TypeScript (devDependencies only)
```

### Unified `KeyboardDriver` Abstraction
Every keyboard driver implements a shared TypeScript interface declaring:
* `id`, `name`, `vendorId`, `productIds`, `hidFilters`
* `layout`: Physical key geometry and LED index map
* `capabilities`: `{ hardwareModes, readCurrentState, perKeyPersistent, directLiveMode, profiles }`
* `connect(device: HIDDevice)` / `disconnect()`
* `readState()` *(where supported)*
* `setHardwareMode(config)` *(persists to onboard memory)*
* `setPerKeyPersistent(colorMap)` *(persists custom per-key map to onboard memory)*
* `setDirectFrame(colorMap)` *(volatile live streaming)*

---

## Self-Hosting & Deployment

Running `npm run build` outputs a purely static `dist/` directory (including self-hosted fonts — zero external CDN requests). Because **WebHID requires a secure context**, host it over **HTTPS** (or `http://localhost` for local use).

### Cloudflare Pages (Recommended)
In the Cloudflare dashboard, choose **Workers & Pages → Create → Looking to deploy Pages? Get started → Connect to Git**:

* **Production branch:** `main`
* **Framework preset:** `None`
* **Build command:** `npm run build`
* **Build output directory:** `dist`
* **Environment variable (optional):** `NODE_VERSION` = `24` *(also picked up automatically from [.node-version](./.node-version))*

### Local Development & Other Static Hosts
* **Local development:** `npm install && npm run dev` → open `http://localhost:5173/` in Chrome or Edge.
* **GitHub Pages / Nginx / Caddy / Docker:** Build with `npm run build` and serve the static `dist/` folder over HTTPS.

---

## Credits & Acknowledgements

This project builds on reverse-engineering and open-source protocol documentation generously shared by the community:

* **[Mohamed Slimani (`slimani-dev/k631`)](https://github.com/slimani-dev/k631)** *(MIT License)* — Extensive reverse-engineering of the **Redragon Castor K631 PRO** (`258A:0049` SinoWealth 8051) HID Feature Report protocol (`0x05`, `0x06`, `0x08`), `0xC600` settings page offsets, `0xCC00`/`0xD000` planar per-key frames, and the 68-key LED slot/table mapping.
* **[OpenRGB (`EVisionKeyboardController`)](https://gitlab.com/CalcProgrammer1/OpenRGB)** by Adam Honse & contributors — Documentation and reference implementation of the stock EVision/Sonix `0x0C45:0x5004` (`0xFF1C`) Report `0x04` lighting protocol.
* **[dokutan (`dokutan/rgb_keyboard`)](https://github.com/dokutan/rgb_keyboard)** — Documentation of EVision settings read-back (`0x05`), mode/direction/speed packet formats, and profile layout.
* **[SonixQMK (`SonixQMK/qmk_firmware`)](https://github.com/SonixQMK/qmk_firmware)** — Redragon K530 hardware LED switch-matrix reference (`keyboards/redragon/k530/config_led.c`), used to map the exact 60% bottom-row LED indices.
* **Web Standard:** [W3C WebHID API](https://wicg.github.io/webhid/)

Repository: [github.com/necrolingus/reddragon_web_controller](https://github.com/necrolingus/reddragon_web_controller)
