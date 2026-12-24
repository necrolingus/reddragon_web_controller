import type { RgbColor } from './driver';

/**
 * Standard sRGB -> linear LED PWM gamma.
 * Monitors apply ~2.2 gamma, whereas keyboard LED PWM drivers are linear (1.0).
 * Without gamma correction, minor secondary channels (e.g. B=102 in #22ff66)
 * appear 3-4x brighter on physical LEDs, shifting green -> teal and red -> pink.
 */
const LED_GAMMA = 2.2;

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

function channelToLed(channel: number, brightnessScale: number): number {
  if (channel <= 0 || brightnessScale <= 0) return 0;
  const linear = Math.pow(channel / 255, LED_GAMMA);
  const scaled = Math.round(linear * brightnessScale * 255);
  // Keep very dim non-zero channels visible (>= 1) when brightness > 0
  return Math.max(1, Math.min(255, scaled));
}

function channelFromLed(channel: number): number {
  if (channel <= 0) return 0;
  if (channel >= 255) return 255;
  return Math.round(Math.pow(channel / 255, 1 / LED_GAMMA) * 255);
}

/**
 * Converts a UI sRGB hex color + perceptual brightness percentage (0..100)
 * into gamma-corrected linear PWM bytes ready for keyboard LED hardware.
 */
export function hexToLedRgb(hex: string, brightnessPct = 100): RgbColor {
  const clampedPct = Math.max(0, Math.min(100, brightnessPct));
  if (clampedPct === 0) return { r: 0, g: 0, b: 0 };
  const { r, g, b } = hexToRgb(hex);
  const brightnessScale = Math.pow(clampedPct / 100, 1.6);
  return {
    r: channelToLed(r, brightnessScale),
    g: channelToLed(g, brightnessScale),
    b: channelToLed(b, brightnessScale),
  };
}

/** Converts linear LED PWM bytes read back from hardware into sRGB hex for the UI. */
export function ledRgbToHex(r: number, g: number, b: number): string {
  return rgbToHex({
    r: channelFromLed(r),
    g: channelFromLed(g),
    b: channelFromLed(b),
  });
}
