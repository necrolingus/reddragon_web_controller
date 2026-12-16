import type { KnownKeyboardMeta } from './driver';

export const KNOWN_KEYBOARDS: KnownKeyboardMeta[] = [
  {
    id: 'redragon-k631-pro',
    name: 'Redragon Castor Pro',
    modelCode: 'K631RGB-PRO-BRW',
    protocolFamily: 'SinoWealth 8051 (HID Feature Reports)',
    vendorId: 0x258a,
    productIds: [0x0049],
    hidFilters: [
      {
        vendorId: 0x258a,
        productId: 0x0049,
        usagePage: 0xff00,
      },
    ],
    status: 'active',
    notes: 'Verified VID:PID 258A:0049 with vendor-defined collections on Usage Page 0xFF00 (MI_01).',
  },
  {
    id: 'redragon-k530w-rgb',
    name: 'Redragon Draconic',
    modelCode: 'K530W-RGB',
    protocolFamily: 'EVision / Sonix Stock HID (Report 0x04)',
    vendorId: 0x0c45,
    productIds: [0x5004],
    hidFilters: [
      {
        vendorId: 0x0c45,
        productId: 0x5004,
        usagePage: 0xff1c,
      },
    ],
    status: 'active',
    notes: 'Verified VID:PID 0C45:5004 with vendor-defined collection on Usage Page 0xFF1C / Usage 0x0092 (MI_01).',
  },
];

export function getAllSupportedFilters(): HIDDeviceFilter[] {
  return KNOWN_KEYBOARDS.flatMap((kb) => kb.hidFilters);
}

export function matchKeyboardMeta(device: HIDDevice): KnownKeyboardMeta | undefined {
  return KNOWN_KEYBOARDS.find((kb) => {
    if (kb.vendorId !== device.vendorId) return false;
    if (kb.productIds.length === 0) return true;
    return kb.productIds.includes(device.productId);
  });
}

export function formatHex(value: number, width = 4): string {
  return `0x${value.toString(16).toUpperCase().padStart(width, '0')}`;
}
