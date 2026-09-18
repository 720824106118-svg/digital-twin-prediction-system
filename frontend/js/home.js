/* ============================================================
   TwinSight — home.js
   Particle system, hero animations, feature card tilt
   ============================================================ */

'use strict';

/* ============================================================
   1. Particle System
   ============================================================ */
class ParticleSystem {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
    this.mouse = { x: -1000, y: -1000 };
    this.animFrame = null;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  init() {
    if (this.reducedMotion) return;

    this.canvas = document.getElementById('particle-canvas');
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this.resize();
    this.createParticles();
    this.bindEvents();
    this.animate();
  }

  resize() {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  createParticles() {
    this.particles = [];
    const count = Math.min(80, Math.floor((window.innerWidth * window.innerHeight) / 12000));

    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        radius: Math.random() * 2 + 0.5,
        opacity: Math.random() * 0.5 + 0.15,
        color: Math.random() > 0.55 ? '#00c8f0' : '#8b5cf6',
        pulse: Math.random() * Math.PI * 2,
        pulseSpeed: 0.02 + Math.random() * 0.02,
      });
    }
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.resize();
      this.createParticles();
    });

    document.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });

    document.addEventListener('mouseleave', () => {
      this.mouse.x = -1000;
      this.mouse.y = -1000;
    });
  }

  drawConnections(p1, i) {
    const connectionRadius = 120;
    for (let j = i + 1; j < this.particles.length; j++) {
      const p2 = this.particles[j];
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < connectionRadius) {
        const alpha = (1 - dist / connectionRadius) * 0.12;
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x, p1.y);
        this.ctx.lineTo(p2.x, p2.y);
        this.ctx.strokeStyle = `rgba(0, 200, 240, ${alpha})`;
        this.ctx.lineWidth = 0.5;
        this.ctx.stroke();
      }
    }
  }

  animate() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.particles.forEach((p, i) => {
      // Mouse influence
      const mdx = this.mouse.x - p.x;
      const mdy = this.mouse.y - p.y;
      const mdist = Math.sqrt(mdx * mdx + mdy * mdy);
      if (mdist < 150) {
        const force = (150 - mdist) / 150;
        p.vx += mdx / mdist * force * 0.015;
        p.vy += mdy / mdist * force * 0.015;
      }

      // Speed cap
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (speed > 1.2) {
        p.vx = (p.vx / speed) * 1.2;
        p.vy = (p.vy / speed) * 1.2;
      }

      // Friction
      p.vx *= 0.995;
      p.vy *= 0.995;

      // Natural drift
      p.vx += (Math.random() - 0.5) * 0.02;
      p.vy += (Math.random() - 0.5) * 0.02;

      // Update position
      p.x += p.vx;
      p.y += p.vy;

      // Wrap edges
      if (p.x < 0) p.x = this.canvas.width;
      if (p.x > this.canvas.width) p.x = 0;
      if (p.y < 0) p.y = this.canvas.height;
      if (p.y > this.canvas.height) p.y = 0;

      // Pulse opacity
      p.pulse += p.pulseSpeed;
      const currentOpacity = p.opacity * (0.7 + 0.3 * Math.sin(p.pulse));

      // Draw particle
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = p.color.replace(')', `, ${currentOpacity})`).replace('rgb', 'rgba').replace('#00c8f0', `rgba(0,200,240,${currentOpacity})`).replace('#8b5cf6', `rgba(139,92,246,${currentOpacity})`);

      // Simpler fill
      const hex = p.color;
      let r = 0, g = 200, b = 240;
      if (hex === '#8b5cf6') { r = 139; g = 92; b = 246; }
      this.ctx.fillStyle = `rgba(${r},${g},${b},${currentOpacity})`;
      this.ctx.fill();

      // Draw connections
      this.drawConnections(p, i);
    });

    this.animFrame = requestAnimationFrame(() => this.animate());
  }

  destroy() {
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
  }
}

/* ============================================================
   2. Hero Subtitle Cycler
   ============================================================ */
class SubtitleCycler {
  constructor(elementId, subtitles, interval = 4000) {
    this.el = document.getElementById(elementId);
    this.subtitles = subtitles;
    this.interval = interval;
    this.current = 0;
    this.timer = null;
  }

  init() {
    if (!this.el || this.subtitles.length < 2) return;
    this.timer = setInterval(() => this.cycle(), this.interval);
  }

  cycle() {
    this.el.style.opacity = '0';
    this.el.style.transform = 'translateY(8px)';

    setTimeout(() => {
      this.current = (this.current + 1) % this.subtitles.length;
      this.el.textContent = this.subtitles[this.current];
      this.el.style.opacity = '1';
      this.el.style.transform = 'translateY(0)';
    }, 350);
  }

  destroy() {
    if (this.timer) clearInterval(this.timer);
  }
}

/* ============================================================
   3. Feature Card Tilt Effect
   ============================================================ */
class CardTilt {
  constructor(selector) {
    this.cards = document.querySelectorAll(selector);
  }

  init() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.innerWidth < 1024) return; // Skip on mobile/tablet

    this.cards.forEach(card => {
      card.addEventListener('mousemove', (e) => this.onMouseMove(e, card));
      card.addEventListener('mouseleave', (e) => this.onMouseLeave(card));
    });
  }

  onMouseMove(e, card) {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const rotateX = ((y - cy) / cy) * -6;
    const rotateY = ((x - cx) / cx) * 6;

    card.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-6px)`;
    card.style.transition = 'transform 0.1s ease';

    // Update mouse position CSS vars for inner glow
    card.style.setProperty('--mouse-x', `${(x / rect.width) * 100}%`);
    card.style.setProperty('--mouse-y', `${(y / rect.height) * 100}%`);
  }

  onMouseLeave(card) {
    card.style.transform = '';
    card.style.transition = 'transform 0.4s ease, box-shadow 0.3s ease, border-color 0.3s ease';
  }
}

/* ============================================================
   4. Hero Stats Counter
   ============================================================ */
function initHeroStats() {
  const stats = document.querySelectorAll('[data-hero-stat]');
  if (!stats.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseFloat(el.dataset.heroStat);
        const suffix = el.dataset.suffix || '';
        const decimals = el.dataset.decimals ? parseInt(el.dataset.decimals) : 0;
        animateCounter(el, 0, target, 1200, suffix, decimals);
        observer.unobserve(el);
      }
    });
  }, { threshold: 0.5 });

  stats.forEach(s => observer.observe(s));
}

function animateCounter(el, from, to, duration, suffix = '', decimals = 0) {
  if (!el) return;
  const start = performance.now();
  const range = to - from;

  function step(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // cubic ease-out
    const value = from + range * eased;
    el.textContent = value.toFixed(decimals) + suffix;
    if (progress < 1) requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
}

/* ============================================================
   5. How It Works Step Animation
   ============================================================ */
function initStepAnimations() {
  const steps = document.querySelectorAll('.step-item');
  if (!steps.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        steps.forEach((step, i) => {
          step.style.transitionDelay = `${i * 0.1}s`;
          step.classList.add('revealed');
        });
        observer.disconnect();
      }
    });
  }, { threshold: 0.2 });

  const container = document.querySelector('.steps-container');
  if (container) observer.observe(container);
}

/* ============================================================
   6. Dashboard Preview Animation (chart bars)
   ============================================================ */
function animateDashboardBars() {
  const heights = [35, 60, 45, 80, 55, 70, 42, 90, 65, 75];
  const bars = document.querySelectorAll('.chart-bar-preview');

  bars.forEach((bar, i) => {
    const h = heights[i % heights.length];
    setTimeout(() => {
      bar.style.height = `${h}%`;
    }, i * 80);
  });
}

/* ============================================================
   7. Button Ripple Effect
   ============================================================ */
function initRippleEffect() {
  document.querySelectorAll('.btn').forEach(btn => {
    btn.addEventListener('click', function(e) {
      const rect = this.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const ripple = document.createElement('span');
      ripple.className = 'ripple-circle';
      ripple.style.left = `${x - 5}px`;
      ripple.style.top  = `${y - 5}px`;
      this.appendChild(ripple);

      setTimeout(() => ripple.remove(), 600);
    });
  });
}

/* ============================================================
   8. Init
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  // Particles
  const particles = new ParticleSystem();
  particles.init();

  // Subtitle cycler
  const cycler = new SubtitleCycler('hero-subtitle-cycle', [
    'Predict Equipment Failures Before They Happen',
    'Real-Time Industrial Monitoring Intelligence',
    'Turn Sensor Data into Actionable Insights',
  ]);
  // Only init if element exists (optional feature)
  // cycler.init();

  // Card tilt
  const tilt = new CardTilt('.feature-card');
  tilt.init();

  // Hero stats
  initHeroStats();

  // Step animations
  initStepAnimations();

  // Dashboard bars
  animateDashboardBars();

  // Ripple
  initRippleEffect();
});
