export type KeyGroup = 'fnrow' | 'numbers' | 'alphas' | 'modifiers' | 'wasd' | 'arrows' | 'nav';

export interface VisualKeyDef {
  id: string;
  label: string;
  /** Y coordinate in keycap units (0 = top row; supports fractional gaps like 1.25 for TKL F-row separation) */
  row: number;
  x: number;
  w: number;
  groups: KeyGroup[];
  /** Tooltip / debug metadata */
  metaText?: string;
}

export interface VisualKeyboardLayout {
  id: string;
  name: string;
  unitsX: number;
  rows: number;
  keys: VisualKeyDef[];
}
