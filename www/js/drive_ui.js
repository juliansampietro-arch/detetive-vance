/* Controles de condução adicionais para toque: freio/ré e velocímetro. */
(() => {
  'use strict';
  let driveReverse = false;
  const reverse = document.getElementById('btn-reverse');
  const speed = document.querySelector('#drive-speed b');
  if (!reverse || !speed) return;
  function setReverse(on) {
    driveReverse = !!on;
    reverse.classList.toggle('on', driveReverse);
    reverse.setAttribute('aria-pressed', String(driveReverse));
  }
  reverse.addEventListener('pointerdown', event => {
    event.preventDefault();
    try { reverse.setPointerCapture(event.pointerId); } catch (_) {}
    setReverse(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) reverse.addEventListener(type, () => setReverse(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) setReverse(false); });
  window.addEventListener('blur', () => setReverse(false));
  window.driveReverse = false;
  Object.defineProperty(window, 'driveReverse', {
    configurable: false,
    get: () => driveReverse
  });
  function renderSpeed() {
    const car = typeof game !== 'undefined' && game && game.driving ? game.car : null;
    const velocity = car ? Math.hypot(car.vx || 0, car.vy || 0) : 0;
    speed.textContent = String(Math.round(velocity * 18)).padStart(3, '0');
    if (!car) setReverse(false);
    requestAnimationFrame(renderSpeed);
  }
  requestAnimationFrame(renderSpeed);
})();
