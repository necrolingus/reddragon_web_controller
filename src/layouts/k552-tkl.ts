import type { KeyGroup, VisualKeyboardLayout } from './types';

export interface EVisionKey {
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
 * Redragon Kumara (K552RGB-1) — 87-key ANSI TKL layout (18.25u x 6.25u).
 * LED indices match both OpenRGB EVisionKeyboardController (6x21 matrix_map)
 * and SonixQMK redragon/k552/rev2/config_led.c (ledIndex = 21 * row + col).
 */
export const K552_KEYS: EVisionKey[] = [
  // Row 0 (y = 0) — Esc, F1..F12, PrtSc, ScrLk, Pause (16 keys)
  { id: 'esc', label: 'Esc', row: 0, x: 0, w: 1, ledIndex: 0, groups: ['modifiers', 'fnrow'] },
  { id: 'f1', label: 'F1', row: 0, x: 2, w: 1, ledIndex: 1, groups: ['fnrow'] },
  { id: 'f2', label: 'F2', row: 0, x: 3, w: 1, ledIndex: 2, groups: ['fnrow'] },
  { id: 'f3', label: 'F3', row: 0, x: 4, w: 1, ledIndex: 3, groups: ['fnrow'] },
  { id: 'f4', label: 'F4', row: 0, x: 5, w: 1, ledIndex: 4, groups: ['fnrow'] },
  { id: 'f5', label: 'F5', row: 0, x: 6.5, w: 1, ledIndex: 5, groups: ['fnrow'] },
  { id: 'f6', label: 'F6', row: 0, x: 7.5, w: 1, ledIndex: 6, groups: ['fnrow'] },
  { id: 'f7', label: 'F7', row: 0, x: 8.5, w: 1, ledIndex: 7, groups: ['fnrow'] },
  { id: 'f8', label: 'F8', row: 0, x: 9.5, w: 1, ledIndex: 8, groups: ['fnrow'] },
  { id: 'f9', label: 'F9', row: 0, x: 11, w: 1, ledIndex: 9, groups: ['fnrow'] },
  { id: 'f10', label: 'F10', row: 0, x: 12, w: 1, ledIndex: 10, groups: ['fnrow'] },
  { id: 'f11', label: 'F11', row: 0, x: 13, w: 1, ledIndex: 11, groups: ['fnrow'] },
  { id: 'f12', label: 'F12', row: 0, x: 14, w: 1, ledIndex: 12, groups: ['fnrow'] },
  { id: 'prtsc', label: 'PrtSc', row: 0, x: 15.25, w: 1, ledIndex: 14, groups: ['nav'] },
  { id: 'scrlk', label: 'ScrLk', row: 0, x: 16.25, w: 1, ledIndex: 15, groups: ['nav'] },
  { id: 'pause', label: 'Pause', row: 0, x: 17.25, w: 1, ledIndex: 16, groups: ['nav'] },

  // Row 1 (y = 1.25) — `, 1..0, -, =, Backspace, Ins, Home, PgUp (17 keys)
  { id: 'grave', label: '` ~', row: 1.25, x: 0, w: 1, ledIndex: 21, groups: ['numbers'] },
  { id: '1', label: '1', row: 1.25, x: 1, w: 1, ledIndex: 22, groups: ['numbers'] },
  { id: '2', label: '2', row: 1.25, x: 2, w: 1, ledIndex: 23, groups: ['numbers'] },
  { id: '3', label: '3', row: 1.25, x: 3, w: 1, ledIndex: 24, groups: ['numbers'] },
  { id: '4', label: '4', row: 1.25, x: 4, w: 1, ledIndex: 25, groups: ['numbers'] },
  { id: '5', label: '5', row: 1.25, x: 5, w: 1, ledIndex: 26, groups: ['numbers'] },
  { id: '6', label: '6', row: 1.25, x: 6, w: 1, ledIndex: 27, groups: ['numbers'] },
  { id: '7', label: '7', row: 1.25, x: 7, w: 1, ledIndex: 28, groups: ['numbers'] },
  { id: '8', label: '8', row: 1.25, x: 8, w: 1, ledIndex: 29, groups: ['numbers'] },
  { id: '9', label: '9', row: 1.25, x: 9, w: 1, ledIndex: 30, groups: ['numbers'] },
  { id: '0', label: '0', row: 1.25, x: 10, w: 1, ledIndex: 31, groups: ['numbers'] },
  { id: 'minus', label: '-', row: 1.25, x: 11, w: 1, ledIndex: 32, groups: ['numbers'] },
  { id: 'equal', label: '=', row: 1.25, x: 12, w: 1, ledIndex: 33, groups: ['numbers'] },
  { id: 'backspace', label: 'Bksp', row: 1.25, x: 13, w: 2, ledIndex: 34, groups: ['modifiers'] },
  { id: 'ins', label: 'Ins', row: 1.25, x: 15.25, w: 1, ledIndex: 35, groups: ['nav'] },
  { id: 'home', label: 'Home', row: 1.25, x: 16.25, w: 1, ledIndex: 36, groups: ['nav'] },
  { id: 'pgup', label: 'PgUp', row: 1.25, x: 17.25, w: 1, ledIndex: 37, groups: ['nav'] },

  // Row 2 (y = 2.25) — Tab, Q..P, [, ], \, Del, End, PgDn (17 keys)
  { id: 'tab', label: 'Tab', row: 2.25, x: 0, w: 1.5, ledIndex: 42, groups: ['modifiers'] },
  { id: 'q', label: 'Q', row: 2.25, x: 1.5, w: 1, ledIndex: 43, groups: ['alphas'] },
  { id: 'w', label: 'W', row: 2.25, x: 2.5, w: 1, ledIndex: 44, groups: ['alphas', 'wasd'] },
  { id: 'e', label: 'E', row: 2.25, x: 3.5, w: 1, ledIndex: 45, groups: ['alphas'] },
  { id: 'r', label: 'R', row: 2.25, x: 4.5, w: 1, ledIndex: 46, groups: ['alphas'] },
  { id: 't', label: 'T', row: 2.25, x: 5.5, w: 1, ledIndex: 47, groups: ['alphas'] },
  { id: 'y', label: 'Y', row: 2.25, x: 6.5, w: 1, ledIndex: 48, groups: ['alphas'] },
  { id: 'u', label: 'U', row: 2.25, x: 7.5, w: 1, ledIndex: 49, groups: ['alphas'] },
  { id: 'i', label: 'I', row: 2.25, x: 8.5, w: 1, ledIndex: 50, groups: ['alphas'] },
  { id: 'o', label: 'O', row: 2.25, x: 9.5, w: 1, ledIndex: 51, groups: ['alphas'] },
  { id: 'p', label: 'P', row: 2.25, x: 10.5, w: 1, ledIndex: 52, groups: ['alphas'] },
  { id: 'lbracket', label: '[', row: 2.25, x: 11.5, w: 1, ledIndex: 53, groups: ['alphas'] },
  { id: 'rbracket', label: ']', row: 2.25, x: 12.5, w: 1, ledIndex: 54, groups: ['alphas'] },
  { id: 'backslash', label: '\\', row: 2.25, x: 13.5, w: 1.5, ledIndex: 55, groups: ['modifiers'] },
  { id: 'del', label: 'Del', row: 2.25, x: 15.25, w: 1, ledIndex: 56, groups: ['nav'] },
  { id: 'end', label: 'End', row: 2.25, x: 16.25, w: 1, ledIndex: 57, groups: ['nav'] },
  { id: 'pgdn', label: 'PgDn', row: 2.25, x: 17.25, w: 1, ledIndex: 58, groups: ['nav'] },

  // Row 3 (y = 3.25) — Caps, A..', Enter (13 keys)
  { id: 'caps', label: 'Caps', row: 3.25, x: 0, w: 1.75, ledIndex: 63, groups: ['modifiers'] },
  { id: 'a', label: 'A', row: 3.25, x: 1.75, w: 1, ledIndex: 64, groups: ['alphas', 'wasd'] },
  { id: 's', label: 'S', row: 3.25, x: 2.75, w: 1, ledIndex: 65, groups: ['alphas', 'wasd'] },
  { id: 'd', label: 'D', row: 3.25, x: 3.75, w: 1, ledIndex: 66, groups: ['alphas', 'wasd'] },
  { id: 'f', label: 'F', row: 3.25, x: 4.75, w: 1, ledIndex: 67, groups: ['alphas'] },
  { id: 'g', label: 'G', row: 3.25, x: 5.75, w: 1, ledIndex: 68, groups: ['alphas'] },
  { id: 'h', label: 'H', row: 3.25, x: 6.75, w: 1, ledIndex: 69, groups: ['alphas'] },
  { id: 'j', label: 'J', row: 3.25, x: 7.75, w: 1, ledIndex: 70, groups: ['alphas'] },
  { id: 'k', label: 'K', row: 3.25, x: 8.75, w: 1, ledIndex: 71, groups: ['alphas'] },
  { id: 'l', label: 'L', row: 3.25, x: 9.75, w: 1, ledIndex: 72, groups: ['alphas'] },
  { id: 'semi', label: ';', row: 3.25, x: 10.75, w: 1, ledIndex: 73, groups: ['alphas'] },
  { id: 'quote', label: "'", row: 3.25, x: 11.75, w: 1, ledIndex: 74, groups: ['alphas'] },
  { id: 'enter', label: 'Enter', row: 3.25, x: 12.75, w: 2.25, ledIndex: 76, groups: ['modifiers'] },

  // Row 4 (y = 4.25) — LShift, Z../, RShift, Up (13 keys)
  { id: 'lshift', label: 'Shift', row: 4.25, x: 0, w: 2.25, ledIndex: 84, groups: ['modifiers'] },
  { id: 'z', label: 'Z', row: 4.25, x: 2.25, w: 1, ledIndex: 86, groups: ['alphas'] },
  { id: 'x', label: 'X', row: 4.25, x: 3.25, w: 1, ledIndex: 87, groups: ['alphas'] },
  { id: 'c', label: 'C', row: 4.25, x: 4.25, w: 1, ledIndex: 88, groups: ['alphas'] },
  { id: 'v', label: 'V', row: 4.25, x: 5.25, w: 1, ledIndex: 89, groups: ['alphas'] },
  { id: 'b', label: 'B', row: 4.25, x: 6.25, w: 1, ledIndex: 90, groups: ['alphas'] },
  { id: 'n', label: 'N', row: 4.25, x: 7.25, w: 1, ledIndex: 91, groups: ['alphas'] },
  { id: 'm', label: 'M', row: 4.25, x: 8.25, w: 1, ledIndex: 92, groups: ['alphas'] },
  { id: 'comma', label: ',', row: 4.25, x: 9.25, w: 1, ledIndex: 93, groups: ['alphas'] },
  { id: 'period', label: '.', row: 4.25, x: 10.25, w: 1, ledIndex: 94, groups: ['alphas'] },
  { id: 'slash', label: '/', row: 4.25, x: 11.25, w: 1, ledIndex: 95, groups: ['alphas'] },
  { id: 'rshift', label: 'Shift', row: 4.25, x: 12.25, w: 2.75, ledIndex: 97, groups: ['modifiers'] },
  { id: 'up', label: '↑', row: 4.25, x: 16.25, w: 1, ledIndex: 99, groups: ['arrows'] },

  // Row 5 (y = 5.25) — LCtrl, LWin, LAlt, Space, RAlt, Fn, Menu, RCtrl, Left, Down, Right (11 keys)
  { id: 'lctrl', label: 'Ctrl', row: 5.25, x: 0, w: 1.25, ledIndex: 105, groups: ['modifiers'] },
  { id: 'lwin', label: 'Win', row: 5.25, x: 1.25, w: 1.25, ledIndex: 106, groups: ['modifiers'] },
  { id: 'lalt', label: 'Alt', row: 5.25, x: 2.5, w: 1.25, ledIndex: 107, groups: ['modifiers'] },
  { id: 'space', label: 'Space', row: 5.25, x: 3.75, w: 6.25, ledIndex: 108, groups: ['modifiers'] },
  { id: 'ralt', label: 'Alt', row: 5.25, x: 10, w: 1.25, ledIndex: 109, groups: ['modifiers'] },
  { id: 'fn', label: 'Fn', row: 5.25, x: 11.25, w: 1.25, ledIndex: 110, groups: ['modifiers'] },
  { id: 'menu', label: 'Menu', row: 5.25, x: 12.5, w: 1.25, ledIndex: 111, groups: ['modifiers'] },
  { id: 'rctrl', label: 'Ctrl', row: 5.25, x: 13.75, w: 1.25, ledIndex: 113, groups: ['modifiers'] },
  { id: 'left', label: '←', row: 5.25, x: 15.25, w: 1, ledIndex: 119, groups: ['arrows'] },
  { id: 'down', label: '↓', row: 5.25, x: 16.25, w: 1, ledIndex: 120, groups: ['arrows'] },
  { id: 'right', label: '→', row: 5.25, x: 17.25, w: 1, ledIndex: 121, groups: ['arrows'] },
];

export const K552_VISUAL_LAYOUT: VisualKeyboardLayout = {
  id: 'redragon-k552-tkl',
  name: 'Redragon Kumara K552 (TKL)',
  unitsX: 18.25,
  rows: 6.25,
  keys: K552_KEYS.map((k) => ({
    id: k.id,
    label: k.label,
    row: k.row,
    x: k.x,
    w: k.w,
    groups: k.groups,
    metaText: `LED #${k.ledIndex}`,
  })),
};
