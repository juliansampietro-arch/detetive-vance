/* Atmosfera urbana: chuva leve e reflexos, sem interferir no motor do jogo. */
(() => {
  'use strict';
  const game = document.getElementById('game');
  const world = document.getElementById('screen');
  if (!game || !world) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'city-weather';
  canvas.setAttribute('aria-hidden', 'true');
  game.insertBefore(canvas, game.children[1] || null);
  const ctx = canvas.getContext('2d', { alpha: true });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0, height = 0, drops = [], raf = 0, last = 0;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    width = game.clientWidth;
    height = game.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.max(35, Math.min(150, Math.round(width * height / 8500)));
    drops = Array.from({ length: count }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      length: 5 + Math.random() * 12, speed: 180 + Math.random() * 260,
      drift: -28 - Math.random() * 20, alpha: .12 + Math.random() * .26
    }));
  }

  function frame(now) {
    raf = 0;
    if (!document.body.classList.contains('in-city') || reduced.matches || document.hidden) {
      ctx.clearRect(0, 0, width, height);
      return;
    }
    const dt = Math.min(.04, Math.max(0, (now - (last || now)) / 1000));
    last = now;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    for (const d of drops) {
      d.x += d.drift * dt;
      d.y += d.speed * dt;
      if (d.y > height + d.length || d.x < -20) {
        d.x = Math.random() * (width + 40);
        d.y = -d.length;
      }
      ctx.strokeStyle = 'rgba(151, 224, 255,' + d.alpha + ')';
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + d.drift * .025, d.y + d.length);
      ctx.stroke();
    }
    // Pequenos brilhos no asfalto; discretos para não competir com a cena.
    const pulse = .035 + (Math.sin(now * .0007) + 1) * .018;
    const glow = ctx.createLinearGradient(0, height * .68, 0, height);
    glow.addColorStop(0, 'rgba(42, 190, 220, 0)');
    glow.addColorStop(1, 'rgba(42, 190, 220,' + pulse + ')');
    ctx.fillStyle = glow;
    ctx.fillRect(0, height * .68, width, height * .32);
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    if (document.body.classList.contains('in-city') && !reduced.matches && !document.hidden) {
      raf = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener?.('change', sync);
  const observer = new MutationObserver(sync);
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  sync();
})();
