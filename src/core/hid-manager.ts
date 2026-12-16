import type {
  HidCollectionSummary,
  HidDeviceSummary,
  HidPacketLogEntry,
  HidReportSummary,
  KnownKeyboardMeta,
  PacketDirection,
} from './driver';
import { formatHex, getAllSupportedFilters, matchKeyboardMeta } from './registry';

export interface HidManagerState {
  supported: boolean;
  secureContext: boolean;
  connectedDevices: HIDDevice[];
  activeDevice: HIDDevice | null;
  activeMeta: KnownKeyboardMeta | null;
  logs: HidPacketLogEntry[];
}

type StateListener = (state: HidManagerState) => void;

function calcReportByteLength(report: HIDReportInfo): number {
  const totalBits = (report.items ?? []).reduce((sum, item) => {
    const size = item.reportSize ?? 0;
    const count = item.reportCount ?? 0;
    return sum + size * count;
  }, 0);
  return Math.ceil(totalBits / 8);
}

function summarizeReports(reports: readonly HIDReportInfo[] | undefined): HidReportSummary[] {
  if (!reports) return [];
  return reports.map((r) => ({
    reportId: r.reportId ?? 0,
    byteLength: calcReportByteLength(r),
    itemCount: r.items?.length ?? 0,
  }));
}

export function summarizeHidDevice(device: HIDDevice): HidDeviceSummary {
  const collections: HidCollectionSummary[] = (device.collections ?? []).map((col, index) => ({
    index,
    usagePage: col.usagePage ?? 0,
    usage: col.usage ?? 0,
    type: col.type ?? 0,
    inputReports: summarizeReports(col.inputReports),
    outputReports: summarizeReports(col.outputReports),
    featureReports: summarizeReports(col.featureReports),
  }));

  return {
    productName: device.productName || '(Unnamed HID Device)',
    vendorId: device.vendorId,
    productId: device.productId,
    opened: device.opened,
    collections,
  };
}

export function bytesToHex(bytes: Uint8Array, maxBytes = bytes.length): string {
  const slice = bytes.subarray(0, maxBytes);
  const hex = Array.from(slice, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  return bytes.length > maxBytes ? `${hex} … (+${bytes.length - maxBytes} bytes)` : hex;
}

export function formatHexDump(bytes: Uint8Array, bytesPerRow = 16): string {
  const lines: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += bytesPerRow) {
    const chunk = bytes.subarray(offset, offset + bytesPerRow);
    const addr = offset.toString(16).toUpperCase().padStart(4, '0');
    const hexCols = Array.from(chunk, (b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ')
      .padEnd(bytesPerRow * 3 - 1, ' ');
    const ascii = Array.from(chunk, (b) => (b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.')).join('');
    lines.push(`${addr}  ${hexCols}  |${ascii}|`);
  }
  return lines.join('\n');
}

export class HidManager {
  private state: HidManagerState;
  private listeners = new Set<StateListener>();
  private nextLogId = 1;
  private boundInputReportHandler: ((ev: HIDInputReportEvent) => void) | null = null;
  private inputWaiters: Array<{
    reportId: number | null;
    resolve: (bytes: Uint8Array) => void;
    reject: (err: Error) => void;
    timer: number;
  }> = [];

  constructor() {
    this.state = {
      supported: typeof navigator !== 'undefined' && 'hid' in navigator,
      secureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
      connectedDevices: [],
      activeDevice: null,
      activeMeta: null,
      logs: [],
    };

    if (this.state.supported) {
      navigator.hid.addEventListener('connect', (event) => {
        this.log(
          'info',
          `Device connected: ${event.device.productName || 'Unnamed'} (${formatHex(event.device.vendorId)}:${formatHex(event.device.productId)})`,
        );
        void this.refreshGrantedDevices();
      });

      navigator.hid.addEventListener('disconnect', (event) => {
        this.log(
          'info',
          `Device disconnected: ${event.device.productName || 'Unnamed'} (${formatHex(event.device.vendorId)}:${formatHex(event.device.productId)})`,
        );
        if (this.state.activeDevice === event.device) {
          this.detachInputListener(event.device);
          this.state = {
            ...this.state,
            activeDevice: null,
            activeMeta: null,
          };
        }
        void this.refreshGrantedDevices();
      });
    }
  }

  getState(): HidManagerState {
    return this.state;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  log(direction: PacketDirection, note: string, reportId?: number, bytes?: Uint8Array): void {
    const now = new Date();
    const timestamp = now.toTimeString().split(' ')[0] + '.' + String(now.getMilliseconds()).padStart(3, '0');
    const entry: HidPacketLogEntry = {
      id: this.nextLogId++,
      timestamp,
      direction,
      reportId,
      note,
      bytes: bytes ? new Uint8Array(bytes) : undefined,
    };
    this.state = {
      ...this.state,
      logs: [entry, ...this.state.logs].slice(0, 200),
    };
    this.emit();
  }

  clearLogs(): void {
    this.state = { ...this.state, logs: [] };
    this.emit();
  }

  async refreshGrantedDevices(): Promise<HIDDevice[]> {
    if (!this.state.supported) return [];
    const devices = await navigator.hid.getDevices();
    this.state = {
      ...this.state,
      connectedDevices: devices,
    };
    this.emit();
    return devices;
  }

  async requestDevice(mode: 'supported' | 'any'): Promise<HIDDevice | null> {
    if (!this.state.supported) {
      this.log('error', 'WebHID is not supported in this browser.');
      return null;
    }

    const filters = mode === 'supported' ? getAllSupportedFilters() : [];
    this.log(
      'info',
      mode === 'supported'
        ? `Opening WebHID picker with ${filters.length} known Redragon filter(s)...`
        : 'Opening unfiltered WebHID picker (Inspect Any HID Device)...',
    );

    try {
      const devices = await navigator.hid.requestDevice({ filters });
      if (devices.length === 0) {
        this.log('info', 'Device selection cancelled by user.');
        return null;
      }

      // If multiple HID interfaces are returned (common on Windows), prefer one with vendor usagePage 0xFF00+
      const preferred =
        devices.find((d) => d.collections.some((c) => (c.usagePage ?? 0) >= 0xff00)) ?? devices[0];

      await this.refreshGrantedDevices();
      await this.selectDevice(preferred);
      return preferred;
    } catch (err) {
      this.log('error', `requestDevice failed: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  async selectDevice(device: HIDDevice): Promise<void> {
    if (this.state.activeDevice && this.state.activeDevice !== device) {
      await this.closeActiveDevice();
    }

    try {
      if (!device.opened) {
        await device.open();
      }
      this.attachInputListener(device);
      const meta = matchKeyboardMeta(device) ?? null;
      this.state = {
        ...this.state,
        activeDevice: device,
        activeMeta: meta,
      };
      this.log(
        'info',
        `Opened ${device.productName || 'Unnamed'} (${formatHex(device.vendorId)}:${formatHex(device.productId)}) — ${device.collections.length} collection(s)${meta ? ` [Matched: ${meta.name}]` : ' [Unrecognized / Inspect Mode]'}`,
      );
      this.emit();
    } catch (err) {
      this.log('error', `Failed to open device: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async closeActiveDevice(): Promise<void> {
    const current = this.state.activeDevice;
    if (!current) return;
    this.detachInputListener(current);
    try {
      if (current.opened) {
        await current.close();
      }
      this.log('info', `Closed ${current.productName || 'device'}.`);
    } catch (err) {
      this.log('error', `Error closing device: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.state = {
        ...this.state,
        activeDevice: null,
        activeMeta: null,
      };
      this.emit();
    }
  }

  async receiveFeatureReport(reportId: number): Promise<Uint8Array | null> {
    const device = this.state.activeDevice;
    if (!device || !device.opened) {
      this.log('error', 'No open HID device.');
      return null;
    }

    try {
      const view = await device.receiveFeatureReport(reportId);
      const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
      this.log(
        'rx-feature',
        `Received Feature Report ${formatHex(reportId, 2)} (${bytes.length} bytes)`,
        reportId,
        bytes,
      );
      return bytes;
    } catch (err) {
      this.log(
        'error',
        `receiveFeatureReport(${formatHex(reportId, 2)}) failed: ${err instanceof Error ? err.message : String(err)}`,
        reportId,
      );
      return null;
    }
  }

  async sendFeatureReport(reportId: number, data: Uint8Array, note?: string): Promise<boolean> {
    const device = this.state.activeDevice;
    if (!device || !device.opened) {
      this.log('error', 'No open HID device.');
      return false;
    }

    try {
      const payload = new Uint8Array(data.byteLength);
      payload.set(data);
      await device.sendFeatureReport(reportId, payload);
      this.log(
        'tx-feature',
        note ?? `Sent Feature Report ${formatHex(reportId, 2)} (${payload.length} bytes)`,
        reportId,
        payload,
      );
      return true;
    } catch (err) {
      this.log(
        'error',
        `sendFeatureReport(${formatHex(reportId, 2)}) failed: ${err instanceof Error ? err.message : String(err)}`,
        reportId,
      );
      return false;
    }
  }

  async sendOutputReport(reportId: number, data: Uint8Array, note?: string): Promise<boolean> {
    const device = this.state.activeDevice;
    if (!device || !device.opened) {
      this.log('error', 'No open HID device.');
      return false;
    }

    try {
      const payload = new Uint8Array(data.byteLength);
      payload.set(data);
      await device.sendReport(reportId, payload);
      this.log(
        'tx-output',
        note ?? `Sent Output Report ${formatHex(reportId, 2)} (${payload.length} bytes)`,
        reportId,
        payload,
      );
      return true;
    } catch (err) {
      this.log(
        'error',
        `sendReport(${formatHex(reportId, 2)}) failed: ${err instanceof Error ? err.message : String(err)}`,
        reportId,
      );
      return false;
    }
  }

  waitForInputReport(reportId: number | null, timeoutMs = 400): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.inputWaiters = this.inputWaiters.filter((w) => w.timer !== timer);
        reject(new Error(`Timed out waiting for Input Report${reportId !== null ? ` ${formatHex(reportId, 2)}` : ''}.`));
      }, timeoutMs);
      this.inputWaiters.push({ reportId, resolve, reject, timer });
    });
  }

  private attachInputListener(device: HIDDevice): void {
    this.detachInputListener(device);
    this.boundInputReportHandler = (ev: HIDInputReportEvent) => {
      const bytes = new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength);
      this.log(
        'rx-input',
        `Input Report ${formatHex(ev.reportId, 2)} (${bytes.length} bytes)`,
        ev.reportId,
        bytes,
      );

      const idx = this.inputWaiters.findIndex(
        (w) => w.reportId === null || w.reportId === ev.reportId,
      );
      if (idx !== -1) {
        const [waiter] = this.inputWaiters.splice(idx, 1);
        window.clearTimeout(waiter.timer);
        waiter.resolve(new Uint8Array(bytes));
      }
    };
    device.addEventListener('inputreport', this.boundInputReportHandler);
  }

  private detachInputListener(device: HIDDevice): void {
    if (this.boundInputReportHandler) {
      device.removeEventListener('inputreport', this.boundInputReportHandler);
      this.boundInputReportHandler = null;
    }
    for (const waiter of this.inputWaiters) {
      window.clearTimeout(waiter.timer);
      waiter.reject(new Error('HID device closed.'));
    }
    this.inputWaiters = [];
  }
}
