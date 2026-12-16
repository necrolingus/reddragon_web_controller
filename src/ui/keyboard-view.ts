import type { VisualKeyDef, VisualKeyboardLayout } from '../layouts/types';

export type PaintTool = 'brush' | 'eraser' | 'eyedropper';

export interface KeyboardViewCallbacks {
  onPaintKey: (keyId: string, tool: PaintTool) => void;
  onPaintStrokeStart: () => void;
  onPaintStrokeEnd: () => void;
}

/**
 * High-performance interactive keyboard canvas supporting arbitrary layouts
 * (65% Castor Pro, 60% Draconic, etc.). Updates individual keycap colors directly
 * via CSS custom properties with zero full-DOM redraws during drag-painting.
 */
export class KeyboardView {
  private container: HTMLElement;
  private layout: VisualKeyboardLayout;
  private keyButtons = new Map<string, HTMLButtonElement>();
  private callbacks: KeyboardViewCallbacks;
  private activeTool: PaintTool = 'brush';
  private isPointerDown = false;
  private activeStrokeTool: PaintTool = 'brush';
  private paintedInStroke = new Set<string>();
  private readonly onWindowPointerUp: () => void;

  constructor(container: HTMLElement, layout: VisualKeyboardLayout, callbacks: KeyboardViewCallbacks) {
    this.container = container;
    this.layout = layout;
    this.callbacks = callbacks;

    this.onWindowPointerUp = () => {
      if (this.isPointerDown) {
        this.isPointerDown = false;
        this.paintedInStroke.clear();
        this.callbacks.onPaintStrokeEnd();
      }
    };
    window.addEventListener('pointerup', this.onWindowPointerUp);
    this.mount();
  }

  destroy(): void {
    window.removeEventListener('pointerup', this.onWindowPointerUp);
  }

  setTool(tool: PaintTool): void {
    this.activeTool = tool;
    this.container.dataset.tool = tool;
  }

  setBrightness(pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    this.container.style.setProperty('--kbd-brightness', String(clamped / 100));
  }

  syncColors(colors: Record<string, string>): void {
    for (const [keyId, btn] of this.keyButtons.entries()) {
      const hex = colors[keyId] || '';
      this.applyKeyVisual(btn, hex);
    }
  }

  updateKey(keyId: string, hex: string): void {
    const btn = this.keyButtons.get(keyId);
    if (btn) {
      this.applyKeyVisual(btn, hex);
    }
  }

  private applyKeyVisual(btn: HTMLButtonElement, hex: string): void {
    if (hex && hex !== '#000000') {
      btn.style.setProperty('--key-color', hex);
      btn.classList.add('is-lit');
    } else {
      btn.style.removeProperty('--key-color');
      btn.classList.remove('is-lit');
    }
  }

  private mount(): void {
    this.container.innerHTML = '';
    this.keyButtons.clear();

    const deck = document.createElement('div');
    deck.className = 'kbd-deck';
    deck.style.setProperty('--cols', String(this.layout.unitsX));
    deck.style.setProperty('--rows', String(this.layout.rows));
    deck.style.aspectRatio = `${this.layout.unitsX} / ${this.layout.rows}`;

    deck.addEventListener('contextmenu', (e) => e.preventDefault());

    for (const key of this.layout.keys) {
      const btn = this.createKeyElement(key);
      this.keyButtons.set(key.id, btn);
      deck.appendChild(btn);
    }

    this.container.appendChild(deck);
  }

  private createKeyElement(key: VisualKeyDef): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kbd-key';
    btn.dataset.keyId = key.id;
    btn.title = `${key.label}${key.metaText ? ` (${key.metaText})` : ''} — Left-click: paint, Right-click: erase`;

    const leftPct = (key.x / this.layout.unitsX) * 100;
    const widthPct = (key.w / this.layout.unitsX) * 100;
    const topPct = (key.row / this.layout.rows) * 100;
    const heightPct = (1 / this.layout.rows) * 100;

    btn.style.left = `${leftPct}%`;
    btn.style.top = `${topPct}%`;
    btn.style.width = `${widthPct}%`;
    btn.style.height = `${heightPct}%`;

    const label = document.createElement('span');
    label.className = 'kbd-key-label';
    label.textContent = key.label;
    btn.appendChild(label);

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const tool: PaintTool = e.button === 2 ? 'eraser' : this.activeTool;
      this.isPointerDown = true;
      this.activeStrokeTool = tool;
      this.paintedInStroke.clear();
      this.callbacks.onPaintStrokeStart();
      this.paintedInStroke.add(key.id);
      this.callbacks.onPaintKey(key.id, tool);
    });

    btn.addEventListener('pointerenter', () => {
      if (!this.isPointerDown || this.activeStrokeTool === 'eyedropper') return;
      if (this.paintedInStroke.has(key.id)) return;
      this.paintedInStroke.add(key.id);
      this.callbacks.onPaintKey(key.id, this.activeStrokeTool);
    });

    return btn;
  }
}
