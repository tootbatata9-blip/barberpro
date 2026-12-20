import { SalonSettings } from '../types';

// Fires the physical cash drawer open pulse right when the sale is
// collected. Safe to call anywhere: it's a silent no-op in the web/dev
// preview (no window.electronAPI) and when the drawer isn't configured
// or disabled in Settings.
export function openCashDrawerHardware(settings: SalonSettings) {
  const config = settings.cashDrawer;
  if (!config?.enabled) return;
  const api = (window as any).electronAPI;
  if (!api?.openCashDrawer) return;
  api.openCashDrawer(config).catch(() => {
    // Hardware may be off/disconnected — never block the sale on this.
  });
}
