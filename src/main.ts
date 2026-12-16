import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/public-sans/400.css';
import '@fontsource/public-sans/500.css';
import '@fontsource/public-sans/600.css';
import '@fontsource/public-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './styles/main.css';

import { HidManager } from './core/hid-manager';
import { matchKeyboardMeta } from './core/registry';
import { RedragonStudioApp } from './ui/app';

const root = document.querySelector<HTMLElement>('#app');
if (!root) {
  throw new Error('Missing #app root element.');
}

const hidManager = new HidManager();
new RedragonStudioApp(root, hidManager);

// Auto-reconnect any previously granted supported Redragon keyboard (Castor Pro or Draconic)
void hidManager.refreshGrantedDevices().then((devices) => {
  const vendorDev = devices.find(
    (d) => matchKeyboardMeta(d) !== undefined && d.collections.some((c) => (c.usagePage ?? 0) >= 0xff00),
  );
  if (vendorDev) {
    void hidManager.selectDevice(vendorDev);
  }
});
