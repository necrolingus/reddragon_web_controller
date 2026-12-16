import type { KeyGroup, VisualKeyboardLayout } from './types';
export type { KeyGroup } from './types';

export interface K631Key {
  id: string;
  label: string;
  /** Row index 0..4 */
  row: number;
  /** X position in keycap units (1u = standard key width) */
  x: number;
  /** Width in keycap units */
  w: number;
  /** Direct-mode (Report 0x08) LED slot index (0..125) */
  slot: number;
  /** Persistent onboard Self-Define (0xCC00/0xD000) planar table index (0..125) */
  table: number;
  groups: KeyGroup[];
}

/**
 * Redragon Castor Pro (K631RGB-PRO-BRW) — 68-key 65% ANSI layout.
 * LED slot & planar table indices sourced from MIT-licensed slimani-dev/k631 (keys.json).
 */
export const K631_KEYS: K631Key[] = [
  // Row 0 — Esc, Numbers, Backspace, Delete (15 keys, total 16u)
  { id: 'esc', label: 'Esc', row: 0, x: 0, w: 1, slot: 1, table: 21, groups: ['modifiers'] },
  { id: '1', label: '1', row: 0, x: 1, w: 1, slot: 7, table: 22, groups: ['numbers'] },
  { id: '2', label: '2', row: 0, x: 2, w: 1, slot: 13, table: 23, groups: ['numbers'] },
  { id: '3', label: '3', row: 0, x: 3, w: 1, slot: 19, table: 24, groups: ['numbers'] },
  { id: '4', label: '4', row: 0, x: 4, w: 1, slot: 25, table: 25, groups: ['numbers'] },
  { id: '5', label: '5', row: 0, x: 5, w: 1, slot: 31, table: 26, groups: ['numbers'] },
  { id: '6', label: '6', row: 0, x: 6, w: 1, slot: 37, table: 27, groups: ['numbers'] },
  { id: '7', label: '7', row: 0, x: 7, w: 1, slot: 43, table: 28, groups: ['numbers'] },
  { id: '8', label: '8', row: 0, x: 8, w: 1, slot: 49, table: 29, groups: ['numbers'] },
  { id: '9', label: '9', row: 0, x: 9, w: 1, slot: 55, table: 30, groups: ['numbers'] },
  { id: '0', label: '0', row: 0, x: 10, w: 1, slot: 61, table: 31, groups: ['numbers'] },
  { id: 'minus', label: '-', row: 0, x: 11, w: 1, slot: 67, table: 32, groups: ['numbers'] },
  { id: 'equal', label: '=', row: 0, x: 12, w: 1, slot: 73, table: 33, groups: ['numbers'] },
  { id: 'backspace', label: 'Bksp', row: 0, x: 13, w: 2, slot: 79, table: 34, groups: ['modifiers'] },
  { id: 'del', label: 'Del', row: 0, x: 15, w: 1, slot: 85, table: 35, groups: ['nav'] },

  // Row 1 — Tab, QWERTY, Backslash, `~ (15 keys, total 16u)
  { id: 'tab', label: 'Tab', row: 1, x: 0, w: 1.5, slot: 2, table: 42, groups: ['modifiers'] },
  { id: 'q', label: 'Q', row: 1, x: 1.5, w: 1, slot: 8, table: 43, groups: ['alphas'] },
  { id: 'w', label: 'W', row: 1, x: 2.5, w: 1, slot: 14, table: 44, groups: ['alphas', 'wasd'] },
  { id: 'e', label: 'E', row: 1, x: 3.5, w: 1, slot: 20, table: 45, groups: ['alphas'] },
  { id: 'r', label: 'R', row: 1, x: 4.5, w: 1, slot: 26, table: 46, groups: ['alphas'] },
  { id: 't', label: 'T', row: 1, x: 5.5, w: 1, slot: 32, table: 47, groups: ['alphas'] },
  { id: 'y', label: 'Y', row: 1, x: 6.5, w: 1, slot: 38, table: 48, groups: ['alphas'] },
  { id: 'u', label: 'U', row: 1, x: 7.5, w: 1, slot: 44, table: 49, groups: ['alphas'] },
  { id: 'i', label: 'I', row: 1, x: 8.5, w: 1, slot: 50, table: 50, groups: ['alphas'] },
  { id: 'o', label: 'O', row: 1, x: 9.5, w: 1, slot: 56, table: 51, groups: ['alphas'] },
  { id: 'p', label: 'P', row: 1, x: 10.5, w: 1, slot: 62, table: 52, groups: ['alphas'] },
  { id: 'lbracket', label: '[', row: 1, x: 11.5, w: 1, slot: 68, table: 53, groups: ['alphas'] },
  { id: 'rbracket', label: ']', row: 1, x: 12.5, w: 1, slot: 74, table: 54, groups: ['alphas'] },
  { id: 'backslash', label: '\\', row: 1, x: 13.5, w: 1.5, slot: 80, table: 55, groups: ['modifiers'] },
  { id: 'grave', label: '` ~', row: 1, x: 15, w: 1, slot: 86, table: 56, groups: ['nav'] },

  // Row 2 — CapsLock, ASDF, Enter, PgUp (14 keys, total 16u)
  { id: 'caps', label: 'Caps', row: 2, x: 0, w: 1.75, slot: 3, table: 63, groups: ['modifiers'] },
  { id: 'a', label: 'A', row: 2, x: 1.75, w: 1, slot: 9, table: 64, groups: ['alphas', 'wasd'] },
  { id: 's', label: 'S', row: 2, x: 2.75, w: 1, slot: 15, table: 65, groups: ['alphas', 'wasd'] },
  { id: 'd', label: 'D', row: 2, x: 3.75, w: 1, slot: 21, table: 66, groups: ['alphas', 'wasd'] },
  { id: 'f', label: 'F', row: 2, x: 4.75, w: 1, slot: 27, table: 67, groups: ['alphas'] },
  { id: 'g', label: 'G', row: 2, x: 5.75, w: 1, slot: 33, table: 68, groups: ['alphas'] },
  { id: 'h', label: 'H', row: 2, x: 6.75, w: 1, slot: 39, table: 69, groups: ['alphas'] },
  { id: 'j', label: 'J', row: 2, x: 7.75, w: 1, slot: 45, table: 70, groups: ['alphas'] },
  { id: 'k', label: 'K', row: 2, x: 8.75, w: 1, slot: 51, table: 71, groups: ['alphas'] },
  { id: 'l', label: 'L', row: 2, x: 9.75, w: 1, slot: 57, table: 72, groups: ['alphas'] },
  { id: 'semi', label: ';', row: 2, x: 10.75, w: 1, slot: 63, table: 73, groups: ['alphas'] },
  { id: 'quote', label: "'", row: 2, x: 11.75, w: 1, slot: 69, table: 74, groups: ['alphas'] },
  { id: 'enter', label: 'Enter', row: 2, x: 12.75, w: 2.25, slot: 81, table: 76, groups: ['modifiers'] },
  { id: 'pgup', label: 'PgUp', row: 2, x: 15, w: 1, slot: 87, table: 77, groups: ['nav'] },

  // Row 3 — LShift, ZXCV, RShift, Up, PgDn (14 keys, total 16u)
  { id: 'lshift', label: 'Shift', row: 3, x: 0, w: 2.25, slot: 4, table: 84, groups: ['modifiers'] },
  { id: 'z', label: 'Z', row: 3, x: 2.25, w: 1, slot: 10, table: 86, groups: ['alphas'] },
  { id: 'x', label: 'X', row: 3, x: 3.25, w: 1, slot: 16, table: 87, groups: ['alphas'] },
  { id: 'c', label: 'C', row: 3, x: 4.25, w: 1, slot: 22, table: 88, groups: ['alphas'] },
  { id: 'v', label: 'V', row: 3, x: 5.25, w: 1, slot: 28, table: 89, groups: ['alphas'] },
  { id: 'b', label: 'B', row: 3, x: 6.25, w: 1, slot: 34, table: 90, groups: ['alphas'] },
  { id: 'n', label: 'N', row: 3, x: 7.25, w: 1, slot: 40, table: 91, groups: ['alphas'] },
  { id: 'm', label: 'M', row: 3, x: 8.25, w: 1, slot: 46, table: 92, groups: ['alphas'] },
  { id: 'comma', label: ',', row: 3, x: 9.25, w: 1, slot: 52, table: 93, groups: ['alphas'] },
  { id: 'period', label: '.', row: 3, x: 10.25, w: 1, slot: 58, table: 94, groups: ['alphas'] },
  { id: 'slash', label: '/', row: 3, x: 11.25, w: 1, slot: 64, table: 95, groups: ['alphas'] },
  { id: 'rshift', label: 'Shift', row: 3, x: 12.25, w: 1.75, slot: 76, table: 96, groups: ['modifiers'] },
  { id: 'up', label: '↑', row: 3, x: 14, w: 1, slot: 82, table: 97, groups: ['arrows'] },
  { id: 'pgdn', label: 'PgDn', row: 3, x: 15, w: 1, slot: 88, table: 98, groups: ['nav'] },

  // Row 4 — Bottom Modifiers, Space, Arrows (10 keys, total 16u)
  { id: 'lctrl', label: 'Ctrl', row: 4, x: 0, w: 1.25, slot: 5, table: 105, groups: ['modifiers'] },
  { id: 'lwin', label: 'Win', row: 4, x: 1.25, w: 1.25, slot: 11, table: 106, groups: ['modifiers'] },
  { id: 'lalt', label: 'Alt', row: 4, x: 2.5, w: 1.25, slot: 17, table: 107, groups: ['modifiers'] },
  { id: 'space', label: 'Space', row: 4, x: 3.75, w: 6.25, slot: 35, table: 110, groups: ['modifiers'] },
  { id: 'ralt', label: 'Alt', row: 4, x: 10, w: 1, slot: 53, table: 113, groups: ['modifiers'] },
  { id: 'fn', label: 'Fn', row: 4, x: 11, w: 1, slot: 65, table: 115, groups: ['modifiers'] },
  { id: 'app', label: 'Menu', row: 4, x: 12, w: 1, slot: 71, table: 116, groups: ['modifiers'] },
  { id: 'left', label: '←', row: 4, x: 13, w: 1, slot: 77, table: 117, groups: ['arrows'] },
  { id: 'down', label: '↓', row: 4, x: 14, w: 1, slot: 83, table: 118, groups: ['arrows'] },
  { id: 'right', label: '→', row: 4, x: 15, w: 1, slot: 89, table: 119, groups: ['arrows'] },
];

export const K631_KEY_BY_ID = new Map(K631_KEYS.map((k) => [k.id, k]));
export const K631_KEY_BY_TABLE = new Map(K631_KEYS.map((k) => [k.table, k]));
export const K631_LAYOUT_UNITS_X = 16;
export const K631_LAYOUT_ROWS = 5;

export const K631_VISUAL_LAYOUT: VisualKeyboardLayout = {
  id: 'redragon-k631-pro',
  name: 'Redragon Castor Pro (65%)',
  unitsX: K631_LAYOUT_UNITS_X,
  rows: K631_LAYOUT_ROWS,
  keys: K631_KEYS.map((k) => ({
    id: k.id,
    label: k.label,
    row: k.row,
    x: k.x,
    w: k.w,
    groups: k.groups,
    metaText: `slot ${k.slot} / table ${k.table}`,
  })),
};
