export type KeyGroup = 'numbers' | 'alphas' | 'modifiers' | 'wasd' | 'arrows' | 'nav';

export interface VisualKeyDef {
  id: string;
  label: string;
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
