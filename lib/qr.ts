import jsQR from 'jsqr';
import { t } from './i18n';
import { parseOtpText } from './import';
import type { Account } from './types';
import type { QrSelection } from './qr-selection';

export async function decodeQrImage(dataUrl: string, selection: QrSelection): Promise<Account> {
  const { x, y, width, height, viewportWidth, viewportHeight } = selection;
  if (![x, y, width, height, viewportWidth, viewportHeight].every(Number.isFinite) ||
      x < 0 || y < 0 || width < 8 || height < 8 || viewportWidth <= 0 || viewportHeight <= 0 ||
      x + width > viewportWidth || y + height > viewportHeight) {
    throw new Error(t('框选区域无效，请重新框选。', 'Invalid selection. Select the QR code again.'));
  }
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(t('无法读取网页截图，请重新框选。', 'Could not read the screenshot. Select the QR code again.')));
      image.src = dataUrl;
    });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 64_000_000) {
      throw new Error(t('网页截图尺寸过大，请缩小浏览器窗口后重新框选。', 'The screenshot is too large. Make the browser window smaller and select the QR code again.'));
    }
    const left = Math.floor(x * image.naturalWidth / viewportWidth);
    const top = Math.floor(y * image.naturalHeight / viewportHeight);
    const cropWidth = Math.min(image.naturalWidth - left, Math.ceil((x + width) * image.naturalWidth / viewportWidth) - left);
    const cropHeight = Math.min(image.naturalHeight - top, Math.ceil((y + height) * image.naturalHeight / viewportHeight) - top);
    const scale = Math.min(1, 2048 / cropWidth, 2048 / cropHeight);
    canvas.width = Math.max(1, Math.round(cropWidth * scale));
    canvas.height = Math.max(1, Math.round(cropHeight * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error(t('浏览器无法处理截图，请重新打开 Auri。', 'The browser could not process the screenshot. Reopen Auri.'));
    context.imageSmoothingEnabled = false;
    context.drawImage(image, left, top, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const result = jsQR(pixels.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
    if (!result) throw new Error(t('选区内没有识别到二维码，请框选完整、清晰的二维码及其留白。', 'No QR code detected. Select the entire QR code, including the blank space around it. Make sure the code is clear.'));
    try {
      const accounts = parseOtpText(result.data);
      if (accounts.length !== 1) throw new Error();
      return accounts[0]!;
    } catch {
      throw new Error(t('二维码不是受支持的 TOTP 设置地址，请使用服务提供的标准设置二维码。', 'This QR code does not contain a supported TOTP setup URL. Use the standard setup QR code from your service.'));
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    image.onload = null;
    image.onerror = null;
    image.src = '';
  }
}
