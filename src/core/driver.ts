export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface KeyboardCapabilities {
  hardwareModes: boolean;
  readCurrentState: boolean;
  perKeyPersistent: boolean;
  directLiveMode: boolean;
  profiles: boolean;
}

export interface HardwareModeOption {
  id: number;
  name: string;
  supportsColor: boolean;
  supportsSpeed: boolean;
  supportsDirection: boolean;
  supportsRainbow: boolean;
}

export interface HardwareModeConfig {
  modeId: number;
  brightness: number;
  speed: number;
  direction?: number;
  rainbow?: boolean;
  color: RgbColor;
}

export interface KeyDefinition {
  id: string;
  label: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  ledIndex: number;
}

export interface KeyboardLayout {
  id: string;
  name: string;
  rows: number;
  cols: number;
  keys: KeyDefinition[];
}

export interface HidReportSummary {
  reportId: number;
  byteLength: number;
  itemCount: number;
}

export interface HidCollectionSummary {
  index: number;
  usagePage: number;
  usage: number;
  type: number;
  inputReports: HidReportSummary[];
  outputReports: HidReportSummary[];
  featureReports: HidReportSummary[];
}

export interface HidDeviceSummary {
  productName: string;
  vendorId: number;
  productId: number;
  opened: boolean;
  collections: HidCollectionSummary[];
}

export type PacketDirection = 'tx-feature' | 'rx-feature' | 'tx-output' | 'rx-input' | 'info' | 'error';

export interface HidPacketLogEntry {
  id: number;
  timestamp: string;
  direction: PacketDirection;
  reportId?: number;
  note: string;
  bytes?: Uint8Array;
}

export interface KnownKeyboardMeta {
  id: string;
  name: string;
  modelCode: string;
  protocolFamily: string;
  vendorId: number;
  productIds: number[];
  hidFilters: HIDDeviceFilter[];
  status: 'active' | 'planned';
  notes: string;
}

export interface KeyboardDriver {
  readonly meta: KnownKeyboardMeta;
  readonly capabilities: KeyboardCapabilities;
  readonly layout: KeyboardLayout;
  readonly hardwareModes: HardwareModeOption[];
  attach(device: HIDDevice): Promise<void>;
  detach(): Promise<void>;
  readState?(): Promise<HardwareModeConfig | null>;
  setHardwareMode?(config: HardwareModeConfig): Promise<void>;
  setPerKeyPersistent?(colors: Map<number, RgbColor>): Promise<void>;
  setDirectFrame?(colors: Map<number, RgbColor>): Promise<void>;
}
