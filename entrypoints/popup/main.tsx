import { createRoot } from 'react-dom/client';
import App from './App';
import { DataUseGate } from './DataUseGate';
import './style.css';

const root = document.getElementById('root');
if (!root) throw new Error('Auri 无法找到界面挂载点。');
createRoot(root).render(<DataUseGate><App /></DataUseGate>);
