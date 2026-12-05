import * as THREE from './vendor/three-r180/three.module.min.js';

const TAU = Math.PI * 2;
const globeRadius = 1.95;
const ringTilt = 0.24;
const sunlight = new THREE.Vector3(-0.63, 0.55, 0.54).normalize();

const vertex = `
  varying vec3 vLocal;
  varying vec3 vWorld;
  void main() {
    vLocal = position;
    vec4 world = modelMatrix * vec4(position, 1.);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const noise = `
  float hash(vec3 p) {
    p = fract(p * .3183099 + vec3(.11,.21,.38));
    p *= 17.;
    return fract(p.x*p.y*p.z * (p.x+p.y+p.z));
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
                   mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
                   mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float clouds(vec3 p) {
    return .55*noise3(p)+.28*noise3(p*2.07)+.12*noise3(p*4.18)+.05*noise3(p*8.41);
  }`;

function makePlanet(scene) {
  const uniforms = { sun: { value: sunlight }, tilt: { value: ringTilt } };
  const sphere = new THREE.SphereGeometry(globeRadius, 80, 48);
  const planet = new THREE.Mesh(
    sphere,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: `
      varying vec3 vLocal, vWorld;
      uniform vec3 sun;
      uniform float tilt;
      ${noise}
      void main() {
        vec3 n = normalize(vWorld), p = normalize(vLocal);
        float turbulence = clouds(p*4.8);
        float lat = p.y + (turbulence-.5)*.15;
        float belt = sin(lat*37. + turbulence*4.);
        float wisps = clouds(p*vec3(11.,62.,11.) + turbulence*4.);
        float stripe = .5+.5*sin(lat*132.+wisps*7.);
        vec3 rock = mix(vec3(.31,.24,.41), vec3(.93,.57,.37), smoothstep(-.85,.7,belt));
        rock = mix(rock, vec3(1.,.84,.66), smoothstep(.43,.9,wisps+.18*stripe)*.88);
        rock += .075*(stripe-.5);
        float day = dot(n,sun);
        vec3 color = rock*(.18+.88*max(day,0.)) + vec3(.025,.026,.078)*(1.-max(day,0.));
        vec3 plane = vec3(-sin(tilt),cos(tilt),0.);
        float t = -dot(vWorld,plane)/dot(sun,plane);
        float ringR = length(vWorld+sun*t);
        float shade = smoothstep(2.44,2.58,ringR)*(1.-smoothstep(3.75,4.05,ringR));
        color *= 1.-.28*shade*step(.001,t)*smoothstep(0.,.2,day);
        float edge = pow(1.-max(0.,dot(n,normalize(cameraPosition-vWorld))),3.2);
        color += edge*mix(vec3(.19,.25,.52),vec3(1.,.73,.47),smoothstep(-.25,.45,day))*.76;
        gl_FragColor = vec4(color,1.);
      }`
    })
  );
  planet.rotation.z = ringTilt;
  scene.add(planet);
  const glow = new THREE.Mesh(
    sphere,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fragmentShader: `
      varying vec3 vWorld; uniform vec3 sun;
      void main() {
        vec3 n=normalize(vWorld);
        float rim=smoothstep(0.,.31,abs(dot(n,normalize(cameraPosition-vWorld))));
        gl_FragColor=vec4(mix(vec3(.27,.37,.87),vec3(1.,.72,.43),smoothstep(-.2,.4,dot(n,sun))),rim*rim*.39);
      }`
    })
  );
  glow.scale.setScalar(1.046);
  scene.add(glow);
  return planet;
}

function makeRings(scene) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.43, 4.09, 216, 1),
    new THREE.ShaderMaterial({
      uniforms: { sun: { value: sunlight } },
      vertexShader: vertex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
      fragmentShader: `
      varying vec3 vWorld, vLocal;
      uniform vec3 sun;
      void main() {
        float r=length(vLocal.xy);
        // Filter narrow bands as the camera grazes the ring plane.
        float footprint=fwidth(r);
        float bands=.50+.21*sin(46.*r)*(1.-smoothstep(.02,.065,footprint))
          +.18*sin(116.*r+2.*sin(9.*r))*(1.-smoothstep(.009,.027,footprint))
          +.11*sin(267.*r)*(1.-smoothstep(.004,.012,footprint));
        float gap=smoothstep(.007,.025,abs(r-3.43))*smoothstep(.002,.015,abs(r-3.83));
        float edges=smoothstep(2.43,2.59,r)*(1.-smoothstep(3.93,4.09,r));
        vec3 color=mix(vec3(.46,.43,.63),vec3(1.,.80,.62),smoothstep(2.65,3.8,r)*.7+.3*bands);
        float ray=dot(-vWorld,sun);
        float shadow=step(0.,ray)*(1.-smoothstep(1.90,2.02,length(vWorld+ray*sun)));
        color=mix(color,vec3(.19,.20,.33),.84*shadow);
        gl_FragColor=vec4(color,edges*gap*(.17+.68*bands));
      }`
    })
  );
  ring.rotation.set(-Math.PI / 2, 0, 0);
  const plane = new THREE.Group();
  plane.rotation.z = ringTilt;
  plane.add(ring);
  scene.add(plane);
}

function makeSky(scene) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(88, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: vertex,
      fragmentShader: `
      varying vec3 vLocal;
      ${noise}
      void main() {
        vec3 p=normalize(vLocal);
        float mist=clouds(p*7.);
        float band=exp(-5.*abs(p.y-.22*p.x-.19 + (mist-.5)*.34));
        float dust=band*pow(mist,2.4);
        vec3 color=vec3(.017,.023,.057)+dust*vec3(.40,.29,.49);
        color+=vec3(.09,.12,.20)*band*clouds(p*18.)*.50;
        gl_FragColor=vec4(color,1.);
      }`
    })
  );
  scene.add(sky);
}

function makeStars(scene) {
  let seed = 83271;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const positions = [],
    sizes = [],
    colors = [];
  for (let i = 0; i < 4200; i++) {
    const phi = random() * TAU,
      latitude = 2 * random() - 1;
    const radius = 26 + random() * 40,
      circle = Math.sqrt(1 - latitude * latitude);
    positions.push(
      radius * circle * Math.cos(phi),
      radius * latitude,
      radius * circle * Math.sin(phi)
    );
    const light = random();
    sizes.push(0.7 + 2.9 * Math.pow(light, 7));
    const tint = random();
    colors.push(0.63 + 0.37 * tint, 0.72 + 0.18 * light, 1 - 0.28 * tint);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 } },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float size; uniform float pixelRatio; varying vec3 tint;
      void main(){ tint=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=size*pixelRatio; }`,
    fragmentShader: `varying vec3 tint; void main(){ float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(tint,.84*(1.-smoothstep(.05,1.,r))); }`
  });
  scene.add(new THREE.Points(geometry, material));
  return material;
}

function solarCells() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const sheen = ctx.createLinearGradient(0, 0, 128, 128);
  sheen.addColorStop(0, '#263c76');
  sheen.addColorStop(0.54, '#465e99');
  sheen.addColorStop(1, '#1b3058');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#92a2b8';
  for (let y = 3; y < 128; y += 6) ctx.fillRect(0, y, 128, 1);
  ctx.fillStyle = '#d9bc92';
  for (const x of [16, 64, 111]) ctx.fillRect(x, 0, 2, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The probe uses foil panels, a parabolic dish and two photovoltaic wings.
function makeProbe(scene) {
  const probe = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: 0xcac7d4,
    roughness: 0.48,
    metalness: 0.55
  });
  const foil = new THREE.MeshStandardMaterial({
    color: 0xf6b349,
    roughness: 0.62,
    metalness: 0.45,
    flatShading: true
  });
  const cell = new THREE.MeshStandardMaterial({
    map: solarCells(),
    roughness: 0.5,
    metalness: 0.3
  });
  function part(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    probe.add(mesh);
    return mesh;
  }
  part(new THREE.CylinderGeometry(0.21, 0.24, 0.42, 8), foil, 0, 0, 0);
  part(new THREE.BoxGeometry(1.55, 0.045, 0.045), metal, 0, 0, 0);
  const panelGeometry = new THREE.BoxGeometry(0.3, 0.023, 0.31);
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(1.0, 0.028, 0.68), metal, side * 0.85, 0, 0);
    for (let i = 0; i < 3; i++)
      for (const z of [-0.165, 0.165])
        part(panelGeometry, cell, side * (0.525 + i * 0.325), 0.025, z);
  }
  const chassis = part(new THREE.CylinderGeometry(0.2, 0.18, 0.16, 12), metal, 0, 0.25, 0);
  chassis.rotation.y = 0.2;
  const radiator = part(new THREE.BoxGeometry(0.3, 0.26, 0.09), metal, 0, -0.02, 0.225);
  const fin = new THREE.BoxGeometry(0.29, 0.012, 0.026);
  for (let i = 0; i < 6; i++) part(fin, foil, radiator.position.x, -0.13 + i * 0.045, 0.28);
  const dishPoints = [];
  for (let i = 0; i <= 10; i++) {
    const r = (0.37 * i) / 10;
    dishPoints.push(new THREE.Vector2(r, 0.95 * r * r));
  }
  const dishMaterial = metal.clone();
  dishMaterial.side = THREE.DoubleSide;
  const dish = part(new THREE.LatheGeometry(dishPoints, 48), dishMaterial, 0, 0.44, 0);
  dish.rotation.x = 0.86;
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.26, 6), metal);
  feed.position.y = 0.13;
  dish.add(feed);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), foil);
  tip.position.y = 0.27;
  dish.add(tip);
  const wires = [];
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24;
    for (let j = 1; j <= 5; j++) {
      for (const r of [(j - 1) * 0.074, j * 0.074])
        wires.push(r * Math.cos(a), 0.95 * r * r + 0.003, r * Math.sin(a));
    }
    if (i % 8 === 0) wires.push(0.33 * Math.cos(a), 0.11, 0.33 * Math.sin(a), 0, 0.27, 0);
  }
  const wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  dish.add(new THREE.LineSegments(wireGeometry, new THREE.LineBasicMaterial({ color: 0x747581 })));
  probe.scale.setScalar(0.81);
  probe.position.set(4.08, 0.94, 0.12);
  probe.rotation.set(0.33, -0.35, -0.28);
  scene.add(probe);
  return probe;
}

export function startOrbit(canvas, context, onFailure) {
  const hero = canvas.closest('.home-hero');
  const stage = hero.querySelector('.home-stage');
  const poster = canvas.parentElement;
  const phase = hero.querySelector('.orbit-phase');
  const meter = hero.querySelector('.orbit-meter');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.03, 110);
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  let shaderFailed = false;
  renderer.debug.onShaderError = () => {
    shaderFailed = true;
  };
  makeSky(scene);
  const planet = makePlanet(scene);
  makeRings(scene);
  const stars = makeStars(scene);
  const probe = makeProbe(scene);
  scene.add(new THREE.HemisphereLight(0xffe9ce, 0x8298c8, 2));
  const light = new THREE.DirectionalLight(0xffe8bd, 2.7);
  light.position.copy(sunlight);
  scene.add(light);
  const moon = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.23, 2),
    new THREE.MeshStandardMaterial({ color: 0xa89cad, roughness: 0.92, flatShading: true })
  );
  moon.position.set(-2.72, 1.88, -2.4);
  scene.add(moon);

  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.4, 1.35, 8.8),
    new THREE.Vector3(1.65, 1.1, 6.8),
    new THREE.Vector3(3.73, 0.58, 2.65),
    new THREE.Vector3(4.85, 1.7, 2.5),
    new THREE.Vector3(5.8, 2.14, 2.68)
  ]);
  const aim = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.12, 0, 0),
    new THREE.Vector3(1.45, 0.1, 0),
    new THREE.Vector3(3.65, 0.78, 0.03),
    probe.position.clone()
  ]);
  const target = new THREE.Vector3();
  let frame = 0,
    stopped = false,
    visible = true,
    screenWidth = 0,
    screenHeight = 0;
  function draw(progress) {
    const width = poster.clientWidth,
      height = poster.clientHeight;
    if (!width || !height) return;
    if (width !== screenWidth || height !== screenHeight) {
      screenWidth = width;
      screenHeight = height;
      const dpr = Math.min(window.devicePixelRatio || 1, width <= 650 ? 1.35 : 1.6);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      stars.uniforms.pixelRatio.value = dpr;
    }
    const narrow = window.matchMedia('(max-width: 650px)').matches;
    camera.fov = narrow ? 53 : 40;
    camera.aspect = width / height;
    camera.setViewOffset(
      width,
      height,
      -width * (narrow ? 0.045 : 0.205),
      height * (narrow ? 0.21 : 0.035),
      width,
      height
    );
    path.getPoint(progress, camera.position);
    aim.getPoint(progress, target);
    camera.lookAt(target);
    planet.rotation.y = progress * 0.72;
    probe.rotation.y = -0.35 + progress * 0.53;
    renderer.render(scene, camera);
    if (shaderFailed || context.isContextLost()) throw new Error('3D frame unavailable');
    phase.textContent =
      progress < 0.33 ? '惑星接近' : progress < 0.71 ? 'リング横断' : '探査機接近';
    meter.style.setProperty('--progress', progress.toFixed(4));
  }
  function redraw() {
    frame = 0;
    if (stopped || !visible || document.hidden) return;
    const distance = hero.offsetHeight - stage.offsetHeight;
    const p = THREE.MathUtils.clamp(
      -hero.getBoundingClientRect().top / Math.max(1, distance),
      0,
      1
    );
    try {
      draw(p);
    } catch {
      onFailure();
    }
  }
  function schedule() {
    if (!frame && !stopped && visible && !document.hidden) frame = requestAnimationFrame(redraw);
  }
  const resize = new ResizeObserver(schedule);
  const intersection = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    schedule();
  });
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    intersection.disconnect();
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('pageshow', schedule);
    document.removeEventListener('visibilitychange', schedule);
    const geometries = new Set(),
      materials = new Set();
    scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    for (const g of geometries) g.dispose();
    for (const m of materials) {
      m.map?.dispose();
      m.dispose();
    }
    renderer.dispose();
  }
  try {
    draw(0);
    const works = document.getElementById('home-works');
    const worksTop = works.getBoundingClientRect().top;
    document.body.classList.add('orbit-active');
    if (worksTop <= 1) window.scrollBy(0, works.getBoundingClientRect().top - worksTop);
    redraw();
    resize.observe(poster);
    intersection.observe(hero);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('pageshow', schedule);
    document.addEventListener('visibilitychange', schedule);
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
