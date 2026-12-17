import { createRoot } from 'react-dom/client';
import App from './App';
import { DataUseGate } from './DataUseGate';
import { language, t } from '../../lib/i18n';
import './style.css';

document.documentElement.lang = language;
document.title = t('Auri · 动态验证码', 'Auri · Verification codes');
const root = document.getElementById('root');
if (!root) throw new Error(t('Auri 无法找到界面挂载点。', 'Auri could not load the interface.'));
createRoot(root).render(<DataUseGate><App /></DataUseGate>);
