// Round once before splitting so 59.995 carries into the next minute.
export function display(ms) {
  if (!Number.isFinite(ms)) return '—';
  const ticks = Math.max(0, Math.round(ms / 10));
  const minutes = Math.floor(ticks / 6000);
  const seconds = String(Math.floor(ticks / 100) % 60);
  const fraction = String(ticks % 100).padStart(2, '0');
  return (minutes ? minutes + ':' + seconds.padStart(2, '0') : seconds) + '.' + fraction;
}
