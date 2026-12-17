import { createRoot } from 'react-dom/client';
import ScanPage from './ScanPage';
import { DataUseGate } from '../popup/DataUseGate';
import { language, t } from '../../lib/i18n';
import '../popup/style.css';
import './scan.css';

document.documentElement.lang = language;
document.title = t('从网页添加密钥 · Auri', 'Scan a QR code · Auri');
const root = document.getElementById('root');
if (!root) throw new Error(t('Auri 无法挂载扫码界面。', 'Auri could not load the scanner.'));
createRoot(root).render(<DataUseGate><ScanPage /></DataUseGate>);
