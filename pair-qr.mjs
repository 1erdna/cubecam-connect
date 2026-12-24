import { QRCode, ErrorCorrection } from './vendor/qr-code.mjs';

export function pairingLink(code, base) {
  const url = new URL('phone.html', base);
  url.searchParams.set('code', code);
  return url.href;
}

export function renderPairingQr(canvas, url) {
  const qr = new QRCode(-1, ErrorCorrection.M);
  qr.addData(url);
  qr.make();
  const modules = qr.getModuleCount();
  // Four-module quiet zone on each side, and whole pixels per module.
  const scale = 6, quiet = 4;
  canvas.width = canvas.height = (modules + quiet * 2) * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (qr.isDark(row, col))
        ctx.fillRect((col + quiet) * scale, (row + quiet) * scale, scale, scale);
    }
  }
}
