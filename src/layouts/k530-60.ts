import type { KeyGroup, VisualKeyboardLayout } from './types';

export interface K530Key {
  id: string;
  label: string;
  row: number;
  x: number;
  w: number;
  /** EVision 6x21 LED index (0..125) used in Command 0x10 / 0x11 custom color packets */
  ledIndex: number;
  groups: KeyGroup[];
}

/**
 * Redragon Draconic (K530W-RGB) — 61-key 60% ANSI layout (15u x 5 rows).
 * Uses EVision stock 6x21 LED matrix indices (offset = ledIndex * 3).
 * Row 0 (numbers/Esc) maps to EVision row 1 (indices 21..34), Row 1 to 42..55,
 * Row 2 to 63..76, Row 3 to 84..97, Row 4 to 105..113.
 */
export const K530_KEYS: K530Key[] = [
  // Row 0 — Esc, 1..0, -, =, Backspace (14 keys, 15u)
  { id: 'esc', label: 'Esc', row: 0, x: 0, w: 1, ledIndex: 21, groups: ['modifiers'] },
  { id: '1', label: '1', row: 0, x: 1, w: 1, ledIndex: 22, groups: ['numbers'] },
  { id: '2', label: '2', row: 0, x: 2, w: 1, ledIndex: 23, groups: ['numbers'] },
  { id: '3', label: '3', row: 0, x: 3, w: 1, ledIndex: 24, groups: ['numbers'] },
  { id: '4', label: '4', row: 0, x: 4, w: 1, ledIndex: 25, groups: ['numbers'] },
  { id: '5', label: '5', row: 0, x: 5, w: 1, ledIndex: 26, groups: ['numbers'] },
  { id: '6', label: '6', row: 0, x: 6, w: 1, ledIndex: 27, groups: ['numbers'] },
  { id: '7', label: '7', row: 0, x: 7, w: 1, ledIndex: 28, groups: ['numbers'] },
  { id: '8', label: '8', row: 0, x: 8, w: 1, ledIndex: 29, groups: ['numbers'] },
  { id: '9', label: '9', row: 0, x: 9, w: 1, ledIndex: 30, groups: ['numbers'] },
  { id: '0', label: '0', row: 0, x: 10, w: 1, ledIndex: 31, groups: ['numbers'] },
  { id: 'minus', label: '-', row: 0, x: 11, w: 1, ledIndex: 32, groups: ['numbers'] },
  { id: 'equal', label: '=', row: 0, x: 12, w: 1, ledIndex: 33, groups: ['numbers'] },
  { id: 'backspace', label: 'Bksp', row: 0, x: 13, w: 2, ledIndex: 34, groups: ['modifiers'] },

  // Row 1 — Tab, Q..P, [, ], \ (14 keys, 15u)
  { id: 'tab', label: 'Tab', row: 1, x: 0, w: 1.5, ledIndex: 42, groups: ['modifiers'] },
  { id: 'q', label: 'Q', row: 1, x: 1.5, w: 1, ledIndex: 43, groups: ['alphas'] },
  { id: 'w', label: 'W', row: 1, x: 2.5, w: 1, ledIndex: 44, groups: ['alphas', 'wasd', 'arrows'] },
  { id: 'e', label: 'E', row: 1, x: 3.5, w: 1, ledIndex: 45, groups: ['alphas'] },
  { id: 'r', label: 'R', row: 1, x: 4.5, w: 1, ledIndex: 46, groups: ['alphas'] },
  { id: 't', label: 'T', row: 1, x: 5.5, w: 1, ledIndex: 47, groups: ['alphas'] },
  { id: 'y', label: 'Y', row: 1, x: 6.5, w: 1, ledIndex: 48, groups: ['alphas'] },
  { id: 'u', label: 'U', row: 1, x: 7.5, w: 1, ledIndex: 49, groups: ['alphas'] },
  { id: 'i', label: 'I', row: 1, x: 8.5, w: 1, ledIndex: 50, groups: ['alphas'] },
  { id: 'o', label: 'O', row: 1, x: 9.5, w: 1, ledIndex: 51, groups: ['alphas'] },
  { id: 'p', label: 'P', row: 1, x: 10.5, w: 1, ledIndex: 52, groups: ['alphas'] },
  { id: 'lbracket', label: '[', row: 1, x: 11.5, w: 1, ledIndex: 53, groups: ['alphas'] },
  { id: 'rbracket', label: ']', row: 1, x: 12.5, w: 1, ledIndex: 54, groups: ['alphas'] },
  { id: 'backslash', label: '\\', row: 1, x: 13.5, w: 1.5, ledIndex: 55, groups: ['modifiers'] },

  // Row 2 — Caps, A..', Enter (13 keys, 15u)
  { id: 'caps', label: 'Caps', row: 2, x: 0, w: 1.75, ledIndex: 63, groups: ['modifiers'] },
  { id: 'a', label: 'A', row: 2, x: 1.75, w: 1, ledIndex: 64, groups: ['alphas', 'wasd', 'arrows'] },
  { id: 's', label: 'S', row: 2, x: 2.75, w: 1, ledIndex: 65, groups: ['alphas', 'wasd', 'arrows'] },
  { id: 'd', label: 'D', row: 2, x: 3.75, w: 1, ledIndex: 66, groups: ['alphas', 'wasd', 'arrows'] },
  { id: 'f', label: 'F', row: 2, x: 4.75, w: 1, ledIndex: 67, groups: ['alphas'] },
  { id: 'g', label: 'G', row: 2, x: 5.75, w: 1, ledIndex: 68, groups: ['alphas'] },
  { id: 'h', label: 'H', row: 2, x: 6.75, w: 1, ledIndex: 69, groups: ['alphas'] },
  { id: 'j', label: 'J', row: 2, x: 7.75, w: 1, ledIndex: 70, groups: ['alphas'] },
  { id: 'k', label: 'K', row: 2, x: 8.75, w: 1, ledIndex: 71, groups: ['alphas'] },
  { id: 'l', label: 'L', row: 2, x: 9.75, w: 1, ledIndex: 72, groups: ['alphas'] },
  { id: 'semi', label: ';', row: 2, x: 10.75, w: 1, ledIndex: 73, groups: ['alphas'] },
  { id: 'quote', label: "'", row: 2, x: 11.75, w: 1, ledIndex: 74, groups: ['alphas'] },
  { id: 'enter', label: 'Enter', row: 2, x: 12.75, w: 2.25, ledIndex: 76, groups: ['modifiers'] },

  // Row 3 — LShift, Z../, RShift (12 keys, 15u)
  { id: 'lshift', label: 'Shift', row: 3, x: 0, w: 2.25, ledIndex: 84, groups: ['modifiers'] },
  { id: 'z', label: 'Z', row: 3, x: 2.25, w: 1, ledIndex: 86, groups: ['alphas'] },
  { id: 'x', label: 'X', row: 3, x: 3.25, w: 1, ledIndex: 87, groups: ['alphas'] },
  { id: 'c', label: 'C', row: 3, x: 4.25, w: 1, ledIndex: 88, groups: ['alphas'] },
  { id: 'v', label: 'V', row: 3, x: 5.25, w: 1, ledIndex: 89, groups: ['alphas'] },
  { id: 'b', label: 'B', row: 3, x: 6.25, w: 1, ledIndex: 90, groups: ['alphas'] },
  { id: 'n', label: 'N', row: 3, x: 7.25, w: 1, ledIndex: 91, groups: ['alphas'] },
  { id: 'm', label: 'M', row: 3, x: 8.25, w: 1, ledIndex: 92, groups: ['alphas'] },
  { id: 'comma', label: ',', row: 3, x: 9.25, w: 1, ledIndex: 93, groups: ['alphas'] },
  { id: 'period', label: '.', row: 3, x: 10.25, w: 1, ledIndex: 94, groups: ['alphas'] },
  { id: 'slash', label: '/', row: 3, x: 11.25, w: 1, ledIndex: 95, groups: ['alphas'] },
  { id: 'rshift', label: 'Shift', row: 3, x: 12.25, w: 2.75, ledIndex: 97, groups: ['modifiers'] },

  // Row 4 — Bottom Modifiers & Space (8 keys, 15u)
  // Exact K530 matrix cols: 0, 1, 2, [3-5 empty], 6=Space, [7-8 empty], 9=RAlt, 10=Fn1, [11 empty], 12=Fn2, 13=RCtrl
  { id: 'lctrl', label: 'Ctrl', row: 4, x: 0, w: 1.25, ledIndex: 105, groups: ['modifiers'] },
  { id: 'lwin', label: 'Win', row: 4, x: 1.25, w: 1.25, ledIndex: 106, groups: ['modifiers'] },
  { id: 'lalt', label: 'Alt', row: 4, x: 2.5, w: 1.25, ledIndex: 107, groups: ['modifiers'] },
  { id: 'space', label: 'Space', row: 4, x: 3.75, w: 6.25, ledIndex: 111, groups: ['modifiers'] },
  { id: 'ralt', label: 'Alt', row: 4, x: 10, w: 1.25, ledIndex: 114, groups: ['modifiers'] },
  { id: 'fn1', label: 'Fn1', row: 4, x: 11.25, w: 1.25, ledIndex: 115, groups: ['modifiers'] },
  { id: 'fn2', label: 'Fn2', row: 4, x: 12.5, w: 1.25, ledIndex: 117, groups: ['modifiers'] },
  { id: 'rctrl', label: 'Ctrl', row: 4, x: 13.75, w: 1.25, ledIndex: 118, groups: ['modifiers'] },
];

export const K530_KEY_BY_LED = new Map(K530_KEYS.map((k) => [k.ledIndex, k]));

export const K530_VISUAL_LAYOUT: VisualKeyboardLayout = {
  id: 'redragon-k530w-rgb',
  name: 'Redragon Draconic (60%)',
  unitsX: 15,
  rows: 5,
  keys: K530_KEYS.map((k) => ({
    id: k.id,
    label: k.label,
    row: k.row,
    x: k.x,
    w: k.w,
    groups: k.groups,
    metaText: `LED #${k.ledIndex}`,
  })),
};
