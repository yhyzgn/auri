import { createRoot } from 'react-dom/client';
import ScanPage from './ScanPage';
import { DataUseGate } from '../popup/DataUseGate';
import '../popup/style.css';
import './scan.css';

const root = document.getElementById('root');
if (!root) throw new Error('Auri 无法挂载扫码界面。');
createRoot(root).render(<DataUseGate><ScanPage /></DataUseGate>);
