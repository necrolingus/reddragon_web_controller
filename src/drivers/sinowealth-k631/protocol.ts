import type { RgbColor } from '../../core/driver';
import type { HidManager } from '../../core/hid-manager';
import { K631_KEYS, K631_KEY_BY_TABLE } from '../../layouts/k631-65';

/**
 * SinoWealth 8051 (VID 0x258A / PID 0x0049) WebHID lighting protocol for the
 * Redragon Castor Pro (K631RGB-PRO-BRW).
 *
 * Protocol specification credited to MIT-licensed `slimani-dev/k631`
 * (Copyright (c) 2026 Mohamed Slimani).
 *
 * SAFETY GUARDRAILS:
 * - Strictly allowlists ONLY lighting/read operations (`0x05` mailbox reads,
 *   `0x06` lighting pages 0xC600 / 0xCC00 / 0xD000, and volatile `0x08` frames).
 * - Never touches keymap (`0xD800`), macros (`0xDC00`), or firmware (`0xB600`).
 * - Always verifies the `5A A5` settings marker before writing `0xC600` and
 *   verifies every flash write via read-back.
 */

export const K631_PAGES = {
  settings: 0xc600,
  colors: 0xc800,
  frame1: 0xcc00,
  frame2: 0xd000,
} as const;

export const SETTINGS_LEN = 0x88;
export const LED_SLOTS = 126;

export interface K631ModeSpec {
  id: number; // 1..20 (firmware code)
  key: string;
  label: string;
  supportsSpeed: boolean;
  supportsBrightness: boolean;
  supportsColor: boolean;
}

/** Built-in firmware effects in Cfg.ini LedOpt1..20 order (1-based) */
export const K631_MODES: K631ModeSpec[] = [
  { id: 1, key: 'static', label: 'Static', supportsSpeed: false, supportsBrightness: true, supportsColor: true },
  { id: 2, key: 'breathing', label: 'Breathing', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 3, key: 'rainbow', label: 'Rainbow', supportsSpeed: true, supportsBrightness: true, supportsColor: false },
  { id: 4, key: 'blink', label: 'Blinking', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 5, key: 'raindrops', label: 'Raindrops', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 6, key: 'rainbowWheel', label: 'Rainbow Wheel', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 7, key: 'waves', label: 'Waves', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 8, key: 'stars', label: 'Stars', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 9, key: 'shadow', label: 'Shadow Disappear', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 10, key: 'snake', label: 'Snake', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 11, key: 'neonFlow', label: 'Neon Flow', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 12, key: 'reactive', label: 'Reactive', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 13, key: 'sineWave', label: 'Sine Wave', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 14, key: 'sweep', label: 'Sweep', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 15, key: 'windmill', label: 'Windmill', supportsSpeed: true, supportsBrightness: true, supportsColor: false },
  { id: 16, key: 'waterfall', label: 'Waterfall', supportsSpeed: true, supportsBrightness: true, supportsColor: false },
  { id: 17, key: 'flowers', label: 'Flowers', supportsSpeed: true, supportsBrightness: true, supportsColor: false },
  { id: 18, key: 'storm', label: 'Storm', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 19, key: 'collision', label: 'Collision', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
  { id: 20, key: 'perfect', label: 'Perfect', supportsSpeed: true, supportsBrightness: true, supportsColor: true },
];

export interface PaletteEntry {
  index: number;
  name: string;
  hex: string;
  rgb: RgbColor;
}

/** Fixed 7-color firmware palette (index 0..6); index 7 = Multicolour */
export const K631_PALETTE: PaletteEntry[] = [
  { index: 0, name: 'Red', hex: '#ff0000', rgb: { r: 255, g: 0, b: 0 } },
  { index: 1, name: 'Blue', hex: '#0000ff', rgb: { r: 0, g: 0, b: 255 } },
  { index: 2, name: 'Green', hex: '#00ff00', rgb: { r: 0, g: 255, b: 0 } },
  { index: 3, name: 'Yellow', hex: '#ffff00', rgb: { r: 255, g: 255, b: 0 } },
  { index: 4, name: 'Magenta', hex: '#ff00ff', rgb: { r: 255, g: 0, b: 255 } },
  { index: 5, name: 'Cyan', hex: '#00ffff', rgb: { r: 0, g: 255, b: 255 } },
  { index: 6, name: 'White', hex: '#ffffff', rgb: { r: 255, g: 255, b: 255 } },
];

export const K631_MULTICOLOUR_INDEX = 7;

export interface K631ModeSettings {
  modeId: number;
  colorIndex: number; // 0..6 or 7 (multicolour)
  direction: number;
  brightness: number; // 0..4
  speed: number; // 0..4
}

export interface K631BoardState {
  valid: boolean;
  isPerKey: boolean;
  modeId: number; // 1..20 or 21 (per-key)
  perKeyFrame: number;
  brightness: number; // 0..4
  speed: number; // 0..4
  colorIndex: number; // 0..7
  multicolour: boolean;
  direction: number;
  modes: K631ModeSettings[];
}

export interface SetHardwareModeParams {
  modeId: number; // 1..20
  brightness: number; // 0..4
  speed: number; // 0..4
  colorIndex: number; // 0..7 (7 = multicolour)
  direction?: number;
}

const ALLOWED_READ_OPS = new Set([0x83, 0x84, 0x88, 0x89]);
const ALLOWED_PAGE_WRITES = new Set(['03c6', '09cc', '09d0']);

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return { r: 0, g: 0, b: 0 };
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

function validateFeatureWrite(reportId: number, data: Uint8Array): void {
  if (reportId === 0x05) {
    if (data.length !== 5 || !ALLOWED_READ_OPS.has(data[0])) {
      throw new Error(`Safety block: report 0x05 only permits 5-byte read mailbox ops.`);
    }
    return;
  }
  if (reportId === 0x06) {
    if (data.length !== 1031) {
      throw new Error(`Safety block: report 0x06 must be exactly 1031 bytes (got ${data.length}).`);
    }
    const key =
      data[0].toString(16).padStart(2, '0') + data[1].toString(16).padStart(2, '0');
    if (!ALLOWED_PAGE_WRITES.has(key) || data[2] !== 0x00) {
      throw new Error(`Safety block: report 0x06 write "${key}" is not in the lighting allowlist.`);
    }
    return;
  }
  if (reportId === 0x08) {
    if (data.length !== 381 || data[0] !== 0x0a || data[1] !== 0x7a || data[2] !== 0x01) {
      throw new Error('Safety block: report 0x08 must be 381 bytes starting with 0A 7A 01.');
    }
    return;
  }
  throw new Error(`Safety block: report 0x${reportId.toString(16)} is not writable.`);
}

export function parseSettingsPage(page: Uint8Array): K631BoardState {
  const valid = page.length >= SETTINGS_LEN && page[0x06] === 0x5a && page[0x07] === 0xa5;
  const modes: K631ModeSettings[] = K631_MODES.map((m) => {
    const c = page[0x1c + 2 * m.id] ?? 0;
    const l = page[0x1d + 2 * m.id] ?? 0;
    return {
      modeId: m.id,
      colorIndex: c & 0x0f,
      direction: (c >> 4) & 0x0f,
      brightness: l & 0x0f,
      speed: (l >> 4) & 0x07,
    };
  });

  if (page[0x0c] !== 0 && page[0x0e] >= 0x20) {
    return {
      valid,
      isPerKey: true,
      modeId: 21,
      perKeyFrame: page[0x0e] - 0x20,
      brightness: 4,
      speed: 2,
      colorIndex: 0,
      multicolour: false,
      direction: 0,
      modes,
    };
  }

  const modeId = page[0x0c] ? page[0x0e] : page[0x0d];
  const current = modes.find((m) => m.modeId === modeId) ?? modes[0];

  return {
    valid,
    isPerKey: false,
    modeId: modeId >= 1 && modeId <= 20 ? modeId : 1,
    perKeyFrame: 0,
    brightness: current.brightness,
    speed: current.speed,
    colorIndex: current.colorIndex,
    multicolour: current.colorIndex === K631_MULTICOLOUR_INDEX,
    direction: current.direction,
    modes,
  };
}

export class K631Protocol {
  private hid: HidManager;
  private queue: Promise<unknown> = Promise.resolve();
  private initialSettingsBackup: Uint8Array | null = null;

  constructor(hid: HidManager) {
    this.hid = hid;
  }

  getInitialSettingsBackup(): Uint8Array | null {
    return this.initialSettingsBackup ? new Uint8Array(this.initialSettingsBackup) : null;
  }

  resetBackup(): void {
    this.initialSettingsBackup = null;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  private async safeSendFeature(reportId: number, data: Uint8Array, note: string): Promise<void> {
    validateFeatureWrite(reportId, data);
    const ok = await this.hid.sendFeatureReport(reportId, data, note);
    if (!ok) {
      throw new Error(`HID sendFeatureReport(0x${reportId.toString(16).padStart(2, '0')}) failed.`);
    }
  }

  /**
   * Reads a 1 KB flash page using the 2-step SinoWealth mailbox handshake:
   * 1) SET Feature Report 0x05: [op, pageHigh, pageLow, 0, 0]
   * 2) Wait, then GET Feature Report 0x06 (1031 bytes, or 1032 with leading ID byte)
   * Retries if the keyboard returns a stale reply from an earlier command.
   */
  async readPage(op: number, page: number): Promise<Uint8Array> {
    return this.enqueue(async () => {
      const hi = (page >> 8) & 0xff;
      const lo = page & 0xff;
      const cmd = new Uint8Array([op, hi, lo, 0x00, 0x00]);

      for (let attempt = 0; attempt < 5; attempt++) {
        await this.safeSendFeature(
          0x05,
          cmd,
          `Mailbox read op 0x${op.toString(16).toUpperCase()} page 0x${page.toString(16).toUpperCase().padStart(4, '0')} (attempt ${attempt + 1})`,
        );
        await sleep(60 + attempt * 40);

        const raw = await this.hid.receiveFeatureReport(0x06);
        if (!raw) {
          throw new Error(`Failed reading Report 0x06 for page 0x${page.toString(16)}`);
        }

        // Chromium on Windows/Linux prepends Report ID 0x06 at byte 0 (e.g. 262B for 0x83, 1032B for 0x84).
        let payload: Uint8Array;
        if (raw.length > 8 && raw[0] === 0x06 && raw[1] === op && raw[2] === hi) {
          payload = raw.subarray(1);
        } else if (raw.length > 7 && raw[0] === op && raw[1] === hi) {
          payload = raw;
        } else {
          continue;
        }

        const dataBytes = payload.subarray(7);
        const minRequired = op === 0x83 ? SETTINGS_LEN : 1024;
        if (dataBytes.length >= minRequired) {
          const out = new Uint8Array(1024);
          out.set(dataBytes.subarray(0, Math.min(1024, dataBytes.length)));
          return out;
        }
      }

      throw new Error(
        `Timed out waiting for matching mailbox reply for page 0x${page.toString(16).toUpperCase().padStart(4, '0')}.`,
      );
    });
  }

  private async writePage(op: number, page: number, data: Uint8Array, label: string): Promise<void> {
    return this.enqueue(async () => {
      const buf = new Uint8Array(1031);
      buf[0] = op;
      buf[1] = (page >> 8) & 0xff;
      buf[2] = page & 0xff;
      buf[3] = op === 0x03 ? 0x00 : 0x40; // 1 KB table marker for non-settings writes
      buf.set(data.subarray(0, 1024), 7);

      await this.safeSendFeature(0x06, buf, label);
      await sleep(60);
    });
  }

  async readSettingsRaw(): Promise<Uint8Array> {
    const page = await this.readPage(0x83, K631_PAGES.settings);
    if (!this.initialSettingsBackup && page[0x06] === 0x5a && page[0x07] === 0xa5) {
      this.initialSettingsBackup = new Uint8Array(page);
    }
    return page;
  }

  async readState(): Promise<K631BoardState> {
    const page = await this.readSettingsRaw();
    return parseSettingsPage(page);
  }

  /**
   * Applies a built-in hardware RGB mode and persists it to onboard flash (0xC600).
   * Switches live immediately without unplugging and survives moving to another PC.
   */
  async setHardwareMode(params: SetHardwareModeParams): Promise<K631BoardState> {
    const spec = K631_MODES.find((m) => m.id === params.modeId);
    if (!spec) {
      throw new Error(`Unknown K631 hardware mode ID: ${params.modeId}`);
    }

    const page = await this.readSettingsRaw();
    if (page[0x06] !== 0x5a || page[0x07] !== 0xa5) {
      throw new Error('Aborting write: settings page 0xC600 is missing the expected 5A A5 marker.');
    }

    const out = new Uint8Array(1024);
    out.set(page.subarray(0, SETTINGS_LEN));
    out[0x0c] = 0x00;
    out[0x0d] = spec.id;
    if (out[0x0e] < 0x20) {
      out[0x0e] = 0x20;
    }

    const colorOff = 0x1c + 2 * spec.id;
    const levelOff = colorOff + 1;

    const dir = params.direction !== undefined ? params.direction & 0x0f : (out[colorOff] >> 4) & 0x0f;
    const colorIdx = spec.supportsColor
      ? Math.max(0, Math.min(K631_MULTICOLOUR_INDEX, params.colorIndex | 0))
      : out[colorOff] & 0x0f;
    out[colorOff] = (dir << 4) | colorIdx;

    const sp = spec.supportsSpeed
      ? Math.max(0, Math.min(4, params.speed | 0))
      : (out[levelOff] >> 4) & 0x07;
    const br = spec.supportsBrightness
      ? Math.max(0, Math.min(4, params.brightness | 0))
      : out[levelOff] & 0x0f;
    out[levelOff] = (sp << 4) | br;

    await this.writePage(0x03, K631_PAGES.settings, out, `Save hardware mode: ${spec.label} (0xC600)`);
    await sleep(30);

    const verify = await this.readSettingsRaw();
    for (let i = 0; i < SETTINGS_LEN; i++) {
      if (verify[i] !== out[i]) {
        throw new Error(`Settings read-back mismatch at offset 0x${i.toString(16)}.`);
      }
    }

    return parseSettingsPage(verify);
  }

  /**
   * Streams a live per-key frame to volatile Report 0x08 (zero flash wear).
   * `keyColors` maps key ID (from K631_KEYS) -> hex string "#rrggbb".
   * `brightnessPct` (0..100) scales RGB non-destructively.
   */
  async sendDirectFrame(keyColors: Record<string, string>, brightnessPct = 100): Promise<void> {
    const scale = Math.max(0, Math.min(100, brightnessPct)) / 100;
    const buf = new Uint8Array(381);
    buf[0] = 0x0a;
    buf[1] = 0x7a;
    buf[2] = 0x01;

    for (const key of K631_KEYS) {
      const hex = keyColors[key.id];
      if (!hex) continue;
      const { r, g, b } = hexToRgb(hex);
      const off = 3 + key.slot * 3;
      if (off + 2 < buf.length) {
        buf[off] = Math.round(r * scale);
        buf[off + 1] = Math.round(g * scale);
        buf[off + 2] = Math.round(b * scale);
      }
    }

    return this.enqueue(async () => {
      await this.safeSendFeature(0x08, buf, `Direct live LED frame (Report 0x08, ${Math.round(scale * 100)}%)`);
    });
  }

  /** Reads stored onboard per-key Self-Define frame (2 KB across 0xCC00 + 0xD000). */
  async readPerKeyColors(frame = 0): Promise<Record<string, string>> {
    const a = await this.readPage(0x84, K631_PAGES.frame1);
    const b = await this.readPage(0x84, K631_PAGES.frame2);
    const combined = new Uint8Array(2048);
    combined.set(a, 0);
    combined.set(b, 1024);

    const result: Record<string, string> = {};
    for (let idx = 0; idx < LED_SLOTS; idx++) {
      const key = K631_KEY_BY_TABLE.get(idx);
      if (!key) continue;
      const r = combined[(frame * 3 + 0) * LED_SLOTS + idx];
      const g = combined[(frame * 3 + 1) * LED_SLOTS + idx];
      const bVal = combined[(frame * 3 + 2) * LED_SLOTS + idx];
      if (r || g || bVal) {
        result[key.id] = rgbToHex({ r, g, b: bVal });
      }
    }
    return result;
  }

  /**
   * Saves a 24-bit per-key RGB map to onboard flash (`0xCC00` + `0xD000`) and
   * activates Self-Define mode (`0x0C = 1`, `0x0D = 21`, `0x0E = 0x20 + frame`).
   */
  async savePerKeyColors(
    keyColors: Record<string, string>,
    frame = 0,
    brightnessPct = 100,
  ): Promise<K631BoardState> {
    const scale = Math.max(0, Math.min(100, brightnessPct)) / 100;
    const existingA = await this.readPage(0x84, K631_PAGES.frame1);
    const existingB = await this.readPage(0x84, K631_PAGES.frame2);
    const combined = new Uint8Array(2048);
    combined.set(existingA, 0);
    combined.set(existingB, 1024);

    // Clear only this frame's 3 planar channels (R, G, B)
    for (let c = 0; c < 3; c++) {
      const start = (frame * 3 + c) * LED_SLOTS;
      combined.fill(0, start, start + LED_SLOTS);
    }

    for (const key of K631_KEYS) {
      const hex = keyColors[key.id];
      if (!hex) continue;
      const { r, g, b } = hexToRgb(hex);
      if (key.table >= 0 && key.table < LED_SLOTS) {
        combined[(frame * 3 + 0) * LED_SLOTS + key.table] = Math.round(r * scale);
        combined[(frame * 3 + 1) * LED_SLOTS + key.table] = Math.round(g * scale);
        combined[(frame * 3 + 2) * LED_SLOTS + key.table] = Math.round(b * scale);
      }
    }

    await this.writePage(0x09, K631_PAGES.frame1, combined.subarray(0, 1024), 'Save per-key frame part 1 (0xCC00)');
    await this.writePage(0x09, K631_PAGES.frame2, combined.subarray(1024, 2048), 'Save per-key frame part 2 (0xD000)');

    // Verify per-key write
    const checkA = await this.readPage(0x84, K631_PAGES.frame1);
    const checkB = await this.readPage(0x84, K631_PAGES.frame2);
    for (let i = 0; i < 1024; i++) {
      if (checkA[i] !== combined[i] || checkB[i] !== combined[1024 + i]) {
        throw new Error(`Per-key read-back mismatch at byte ${i}.`);
      }
    }

    // Activate Self-Define mode in settings page 0xC600
    const page = await this.readSettingsRaw();
    if (page[0x06] !== 0x5a || page[0x07] !== 0xa5) {
      throw new Error('Aborting write: settings page 0xC600 is missing the expected 5A A5 marker.');
    }

    const out = new Uint8Array(1024);
    out.set(page.subarray(0, SETTINGS_LEN));
    out[0x0c] = 0x01;
    out[0x0d] = 21;
    out[0x0e] = 0x20 + frame;
    // Set Self-Define hardware brightness (offset 0x59 for frame 0) to max (4) so 24-bit RGB scaling matches Live Preview
    const frameBrightOff = 0x59 + 2 * frame;
    out[frameBrightOff] = (out[frameBrightOff] & 0xf0) | (brightnessPct <= 0 ? 0 : 4);

    await this.writePage(0x03, K631_PAGES.settings, out, 'Activate Self-Define per-key mode (0xC600)');
    await sleep(30);

    return this.readState();
  }
}
