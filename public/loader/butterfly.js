/* Butterfly opening animation.
 * Plays once per visit (browser tab): the logo's butterfly waits inside a loading circle, then flies
 * into the navbar logo while the circle opens up to reveal the page. Removes itself when finished.
 * Plain JS on purpose: it has to run before the React bundle has downloaded. */
(() => {
  const KEY = 'beas-intro-seen'
  try { if (sessionStorage.getItem(KEY)) return; sessionStorage.setItem(KEY, '1') } catch { return }

  const MIN = 850        // ms: shortest time the loading circle shows
  const MAX = 3000       // ms: after this, stop waiting for images and fonts (the page itself must exist)
  const STEADY = 700     // ms: longest extra wait for the browser to settle before take-off
  const GIVE_UP = 12000  // ms: if the app never appears, just get out of the way
  const FLIGHT = 1050, SETTLE = 520, SIZE = 92, RING = 78
  const LOGO = { cy: 0.6708, w: 0.4688 } // where the butterfly sits inside logo-mark.png (fractions)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const root = document.documentElement

  const style = document.createElement('style')
  style.textContent = `
    #bfl, #bfl * { box-sizing: border-box; }
    #bfl .bfl-bg, #bfl canvas { position: fixed; inset: 0; width: 100%; height: 100%; }
    #bfl { position: fixed; inset: 0; z-index: 9999; font-family: "Nunito Sans", "Segoe UI", system-ui, sans-serif; }
    #bfl .bfl-bg { background:
      radial-gradient(46vmax 34vmax at 26% 24%, rgba(4,120,87,.13), transparent 70%),
      radial-gradient(42vmax 32vmax at 78% 76%, rgba(255,122,89,.12), transparent 70%),
      radial-gradient(34vmax 26vmax at 74% 18%, rgba(110,200,185,.12), transparent 70%), #faf9ff; }
    #bfl .bfl-word { position: absolute; top: calc(50% + 104px); left: 0; right: 0; text-align: center; font-size: 22px; line-height: 1.3; font-weight: 500; color: #5b6478; opacity: 0; will-change: transform, opacity; }
    #bfl .bfl-word b { font-weight: 800; color: #0b1437; }
    #bfl .bfl-shadow { position: absolute; left: calc(50% - 24px); top: calc(50% + 46px); width: 48px; height: 9px; border-radius: 50%; background: radial-gradient(closest-side, rgba(11,20,55,.2), transparent); opacity: 0; }
    #bfl .bfl-ring { position: absolute; left: 50%; top: 50%; width: 156px; height: 156px; margin: -78px 0 0 -78px; opacity: 0; will-change: transform, opacity; }
    #bfl .bfl-ring i { position: absolute; inset: 0; border-radius: 50%; }
    #bfl .bfl-track { border: 3px solid rgba(4,120,87,.11); }
    #bfl .bfl-arc { background: conic-gradient(transparent 0 30%, #6cc8b9 52%, #047857 78%, #ff7a59 99%, transparent); will-change: transform;
      -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px)); mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px)); }
    #bfl .bfl-halo { position: absolute; left: 0; top: 0; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%; border: 2px solid #8ccbf5; opacity: 0; }
    #bfl .bfl-bf { position: absolute; left: 0; top: 0; width: 92px; height: 80.1px; margin: -40.05px 0 0 -46px; opacity: 0; will-change: transform, opacity; }
    #bfl .bfl-wing { position: absolute; top: 0; width: 50%; height: 100%; will-change: transform; }
    #bfl .bfl-l { left: 0; transform-origin: 100% 50%; background: url(/loader/wing-left.webp) 0 0 / 100% 100%; }
    #bfl .bfl-r { right: 0; transform-origin: 0 50%; background: url(/loader/wing-right.webp) 0 0 / 100% 100%; }
    /* the navbar cloud stays empty until the butterfly lands */
    .bfl-on header .logo-mark { content: url(/loader/cloud.webp); }`
  const el = document.createElement('div')
  el.id = 'bfl'
  el.setAttribute('role', 'status')
  el.setAttribute('aria-label', 'Loading Beas Suite')
  el.innerHTML = '<div class="bfl-bg"><span class="bfl-shadow"></span><div class="bfl-word"><b>BEAS</b> Suite</div></div><div class="bfl-ring"><i class="bfl-track"></i><i class="bfl-arc"></i></div><canvas></canvas><div class="bfl-halo"></div><div class="bfl-bf"><i class="bfl-wing bfl-l"></i><i class="bfl-wing bfl-r"></i></div>'
  document.head.append(style)
  document.body.append(el)
  if (!reduced) root.classList.add('bfl-on')

  const $ = (s) => el.querySelector(s)
  const bg = $('.bfl-bg'), word = $('.bfl-word'), shadow = $('.bfl-shadow'), ring = $('.bfl-ring'), arc = $('.bfl-arc'), bf = $('.bfl-bf'), L = $('.bfl-l'), R = $('.bfl-r'), halo = $('.bfl-halo'), cv = $('canvas'), g = cv.getContext('2d')
  const logo = () => document.querySelector('header .logo-mark')
  const loaded = (src) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src })

  const finish = () => { root.classList.remove('bfl-on'); requestAnimationFrame(() => { el.remove(); style.remove() }) }
  const fadeOut = () => { el.style.pointerEvents = 'none'; root.classList.remove('bfl-on'); el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease', fill: 'forwards' }).onfinish = finish }

  // every curve starts and ends with zero speed, so nothing snaps
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10) }
  const bell = (a, b, x) => Math.sin(Math.PI * clamp((x - a) / (b - a))) ** 2
  const mix = (a, b, t) => a + (b - a) * t
  const travel = (u) => 1 - (1 - clamp(u) ** 1.75) ** 2.7

  let W = 0, H = 0, from, to, kEnd = 0.3
  function size() {
    W = root.clientWidth; H = innerHeight
    const dpr = Math.min(devicePixelRatio || 1, 2)
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0)
    from = { x: W / 2, y: H / 2 }
    to = to || from
  }
  function aim() { // follow the real logo, wherever the layout puts it
    const r = logo()?.getBoundingClientRect()
    if (r?.width) { to = { x: r.left + r.width / 2, y: r.top + r.height * LOGO.cy }; kEnd = r.width * LOGO.w / SIZE }
  }
  // one continuous curve: sweeps up and out, then glides into the logo from the right
  function path(u) {
    const s = travel(u), q = 1 - s, dx = from.x - to.x, dy = from.y - to.y
    const a = { x: from.x + Math.min(W * 0.1, 130), y: from.y - dy * 0.62 }, b = { x: to.x + dx * 0.5, y: to.y - Math.min(10, to.y * 0.2) }
    const at = (k) => q * q * q * from[k] + 3 * q * q * s * a[k] + 3 * q * s * s * b[k] + s * s * s * to[k]
    return { x: at('x'), y: at('y') }
  }

  let t = 0, T0 = Infinity, phase = 0, spin = 0, dust = [], emit = 0

  function pose() {
    const raw = (t - T0) / FLIGHT, u = clamp(raw), p = path(u), idle = 1 - smooth(0, 0.3, u), air = 1 - smooth(0.55, 0.97, u)
    const q = phase + 0.35 * Math.sin(phase) // quicker down-stroke, like a real wing
    const settle = raw > 1 ? bell(0, 1, (t - T0 - FLIGHT) / SETTLE) : 0 // one soft open-and-close after landing
    const enter = smooth(0, 420, t), e = 0.004
    const vx = (path(u + e).x - path(u - e).x) / (2 * e) / Math.max(320, from.x - to.x)
    return {
      u, enter,
      flap: (0.5 - 0.5 * Math.cos(q)) * mix(68, 60, idle) * air + settle * 34,
      x: p.x + Math.sin(t / 900) * 3 * idle,
      y: p.y + Math.sin(q - 1.1) * 4.5 * air * mix(1, 0.6, u) + bell(0, 0.26, u) * 9 + (1 - enter) * 14,
      lean: clamp(vx, -2, 2) * 15 + Math.sin(t / 700) * 4 * idle,
      pitch: mix(10, 24, smooth(0, 0.3, u)) * (1 - smooth(0.6, 1, u)),
      k: Math.exp(Math.log(kEnd) * travel(u) ** 1.2) * (1 + 0.12 * bell(0, 0.5, u)) * mix(0.72, 1, enter),
    }
  }

  function step(dt) {
    t += dt
    const u = (t - T0) / FLIGHT
    const hz = 2.1 + 3.6 * smooth(-0.05, 0.22, u) - 3.2 * smooth(0.6, 1, u) // calm, then quick, then gliding
    phase += (dt / 1000) * hz * Math.PI * 2
    spin += dt * 0.36
    if (u > 0.04 && u < 0.88) {
      for (emit += dt; emit > 19; emit -= 19) {
        const p = pose(), r = Math.random
        dust.push({ x: p.x + (r() - 0.5) * 46 * p.k, y: p.y + (r() - 0.2) * 34 * p.k, vx: (r() - 0.5) * 26, vy: 8 + r() * 26, r: 1 + r() * 1.9, life: 0, max: 420 + r() * 380, c: ['#6cc8b9', '#ff8f6b', '#8f78ee'][(r() * 3) | 0] })
      }
    }
    for (const d of dust) { d.life += dt; d.x += (d.vx * dt) / 1000; d.y += (d.vy * dt) / 1000 }
    dust = dust.filter((d) => d.life < d.max)
  }

  function draw() {
    const p = pose(), { u, enter } = p
    bf.style.opacity = enter
    bf.style.transform = `translate3d(${p.x}px,${p.y}px,0) scale(${p.k}) perspective(420px) rotateZ(${p.lean}deg) rotateX(${p.pitch}deg)`
    L.style.transform = `perspective(380px) rotateY(${p.flap}deg)`
    R.style.transform = `perspective(380px) rotateY(${-p.flap}deg)`
    shadow.style.opacity = enter * (1 - smooth(0, 0.12, u))
    const inn = smooth(160, 560, t), out = smooth(0, 0.16, u)
    word.style.opacity = inn * (1 - out)
    word.style.transform = `translateY(${(1 - inn) * 8 + out * 10}px)`

    // The loading circle opens up and the website appears through it. The (invisible) mask is on from the
    // start so the browser paints the page behind it early, not in the middle of the flight.
    const open = smooth(0.06, 0.92, u), hole = open * (Math.hypot(W, H) / 2 + 160), f = Math.min(120, hole * 0.45)
    bg.style.webkitMaskImage = bg.style.maskImage = `radial-gradient(circle at 50% 50%, transparent ${hole - f}px, #000 ${Math.max(0.5, hole)}px)`
    bg.style.visibility = open >= 1 ? 'hidden' : ''
    const rs = Math.max(1, hole / RING)
    ring.style.opacity = enter * (1 - smooth(1.2, 4.2, rs))
    ring.style.transform = `scale(${rs * mix(0.86, 1, enter)})`
    arc.style.transform = `rotate(${spin}deg)`

    g.clearRect(0, 0, W, H)
    for (const d of dust) {
      const a = d.life / d.max
      g.globalAlpha = 0.75 * Math.sin(Math.PI * Math.min(1, a * 0.85 + 0.15)); g.fillStyle = d.c
      g.beginPath(); g.arc(d.x, d.y, d.r * (1 - a * 0.5), 0, 7); g.fill()
    }
    const z = clamp((t - T0 - FLIGHT * 0.94) / 620)
    halo.style.opacity = z > 0 && z < 1 ? 0.55 * (1 - z) ** 2 : 0
    halo.style.transform = `translate3d(${to.x}px,${to.y}px,0) scale(${mix(0.45, 1.35, 1 - (1 - z) ** 3)})`
  }

  let begun, last, calm = 0, readyAt = null
  function frame(now) {
    calm = now - last < 40 ? calm + 1 : 0
    const dt = Math.min(now - last, 50) // a busy moment never causes a jump
    last = now
    const waited = now - begun // real time, so a slow start isn't made longer
    if (T0 === Infinity && waited >= MIN && t >= 600) {
      if (logo() && (document.readyState === 'complete' || waited >= MAX)) {
        if (reduced) return fadeOut()
        readyAt ??= now
        if (calm >= 10 || now - readyAt > STEADY) {
          T0 = t
          el.style.pointerEvents = 'none' // the page is usable from here on
        }
      } else if (waited >= GIVE_UP) return fadeOut()
    }
    if (T0 !== Infinity) aim()
    step(dt)
    if (reduced) { phase = 0; spin = 0 }
    draw()
    if (t - T0 > FLIGHT + SETTLE + 120) return finish()
    requestAnimationFrame(frame)
  }

  size()
  addEventListener('resize', () => el.isConnected && size())
  // start moving once the wings are here (or after 1.2s at most)
  Promise.race([Promise.all(['/loader/wing-left.webp', '/loader/wing-right.webp', '/loader/cloud.webp'].map(loaded)), new Promise((r) => setTimeout(r, 1200))])
    .then(() => { begun = last = performance.now(); requestAnimationFrame(frame) })
})()
