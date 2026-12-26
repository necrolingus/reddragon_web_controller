import type { HidCollectionSummary, HidPacketLogEntry } from '../core/driver';
import {
  bytesToHex,
  formatHexDump,
  summarizeHidDevice,
  type HidManager,
  type HidManagerState,
} from '../core/hid-manager';
import { formatHex, KNOWN_KEYBOARDS } from '../core/registry';
import {
  EVisionK530Protocol,
  EVISION_MODES,
  type EVisionBoardState,
} from '../drivers/evision-k530/protocol';
import {
  K631Protocol,
  K631_MODES,
  K631_MULTICOLOUR_INDEX,
  K631_PAGES,
  K631_PALETTE,
  type K631BoardState,
} from '../drivers/sinowealth-k631/protocol';
import { K530_KEYS, K530_VISUAL_LAYOUT } from '../layouts/k530-60';
import { K552_KEYS, K552_VISUAL_LAYOUT, type EVisionKey } from '../layouts/k552-tkl';
import { K631_VISUAL_LAYOUT } from '../layouts/k631-65';
import type { KeyGroup, VisualKeyboardLayout } from '../layouts/types';
import { generateStarlightColors, PresetStore, type SavedPreset } from '../presets/preset-store';
import { KeyboardView, type PaintTool } from './keyboard-view';
import { ToastManager, type ToastKind } from './toast';

type AppTab = 'effects' | 'perkey' | 'inspector';
type KeyboardModelId = 'redragon-k631-pro' | 'redragon-k530w-rgb' | 'redragon-k552-tkl';
type EVisionModelId = 'redragon-k530w-rgb' | 'redragon-k552-tkl';

const QUICK_SWATCHES = [
  '#ff0000', // Pure Red
  '#ff6600', // Orange
  '#ffff00', // Pure Yellow
  '#00ff00', // Pure Green
  '#00ffaa', // Teal
  '#00ffff', // Pure Cyan
  '#0000ff', // Pure Blue
  '#8800ff', // Purple
  '#ff00ff', // Pure Magenta
  '#ffffff', // Pure White
  '#888888', // Dim White
  '#000000', // Off
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function describeUsagePage(page: number): string {
  if (page === 0x0001) return 'Generic Desktop';
  if (page === 0x0007) return 'Keyboard/Keypad';
  if (page === 0x000c) return 'Consumer';
  if (page >= 0xff00 && page <= 0xffff) return 'Vendor-Defined';
  return 'Other';
}

function describeCollectionType(type: number): string {
  switch (type) {
    case 0:
      return 'Physical';
    case 1:
      return 'Application';
    case 2:
      return 'Logical';
    case 3:
      return 'Report';
    default:
      return `Type ${type}`;
  }
}

export class RedragonStudioApp {
  private root: HTMLElement;
  private hid: HidManager;
  private k631: K631Protocol;
  private k530: EVisionK530Protocol;
  private presets: PresetStore;

  private activeTab: AppTab = 'effects';
  private previewModel: KeyboardModelId = 'redragon-k631-pro';
  private evisionLayoutOverride: EVisionModelId | null = null;
  private lastConnectedDevice: HIDDevice | null = null;
  private k631State: K631BoardState | null = null;
  private k530State: EVisionBoardState | null = null;

  // Phase 1 — K631 Hardware Effects controls
  private k631ModeId = 1;
  private k631Brightness = 4;
  private k631Speed = 2;
  private k631ColorIndex = 0;

  // Phase 3 — K530 Hardware Effects controls (full 24-bit RGB + direction + rainbow)
  private k530ModeId = 0x06; // Static
  private k530Brightness = 4;
  private k530Speed = 2;
  private k530Direction: 'left' | 'right' = 'left';
  private k530Rainbow = false;
  private k530ColorHex = '#ff0000';

  // Per-Key Studio state (scoped per keyboard model)
  private perKeyByModel: Record<KeyboardModelId, Record<string, string>> = {
    'redragon-k631-pro': {},
    'redragon-k530w-rgb': {},
    'redragon-k552-tkl': {},
  };
  private undoStack: Array<Record<string, string>> = [];
  private redoStack: Array<Record<string, string>> = [];
  private strokeStartSnapshot: Record<string, string> | null = null;
  private brushColor = '#ff0000';
  private activeTool: PaintTool = 'brush';
  private perKeyBrightness = 100; // 0..100 in 10% increments (non-destructive RGB scaling)
  private liveDirectPreview = true;
  private directThrottleTimer: number | null = null;
  private keyboardView: KeyboardView | null = null;

  // UI feedback & Inspector state
  private busy = false;
  private toasts = new ToastManager();
  private lastHexDump: { title: string; bytes: Uint8Array; diffSummary?: string } | null = null;
  private prevFeatureSnapshots = new Map<number, Uint8Array>();
  private copyDiagLabel = 'Copy Diagnostic JSON';
  private k530ProbeIndex = 21;

  constructor(root: HTMLElement, hid: HidManager) {
    this.root = root;
    this.hid = hid;
    this.k631 = new K631Protocol(hid);
    this.k530 = new EVisionK530Protocol(hid);
    this.presets = new PresetStore();

    // Seed all models with starter presets so the visual studio looks great immediately
    for (const modelId of ['redragon-k631-pro', 'redragon-k530w-rgb', 'redragon-k552-tkl'] as const) {
      const starters = this.presets.list(modelId);
      if (starters[0]?.perKeyColors) {
        this.perKeyByModel[modelId] = { ...starters[0].perKeyColors };
      }
    }

    this.hid.subscribe((state) => {
      if (state.activeDevice !== this.lastConnectedDevice) {
        this.lastConnectedDevice = state.activeDevice;
        this.k631State = null;
        this.k530State = null;
        this.evisionLayoutOverride = null;
        this.prevFeatureSnapshots.clear();
        this.lastHexDump = null;
        this.k631.resetBackup();
        this.undoStack = [];
        this.redoStack = [];

        const matchedId = state.activeMeta?.id;
        if (state.activeDevice && matchedId === 'redragon-k631-pro') {
          this.previewModel = 'redragon-k631-pro';
          void this.syncFromKeyboard(true);
        } else if (state.activeDevice && (matchedId === 'redragon-k530w-rgb' || matchedId === 'redragon-k552-tkl')) {
          this.previewModel = matchedId;
          void this.syncFromKeyboard(true);
        }
      }
      this.render(state);
    });
  }

  private isEVisionModel(model: KeyboardModelId): model is EVisionModelId {
    return model === 'redragon-k530w-rgb' || model === 'redragon-k552-tkl';
  }

  private getEVisionKeys(model: EVisionModelId): EVisionKey[] {
    return model === 'redragon-k552-tkl' ? K552_KEYS : K530_KEYS;
  }

  private getCurrentModel(state = this.hid.getState()): KeyboardModelId {
    const id = state.activeMeta?.id;
    if (id === 'redragon-k631-pro') return id;
    if (id === 'redragon-k530w-rgb' || id === 'redragon-k552-tkl') {
      return this.evisionLayoutOverride ?? id;
    }
    return this.previewModel;
  }

  private getCurrentLayout(model = this.getCurrentModel()): VisualKeyboardLayout {
    if (model === 'redragon-k530w-rgb') return K530_VISUAL_LAYOUT;
    if (model === 'redragon-k552-tkl') return K552_VISUAL_LAYOUT;
    return K631_VISUAL_LAYOUT;
  }

  private getPerKeyColors(model = this.getCurrentModel()): Record<string, string> {
    return this.perKeyByModel[model];
  }

  private setPerKeyColors(colors: Record<string, string>, model = this.getCurrentModel()): void {
    this.perKeyByModel[model] = colors;
  }

  private isSupportedConnected(state = this.hid.getState()): boolean {
    const id = state.activeMeta?.id;
    return Boolean(
      state.activeDevice?.opened &&
        (id === 'redragon-k631-pro' || id === 'redragon-k530w-rgb' || id === 'redragon-k552-tkl'),
    );
  }

  private showToast(text: string, kind: ToastKind = 'info'): void {
    this.toasts.show(text, kind, kind === 'error' ? 5000 : 3200);
  }

  private async runBusy(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.render(this.hid.getState());
    try {
      await action();
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      this.busy = false;
      this.render(this.hid.getState());
    }
  }

  private async syncFromKeyboard(silent = false): Promise<void> {
    const state = this.hid.getState();
    if (!this.isSupportedConnected(state)) return;
    const model = this.getCurrentModel(state);

    await this.runBusy(async () => {
      if (model === 'redragon-k631-pro') {
        const st = await this.k631.readState();
        this.k631State = st;
        if (!st.isPerKey) {
          this.k631ModeId = st.modeId;
          this.k631Brightness = st.brightness;
          this.k631Speed = st.speed;
          this.k631ColorIndex = st.colorIndex;
        } else {
          const stored = await this.k631.readPerKeyColors(st.perKeyFrame);
          if (Object.keys(stored).length > 0) {
            this.setPerKeyColors(stored, model);
          }
        }
        if (!silent) {
          const label = st.isPerKey
            ? 'Self-Define (Per-Key)'
            : (K631_MODES.find((m) => m.id === st.modeId)?.label ?? `Mode #${st.modeId}`);
          this.showToast(`Synced Castor Pro: ${label}`, 'ok');
        }
      } else if (this.isEVisionModel(model)) {
        const st = await this.k530.readState();
        this.k530State = st;
        this.k530Brightness = st.brightness;
        this.k530Speed = st.speed;
        this.k530Direction = st.direction;
        this.k530Rainbow = st.rainbow;
        this.k530ColorHex = st.colorHex;
        if (!st.isPerKey) {
          this.k530ModeId = st.modeId;
        } else {
          const stored = await this.k530.readPerKeyColors(this.getEVisionKeys(model));
          if (Object.keys(stored).length > 0) {
            this.setPerKeyColors(stored, model);
          }
        }
        if (!silent) {
          const modelName = model === 'redragon-k552-tkl' ? 'Kumara K552' : 'Draconic';
          const label = st.isPerKey
            ? 'Custom (Per-Key)'
            : (EVISION_MODES.find((m) => m.id === st.modeId)?.label ?? `Mode 0x${st.modeId.toString(16)}`);
          this.showToast(`Synced ${modelName}: ${label}`, 'ok');
        }
      }
    });
  }

  private pushUndo(snapshot: Record<string, string>): void {
    this.undoStack.push({ ...snapshot });
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack = [];
  }

  private scheduleDirectPreview(): void {
    const state = this.hid.getState();
    if (!this.liveDirectPreview || !this.isSupportedConnected(state)) return;
    if (this.getCurrentModel(state) !== 'redragon-k631-pro') return;
    if (this.directThrottleTimer !== null) return;

    this.directThrottleTimer = window.setTimeout(() => {
      this.directThrottleTimer = null;
      if (this.liveDirectPreview && this.getCurrentModel() === 'redragon-k631-pro' && this.isSupportedConnected()) {
        void this.k631.sendDirectFrame(this.getPerKeyColors('redragon-k631-pro'), this.perKeyBrightness).catch((err) => {
          this.hid.log('error', `Direct preview failed: ${err instanceof Error ? err.message : String(err)}`);
        });
      }
    }, 35);
  }

  private getOnboardSubtitle(model: KeyboardModelId): string | null {
    if (model === 'redragon-k631-pro' && this.k631State) {
      return this.k631State.isPerKey
        ? 'Onboard: Self-Define (Per-Key)'
        : `Onboard: ${K631_MODES.find((m) => m.id === this.k631State?.modeId)?.label ?? 'Unknown'}`;
    }
    if (this.isEVisionModel(model) && this.k530State) {
      return this.k530State.isPerKey
        ? 'Onboard: Custom (Per-Key)'
        : `Onboard: ${EVISION_MODES.find((m) => m.id === this.k530State?.modeId)?.label ?? 'Unknown'}`;
    }
    return null;
  }

  private render(state: HidManagerState): void {
    if (this.keyboardView) {
      this.keyboardView.destroy();
      this.keyboardView = null;
    }

    const active = state.activeDevice;
    const connected = this.isSupportedConnected(state);
    const model = this.getCurrentModel(state);
    const onboardLabel = connected ? this.getOnboardSubtitle(model) : null;

    this.root.innerHTML = `
      <div class="layout">
        <header class="topbar">
          <div class="brand">
            <div class="brand-dot" aria-hidden="true"></div>
            <div>
              <h1>Redragon Web Controller</h1>
              <p class="subtitle">
                ${
                  active
                    ? `${escapeHtml(state.activeMeta?.name ?? active.productName)} • <span class="mono">${formatHex(active.vendorId)}:${formatHex(active.productId)}</span>${onboardLabel ? ` • ${escapeHtml(onboardLabel)}` : ''}`
                    : 'Client-side WebHID RGB studio — zero install, 100% static'
                }
              </p>
            </div>
          </div>
          <div class="topbar-actions">
            ${
              state.supported
                ? `
                  <button class="btn btn-primary" data-action="connect-supported" ${this.busy ? 'disabled' : ''}>
                    ${active ? 'Switch Keyboard' : 'Connect Redragon'}
                  </button>
                  <button class="btn btn-secondary" data-action="connect-any" ${this.busy ? 'disabled' : ''}>
                    Inspect Any HID
                  </button>
                  ${
                    connected
                      ? `<button class="btn btn-secondary" data-action="sync-board" ${this.busy ? 'disabled' : ''}>Sync From Board</button>`
                      : ''
                  }
                  ${
                    active
                      ? `<button class="btn btn-ghost" data-action="disconnect" ${this.busy ? 'disabled' : ''}>Disconnect</button>`
                      : ''
                  }
                `
                : ''
            }
            <a
              class="btn btn-ghost btn-github"
              href="https://github.com/necrolingus/reddragon_web_controller"
              target="_blank"
              rel="noopener noreferrer"
              title="View repository on GitHub"
            >
              <svg class="icon-github" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/>
              </svg>
              <span>GitHub</span>
            </a>
          </div>
        </header>

        ${!state.supported ? this.renderUnsupportedBanner(state.secureContext) : ''}

        <div class="tabs-bar">
          <nav class="tabs" role="tablist">
            <button class="tab ${this.activeTab === 'effects' ? 'is-active' : ''}" data-tab="effects" role="tab">
              Hardware Effects
            </button>
            <button class="tab ${this.activeTab === 'perkey' ? 'is-active' : ''}" data-tab="perkey" role="tab">
              Per-Key Studio &amp; Presets
            </button>
            <button class="tab ${this.activeTab === 'inspector' ? 'is-active' : ''}" data-tab="inspector" role="tab">
              HID Inspector &amp; Log
            </button>
          </nav>

          ${
            !connected
              ? `
                <div class="model-switch">
                  <span class="small muted">Preview:</span>
                  <button class="btn btn-sm ${model === 'redragon-k631-pro' ? 'btn-primary' : 'btn-secondary'}" data-action="switch-preview" data-model="redragon-k631-pro">Castor Pro (65%)</button>
                  <button class="btn btn-sm ${model === 'redragon-k530w-rgb' ? 'btn-primary' : 'btn-secondary'}" data-action="switch-preview" data-model="redragon-k530w-rgb">Draconic (60%)</button>
                  <button class="btn btn-sm ${model === 'redragon-k552-tkl' ? 'btn-primary' : 'btn-secondary'}" data-action="switch-preview" data-model="redragon-k552-tkl">Kumara K552 (TKL)</button>
                </div>
              `
              : this.isEVisionModel(model)
                ? `
                  <div class="model-switch">
                    <span class="small muted">EVision Layout:</span>
                    <button class="btn btn-sm ${model === 'redragon-k530w-rgb' ? 'btn-primary' : 'btn-secondary'}" data-action="switch-evision-layout" data-model="redragon-k530w-rgb">Draconic (60%)</button>
                    <button class="btn btn-sm ${model === 'redragon-k552-tkl' ? 'btn-primary' : 'btn-secondary'}" data-action="switch-evision-layout" data-model="redragon-k552-tkl">Kumara K552 (TKL)</button>
                  </div>
                `
                : ''
          }
        </div>

        <main class="tab-panel">
          ${this.activeTab === 'effects' ? this.renderEffectsTab(state, model, connected) : ''}
          ${this.activeTab === 'perkey' ? this.renderPerKeyTab(model, connected) : ''}
          ${this.activeTab === 'inspector' ? this.renderInspectorTab(state, model, connected) : ''}
        </main>

        <footer class="app-footer">
          <p class="small muted">
            Protocol research &amp; open-source credits:
            <a href="https://github.com/slimani-dev/k631" target="_blank" rel="noopener noreferrer">Mohamed Slimani (slimani-dev/k631)</a> for Castor Pro SinoWealth protocol &amp; keymap ·
            <a href="https://gitlab.com/CalcProgrammer1/OpenRGB" target="_blank" rel="noopener noreferrer">OpenRGB (EVisionKeyboardController)</a> &amp;
            <a href="https://github.com/dokutan/rgb_keyboard" target="_blank" rel="noopener noreferrer">dokutan/rgb_keyboard</a> for EVision protocol ·
            <a href="https://github.com/SonixQMK/qmk_firmware" target="_blank" rel="noopener noreferrer">SonixQMK</a> for K530 LED matrix reference.
          </p>
        </footer>
      </div>
    `;

    this.bindEvents(state, model);
    if (this.activeTab === 'perkey') {
      this.mountKeyboardCanvas(model);
    }
  }

  private renderUnsupportedBanner(secureContext: boolean): string {
    return `
      <div class="alert alert-error">
        <strong>WebHID is unavailable in this browser context.</strong>
        <ul>
          <li>Use a Chromium-based desktop browser (<strong>Chrome, Edge, Brave, or Opera</strong>).</li>
          ${
            !secureContext
              ? `<li>Serve this page over <code>https://</code> or <code>http://localhost</code> (not <code>file://</code>).</li>`
              : ''
          }
          <li>On managed work laptops, IT policy (<code>DefaultWebHidGuardSetting</code>) may restrict WebHID.</li>
        </ul>
      </div>
    `;
  }

  private renderEffectsTab(state: HidManagerState, model: KeyboardModelId, connected: boolean): string {
    const callout = !connected
      ? `
        <div class="connect-callout">
          <div>
            <strong>No supported keyboard connected yet.</strong>
            <p class="muted small">Plug your <strong>Castor Pro (K631 Pro)</strong>, <strong>Draconic (K530W-RGB)</strong>, or <strong>Kumara (K552RGB-1)</strong> in via USB and click <strong>Connect Redragon</strong>.</p>
          </div>
          ${
            state.connectedDevices.length > 0
              ? `<button class="btn btn-secondary btn-sm" data-action="quick-reconnect">Reconnect Granted Device</button>`
              : ''
          }
        </div>
      `
      : '';

    return callout + (this.isEVisionModel(model)
      ? this.renderK530Effects(model, connected)
      : this.renderK631Effects(connected));
  }

  private renderK631Effects(connected: boolean): string {
    const modeSpec = K631_MODES.find((m) => m.id === this.k631ModeId) ?? K631_MODES[0];
    const hasBackup = this.k631.getInitialSettingsBackup() !== null;

    return `
      <div class="effects-grid-layout">
        <section class="card">
          <div class="card-header">
            <h2>Castor Pro — Built-In Firmware Effects (20)</h2>
            <span class="badge ${connected ? 'badge-ok' : 'badge-muted'}">
              ${connected ? 'Castor Pro Ready' : 'Preview Only'}
            </span>
          </div>
          <div class="mode-grid">
            ${K631_MODES.map(
              (m) => `
              <button
                type="button"
                class="mode-card ${m.id === this.k631ModeId ? 'is-selected' : ''}"
                data-action="select-k631-mode"
                data-mode-id="${m.id}"
              >
                <span class="mode-num mono">${String(m.id).padStart(2, '0')}</span>
                <span class="mode-name">${escapeHtml(m.label)}</span>
              </button>
            `,
            ).join('')}
          </div>
        </section>

        <section class="card controls-card">
          <div class="card-header">
            <h2>Effect Settings</h2>
            <span class="badge badge-accent">${escapeHtml(modeSpec.label)}</span>
          </div>

          <div class="control-block">
            <div class="control-label">
              <span>Brightness</span>
              <span class="mono">${this.k631Brightness === 0 ? '0 (Off)' : `${this.k631Brightness} / 4`}</span>
            </div>
            <input type="range" min="0" max="4" step="1" value="${this.k631Brightness}" data-control="k631-brightness" />
            <div class="range-ticks mono"><span>Off</span><span>25%</span><span>50%</span><span>75%</span><span>Max</span></div>
          </div>

          <div class="control-block ${!modeSpec.supportsSpeed ? 'is-disabled' : ''}">
            <div class="control-label">
              <span>Animation Speed</span>
              <span class="mono">${modeSpec.supportsSpeed ? `${this.k631Speed + 1} / 5` : 'N/A'}</span>
            </div>
            <input type="range" min="0" max="4" step="1" value="${this.k631Speed}" data-control="k631-speed" ${!modeSpec.supportsSpeed ? 'disabled' : ''} />
            <div class="range-ticks mono"><span>Slow</span><span>2</span><span>3</span><span>4</span><span>Fast</span></div>
          </div>

          ${this.renderModeColorControl({
            supported: modeSpec.supportsColor,
            isMulticolour: this.k631ColorIndex === K631_MULTICOLOUR_INDEX,
            activeLabel:
              this.k631ColorIndex === K631_MULTICOLOUR_INDEX
                ? 'Multicolour'
                : (K631_PALETTE[this.k631ColorIndex]?.name ?? 'Custom'),
            swatches: K631_PALETTE.map((p) => ({
              key: String(p.index),
              hex: p.hex,
              title: p.name,
              selected: this.k631ColorIndex === p.index,
            })),
            swatchAction: 'select-k631-palette',
            rgbAction: 'select-k631-palette',
            rgbValue: String(K631_MULTICOLOUR_INDEX),
            hint: 'Built-in modes use the 7-color firmware palette + Multicolour. For full 24-bit per-key colors, use <strong>Per-Key Studio</strong>.',
          })}

          <div class="action-stack">
            <button type="button" class="btn btn-primary btn-lg" data-action="apply-k631-mode" ${!connected || this.busy ? 'disabled' : ''}>
              ${this.busy ? 'Saving & Verifying...' : 'Apply & Save to Keyboard Memory'}
            </button>
            <div class="btn-row">
              <button type="button" class="btn btn-secondary btn-sm" data-action="save-hardware-preset">Save as Preset</button>
              ${hasBackup ? `<button type="button" class="btn btn-ghost btn-sm" data-action="download-backup">Download 0xC600 Backup (.bin)</button>` : ''}
            </div>
            <p class="small muted">Persists to flash page <code>0xC600</code> (verifies <code>5A A5</code> marker &amp; read-back).</p>
          </div>
        </section>
      </div>
    `;
  }

  private renderK530Effects(model: EVisionModelId, connected: boolean): string {
    const modeSpec = EVISION_MODES.find((m) => m.id === this.k530ModeId) ?? EVISION_MODES[5];
    const titleName = model === 'redragon-k552-tkl' ? 'Kumara K552' : 'Draconic K530W';

    return `
      <div class="effects-grid-layout">
        <section class="card">
          <div class="card-header">
            <h2>${titleName} — Built-In EVision Effects (${EVISION_MODES.length})</h2>
            <span class="badge ${connected ? 'badge-ok' : 'badge-muted'}">
              ${connected ? `${titleName} Ready` : 'Preview Only'}
            </span>
          </div>
          <div class="mode-grid">
            ${EVISION_MODES.map(
              (m) => `
              <button
                type="button"
                class="mode-card ${m.id === this.k530ModeId ? 'is-selected' : ''}"
                data-action="select-k530-mode"
                data-mode-id="${m.id}"
              >
                <span class="mode-num mono">${m.id.toString(16).toUpperCase().padStart(2, '0')}</span>
                <span class="mode-name">${escapeHtml(m.label)}</span>
              </button>
            `,
            ).join('')}
          </div>
        </section>

        <section class="card controls-card">
          <div class="card-header">
            <h2>Effect Settings</h2>
            <span class="badge badge-accent">${escapeHtml(modeSpec.label)}</span>
          </div>

          <div class="control-block ${!modeSpec.supportsBrightness ? 'is-disabled' : ''}">
            <div class="control-label">
              <span>Brightness</span>
              <span class="mono">${this.k530Brightness === 0 ? '0 (Off)' : `${this.k530Brightness} / 4`}</span>
            </div>
            <input type="range" min="0" max="4" step="1" value="${this.k530Brightness}" data-control="k530-brightness" ${!modeSpec.supportsBrightness ? 'disabled' : ''} />
            <div class="range-ticks mono"><span>Off</span><span>25%</span><span>50%</span><span>75%</span><span>Max</span></div>
          </div>

          <div class="control-block ${!modeSpec.supportsSpeed ? 'is-disabled' : ''}">
            <div class="control-label">
              <span>Animation Speed</span>
              <span class="mono">${modeSpec.supportsSpeed ? `${this.k530Speed + 1} / 5` : 'N/A'}</span>
            </div>
            <input type="range" min="0" max="4" step="1" value="${this.k530Speed}" data-control="k530-speed" ${!modeSpec.supportsSpeed ? 'disabled' : ''} />
            <div class="range-ticks mono"><span>Slow</span><span>2</span><span>3</span><span>4</span><span>Fast</span></div>
          </div>

          <div class="control-block ${!modeSpec.supportsDirection ? 'is-disabled' : ''}">
            <div class="control-label">
              <span>Direction</span>
              <span class="small muted">${this.k530Direction === 'left' ? 'Left ←' : 'Right →'}</span>
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm ${this.k530Direction === 'left' ? 'btn-primary' : 'btn-secondary'}" data-action="k530-dir" data-dir="left" ${!modeSpec.supportsDirection ? 'disabled' : ''}>← Left</button>
              <button type="button" class="btn btn-sm ${this.k530Direction === 'right' ? 'btn-primary' : 'btn-secondary'}" data-action="k530-dir" data-dir="right" ${!modeSpec.supportsDirection ? 'disabled' : ''}>Right →</button>
            </div>
          </div>

          ${this.renderModeColorControl({
            supported: modeSpec.supportsColor,
            isMulticolour: this.k530Rainbow,
            activeLabel: this.k530Rainbow
              ? 'Multicolour'
              : (K631_PALETTE.find((p) => p.hex.toLowerCase() === this.k530ColorHex.toLowerCase())?.name ??
                this.k530ColorHex.toUpperCase()),
            swatches: K631_PALETTE.map((p) => ({
              key: p.hex,
              hex: p.hex,
              title: p.name,
              selected: !this.k530Rainbow && this.k530ColorHex.toLowerCase() === p.hex.toLowerCase(),
            })),
            swatchAction: 'pick-k530-swatch',
            rgbAction: 'select-k530-rgb',
            rgbValue: 'rgb',
            customColorHex: this.k530ColorHex,
            customColorControl: 'k530-color',
            hint: 'Pick any quick swatch, <strong>RGB</strong> (multicolour), or a custom 24-bit color.',
          })}

          <div class="action-stack">
            <button type="button" class="btn btn-primary btn-lg" data-action="apply-k530-mode" ${!connected || this.busy ? 'disabled' : ''}>
              ${this.busy ? `Saving to ${titleName}...` : 'Apply & Save to Keyboard Memory'}
            </button>
            <div class="btn-row">
              <button type="button" class="btn btn-secondary btn-sm" data-action="save-hardware-preset">Save as Preset</button>
            </div>
            <p class="small muted">Sends EVision Command <code>0x06</code> over Report <code>0x04</code> (auto-saved onboard; keeps Bluetooth untouched).</p>
          </div>
        </section>
      </div>
    `;
  }

  /**
   * Shared Mode Color control used across all keyboards (fixed-palette & 24-bit RGB)
   * so swatches, the gradient RGB button, and custom color picker share one consistent UI.
   */
  private renderModeColorControl(opts: {
    supported: boolean;
    isMulticolour: boolean;
    activeLabel: string;
    swatches: Array<{ key: string; hex: string; title: string; selected: boolean }>;
    swatchAction: string;
    rgbAction: string;
    rgbValue: string;
    customColorHex?: string;
    customColorControl?: string;
    hint: string;
  }): string {
    const isCustomSelected =
      Boolean(opts.customColorHex) &&
      !opts.isMulticolour &&
      !opts.swatches.some((s) => s.selected);

    return `
      <div class="control-block ${!opts.supported ? 'is-disabled' : ''}">
        <div class="control-label">
          <span>Mode Color</span>
          <span class="small muted">${opts.supported ? escapeHtml(opts.activeLabel) : 'Fixed by effect'}</span>
        </div>
        <div class="palette-row">
          ${opts.swatches
            .map(
              (s) => `
            <button
              type="button"
              class="swatch-btn ${s.selected ? 'is-selected' : ''}"
              style="--swatch: ${s.hex}"
              title="${escapeHtml(s.title)}"
              data-action="${opts.swatchAction}"
              data-color-value="${escapeHtml(s.key)}"
              ${!opts.supported ? 'disabled' : ''}
            ></button>
          `,
            )
            .join('')}
          <button
            type="button"
            class="swatch-btn swatch-multi ${opts.isMulticolour ? 'is-selected' : ''}"
            title="Multicolour / Rainbow"
            data-action="${opts.rgbAction}"
            data-color-value="${escapeHtml(opts.rgbValue)}"
            ${!opts.supported ? 'disabled' : ''}
          >RGB</button>
        </div>
        ${
          opts.customColorHex && opts.customColorControl
            ? `
              <div class="custom-color-row">
                <label class="color-picker-pill ${isCustomSelected ? 'is-selected' : ''}" title="Pick any custom 24-bit RGB color">
                  <input
                    type="color"
                    value="${escapeHtml(opts.customColorHex)}"
                    data-control="${opts.customColorControl}"
                    ${!opts.supported ? 'disabled' : ''}
                  />
                  <span>Custom</span>
                  <span class="mono">${escapeHtml(opts.customColorHex.toUpperCase())}</span>
                </label>
              </div>
            `
            : ''
        }
        <p class="small muted">${opts.hint}</p>
      </div>
    `;
  }

  private renderPerKeyTab(model: KeyboardModelId, connected: boolean): string {
    const layout = this.getCurrentLayout(model);
    const presets = this.presets.list(model);
    const isK631 = model === 'redragon-k631-pro';

    return `
      <section class="card perkey-stage">
        <div class="card-header">
          <h2>${escapeHtml(layout.name)} — Per-Key Painter (${layout.keys.length} Keys)</h2>
          <span class="badge ${connected ? 'badge-ok' : 'badge-muted'}">
            ${connected ? 'Connected' : 'Preview Only'}
          </span>
        </div>

        <div class="perkey-toolbar">
          <div class="tool-group">
            <label class="color-picker-pill" title="Brush color">
              <input type="color" value="${escapeHtml(this.brushColor)}" data-control="brush-color" />
              <span class="mono">${escapeHtml(this.brushColor.toUpperCase())}</span>
            </label>
            <div class="mini-swatches">
              ${QUICK_SWATCHES.map(
                (hex) => `
                <button
                  type="button"
                  class="mini-swatch ${this.brushColor.toLowerCase() === hex ? 'is-selected' : ''}"
                  style="--swatch: ${hex}"
                  data-action="pick-swatch"
                  data-hex="${hex}"
                  title="${hex === '#000000' ? 'Off (#000000)' : hex.toUpperCase()}"
                ></button>
              `,
              ).join('')}
            </div>
          </div>

          <div class="tool-group">
            <button class="btn btn-sm ${this.activeTool === 'brush' ? 'btn-primary' : 'btn-secondary'}" data-action="set-tool" data-tool="brush">Brush</button>
            <button class="btn btn-sm ${this.activeTool === 'eraser' ? 'btn-primary' : 'btn-secondary'}" data-action="set-tool" data-tool="eraser">Eraser</button>
            <button class="btn btn-sm ${this.activeTool === 'eyedropper' ? 'btn-primary' : 'btn-secondary'}" data-action="set-tool" data-tool="eyedropper">Eyedropper</button>
            <button class="btn btn-sm btn-ghost" data-action="undo" ${this.undoStack.length === 0 ? 'disabled' : ''}>Undo</button>
            <button class="btn btn-sm btn-ghost" data-action="redo" ${this.redoStack.length === 0 ? 'disabled' : ''}>Redo</button>
          </div>
        </div>

        <div class="zone-bar">
          <span class="small muted">Quick Paint:</span>
          <button class="btn btn-sm btn-secondary" data-action="paint-zone" data-zone="all">All Keys</button>
          ${layout.keys.some((k) => k.groups.includes('fnrow')) ? `<button class="btn btn-sm btn-secondary" data-action="paint-zone" data-zone="fnrow">F-Row</button>` : ''}
          <button class="btn btn-sm btn-secondary" data-action="paint-zone" data-zone="wasd">WASD</button>
          <button class="btn btn-sm btn-secondary" data-action="paint-zone" data-zone="arrows">Arrows</button>
          <button class="btn btn-sm btn-secondary" data-action="paint-zone" data-zone="numbers">Numbers</button>
          <button class="btn btn-sm btn-secondary" data-action="paint-zone" data-zone="modifiers">Modifiers</button>
          ${layout.keys.some((k) => k.groups.includes('nav')) ? `<button class="btn btn-sm btn-secondary" data-action="paint-zone" data-zone="nav">Nav</button>` : ''}
          <button class="btn btn-sm btn-secondary" data-action="paint-starlight" title="Fill every key with a bright contrasting starlight color (click again to shuffle)">✦ Starlight</button>
          <button class="btn btn-sm btn-ghost" data-action="clear-all-keys">Clear All (Off)</button>
        </div>

        <div class="perkey-brightness-bar">
          <span class="perkey-brightness-label">Brightness</span>
          <input
            type="range"
            min="0"
            max="100"
            step="10"
            value="${this.perKeyBrightness}"
            data-control="perkey-brightness"
            aria-label="Per-Key Brightness"
          />
          <span class="mono perkey-brightness-val">${this.perKeyBrightness === 0 ? '0% (Off)' : `${this.perKeyBrightness}%`}</span>
        </div>

        <div class="kbd-frame">
          <div id="keyboard-canvas-mount" data-tool="${this.activeTool}"></div>
        </div>

        <div class="perkey-footer">
          ${
            isK631
              ? `
                <label class="toggle-inline">
                  <input type="checkbox" data-control="live-direct" ${this.liveDirectPreview ? 'checked' : ''} />
                  <span><strong>Live Preview</strong> via Direct Mode (<code>0x08</code> volatile RAM — zero flash wear)</span>
                </label>
              `
              : `<span class="small muted">EVision Custom Mode (<code>0x14</code>) saves your 24-bit per-key layout directly to onboard memory.</span>`
          }

          <div class="btn-row">
            ${
              isK631
                ? `
                  <button type="button" class="btn btn-secondary btn-sm" data-action="send-direct-now" ${!connected || this.busy ? 'disabled' : ''}>
                    Preview Live Now
                  </button>
                `
                : ''
            }
            <button type="button" class="btn btn-secondary btn-sm" data-action="load-perkey-from-board" ${!connected || this.busy ? 'disabled' : ''}>
              Read Stored Per-Key
            </button>
            <button type="button" class="btn btn-primary" data-action="save-perkey-to-board" ${!connected || this.busy ? 'disabled' : ''}>
              ${this.busy ? 'Saving...' : 'Save Per-Key to Keyboard Memory'}
            </button>
          </div>
        </div>
      </section>

      <section class="card presets-card">
        <div class="card-header">
          <h2>Presets — ${escapeHtml(layout.name)}</h2>
          <div class="btn-row">
            <button type="button" class="btn btn-sm btn-secondary" data-action="save-perkey-preset">Save Current Layout</button>
            <label class="btn btn-sm btn-ghost file-btn">
              Import JSON
              <input type="file" accept="application/json,.json" data-control="import-preset" hidden />
            </label>
          </div>
        </div>

        <div class="preset-grid">
          ${presets.map((p) => this.renderPresetCard(p)).join('')}
        </div>
      </section>
    `;
  }

  private renderPresetCard(preset: SavedPreset): string {
    const kindBadge = preset.kind === 'perkey' ? 'Per-Key' : 'Hardware';
    return `
      <div class="preset-item">
        <div class="preset-head">
          <strong>${escapeHtml(preset.name)}</strong>
          <span class="badge ${preset.builtIn ? 'badge-muted' : 'badge-accent'}">
            ${preset.builtIn ? `Starter • ${kindBadge}` : kindBadge}
          </span>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-sm btn-secondary" data-action="load-preset" data-preset-id="${escapeHtml(preset.id)}">Load</button>
          <button type="button" class="btn btn-sm btn-ghost" data-action="export-preset" data-preset-id="${escapeHtml(preset.id)}">Export JSON</button>
          ${!preset.builtIn ? `<button type="button" class="btn btn-sm btn-ghost" data-action="delete-preset" data-preset-id="${escapeHtml(preset.id)}">Delete</button>` : ''}
        </div>
      </div>
    `;
  }

  private renderInspectorTab(state: HidManagerState, model: KeyboardModelId, connected: boolean): string {
    const active = state.activeDevice;
    const summary = active ? summarizeHidDevice(active) : null;

    return `
      <div class="main-grid">
        <section class="card">
          <div class="card-header">
            <h2>Device &amp; Protocol Diagnostics</h2>
            <span class="badge ${active ? 'badge-ok' : 'badge-muted'}">
              ${active ? 'Open' : 'Disconnected'}
            </span>
          </div>

          ${
            active && summary
              ? `
                <dl class="kv-grid">
                  <dt>Product</dt>
                  <dd>${escapeHtml(summary.productName)}</dd>
                  <dt>VID : PID</dt>
                  <dd class="mono">${formatHex(summary.vendorId)} : ${formatHex(summary.productId)}</dd>
                  <dt>Matched Profile</dt>
                  <dd>${state.activeMeta ? `${escapeHtml(state.activeMeta.name)} (${escapeHtml(state.activeMeta.modelCode)})` : '<span class="muted">Unrecognized (Inspect Mode)</span>'}</dd>
                  <dt>Protocol Family</dt>
                  <dd>${state.activeMeta ? escapeHtml(state.activeMeta.protocolFamily) : '<span class="muted">Unknown</span>'}</dd>
                </dl>

                ${
                  !connected && summary
                    ? (() => {
                        const vendorFeatures = Array.from(
                          new Map(
                            summary.collections
                              .filter((c) => c.usagePage >= 0xff00)
                              .flatMap((c) => c.featureReports)
                              .map((r) => [r.reportId, r]),
                          ).values(),
                        ).sort((a, b) => a.reportId - b.reportId);
                        if (vendorFeatures.length === 0) return '';
                        return `
                          <div class="subsection">
                            <h3>Read-Only Feature Reports (Auto Byte-Diff)</h3>
                            <p class="small muted">Calls <code>receiveFeatureReport()</code> only (zero writes). Read once for a baseline, press an <code>Fn</code> combo on the keyboard, then read again to see which bytes changed.</p>
                            <div class="btn-row">
                              ${vendorFeatures
                                .map(
                                  (r) =>
                                    `<button class="btn btn-sm btn-secondary mono" data-action="read-raw-feature" data-report-id="${r.reportId}" ${this.busy ? 'disabled' : ''}>Read ${formatHex(r.reportId, 2)} (${r.byteLength}B)</button>`,
                                )
                                .join('')}
                              ${
                                this.prevFeatureSnapshots.size > 0
                                  ? `<button class="btn btn-sm btn-ghost" data-action="reset-feature-diff">Reset Diff</button>`
                                  : ''
                              }
                            </div>
                          </div>
                        `;
                      })()
                    : ''
                }

                ${
                  connected && model === 'redragon-k631-pro'
                    ? `
                      <div class="subsection">
                        <h3>Castor Pro Mailbox Reads (Read-Only)</h3>
                        <div class="btn-row">
                          <button class="btn btn-sm btn-secondary mono" data-action="inspect-page" data-op="131" data-page="${K631_PAGES.settings}" ${this.busy ? 'disabled' : ''}>Read 0xC600 (Settings)</button>
                          <button class="btn btn-sm btn-secondary mono" data-action="inspect-page" data-op="132" data-page="${K631_PAGES.frame1}" ${this.busy ? 'disabled' : ''}>Read 0xCC00 (Per-Key 1)</button>
                          <button class="btn btn-sm btn-secondary mono" data-action="inspect-page" data-op="132" data-page="${K631_PAGES.frame2}" ${this.busy ? 'disabled' : ''}>Read 0xD000 (Per-Key 2)</button>
                        </div>
                      </div>
                    `
                    : ''
                }

                ${
                  connected && this.isEVisionModel(model)
                    ? `
                      <div class="subsection">
                        <h3>EVision LED Matrix Probe</h3>
                        <p class="small muted">Lights a single raw LED index (0–125) bright white to verify or fine-tune any key's matrix index.</p>
                        <div class="btn-row">
                          <button class="btn btn-sm btn-secondary" data-action="probe-step" data-delta="-1" ${this.busy ? 'disabled' : ''}>-1</button>
                          <input type="number" class="num-input mono" min="0" max="125" value="${this.k530ProbeIndex}" data-control="probe-index" />
                          <button class="btn btn-sm btn-secondary" data-action="probe-step" data-delta="1" ${this.busy ? 'disabled' : ''}>+1</button>
                          <button class="btn btn-sm btn-primary" data-action="probe-led" ${this.busy ? 'disabled' : ''}>Light LED #${this.k530ProbeIndex}</button>
                        </div>
                      </div>
                    `
                    : ''
                }
              `
              : `
                <p class="muted small">Connect either supported keyboard with <strong>Connect Redragon</strong>, or use <strong>Inspect Any HID</strong> to explore another board.</p>
                <div class="subsection">
                  <h3>Supported Keyboards</h3>
                  <div class="kb-list">
                    ${KNOWN_KEYBOARDS.map(
                      (kb) => `
                      <div class="kb-item">
                        <div class="kb-item-top">
                          <strong>${escapeHtml(kb.name)}</strong>
                          <span class="badge badge-ok">Supported</span>
                        </div>
                        <div class="mono small muted">${escapeHtml(kb.modelCode)} • ${formatHex(kb.vendorId)}:${kb.productIds.map((p) => formatHex(p)).join(',')}</div>
                      </div>
                    `,
                    ).join('')}
                  </div>
                </div>
              `
          }
        </section>

        <section class="card">
          <div class="card-header">
            <h2>HID Collections &amp; Reports</h2>
            ${active ? `<button class="btn btn-sm btn-secondary" data-action="copy-diagnostic">${escapeHtml(this.copyDiagLabel)}</button>` : ''}
          </div>
          ${summary ? this.renderCollections(summary.collections) : `<p class="muted small">No device open.</p>`}
        </section>

        ${
          this.lastHexDump
            ? `
              <section class="card card-wide">
                <div class="card-header">
                  <h2>${escapeHtml(this.lastHexDump.title)} (${this.lastHexDump.bytes.length} bytes)</h2>
                  <div class="btn-row">
                    <button class="btn btn-sm btn-secondary" data-action="copy-dump">Copy Hex</button>
                    <button class="btn btn-sm btn-ghost" data-action="clear-dump">Dismiss</button>
                  </div>
                </div>
                ${
                  this.lastHexDump.diffSummary
                    ? `<div class="diff-banner mono">${escapeHtml(this.lastHexDump.diffSummary)}</div>`
                    : ''
                }
                <pre class="hexdump">${escapeHtml(formatHexDump(this.lastHexDump.bytes))}</pre>
              </section>
            `
            : ''
        }

        <section class="card card-wide">
          <div class="card-header">
            <h2>Packet &amp; Event Log</h2>
            <button class="btn btn-sm btn-ghost" data-action="clear-logs">Clear</button>
          </div>
          ${this.renderLogs(state.logs)}
        </section>
      </div>
    `;
  }

  private renderCollections(collections: HidCollectionSummary[]): string {
    return `
      <div class="collections-list">
        ${collections
          .map((c) => {
            const isVendor = c.usagePage >= 0xff00;
            const chips = (label: string, list: typeof c.featureReports) =>
              list.length === 0
                ? ''
                : `
                  <div class="report-group">
                    <span class="report-label">${label}:</span>
                    ${list.map((r) => `<span class="chip mono">ID ${formatHex(r.reportId, 2)} • ${r.byteLength}B</span>`).join('')}
                  </div>
                `;
            return `
              <div class="collection-card ${isVendor ? 'is-vendor' : ''}">
                <div class="collection-head">
                  <span class="mono">Col #${c.index} • UP ${formatHex(c.usagePage)} / U ${formatHex(c.usage)}</span>
                  <span class="badge ${isVendor ? 'badge-accent' : 'badge-muted'}">
                    ${describeUsagePage(c.usagePage)} (${describeCollectionType(c.type)})
                  </span>
                </div>
                <div class="collection-reports">
                  ${chips('Feature', c.featureReports)}
                  ${chips('Output', c.outputReports)}
                  ${chips('Input', c.inputReports)}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  private renderLogs(logs: HidPacketLogEntry[]): string {
    if (logs.length === 0) return `<p class="muted small">No events logged yet.</p>`;
    return `
      <div class="log-list">
        ${logs
          .map(
            (entry) => `
            <div class="log-row log-${entry.direction}">
              <span class="log-time mono">${entry.timestamp}</span>
              <span class="log-dir mono">${entry.direction.toUpperCase()}</span>
              <div class="log-body">
                <div>${escapeHtml(entry.note)}</div>
                ${entry.bytes ? `<div class="log-hex mono">${escapeHtml(bytesToHex(entry.bytes, 40))}</div>` : ''}
              </div>
            </div>
          `,
          )
          .join('')}
      </div>
    `;
  }

  private mountKeyboardCanvas(model: KeyboardModelId): void {
    const mount = this.root.querySelector<HTMLElement>('#keyboard-canvas-mount');
    if (!mount) return;
    const layout = this.getCurrentLayout(model);
    const colors = this.getPerKeyColors(model);

    this.keyboardView = new KeyboardView(mount, layout, {
      onPaintStrokeStart: () => {
        this.strokeStartSnapshot = { ...this.getPerKeyColors(model) };
      },
      onPaintKey: (keyId, tool) => {
        const map = this.getPerKeyColors(model);
        if (tool === 'eyedropper') {
          this.brushColor = map[keyId] || '#000000';
          this.activeTool = 'brush';
          this.render(this.hid.getState());
          return;
        }
        if (tool === 'eraser' || this.brushColor.toLowerCase() === '#000000') {
          delete map[keyId];
          this.keyboardView?.updateKey(keyId, '');
        } else {
          map[keyId] = this.brushColor;
          this.keyboardView?.updateKey(keyId, this.brushColor);
        }
        this.scheduleDirectPreview();
      },
      onPaintStrokeEnd: () => {
        if (this.strokeStartSnapshot) {
          const before = JSON.stringify(this.strokeStartSnapshot);
          const after = JSON.stringify(this.getPerKeyColors(model));
          if (before !== after) {
            this.pushUndo(this.strokeStartSnapshot);
            const undoBtn = this.root.querySelector<HTMLButtonElement>('[data-action="undo"]');
            const redoBtn = this.root.querySelector<HTMLButtonElement>('[data-action="redo"]');
            if (undoBtn) undoBtn.disabled = this.undoStack.length === 0;
            if (redoBtn) redoBtn.disabled = this.redoStack.length === 0;
          }
          this.strokeStartSnapshot = null;
        }
      },
    });
    this.keyboardView.setTool(this.activeTool);
    this.keyboardView.setBrightness(this.perKeyBrightness);
    this.keyboardView.syncColors(colors);
  }

  private bindEvents(state: HidManagerState, model: KeyboardModelId): void {
    // Top bar & Tabs
    this.root.querySelector('[data-action="connect-supported"]')?.addEventListener('click', () => {
      void this.hid.requestDevice('supported');
    });
    this.root.querySelector('[data-action="connect-any"]')?.addEventListener('click', () => {
      void this.hid.requestDevice('any');
    });
    this.root.querySelector('[data-action="disconnect"]')?.addEventListener('click', () => {
      this.k631State = null;
      this.k530State = null;
      this.lastHexDump = null;
      void this.hid.closeActiveDevice();
    });
    this.root.querySelector('[data-action="sync-board"]')?.addEventListener('click', () => {
      void this.syncFromKeyboard(false);
    });
    this.root.querySelector('[data-action="quick-reconnect"]')?.addEventListener('click', () => {
      const preferred =
        state.connectedDevices.find((d) => d.collections.some((c) => (c.usagePage ?? 0) >= 0xff00)) ??
        state.connectedDevices[0];
      if (preferred) void this.hid.selectDevice(preferred);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="switch-preview"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.model as KeyboardModelId;
        if (next && next !== this.previewModel) {
          this.previewModel = next;
          this.undoStack = [];
          this.redoStack = [];
          this.render(this.hid.getState());
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="switch-evision-layout"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.model as EVisionModelId;
        if (next && next !== model) {
          this.evisionLayoutOverride = next;
          this.undoStack = [];
          this.redoStack = [];
          this.render(this.hid.getState());
          this.showToast(`Switched EVision layout to ${next === 'redragon-k552-tkl' ? 'Kumara K552 (TKL)' : 'Draconic (60%)'}.`, 'info');
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab as AppTab;
        if (nextTab && nextTab !== this.activeTab) {
          this.activeTab = nextTab;
          this.render(this.hid.getState());
        }
      });
    });

    // K631 Hardware Effects
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="select-k631-mode"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.modeId);
        this.k631ModeId = id;
        const saved = this.k631State?.modes.find((m) => m.modeId === id);
        if (saved) {
          this.k631Brightness = saved.brightness;
          this.k631Speed = saved.speed;
          this.k631ColorIndex = saved.colorIndex;
        }
        this.render(this.hid.getState());
      });
    });
    this.root.querySelector<HTMLInputElement>('[data-control="k631-brightness"]')?.addEventListener('input', (e) => {
      this.k631Brightness = Number((e.target as HTMLInputElement).value);
      this.render(this.hid.getState());
    });
    this.root.querySelector<HTMLInputElement>('[data-control="k631-speed"]')?.addEventListener('input', (e) => {
      this.k631Speed = Number((e.target as HTMLInputElement).value);
      this.render(this.hid.getState());
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="select-k631-palette"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.k631ColorIndex = Number(btn.dataset.colorValue);
        this.render(this.hid.getState());
      });
    });
    this.root.querySelector('[data-action="apply-k631-mode"]')?.addEventListener('click', () => {
      void this.runBusy(async () => {
        const updated = await this.k631.setHardwareMode({
          modeId: this.k631ModeId,
          brightness: this.k631Brightness,
          speed: this.k631Speed,
          colorIndex: this.k631ColorIndex,
        });
        this.k631State = updated;
        const label = K631_MODES.find((m) => m.id === this.k631ModeId)?.label ?? 'Mode';
        this.showToast(`Saved "${label}" to Castor Pro flash & verified!`, 'ok');
      });
    });

    // K530 Hardware Effects
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="select-k530-mode"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.k530ModeId = Number(btn.dataset.modeId);
        this.render(this.hid.getState());
      });
    });
    this.root.querySelector<HTMLInputElement>('[data-control="k530-brightness"]')?.addEventListener('input', (e) => {
      this.k530Brightness = Number((e.target as HTMLInputElement).value);
      this.render(this.hid.getState());
    });
    this.root.querySelector<HTMLInputElement>('[data-control="k530-speed"]')?.addEventListener('input', (e) => {
      this.k530Speed = Number((e.target as HTMLInputElement).value);
      this.render(this.hid.getState());
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="k530-dir"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.k530Direction = btn.dataset.dir === 'right' ? 'right' : 'left';
        this.render(this.hid.getState());
      });
    });
    this.root.querySelector('[data-action="select-k530-rgb"]')?.addEventListener('click', () => {
      this.k530Rainbow = true;
      this.render(this.hid.getState());
    });
    this.root.querySelector<HTMLInputElement>('[data-control="k530-color"]')?.addEventListener('input', (e) => {
      this.k530ColorHex = (e.target as HTMLInputElement).value;
      const wasRainbow = this.k530Rainbow;
      this.k530Rainbow = false;
      const hexSpan = this.root.querySelector('.controls-card .color-picker-pill .mono');
      if (hexSpan) hexSpan.textContent = this.k530ColorHex.toUpperCase();
      if (wasRainbow) {
        this.render(this.hid.getState());
      }
    });
    this.root.querySelector<HTMLInputElement>('[data-control="k530-color"]')?.addEventListener('change', () => {
      this.render(this.hid.getState());
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="pick-k530-swatch"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.colorValue;
        if (!hex) return;
        this.k530ColorHex = hex;
        this.k530Rainbow = false;
        this.render(this.hid.getState());
      });
    });
    this.root.querySelector('[data-action="apply-k530-mode"]')?.addEventListener('click', () => {
      void this.runBusy(async () => {
        const updated = await this.k530.setHardwareMode({
          modeId: this.k530ModeId,
          brightness: this.k530Brightness,
          speed: this.k530Speed,
          direction: this.k530Direction,
          rainbow: this.k530Rainbow,
          colorHex: this.k530ColorHex,
        });
        this.k530State = updated;
        const label = EVISION_MODES.find((m) => m.id === this.k530ModeId)?.label ?? 'Mode';
        const modelName = model === 'redragon-k552-tkl' ? 'Kumara K552' : 'Draconic';
        this.showToast(`Applied & saved "${label}" to ${modelName} onboard memory!`, 'ok');
      });
    });

    // Backup & Hardware Preset
    this.root.querySelector('[data-action="download-backup"]')?.addEventListener('click', () => {
      const backup = this.k631.getInitialSettingsBackup();
      if (!backup) return;
      const copy = new Uint8Array(backup.byteLength);
      copy.set(backup);
      const blob = new Blob([copy], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `k631-c600-backup-${new Date().toISOString().slice(0, 10)}.bin`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('Downloaded raw 0xC600 flash backup.', 'info');
    });

    this.root.querySelector('[data-action="save-hardware-preset"]')?.addEventListener('click', () => {
      if (model === 'redragon-k631-pro') {
        const modeName = K631_MODES.find((m) => m.id === this.k631ModeId)?.label ?? 'Effect';
        const name = window.prompt('Preset name:', `${modeName} (B${this.k631Brightness}/S${this.k631Speed + 1})`);
        if (!name?.trim()) return;
        this.presets.save({
          name: name.trim(),
          keyboardId: model,
          kind: 'hardware',
          hardware: {
            modeId: this.k631ModeId,
            brightness: this.k631Brightness,
            speed: this.k631Speed,
            colorIndex: this.k631ColorIndex,
          },
        });
        this.showToast(`Saved preset "${name.trim()}".`, 'ok');
      } else {
        const modeName = EVISION_MODES.find((m) => m.id === this.k530ModeId)?.label ?? 'Effect';
        const name = window.prompt('Preset name:', `${modeName} (${this.k530Rainbow ? 'Rainbow' : this.k530ColorHex})`);
        if (!name?.trim()) return;
        this.presets.save({
          name: name.trim(),
          keyboardId: model,
          kind: 'hardware',
          hardware: {
            modeId: this.k530ModeId,
            brightness: this.k530Brightness,
            speed: this.k530Speed,
            colorHex: this.k530ColorHex,
            rainbow: this.k530Rainbow,
            direction: this.k530Direction,
          },
        });
        this.showToast(`Saved preset "${name.trim()}".`, 'ok');
      }
    });

    // Per-Key Studio
    this.root.querySelector<HTMLInputElement>('[data-control="brush-color"]')?.addEventListener('input', (e) => {
      this.brushColor = (e.target as HTMLInputElement).value;
      const hexSpan = this.root.querySelector('.perkey-toolbar .color-picker-pill .mono');
      if (hexSpan) hexSpan.textContent = this.brushColor.toUpperCase();
      if (this.activeTool === 'eraser') {
        this.activeTool = 'brush';
        this.keyboardView?.setTool('brush');
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="pick-swatch"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.hex;
        if (!hex) return;
        this.brushColor = hex;
        this.activeTool = hex === '#000000' ? 'eraser' : 'brush';
        this.render(this.hid.getState());
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="set-tool"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTool = (btn.dataset.tool as PaintTool) || 'brush';
        this.render(this.hid.getState());
      });
    });

    this.root.querySelector('[data-action="undo"]')?.addEventListener('click', () => {
      const prev = this.undoStack.pop();
      if (!prev) return;
      this.redoStack.push({ ...this.getPerKeyColors(model) });
      this.setPerKeyColors(prev, model);
      this.render(this.hid.getState());
      this.scheduleDirectPreview();
    });

    this.root.querySelector('[data-action="redo"]')?.addEventListener('click', () => {
      const next = this.redoStack.pop();
      if (!next) return;
      this.undoStack.push({ ...this.getPerKeyColors(model) });
      this.setPerKeyColors(next, model);
      this.render(this.hid.getState());
      this.scheduleDirectPreview();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="paint-zone"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zone = btn.dataset.zone;
        const layout = this.getCurrentLayout(model);
        const map = this.getPerKeyColors(model);
        this.pushUndo(map);
        for (const key of layout.keys) {
          if (zone === 'all' || (zone && key.groups.includes(zone as KeyGroup))) {
            if (this.brushColor.toLowerCase() === '#000000') {
              delete map[key.id];
            } else {
              map[key.id] = this.brushColor;
            }
          }
        }
        this.render(this.hid.getState());
        this.scheduleDirectPreview();
      });
    });

    this.root.querySelector('[data-action="paint-starlight"]')?.addEventListener('click', () => {
      const layout = this.getCurrentLayout(model);
      this.pushUndo(this.getPerKeyColors(model));
      this.setPerKeyColors(generateStarlightColors(layout), model);
      this.render(this.hid.getState());
      this.scheduleDirectPreview();
      this.showToast('Generated fresh Static Starlight layout.', 'info');
    });

    this.root.querySelector('[data-action="clear-all-keys"]')?.addEventListener('click', () => {
      this.pushUndo(this.getPerKeyColors(model));
      this.setPerKeyColors({}, model);
      this.render(this.hid.getState());
      this.scheduleDirectPreview();
    });

    this.root.querySelector<HTMLInputElement>('[data-control="perkey-brightness"]')?.addEventListener('input', (e) => {
      this.perKeyBrightness = Number((e.target as HTMLInputElement).value);
      const valEl = this.root.querySelector('.perkey-brightness-val');
      if (valEl) {
        valEl.textContent = this.perKeyBrightness === 0 ? '0% (Off)' : `${this.perKeyBrightness}%`;
      }
      this.keyboardView?.setBrightness(this.perKeyBrightness);
      this.scheduleDirectPreview();
    });

    this.root.querySelector<HTMLInputElement>('[data-control="live-direct"]')?.addEventListener('change', (e) => {
      this.liveDirectPreview = (e.target as HTMLInputElement).checked;
      if (this.liveDirectPreview) this.scheduleDirectPreview();
    });

    this.root.querySelector('[data-action="send-direct-now"]')?.addEventListener('click', () => {
      void this.runBusy(async () => {
        await this.k631.sendDirectFrame(this.getPerKeyColors('redragon-k631-pro'), this.perKeyBrightness);
        this.showToast(`Streamed live frame to volatile LED buffer (${this.perKeyBrightness}%).`, 'ok');
      });
    });

    this.root.querySelector('[data-action="load-perkey-from-board"]')?.addEventListener('click', () => {
      void this.runBusy(async () => {
        const stored =
          model === 'redragon-k631-pro'
            ? await this.k631.readPerKeyColors(0)
            : await this.k530.readPerKeyColors(this.getEVisionKeys(model));
        this.pushUndo(this.getPerKeyColors(model));
        this.setPerKeyColors(stored, model);
        this.perKeyBrightness = 100;
        this.showToast(`Loaded ${Object.keys(stored).length} lit keys from keyboard memory.`, 'ok');
      });
    });

    this.root.querySelector('[data-action="save-perkey-to-board"]')?.addEventListener('click', () => {
      void this.runBusy(async () => {
        if (model === 'redragon-k631-pro') {
          this.k631State = await this.k631.savePerKeyColors(
            this.getPerKeyColors(model),
            0,
            this.perKeyBrightness,
          );
          this.showToast(`Saved per-key layout (${this.perKeyBrightness}%) to Castor Pro flash & verified!`, 'ok');
        } else {
          const modelName = model === 'redragon-k552-tkl' ? 'Kumara K552' : 'Draconic';
          this.k530State = await this.k530.savePerKeyColors(
            this.getEVisionKeys(model),
            this.getPerKeyColors(model),
            this.perKeyBrightness,
          );
          this.showToast(`Saved per-key layout (${this.perKeyBrightness}%) to ${modelName} Custom Mode!`, 'ok');
        }
      });
    });

    // Presets
    this.root.querySelector('[data-action="save-perkey-preset"]')?.addEventListener('click', () => {
      const name = window.prompt('Preset name:', 'My Custom Layout');
      if (!name?.trim()) return;
      this.presets.save({
        name: name.trim(),
        keyboardId: model,
        kind: 'perkey',
        perKeyColors: { ...this.getPerKeyColors(model) },
        perKeyBrightness: this.perKeyBrightness,
      });
      this.showToast(`Saved preset "${name.trim()}".`, 'ok');
    });

    this.root.querySelector<HTMLInputElement>('[data-control="import-preset"]')?.addEventListener('change', async (e) => {
      const input = e.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const saved = this.presets.importFromJson(text, model);
        this.showToast(`Imported preset "${saved.name}".`, 'ok');
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : 'Failed to import JSON.', 'error');
      } finally {
        input.value = '';
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="load-preset"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.presetId;
        const preset = this.presets.list(model).find((p) => p.id === id);
        if (!preset) return;
        if (preset.kind === 'perkey' && preset.perKeyColors) {
          this.pushUndo(this.getPerKeyColors(model));
          this.setPerKeyColors({ ...preset.perKeyColors }, model);
          this.perKeyBrightness = preset.perKeyBrightness ?? 100;
          this.render(this.hid.getState());
          this.scheduleDirectPreview();
          this.showToast(`Loaded "${preset.name}" into Per-Key Studio.`, 'info');
        } else if (preset.kind === 'hardware' && preset.hardware) {
          if (model === 'redragon-k631-pro') {
            this.k631ModeId = preset.hardware.modeId;
            this.k631Brightness = preset.hardware.brightness;
            this.k631Speed = preset.hardware.speed;
            if (preset.hardware.colorIndex !== undefined) this.k631ColorIndex = preset.hardware.colorIndex;
          } else {
            this.k530ModeId = preset.hardware.modeId;
            this.k530Brightness = preset.hardware.brightness;
            this.k530Speed = preset.hardware.speed;
            if (preset.hardware.colorHex) this.k530ColorHex = preset.hardware.colorHex;
            if (preset.hardware.rainbow !== undefined) this.k530Rainbow = preset.hardware.rainbow;
            if (preset.hardware.direction) this.k530Direction = preset.hardware.direction;
          }
          this.activeTab = 'effects';
          this.render(this.hid.getState());
          this.showToast(`Loaded "${preset.name}" into Hardware Effects.`, 'info');
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="export-preset"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.presetId;
        const preset = this.presets.list(model).find((p) => p.id === id);
        if (!preset) return;
        const json = this.presets.exportPreset(preset);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action="delete-preset"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.presetId;
        if (!id) return;
        this.presets.delete(id);
        this.showToast('Deleted preset.', 'info');
      });
    });

    // Generic read-only feature report reader + byte diff
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="read-raw-feature"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const reportId = Number(btn.dataset.reportId);
        void this.runBusy(async () => {
          const bytes = await this.hid.receiveFeatureReport(reportId);
          if (!bytes) {
            throw new Error(`receiveFeatureReport(${formatHex(reportId, 2)}) failed — device may require a command handshake first.`);
          }
          const prev = this.prevFeatureSnapshots.get(reportId);
          let diffSummary = 'Baseline captured — press an Fn lighting key on the keyboard and read again to diff.';
          if (prev) {
            const changes: string[] = [];
            const len = Math.max(prev.length, bytes.length);
            for (let i = 0; i < len; i++) {
              const a = prev[i];
              const b = bytes[i];
              if (a !== b) {
                const aHex = a === undefined ? '--' : a.toString(16).toUpperCase().padStart(2, '0');
                const bHex = b === undefined ? '--' : b.toString(16).toUpperCase().padStart(2, '0');
                changes.push(`0x${i.toString(16).toUpperCase().padStart(2, '0')}: ${aHex} → ${bHex}`);
              }
            }
            diffSummary =
              changes.length === 0
                ? `Diff vs previous Read ${formatHex(reportId, 2)}: No bytes changed.`
                : `Diff vs previous Read ${formatHex(reportId, 2)} (${changes.length} byte${changes.length === 1 ? '' : 's'} changed): ${changes.slice(0, 24).join(', ')}${changes.length > 24 ? ` … (+${changes.length - 24} more)` : ''}`;
          }
          this.prevFeatureSnapshots.set(reportId, new Uint8Array(bytes));
          this.lastHexDump = {
            title: `Feature Report ${formatHex(reportId, 2)}`,
            bytes,
            diffSummary,
          };
          this.showToast(`Read ${bytes.length} bytes from Feature Report ${formatHex(reportId, 2)}.`, 'ok');
        });
      });
    });

    this.root.querySelector('[data-action="reset-feature-diff"]')?.addEventListener('click', () => {
      this.prevFeatureSnapshots.clear();
      this.showToast('Cleared feature report diff baselines.', 'info');
      this.render(this.hid.getState());
    });

    // Inspector actions
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="inspect-page"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const op = Number(btn.dataset.op);
        const page = Number(btn.dataset.page);
        void this.runBusy(async () => {
          const bytes = await this.k631.readPage(op, page);
          this.lastHexDump = {
            title: `Flash Page ${formatHex(page)} (op ${formatHex(op, 2)})`,
            bytes,
          };
          this.showToast(`Read 1024 bytes from ${formatHex(page)}.`, 'ok');
        });
      });
    });

    this.root.querySelector<HTMLInputElement>('[data-control="probe-index"]')?.addEventListener('change', (e) => {
      this.k530ProbeIndex = Math.max(0, Math.min(125, Number((e.target as HTMLInputElement).value) || 0));
      this.render(this.hid.getState());
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="probe-step"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.delta);
        this.k530ProbeIndex = Math.max(0, Math.min(125, this.k530ProbeIndex + delta));
        this.render(this.hid.getState());
      });
    });
    this.root.querySelector('[data-action="probe-led"]')?.addEventListener('click', () => {
      void this.runBusy(async () => {
        await this.k530.probeSingleLed(this.k530ProbeIndex);
        this.showToast(`Lit Draconic LED index #${this.k530ProbeIndex} white.`, 'info');
      });
    });

    this.root.querySelector('[data-action="clear-logs"]')?.addEventListener('click', () => {
      this.hid.clearLogs();
    });
    this.root.querySelector('[data-action="clear-dump"]')?.addEventListener('click', () => {
      this.lastHexDump = null;
      this.render(this.hid.getState());
    });
    this.root.querySelector('[data-action="copy-dump"]')?.addEventListener('click', () => {
      if (!this.lastHexDump) return;
      void navigator.clipboard.writeText(formatHexDump(this.lastHexDump.bytes));
      this.showToast('Copied hex dump to clipboard.', 'info');
    });
    this.root.querySelector('[data-action="copy-diagnostic"]')?.addEventListener('click', () => {
      if (!state.activeDevice) return;
      const summary = summarizeHidDevice(state.activeDevice);
      const payload = {
        capturedAt: new Date().toISOString(),
        device: {
          productName: summary.productName,
          vendorId: formatHex(summary.vendorId),
          productId: formatHex(summary.productId),
          collections: summary.collections.map((c) => ({
            index: c.index,
            usagePage: formatHex(c.usagePage),
            usage: formatHex(c.usage),
            featureReports: c.featureReports.map((r) => ({ id: formatHex(r.reportId, 2), bytes: r.byteLength })),
            outputReports: c.outputReports.map((r) => ({ id: formatHex(r.reportId, 2), bytes: r.byteLength })),
            inputReports: c.inputReports.map((r) => ({ id: formatHex(r.reportId, 2), bytes: r.byteLength })),
          })),
        },
      };
      void navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      this.copyDiagLabel = 'Copied!';
      this.render(this.hid.getState());
      window.setTimeout(() => {
        this.copyDiagLabel = 'Copy Diagnostic JSON';
        this.render(this.hid.getState());
      }, 1500);
    });
  }
}
