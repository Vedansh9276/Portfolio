/* ═══════════════════════════════════════════════════════════════
   VEDANSH SHARMA PORTFOLIO — MAIN JAVASCRIPT
   WebGL GLSL Fluid Shader + GSAP + Custom Cursor + Preloader
   ═══════════════════════════════════════════════════════════════ */

'use strict';

/* ──────────────────────────────────────────────────────────────────
   1. WEBGL HERO BACKGROUND — Raw GLSL Fluid Noise Shader
   ─────────────────────────────────────────────────────────────── */
class WebGLBackground {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;

    this.gl = this.canvas.getContext('webgl') || this.canvas.getContext('experimental-webgl');
    if (!this.gl) return;

    this.mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    this.time = 0;
    this.animFrame = null;

    // Track mouse with smoothing
    this.canvas.closest('section').addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.tx = (e.clientX - rect.left) / rect.width;
      this.mouse.ty = 1.0 - (e.clientY - rect.top) / rect.height;
    });

    // Touch support
    this.canvas.closest('section').addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.tx = (t.clientX - rect.left) / rect.width;
      this.mouse.ty = 1.0 - (t.clientY - rect.top) / rect.height;
    }, { passive: true });

    this._init();
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._render();
  }

  _init() {
    const gl = this.gl;

    // ── Vertex Shader (simple passthrough)
    const vsSource = `
      attribute vec2 a_position;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;

    // ── Fragment Shader — Fluid noise, color shift, mouse ripple
    const fsSource = `
      precision highp float;

      uniform float u_time;
      uniform vec2  u_resolution;
      uniform vec2  u_mouse;

      // ── Classic Perlin-style hash noise
      vec3 mod289(vec3 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
      vec2 mod289(vec2 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
      vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

      float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187,
                            0.366025403784439,
                           -0.577350269189626,
                            0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v -   i + dot(i, C.xx);
        vec2 i1;
        i1 = (x0.x > x0.y) ? vec2(1.0,0.0) : vec2(0.0,1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod289(i);
        vec3 p = permute(permute(i.y + vec3(0.0,i1.y,1.0)) + i.x + vec3(0.0,i1.x,1.0));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m*m; m = m*m;
        vec3 x  = 2.0*fract(p * C.www) - 1.0;
        vec3 h  = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314*(a0*a0 + h*h);
        vec3 g;
        g.x  = a0.x  * x0.x  + h.x  * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }

      // ── Fractional Brownian Motion
      float fbm(vec2 p, int octaves) {
        float v = 0.0, a = 0.5;
        vec2 shift = vec2(100.0);
        mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
        for (int i = 0; i < 8; i++) {
          if (i >= octaves) break;
          v += a * snoise(p);
          p  = rot * p * 2.0 + shift;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution;
        float ar = u_resolution.x / u_resolution.y;
        vec2 p  = uv;
        p.x *= ar;

        float t = u_time * 0.18;

        // ── Mouse ripple distortion
        vec2 m = u_mouse;
        m.x *= ar;
        float dist  = length(p - m);
        float ripple = exp(-dist * 3.8) * sin(dist * 14.0 - t * 5.0) * 0.06;
        p += normalize(p - m + 0.0001) * ripple;

        // ── Layered noise field
        vec2 q = vec2(fbm(p + t,             6),
                      fbm(p + vec2(1.7,9.2), 6));

        vec2 r = vec2(fbm(p + 1.0*q + vec2(1.7, 9.2) + 0.15*t, 6),
                      fbm(p + 1.0*q + vec2(8.3, 2.8) + 0.126*t, 6));

        float f = fbm(p + r, 6);

        // ── Color palette  (deep black → gold → amber → warm purple)
        vec3 col = mix(
          vec3(0.012, 0.012, 0.012),   // deep black
          vec3(0.498, 0.329, 0.118),   // muted gold
          clamp(f * f * 4.0, 0.0, 1.0)
        );
        col = mix(
          col,
          vec3(0.745, 0.518, 0.122),   // bright amber
          clamp(length(q), 0.0, 1.0)
        );
        col = mix(
          col,
          vec3(0.08, 0.04, 0.14),      // deep purple
          clamp(length(r.x), 0.0, 1.0)
        );

        // ── Vignette
        float vig = smoothstep(1.2, 0.3, length(uv - 0.5) * 1.6);
        col *= vig;

        // ── Subtle brightness boost around cursor
        float cursorGlow = exp(-dist * 2.0) * 0.18;
        col += vec3(0.78, 0.58, 0.15) * cursorGlow;

        // ── Global intensity
        col = pow(col, vec3(0.85));
        col = col * 0.85 + 0.02;

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    this.program = this._createProgram(vsSource, fsSource);
    if (!this.program) return;
    gl.useProgram(this.program);

    // Full-screen quad
    const verts = new Float32Array([-1,-1, 1,-1, -1,1, 1,1]);
    const buf   = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

    const loc = gl.getAttribLocation(this.program, 'a_position');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.uniforms = {
      time:       gl.getUniformLocation(this.program, 'u_time'),
      resolution: gl.getUniformLocation(this.program, 'u_resolution'),
      mouse:      gl.getUniformLocation(this.program, 'u_mouse'),
    };
  }

  _createProgram(vsSource, fsSource) {
    const gl = this.gl;
    const vs = this._compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('WebGL link error:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  _compileShader(type, source) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width  = this.canvas.offsetWidth  * dpr;
    this.canvas.height = this.canvas.offsetHeight * dpr;
    if (this.gl) this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  _render() {
    const gl = this.gl;
    if (!gl || !this.program) return;

    // Smooth mouse
    this.mouse.x += (this.mouse.tx - this.mouse.x) * 0.04;
    this.mouse.y += (this.mouse.ty - this.mouse.y) * 0.04;

    this.time += 1 / 60;

    gl.uniform1f(this.uniforms.time, this.time);
    gl.uniform2f(this.uniforms.resolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.uniforms.mouse, this.mouse.x, this.mouse.y);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    this.animFrame = requestAnimationFrame(() => this._render());
  }

  destroy() {
    cancelAnimationFrame(this.animFrame);
  }
}

/* ──────────────────────────────────────────────────────────────────
   2. CONTACT WebGL — Subtle warm grid / wave for contact section
   ─────────────────────────────────────────────────────────────── */
class ContactWebGL {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.gl = this.canvas.getContext('webgl');
    if (!this.gl) return;
    this.time = 0;
    this._init();
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._render();
  }

  _init() {
    const gl = this.gl;
    const vs = `attribute vec2 p; void main(){gl_Position=vec4(p,0,1);}`;
    const fs = `
      precision mediump float;
      uniform float u_t;
      uniform vec2 u_res;
      void main(){
        vec2 uv = gl_FragCoord.xy / u_res;
        float ar = u_res.x / u_res.y;
        uv.x *= ar;
        float grid = 0.0;
        float gsize = 0.08;
        vec2 g = fract(uv / gsize);
        float lx = smoothstep(0.97, 1.0, g.x);
        float ly = smoothstep(0.97, 1.0, g.y);
        grid = max(lx, ly);
        float wave = sin(uv.x * 6.0 + u_t) * 0.5 + 0.5;
        float d = abs(uv.y - 0.5 - wave * 0.05);
        float glow = 0.004 / (d + 0.001);
        vec3 col = vec3(0.498, 0.329, 0.118) * grid * 0.5;
        col += vec3(0.745, 0.518, 0.122) * glow * 0.3;
        gl_FragColor = vec4(col, 1.0);
      }
    `;
    const vsh = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vsh, vs); gl.compileShader(vsh);
    const fsh = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fsh, fs); gl.compileShader(fsh);
    this.prog = gl.createProgram();
    gl.attachShader(this.prog, vsh); gl.attachShader(this.prog, fsh);
    gl.linkProgram(this.prog); gl.useProgram(this.prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.uT   = gl.getUniformLocation(this.prog, 'u_t');
    this.uRes = gl.getUniformLocation(this.prog, 'u_res');
  }

  _resize() {
    this.canvas.width  = this.canvas.offsetWidth;
    this.canvas.height = this.canvas.offsetHeight;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  _render() {
    this.time += 0.012;
    this.gl.uniform1f(this.uT, this.time);
    this.gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(() => this._render());
  }
}

/* ──────────────────────────────────────────────────────────────────
   3. FILM GRAIN — Canvas-based procedural grain
   ─────────────────────────────────────────────────────────────── */
function initGrain() {
  const canvas = document.getElementById('grain-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w, h;

  function resize() {
    w = canvas.width  = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  function drawGrain() {
    const imageData = ctx.createImageData(w, h);
    const buf = imageData.data;
    for (let i = 0; i < buf.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      buf[i] = buf[i+1] = buf[i+2] = v;
      buf[i+3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
    requestAnimationFrame(drawGrain);
  }
  drawGrain();
}

/* ──────────────────────────────────────────────────────────────────
   4. CUSTOM CURSOR
   ─────────────────────────────────────────────────────────────── */
function initCursor() {
  const dot  = document.getElementById('cursor-dot');
  const ring = document.getElementById('cursor-ring');
  if (!dot || !ring || window.matchMedia('(hover:none)').matches) return;

  let mx = 0, my = 0, rx = 0, ry = 0;

  document.addEventListener('mousemove', (e) => {
    mx = e.clientX; my = e.clientY;
    gsap.to(dot, { x: mx, y: my, duration: 0.05, ease: 'none' });
  });

  function animRing() {
    rx += (mx - rx) * 0.1;
    ry += (my - ry) * 0.1;
    ring.style.transform = `translate(${rx - ring.offsetWidth/2}px, ${ry - ring.offsetHeight/2}px)`;
    requestAnimationFrame(animRing);
  }
  animRing();

  // Hover states
  const hovers = document.querySelectorAll('a, button, [data-cursor]');
  hovers.forEach(el => {
    el.addEventListener('mouseenter', () => ring.classList.add('hover'));
    el.addEventListener('mouseleave', () => ring.classList.remove('hover'));
  });
}

/* ──────────────────────────────────────────────────────────────────
   5. PRELOADER
   ─────────────────────────────────────────────────────────────── */
function initPreloader() {
  return new Promise(resolve => {
    const preloader = document.getElementById('preloader');
    const counter   = document.getElementById('counter-num');
    const bar       = document.getElementById('preloader-bar');
    const panelTop  = preloader.querySelector('.preloader-panel.top');
    const panelBot  = preloader.querySelector('.preloader-panel.bottom');

    let count = 0;
    const target = 100;
    const duration = 2200; // ms
    const start = performance.now();

    function updateCounter(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out curve
      const eased = 1 - Math.pow(1 - progress, 3);
      count = Math.floor(eased * target);
      counter.textContent = count;
      bar.style.width = eased * 100 + '%';

      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      } else {
        counter.textContent = 100;
        bar.style.width = '100%';
        // Reveal animation
        setTimeout(() => {
          gsap.to([panelTop, panelBot], {
            scaleY: 0,
            duration: 1,
            ease: 'power4.inOut',
            stagger: 0.08,
            onComplete: () => {
              preloader.style.display = 'none';
              document.body.classList.remove('loading');
              resolve();
            }
          });
        }, 200);
      }
    }
    requestAnimationFrame(updateCounter);
  });
}

/* ──────────────────────────────────────────────────────────────────
   6. SMOOTH SCROLL (Lenis)
   ─────────────────────────────────────────────────────────────── */
function initLenis() {
  if (typeof Lenis === 'undefined') return null;
  const lenis = new Lenis({ lerp: 0.08, smoothWheel: true });
  function raf(time) { lenis.raf(time); requestAnimationFrame(raf); }
  requestAnimationFrame(raf);
  // sync with ScrollTrigger
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => { lenis.raf(time * 1000); });
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

/* ──────────────────────────────────────────────────────────────────
   7. NAVIGATION
   ─────────────────────────────────────────────────────────────── */
function initNav() {
  const nav       = document.getElementById('nav');
  const hamburger = document.getElementById('hamburger');
  const mobileMenu= document.getElementById('mobile-menu');
  const mobileLinks = document.querySelectorAll('.mobile-link');

  // scroll class
  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 24);
  }, { passive: true });

  // hamburger
  if (hamburger && mobileMenu) {
    hamburger.addEventListener('click', () => {
      const open = hamburger.classList.toggle('open');
      hamburger.setAttribute('aria-expanded', open);
      mobileMenu.classList.toggle('open', open);
      mobileMenu.setAttribute('aria-hidden', !open);
    });

    mobileLinks.forEach(link => {
      link.addEventListener('click', () => {
        hamburger.classList.remove('open');
        hamburger.setAttribute('aria-expanded', false);
        mobileMenu.classList.remove('open');
        mobileMenu.setAttribute('aria-hidden', true);
      });
    });
  }

  // Smooth anchor clicks
  document.querySelectorAll('[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const id = anchor.getAttribute('href');
      const target = document.querySelector(id);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
}

/* ──────────────────────────────────────────────────────────────────
   8. HERO ANIMATIONS (GSAP)
   ─────────────────────────────────────────────────────────────── */
function initHeroAnimations() {
  const tl = gsap.timeline({ delay: 0.3 });

  // Hero tag
  tl.from('.hero-tag', { y: 30, opacity: 0, duration: 0.8, ease: 'power3.out' });

  // Title lines — character split
  const titleLines = document.querySelectorAll('.h1-line');
  titleLines.forEach((line, i) => {
    const text = line.querySelector('em, span');
    if (!text) return;
    const chars = text.textContent.split('');
    text.innerHTML = chars.map(c => c === ' '
      ? ' '
      : `<span class="char" style="display:inline-block;overflow:hidden"><span style="display:inline-block">${c}</span></span>`
    ).join('');

    const inner = text.querySelectorAll('.char > span');
    tl.from(inner, {
      y: '110%',
      duration: 0.9,
      ease: 'power4.out',
      stagger: 0.025,
    }, i === 0 ? '-=0.5' : '-=0.7');
  });

  tl.from('.hero-sub',     { y: 30, opacity: 0, duration: 0.8, ease: 'power3.out' }, '-=0.5');
  tl.from('.hero-actions', { y: 30, opacity: 0, duration: 0.8, ease: 'power3.out' }, '-=0.6');
  tl.from('.hero-meta',    { y: 20, opacity: 0, duration: 0.8, ease: 'power3.out' }, '-=0.6');
  tl.from('.scroll-indicator', { opacity: 0, duration: 0.8 }, '-=0.4');
}

/* ──────────────────────────────────────────────────────────────────
   9. SCROLL ANIMATIONS (ScrollTrigger)
   ─────────────────────────────────────────────────────────────── */
function initScrollAnimations() {
  gsap.registerPlugin(ScrollTrigger);

  // ── Section headers
  gsap.utils.toArray('.section-header').forEach(el => {
    gsap.from(el.children, {
      scrollTrigger: { trigger: el, start: 'top 85%' },
      y: 30, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out'
    });
  });

  // ── About section
  gsap.from('.about-visual', {
    scrollTrigger: { trigger: '.about-visual', start: 'top 80%' },
    x: -60, opacity: 0, duration: 1, ease: 'power3.out'
  });

  gsap.from('.about-title', {
    scrollTrigger: { trigger: '.about-title', start: 'top 85%' },
    y: 50, opacity: 0, duration: 1, ease: 'power3.out'
  });

  gsap.utils.toArray('.about-body').forEach((el, i) => {
    gsap.from(el, {
      scrollTrigger: { trigger: el, start: 'top 88%' },
      y: 40, opacity: 0, duration: 0.9, delay: i * 0.1, ease: 'power3.out'
    });
  });

  gsap.from('.about-tags .tag', {
    scrollTrigger: { trigger: '.about-tags', start: 'top 88%' },
    y: 20, opacity: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out'
  });

  gsap.from('.about-cta', {
    scrollTrigger: { trigger: '.about-cta', start: 'top 90%' },
    y: 20, opacity: 0, duration: 0.7, ease: 'power3.out'
  });

  // ── Projects intro
  gsap.from('.projects-title', {
    scrollTrigger: { trigger: '.projects-intro', start: 'top 80%' },
    y: 40, opacity: 0, duration: 1, ease: 'power3.out'
  });

  // ── Project items stagger
  gsap.utils.toArray('.project-item').forEach((item, i) => {
    gsap.from(item, {
      scrollTrigger: { trigger: item, start: 'top 88%' },
      y: 40, opacity: 0, duration: 0.8, delay: i * 0.05, ease: 'power3.out'
    });
  });

  // ── Skill cards
  gsap.utils.toArray('.skill-card').forEach((card, i) => {
    gsap.from(card, {
      scrollTrigger: { trigger: '.skills-grid', start: 'top 85%' },
      y: 50, opacity: 0, duration: 0.9, delay: i * 0.1, ease: 'power3.out'
    });
  });

  // ── Service items
  gsap.utils.toArray('.service-item').forEach((item, i) => {
    gsap.from(item, {
      scrollTrigger: { trigger: '.services-grid', start: 'top 85%' },
      y: 50, opacity: 0, duration: 0.9, delay: i * 0.1, ease: 'power3.out'
    });
  });

  // ── Contact big email — letter by letter
  gsap.from('.contact-pre', {
    scrollTrigger: { trigger: '.contact-big-text', start: 'top 80%' },
    y: 20, opacity: 0, duration: 0.7, ease: 'power3.out'
  });

  gsap.from('.big-email', {
    scrollTrigger: { trigger: '.contact-big-text', start: 'top 80%' },
    y: 80, opacity: 0, duration: 1.2, delay: 0.15, ease: 'power4.out'
  });

  gsap.from('.contact-arrow', {
    scrollTrigger: { trigger: '.contact-big-text', start: 'top 80%' },
    scale: 0, opacity: 0, duration: 0.7, delay: 0.4, ease: 'back.out(2)'
  });

  gsap.from('.social-link', {
    scrollTrigger: { trigger: '.contact-bottom', start: 'top 85%' },
    y: 20, opacity: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out'
  });

  // ── Horizontal parallax on about image
  gsap.to('.about-img-wrap', {
    scrollTrigger: {
      trigger: '.section-about',
      start: 'top bottom',
      end: 'bottom top',
      scrub: 1,
    },
    y: -40,
  });

  // ── Projects list accent color on hover (JS-driven since CSS var needed)
  document.querySelectorAll('.project-item').forEach(item => {
    const color = item.getAttribute('data-color');
    item.addEventListener('mouseenter', () => {
      item.style.setProperty('--accent', color);
    });
  });
}

/* ──────────────────────────────────────────────────────────────────
   10. LIVE TIME
   ─────────────────────────────────────────────────────────────── */
function initLiveTime() {
  const el = document.getElementById('live-time');
  if (!el) return;
  function update() {
    const now = new Date();
    const h = now.getHours().toString().padStart(2, '0');
    const m = now.getMinutes().toString().padStart(2, '0');
    const s = now.getSeconds().toString().padStart(2, '0');
    el.textContent = `${h}:${m}:${s}`;
  }
  update();
  setInterval(update, 1000);
}

/* ──────────────────────────────────────────────────────────────────
   11. MAGNETIC BUTTON EFFECT
   ─────────────────────────────────────────────────────────────── */
function initMagnetic() {
  const magnets = document.querySelectorAll('.btn-primary, .nav-cta, .proj-link');
  magnets.forEach(el => {
    el.addEventListener('mousemove', (e) => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top  + rect.height / 2;
      const dx = (e.clientX - cx) * 0.28;
      const dy = (e.clientY - cy) * 0.28;
      gsap.to(el, { x: dx, y: dy, duration: 0.4, ease: 'power3.out' });
    });
    el.addEventListener('mouseleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1.2, 0.5)' });
    });
  });
}

/* ──────────────────────────────────────────────────────────────────
   12. PARALLAX MOUSE TILT — About image
   ─────────────────────────────────────────────────────────────── */
function initTilt() {
  const wrap = document.getElementById('about-img-wrap');
  if (!wrap) return;
  wrap.addEventListener('mousemove', (e) => {
    const rect = wrap.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width  - 0.5;
    const y = (e.clientY - rect.top)  / rect.height - 0.5;
    gsap.to(wrap, {
      rotateY: x * 12,
      rotateX: -y * 12,
      duration: 0.6,
      ease: 'power2.out',
      transformPerspective: 800,
    });
  });
  wrap.addEventListener('mouseleave', () => {
    gsap.to(wrap, { rotateY: 0, rotateX: 0, duration: 0.8, ease: 'power3.out' });
  });
}

/* ──────────────────────────────────────────────────────────────────
   13. MARQUEE SPEED ON HOVER
   ─────────────────────────────────────────────────────────────── */
function initMarqueeHover() {
  document.querySelectorAll('.skills-track').forEach(track => {
    const inner = track.querySelector('.skills-track-inner');
    track.addEventListener('mouseenter', () => {
      gsap.to(inner, { animationPlayState: 'paused', duration: 0 });
      inner.style.animationPlayState = 'paused';
    });
    track.addEventListener('mouseleave', () => {
      inner.style.animationPlayState = 'running';
    });
  });
}

/* ──────────────────────────────────────────────────────────────────
   14. INTERSECTION OBSERVER — fallback reveal
   ─────────────────────────────────────────────────────────────── */
function initReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });

  document.querySelectorAll('.reveal-up').forEach(el => observer.observe(el));
}

/* ──────────────────────────────────────────────────────────────────
   BOOT — Run everything after preloader
   ─────────────────────────────────────────────────────────────── */
async function boot() {
  // Init grain immediately (visible during preloader)
  initGrain();

  // Run preloader
  await initPreloader();

  // Init everything after preloader
  gsap.registerPlugin(ScrollTrigger);

  const lenis = initLenis();

  initCursor();
  initNav();
  initLiveTime();

  // WebGL shaders
  const heroGL = new WebGLBackground('webgl-canvas');
  const contactGL = new ContactWebGL('contact-webgl');

  // GSAP animations
  initHeroAnimations();
  initScrollAnimations();
  initMagnetic();
  initTilt();
  initMarqueeHover();
  initReveal();

  // Cleanup on SPA navigation if needed
  window.addEventListener('beforeunload', () => heroGL.destroy());
}

// Wait for DOM
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
