import type { HidManager } from '../../core/hid-manager';
import type { EVisionKey } from '../../layouts/k552-tkl';
import { hexToRgb, rgbToHex } from '../sinowealth-k631/protocol';

/**
 * EVision / Sonix (VID 0x0C45 / PID 0x5004, Usage Page 0xFF1C / Usage 0x0092)
 * stock-firmware WebHID lighting protocol for the Redragon Draconic (K530W-RGB).
 *
 * Protocol references: OpenRGB `EVisionKeyboardController` & `dokutan/rgb_keyboard`.
 *
 * SAFETY GUARDRAILS:
 * - Allowlists ONLY RGB lighting commands (0x01 Begin, 0x02 End, 0x05 Read Settings,
 *   0x06 Set Parameter, 0x10 Read Custom Colors, 0x11 Write Custom Colors).
 * - Never sends bootloader/ISP, keymap, or macro commands.
 */

export const EVISION_REPORT_ID = 0x04;
export const EVISION_PAYLOAD_LEN = 63; // 64-byte USB report minus 1-byte Report ID
export const EVISION_LED_COUNT = 126;
export const EVISION_COLOR_CHUNK_SIZE = 0x36; // 54 bytes (18 LEDs per packet, 7 packets = 378 bytes)

const CMD_BEGIN = 0x01;
const CMD_END = 0x02;
const CMD_READ_SETTINGS = 0x05;
const CMD_SET_PARAMETER = 0x06;
const CMD_READ_CUSTOM_COLORS = 0x10;
const CMD_WRITE_CUSTOM_COLORS = 0x11;

const ALLOWED_COMMANDS = new Set([
  CMD_BEGIN,
  CMD_END,
  CMD_READ_SETTINGS,
  CMD_SET_PARAMETER,
  CMD_READ_CUSTOM_COLORS,
  CMD_WRITE_CUSTOM_COLORS,
]);

export const EVISION_MODE_CUSTOM = 0x14;
export const EVISION_MODE_OFF = 0x13;

export interface EVisionModeSpec {
  id: number;
  label: string;
  supportsSpeed: boolean;
  supportsBrightness: boolean;
  supportsColor: boolean;
  supportsDirection: boolean;
}

export const EVISION_MODES: EVisionModeSpec[] = [
  { id: 0x01, label: 'Color Wave (Short)', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x02, label: 'Color Wave (Long)', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x03, label: 'Color Wheel', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x04, label: 'Spectrum Cycle', supportsSpeed: true, supportsBrightness: true, supportsColor: false, supportsDirection: false },
  { id: 0x05, label: 'Breathing', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x06, label: 'Static', supportsSpeed: false, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x07, label: 'Reactive', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x08, label: 'Reactive Ripple', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x09, label: 'Reactive Line', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x0a, label: 'Starlight (Fast)', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x0b, label: 'Blooming', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x0c, label: 'Rainbow Wave Vertical', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x0d, label: 'Hurricane', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x0e, label: 'Accumulate', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x0f, label: 'Starlight (Slow)', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: false },
  { id: 0x10, label: 'Visor / Diagonal', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x11, label: 'Surmount', supportsSpeed: true, supportsBrightness: true, supportsColor: false, supportsDirection: false },
  { id: 0x12, label: 'Rainbow Circle', supportsSpeed: true, supportsBrightness: true, supportsColor: true, supportsDirection: true },
  { id: 0x13, label: 'LEDs Off', supportsSpeed: false, supportsBrightness: false, supportsColor: false, supportsDirection: false },
];

export interface EVisionBoardState {
  isPerKey: boolean;
  modeId: number;
  brightness: number; // 0..4
  speed: number; // UI 0 (slowest) .. 4 (fastest)
  direction: 'left' | 'right';
  rainbow: boolean;
  colorHex: string;
}

export interface EVisionSetModeParams {
  modeId: number;
  brightness: number; // 0..4
  speed: number; // UI 0 (slowest) .. 4 (fastest)
  direction: 'left' | 'right';
  rainbow: boolean;
  colorHex: string;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function buildEVisionPacket(
  command: number,
  size = 0,
  offset = 0,
  data?: Uint8Array,
): Uint8Array {
  if (!ALLOWED_COMMANDS.has(command)) {
    throw new Error(`Safety block: EVision command 0x${command.toString(16)} is not allowed.`);
  }

  const payload = new Uint8Array(EVISION_PAYLOAD_LEN);
  payload[2] = command & 0xff;
  payload[3] = size & 0xff;
  payload[4] = offset & 0xff;
  payload[5] = (offset >> 8) & 0xff;
  payload[6] = 0x00;

  if (data) {
    payload.set(data.subarray(0, Math.min(data.length, EVISION_PAYLOAD_LEN - 7)), 7);
  }

  // 16-bit LE checksum over bytes 3..63 of the 64-byte USB report (= payload[2..62])
  let checksum = 0;
  for (let i = 2; i < EVISION_PAYLOAD_LEN; i++) {
    checksum = (checksum + payload[i]) & 0xffff;
  }
  payload[0] = checksum & 0xff;
  payload[1] = (checksum >> 8) & 0xff;

  return payload;
}

export class EVisionK530Protocol {
  private hid: HidManager;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(hid: HidManager) {
    this.hid = hid;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  private async sendPacket(payload: Uint8Array, note: string, requireAck = false): Promise<Uint8Array | null> {
    const ackPromise = this.hid.waitForInputReport(EVISION_REPORT_ID, 400).catch(() => null);
    const ok = await this.hid.sendOutputReport(EVISION_REPORT_ID, payload, note);
    if (!ok) {
      throw new Error(`EVision output report failed (${note}).`);
    }
    const reply = await ackPromise;
    if (requireAck && !reply) {
      throw new Error(`No reply from Draconic for ${note}.`);
    }
    await sleep(8);
    return reply;
  }

  private async begin(): Promise<void> {
    await this.sendPacket(buildEVisionPacket(CMD_BEGIN), 'EVision Begin (0x01)');
  }

  private async end(): Promise<void> {
    await this.sendPacket(buildEVisionPacket(CMD_END), 'EVision End (0x02)');
  }

  /**
   * Reads Profile 1 LED settings from the Draconic via Command 0x05.
   * Reply layout (in 63-byte WebHID input payload, i.e. USB bytes 1..63):
   *   payload[7]  = mode (0x01..0x14)
   *   payload[8]  = brightness (0..4)
   *   payload[9]  = speed (inverted: 0=fastest .. 4/5=slowest)
   *   payload[10] = direction (0xFF=left, 0x00=right)
   *   payload[11] = rainbow/random flag (0 or 1)
   *   payload[12..14] = R, G, B
   */
  async readState(): Promise<EVisionBoardState> {
    return this.enqueue(async () => {
      const reply = await this.sendPacket(
        buildEVisionPacket(CMD_READ_SETTINGS, 0x38, 0x00),
        'EVision Read Settings (0x05)',
        true,
      );
      if (!reply || reply.length < 15) {
        throw new Error('EVision settings reply was too short.');
      }

      const modeId = reply[7];
      const brightness = Math.max(0, Math.min(4, reply[8]));
      const rawSpeed = reply[9];
      const speed = Math.max(0, Math.min(4, 4 - Math.min(4, rawSpeed)));
      const direction: 'left' | 'right' = reply[10] === 0xff ? 'left' : 'right';
      const rainbow = reply[11] === 1;
      const colorHex = rgbToHex({ r: reply[12], g: reply[13], b: reply[14] });

      return {
        isPerKey: modeId === EVISION_MODE_CUSTOM,
        modeId: modeId >= 1 && modeId <= 0x14 ? modeId : 0x06,
        brightness,
        speed,
        direction,
        rainbow,
        colorHex,
      };
    });
  }

  /**
   * Sets a built-in hardware RGB mode + brightness + speed + direction + 24-bit RGB color.
   * Automatically saved to onboard memory by EVision firmware.
   */
  async setHardwareMode(params: EVisionSetModeParams): Promise<EVisionBoardState> {
    return this.enqueue(async () => {
      const { r, g, b } = hexToRgb(params.colorHex);
      const brightness = Math.max(0, Math.min(4, params.brightness | 0));
      const fwSpeed = Math.max(0, Math.min(4, 4 - Math.max(0, Math.min(4, params.speed | 0))));
      const dirByte = params.direction === 'left' ? 0xff : 0x00;
      const randomByte = params.rainbow ? 0x01 : 0x00;

      const paramData = new Uint8Array([
        params.modeId & 0xff,
        brightness,
        fwSpeed,
        dirByte,
        randomByte,
        r,
        g,
        b,
      ]);

      await this.begin();
      await this.sendPacket(
        buildEVisionPacket(CMD_SET_PARAMETER, paramData.length, 0x00, paramData),
        `EVision Set Mode 0x${params.modeId.toString(16)} (${params.rainbow ? 'Rainbow' : params.colorHex})`,
      );
      await this.end();

      return {
        isPerKey: params.modeId === EVISION_MODE_CUSTOM,
        modeId: params.modeId,
        brightness,
        speed: params.speed,
        direction: params.direction,
        rainbow: params.rainbow,
        colorHex: params.colorHex,
      };
    });
  }

  /** Reads stored custom per-key RGB table (7 chunks of 54 bytes via Command 0x10). */
  async readPerKeyColors(keys: EVisionKey[]): Promise<Record<string, string>> {
    return this.enqueue(async () => {
      const totalBytes = EVISION_LED_COUNT * 3; // 378
      const raw = new Uint8Array(totalBytes);
      const keyByLed = new Map(keys.map((k) => [k.ledIndex, k]));

      await this.begin();
      for (let offset = 0; offset < totalBytes; offset += EVISION_COLOR_CHUNK_SIZE) {
        const size = Math.min(EVISION_COLOR_CHUNK_SIZE, totalBytes - offset);
        const reply = await this.sendPacket(
          buildEVisionPacket(CMD_READ_CUSTOM_COLORS, size, offset),
          `EVision Read Per-Key chunk @0x${offset.toString(16)}`,
          true,
        );
        if (reply && reply.length >= 7 + size) {
          raw.set(reply.subarray(7, 7 + size), offset);
        }
      }
      await this.end();

      const result: Record<string, string> = {};
      for (let ledIdx = 0; ledIdx < EVISION_LED_COUNT; ledIdx++) {
        const key = keyByLed.get(ledIdx);
        if (!key) continue;
        const r = raw[ledIdx * 3 + 0];
        const g = raw[ledIdx * 3 + 1];
        const b = raw[ledIdx * 3 + 2];
        if (r || g || b) {
          result[key.id] = rgbToHex({ r, g, b });
        }
      }
      return result;
    });
  }

  /**
   * Writes 24-bit per-key RGB colors to EVision Custom Mode (Command 0x11) and
   * switches the keyboard to Custom Mode (0x14). Automatically saved onboard.
   * `brightnessPct` (0..100) scales per-key RGB values cleanly in fine increments.
   */
  async savePerKeyColors(
    keys: EVisionKey[],
    keyColors: Record<string, string>,
    brightnessPct = 100,
  ): Promise<EVisionBoardState> {
    return this.enqueue(async () => {
      const clampedPct = Math.max(0, Math.min(100, brightnessPct));
      const scale = clampedPct / 100;
      const totalBytes = EVISION_LED_COUNT * 3; // 378
      const raw = new Uint8Array(totalBytes);

      for (const key of keys) {
        const hex = keyColors[key.id];
        if (!hex) continue;
        const { r, g, b } = hexToRgb(hex);
        const off = key.ledIndex * 3;
        if (off + 2 < totalBytes) {
          raw[off] = Math.round(r * scale);
          raw[off + 1] = Math.round(g * scale);
          raw[off + 2] = Math.round(b * scale);
        }
      }

      // Use max hardware PWM (4) whenever > 0% so 10% RGB scaling has full 8-bit dynamic range
      const hwBrightness = clampedPct === 0 ? 0 : 4;
      const modeData = new Uint8Array([EVISION_MODE_CUSTOM, hwBrightness]);

      await this.begin();
      await this.sendPacket(
        buildEVisionPacket(CMD_SET_PARAMETER, modeData.length, 0x00, modeData),
        `EVision Select Custom Per-Key Mode (0x14, ${clampedPct}%)`,
      );
      for (let offset = 0; offset < totalBytes; offset += EVISION_COLOR_CHUNK_SIZE) {
        const size = Math.min(EVISION_COLOR_CHUNK_SIZE, totalBytes - offset);
        const chunk = raw.subarray(offset, offset + size);
        await this.sendPacket(
          buildEVisionPacket(CMD_WRITE_CUSTOM_COLORS, size, offset, chunk),
          `EVision Write Per-Key chunk @0x${offset.toString(16)} (${size}B)`,
        );
      }
      await this.end();

      return {
        isPerKey: true,
        modeId: EVISION_MODE_CUSTOM,
        brightness: hwBrightness,
        speed: 2,
        direction: 'left',
        rainbow: false,
        colorHex: '#ffffff',
      };
    });
  }

  /** Diagnostic helper: lights a single raw LED index (0..125) bright white for matrix verification. */
  async probeSingleLed(ledIndex: number): Promise<void> {
    return this.enqueue(async () => {
      const totalBytes = EVISION_LED_COUNT * 3;
      const raw = new Uint8Array(totalBytes);
      const idx = Math.max(0, Math.min(EVISION_LED_COUNT - 1, ledIndex | 0));
      raw[idx * 3] = 255;
      raw[idx * 3 + 1] = 255;
      raw[idx * 3 + 2] = 255;

      const modeData = new Uint8Array([EVISION_MODE_CUSTOM, 4]);
      await this.begin();
      await this.sendPacket(
        buildEVisionPacket(CMD_SET_PARAMETER, modeData.length, 0x00, modeData),
        `EVision Probe LED #${idx} (Mode 0x14)`,
      );
      for (let offset = 0; offset < totalBytes; offset += EVISION_COLOR_CHUNK_SIZE) {
        const size = Math.min(EVISION_COLOR_CHUNK_SIZE, totalBytes - offset);
        await this.sendPacket(
          buildEVisionPacket(CMD_WRITE_CUSTOM_COLORS, size, offset, raw.subarray(offset, offset + size)),
          `EVision Probe chunk @0x${offset.toString(16)}`,
        );
      }
      await this.end();
    });
  }
}
