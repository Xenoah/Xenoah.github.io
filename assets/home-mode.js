// A shareable URL overrides the remembered choice. No WebGL code loads in classic mode.
const modeLink = document.querySelector('.home-mode-switch');
const modeStatus = document.querySelector('.home-mode-status');
const media = matchMedia('(prefers-reduced-motion: reduce)');
const requested = new URLSearchParams(location.search).get('home');
let preference = null;
try {
  if (requested === 'classic' || requested === '3d') localStorage.setItem('home-mode', requested);
  preference = localStorage.getItem('home-mode');
} catch {
  /* The URL switch also works with storage disabled. */
}
if (requested === 'classic' || requested === '3d') preference = requested;

function offer3D() {
  modeLink.href = '/?home=3d';
  modeLink.textContent = '3D版へ';
  modeLink.hidden = false;
}

if (preference === 'classic' || (media.matches && requested !== '3d')) {
  offer3D();
} else {
  let stop;
  let cancelled = false;
  function fallback(unavailable) {
    cancelled = true;
    const active = document.body.classList.contains('orbit-active');
    const hero = document.querySelector('.home-hero');
    const works = document.getElementById('home-works');
    const worksTop = works.getBoundingClientRect().top;
    const heroTop = hero.getBoundingClientRect().top;
    stop?.();
    document.body.classList.remove('orbit-active');
    if (active && worksTop <= 0) window.scrollBy(0, works.getBoundingClientRect().top - worksTop);
    else if (active && heroTop < 0) hero.scrollIntoView({ block: 'start' });
    if (unavailable) {
      modeLink.hidden = true;
      modeStatus.hidden = false;
    } else {
      offer3D();
    }
  }
  media.addEventListener('change', (event) => {
    if (event.matches) fallback(false);
  });
  const canvas = document.querySelector('.orbit-canvas');
  canvas.addEventListener('webglcontextlost', () => fallback(true), { once: true });
  try {
    if (!document.querySelector('link[href="/assets/home-orbit.css"]').sheet)
      throw new Error('3D styles unavailable');
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power'
    });
    if (!context) throw new Error('WebGL 2 unavailable');
    const { startOrbit } = await import('./home-orbit.js');
    if (!cancelled) {
      stop = startOrbit(canvas, context, () => fallback(true));
      if (cancelled) stop();
      else modeLink.hidden = false;
    }
  } catch {
    fallback(true);
  }
}
