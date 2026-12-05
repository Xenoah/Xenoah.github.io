// Classic is the server-rendered page. Bring in orbital assets only when requested or eligible.
const classicLink = document.querySelector('.classic-mode-switch');
const modeStatus = document.querySelector('.home-mode-status');
const media = matchMedia('(prefers-reduced-motion: reduce)');
const requested = new URLSearchParams(location.search).get('home');
let preference = null;
try {
  if (requested === 'classic' || requested === '3d') localStorage.setItem('home-mode', requested);
  preference = localStorage.getItem('home-mode');
} catch {
  /* A shareable URL also works when storage is unavailable. */
}
if (requested === 'classic' || requested === '3d') preference = requested;

function loadStyle(link) {
  return new Promise((resolve, reject) => {
    link.onload = resolve;
    link.onerror = reject;
    document.head.append(link);
  });
}

async function enableOrbit() {
  const main = document.getElementById('main-content');
  const view = document.importNode(document.getElementById('orbit-view').content, true);
  const canvas = view.querySelector('.orbit-canvas');
  const styles = ['/assets/home.css', '/assets/home-orbit.css'].map((href) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.media = 'not all';
    return link;
  });

  let classicNodes;
  let stop;
  let cancelled = false;
  function fallback(unavailable) {
    if (cancelled) return;
    cancelled = true;
    stop?.();
    media.removeEventListener('change', motionChanged);
    const worksTop = document.getElementById('home-works').getBoundingClientRect().top;
    const heroTop = main.getBoundingClientRect().top;
    for (const link of styles) link.remove();
    document.body.classList.remove('home-page', 'orbit-active');
    if (classicNodes) main.replaceChildren(...classicNodes);
    classicLink.hidden = unavailable;
    modeStatus.hidden = !unavailable;
    if (classicNodes && worksTop <= 1) {
      window.scrollBy(0, document.getElementById('home-works').getBoundingClientRect().top - worksTop);
    } else if (classicNodes && heroTop < 0) {
      main.scrollIntoView({ block: 'start' });
    }
  }
  function motionChanged(event) {
    if (event.matches) fallback(false);
  }
  media.addEventListener('change', motionChanged);
  canvas.addEventListener('webglcontextlost', () => fallback(true), { once: true });

  try {
    const context = canvas.getContext('webgl2', {
      alpha: true, antialias: true, powerPreference: 'low-power'
    });
    if (!context) throw new Error('WebGL 2 unavailable');
    const [{ startOrbit }] = await Promise.all([
      import('./home-orbit.js'), ...styles.map(loadStyle)
    ]);
    if (cancelled) return;
    const worksTop = document.getElementById('home-works').getBoundingClientRect().top;
    classicNodes = Array.from(main.childNodes);
    main.replaceChildren(view);
    for (const link of styles) link.media = 'all';
    document.body.classList.add('home-page');
    stop = startOrbit(canvas, context, () => fallback(true));
    if (cancelled) stop();
    else if (worksTop <= 1) {
      window.scrollBy(0, document.getElementById('home-works').getBoundingClientRect().top - worksTop);
    }
  } catch {
    fallback(true);
  }
}

if (preference === 'classic' || (media.matches && requested !== '3d')) {
  classicLink.hidden = false;
} else {
  enableOrbit();
}
