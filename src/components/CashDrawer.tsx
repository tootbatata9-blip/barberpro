import { useEffect } from 'react';
import { useI18n } from '../i18n';

interface Props {
  show: boolean;
  onDone: () => void;
}

// A short, playful "the cash drawer pops open" animation shown right
// when a payment is collected, before the receipt appears.
export default function CashDrawer({ show, onDone }: Props) {
  const { t } = useI18n();

  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(onDone, 1300);
    return () => clearTimeout(timer);
  }, [show, onDone]);

  if (!show) return null;

  return (
    <div className="cash-drawer-overlay no-print">
      <div className="cash-drawer-scene">
        <div className="cash-drawer-body" />
        <div className="cash-drawer-tray">
          <span className="cash-drawer-coin">💵</span>
          <span className="cash-drawer-coin" style={{ animationDelay: '0.42s' }}>💰</span>
          <span className="cash-drawer-coin" style={{ animationDelay: '0.5s' }}>💵</span>
        </div>
      </div>
      <div className="cash-drawer-text">{t('cash_drawer_opening')}</div>
    </div>
  );
}
