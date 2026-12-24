import { K530_VISUAL_LAYOUT } from '../layouts/k530-60';
import { K552_VISUAL_LAYOUT } from '../layouts/k552-tkl';
import { K631_VISUAL_LAYOUT } from '../layouts/k631-65';
import type { VisualKeyboardLayout } from '../layouts/types';

export interface SavedPreset {
  id: string;
  name: string;
  keyboardId: string;
  kind: 'perkey' | 'hardware';
  createdAt: string;
  builtIn?: boolean;
  perKeyColors?: Record<string, string>;
  perKeyBrightness?: number;
  hardware?: {
    modeId: number;
    brightness: number;
    speed: number;
    colorIndex?: number;
    colorHex?: string;
    rainbow?: boolean;
    direction?: 'left' | 'right';
  };
}

const STORAGE_KEY = 'redragon_web_controller.presets.v1';

export const STARLIGHT_PALETTE = [
  '#ff2a4b', // bright red
  '#ff7a00', // vivid orange
  '#ffe600', // bright yellow
  '#22ff66', // bright green
  '#00e5c0', // bright teal
  '#00d8ff', // vivid cyan
  '#3b82ff', // bright blue
  '#a855ff', // vivid purple
  '#ff38b8', // hot pink
  '#ffffff', // pure white
];

/**
 * Generates a bright, high-contrast static starlight map for any keyboard layout,
 * avoiding identical colors on immediately adjacent horizontal or vertical keys.
 */
export function generateStarlightColors(
  layout: VisualKeyboardLayout,
  seed?: number,
): Record<string, string> {
  // Simple mulberry32 PRNG (deterministic when seed is provided, random otherwise)
  let s = (seed ?? Math.floor(Math.random() * 0xffffffff)) >>> 0;
  const nextRand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const result: Record<string, string> = {};
  const placed: Array<{ row: number; cx: number; hex: string }> = [];

  for (const key of layout.keys) {
    const cx = key.x + key.w / 2;
    const forbidden = new Set<string>();
    for (const prev of placed) {
      const sameRowNeighbor = Math.abs(prev.row - key.row) < 0.2 && Math.abs(prev.cx - cx) < 2.2;
      const aboveNeighbor = key.row - prev.row > 0.5 && key.row - prev.row < 1.5 && Math.abs(prev.cx - cx) < 1.1;
      if (sameRowNeighbor || aboveNeighbor) {
        forbidden.add(prev.hex);
      }
    }

    const candidates = STARLIGHT_PALETTE.filter((hex) => !forbidden.has(hex));
    const pool = candidates.length > 0 ? candidates : STARLIGHT_PALETTE;
    const picked = pool[Math.floor(nextRand() * pool.length)];
    result[key.id] = picked;
    placed.push({ row: key.row, cx, hex: picked });
  }

  return result;
}

function buildStartersForLayout(layout: VisualKeyboardLayout): SavedPreset[] {
  const workClean: Record<string, string> = {};
  const wasdGaming: Record<string, string> = {};
  const sunset: Record<string, string> = {};
  const starlight = generateStarlightColors(layout, 0x53746172);

  for (const key of layout.keys) {
    if (key.id === 'esc') {
      workClean[key.id] = '#ef4444';
    } else if (key.groups.includes('modifiers') || key.groups.includes('nav')) {
      workClean[key.id] = '#60a5fa';
    } else {
      workClean[key.id] = '#cbd5e1';
    }

    if (key.groups.includes('wasd')) {
      wasdGaming[key.id] = '#ff1e42';
    } else if (key.groups.includes('arrows') || key.id === 'esc') {
      wasdGaming[key.id] = '#f59e0b';
    } else if (key.groups.includes('numbers')) {
      wasdGaming[key.id] = '#38bdf8';
    } else if (key.id === 'space') {
      wasdGaming[key.id] = '#a855f7';
    } else {
      wasdGaming[key.id] = '#1d4ed8';
    }

    const t = Math.min(1, Math.max(0, key.x / Math.max(1, layout.unitsX - 1)));
    const r = Math.round(255 * (1 - t * 0.65));
    const g = Math.round(45 + 150 * Math.sin(t * Math.PI));
    const b = Math.round(60 + 195 * t);
    sunset[key.id] =
      '#' +
      [r, g, b]
        .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
        .join('');
  }

  return [
    {
      id: `starter-${layout.id}-work-clean`,
      name: 'Work Clean (Ice + Accent)',
      keyboardId: layout.id,
      kind: 'perkey',
      createdAt: '2026-12-16T00:00:00.000Z',
      builtIn: true,
      perKeyColors: workClean,
    },
    {
      id: `starter-${layout.id}-wasd-gaming`,
      name: 'WASD Gaming',
      keyboardId: layout.id,
      kind: 'perkey',
      createdAt: '2026-12-16T00:00:00.000Z',
      builtIn: true,
      perKeyColors: wasdGaming,
    },
    {
      id: `starter-${layout.id}-sunset`,
      name: 'Sunset Gradient',
      keyboardId: layout.id,
      kind: 'perkey',
      createdAt: '2026-12-16T00:00:00.000Z',
      builtIn: true,
      perKeyColors: sunset,
    },
    {
      id: `starter-${layout.id}-starlight`,
      name: 'Static Starlight',
      keyboardId: layout.id,
      kind: 'perkey',
      createdAt: '2026-12-24T00:00:00.000Z',
      builtIn: true,
      perKeyColors: starlight,
    },
  ];
}

export class PresetStore {
  private userPresets: SavedPreset[] = [];
  private starters: SavedPreset[] = [
    ...buildStartersForLayout(K631_VISUAL_LAYOUT),
    ...buildStartersForLayout(K530_VISUAL_LAYOUT),
    ...buildStartersForLayout(K552_VISUAL_LAYOUT),
  ];

  constructor() {
    this.userPresets = this.loadFromStorage();
  }

  private loadFromStorage(): SavedPreset[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.userPresets));
    } catch {
      // Ignore storage quota errors
    }
  }

  list(keyboardId: string): SavedPreset[] {
    return [
      ...this.userPresets.filter((p) => p.keyboardId === keyboardId),
      ...this.starters.filter((p) => p.keyboardId === keyboardId),
    ];
  }

  save(preset: Omit<SavedPreset, 'id' | 'createdAt'>): SavedPreset {
    const entry: SavedPreset = {
      ...preset,
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    this.userPresets = [entry, ...this.userPresets];
    this.persist();
    return entry;
  }

  delete(id: string): void {
    this.userPresets = this.userPresets.filter((p) => p.id !== id);
    this.persist();
  }

  exportPreset(preset: SavedPreset): string {
    return JSON.stringify(
      {
        schema: 'redragon-web-controller/preset/v1',
        preset: {
          name: preset.name,
          keyboardId: preset.keyboardId,
          kind: preset.kind,
          perKeyColors: preset.perKeyColors,
          perKeyBrightness: preset.perKeyBrightness,
          hardware: preset.hardware,
        },
      },
      null,
      2,
    );
  }

  importFromJson(jsonText: string, fallbackKeyboardId: string): SavedPreset {
    const parsed = JSON.parse(jsonText);
    const source = parsed?.preset ?? parsed;
    if (!source || typeof source.name !== 'string' || (source.kind !== 'perkey' && source.kind !== 'hardware')) {
      throw new Error('Invalid preset JSON file.');
    }
    return this.save({
      name: source.name.trim() || 'Imported Preset',
      keyboardId: typeof source.keyboardId === 'string' ? source.keyboardId : fallbackKeyboardId,
      kind: source.kind,
      perKeyColors: source.perKeyColors,
      perKeyBrightness: typeof source.perKeyBrightness === 'number' ? source.perKeyBrightness : undefined,
      hardware: source.hardware,
    });
  }
}
