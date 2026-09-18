/**
 * main.js — Shared JS for Digital Twin Prediction System
 * Runs on every page.
 * Version: 1.0.0
 */

'use strict';

/* =========================================================
   CONSTANTS & CONFIG
   ========================================================= */
const APP_VERSION = '1.0.0';
const API_BASE_URL = 'http://localhost:5000';

/* =========================================================
   1. THEME MANAGER
   ========================================================= */
class ThemeManager {
  static STORAGE_KEY = 'dt-theme';
  static DEFAULT_THEME = 'dark';
  static TRANSITION_CLASS = 'theme-transitioning';
  static TRANSITION_DURATION = 400;

  static getTheme() {
    return localStorage.getItem(ThemeManager.STORAGE_KEY) || ThemeManager.DEFAULT_THEME;
  }

  static setTheme(theme) {
    localStorage.setItem(ThemeManager.STORAGE_KEY, theme);
    document.documentElement.setAttribute('data-theme', theme);
    ThemeManager._updateToggleIcon(theme);
  }

  static toggle() {
    const current = ThemeManager.getTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    document.body.classList.add(ThemeManager.TRANSITION_CLASS);
    ThemeManager.setTheme(next);
    setTimeout(() => {
      document.body.classList.remove(ThemeManager.TRANSITION_CLASS);
    }, ThemeManager.TRANSITION_DURATION);
  }

  static _updateToggleIcon(theme) {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    const sunSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
    const moonSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
    btn.innerHTML = theme === 'dark' ? sunSVG : moonSVG;
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }

  static init() {
    const theme = ThemeManager.getTheme();
    document.documentElement.setAttribute('data-theme', theme);
    ThemeManager._updateToggleIcon(theme);
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.addEventListener('click', () => ThemeManager.toggle());
  }
}

/* =========================================================
   2. NAVIGATION MANAGER
   ========================================================= */
class NavManager {
  static SCROLL_THRESHOLD = 20;
  static _mobileOpen = false;
  static _focusTrapHandler = null;

  static init() {
    NavManager._bindScrollBehavior();
    NavManager._bindHamburger();
    NavManager._bindMobileLinks();
    NavManager._highlightActiveLink();
  }

  static _bindScrollBehavior() {
    const navbar = document.querySelector('.navbar');
    if (!navbar) return;
    const handleScroll = throttle(() => {
      navbar.classList.toggle('scrolled', window.scrollY > NavManager.SCROLL_THRESHOLD);
    }, 50);
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
  }

  static _bindHamburger() {
    const hamburger = document.querySelector('.hamburger, #hamburger, .nav-hamburger, [data-hamburger]');
    if (!hamburger) return;
    hamburger.addEventListener('click', () => NavManager._toggleMobileNav());
  }

  static _bindMobileLinks() {
    // Support both .mobile-menu (HTML used) and .nav-mobile-panel
    const panel = document.querySelector('.mobile-menu, .nav-mobile-panel');
    if (!panel) return;
    panel.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => NavManager._closeMobileNav());
    });
  }

  static _toggleMobileNav() {
    NavManager._mobileOpen ? NavManager._closeMobileNav() : NavManager._openMobileNav();
  }

  static _openMobileNav() {
    // Support both .mobile-menu (HTML) and .nav-mobile-panel
    const panel = document.querySelector('.mobile-menu, .nav-mobile-panel');
    const hamburger = document.querySelector('.hamburger, #hamburger, .nav-hamburger, [data-hamburger]');
    if (panel) { panel.classList.add('open'); panel.setAttribute('aria-hidden', 'false'); }
    if (hamburger) { hamburger.classList.add('active'); hamburger.setAttribute('aria-expanded', 'true'); }
    document.body.style.overflow = 'hidden';
    NavManager._mobileOpen = true;
  }

  static _closeMobileNav() {
    const panel = document.querySelector('.mobile-menu, .nav-mobile-panel');
    const hamburger = document.querySelector('.hamburger, #hamburger, .nav-hamburger, [data-hamburger]');
    if (panel) { panel.classList.remove('open'); panel.setAttribute('aria-hidden', 'true'); }
    if (hamburger) { hamburger.classList.remove('active'); hamburger.setAttribute('aria-expanded', 'false'); }
    document.body.style.overflow = '';
    NavManager._mobileOpen = false;
  }

  static _highlightActiveLink() {
    const path = window.location.pathname;
    document.querySelectorAll('.nav-link, .nav-mobile-panel a').forEach(link => {
      try {
        const linkPath = new URL(link.href, window.location.origin).pathname;
        if (linkPath === path || (path === '/' && linkPath.includes('index'))) {
          link.classList.add('active');
          link.setAttribute('aria-current', 'page');
        }
      } catch (_) {}
    });
  }

  static _trapFocus(panel) {
    if (!panel) return;
    const focusable = panel.querySelectorAll('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    NavManager._focusTrapHandler = (e) => {
      if (e.key !== 'Tab') return;
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    panel.addEventListener('keydown', NavManager._focusTrapHandler);
    first.focus();
  }

  static _releaseFocusTrap(panel) {
    if (panel && NavManager._focusTrapHandler) {
      panel.removeEventListener('keydown', NavManager._focusTrapHandler);
      NavManager._focusTrapHandler = null;
    }
  }
}

/* =========================================================
   3. TOAST NOTIFICATIONS
   ========================================================= */
class Toast {
  static CONTAINER_ID = 'toast-container';
  static DEFAULT_DURATION = 4000;

  static _getContainer() {
    let container = document.getElementById(Toast.CONTAINER_ID);
    if (!container) {
      container = document.createElement('div');
      container.id = Toast.CONTAINER_ID;
      container.setAttribute('role', 'region');
      container.setAttribute('aria-live', 'polite');
      container.setAttribute('aria-label', 'Notifications');
      document.body.appendChild(container);
    }
    return container;
  }

  static show(message, type = 'info', duration = Toast.DEFAULT_DURATION) {
    const container = Toast._getContainer();
    const icons = {
      success: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
      error:   `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
      warning: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
      info:    `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    };
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `
      <div class="toast__icon">${icons[type] || icons.info}</div>
      <div class="toast__message">${message}</div>
      <button class="toast__close" aria-label="Dismiss notification">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <div class="toast__progress"><div class="toast__progress-bar" style="animation-duration:${duration}ms"></div></div>`;
    container.appendChild(toast);
    requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('toast--visible')));
    toast.querySelector('.toast__close').addEventListener('click', () => Toast._dismiss(toast));
    toast._timerId = setTimeout(() => Toast._dismiss(toast), duration);
    return toast;
  }

  static _dismiss(toast) {
    if (toast._timerId) clearTimeout(toast._timerId);
    toast.classList.remove('toast--visible');
    toast.classList.add('toast--hiding');
    setTimeout(() => toast.remove(), 350);
  }

  static success(msg, duration) { return Toast.show(msg, 'success', duration); }
  static error(msg, duration)   { return Toast.show(msg, 'error', duration); }
  static info(msg, duration)    { return Toast.show(msg, 'info', duration); }
  static warning(msg, duration) { return Toast.show(msg, 'warning', duration); }
}

/* =========================================================
   4. SCROLL-TO-TOP
   ========================================================= */
class ScrollTopManager {
  static SHOW_THRESHOLD = 300;

  static init() {
    const btn = document.getElementById('scroll-top') || document.querySelector('.scroll-top');
    if (!btn) return;
    const handleScroll = throttle(() => {
      btn.classList.toggle('visible', window.scrollY > ScrollTopManager.SHOW_THRESHOLD);
    }, 100);
    window.addEventListener('scroll', handleScroll, { passive: true });
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    handleScroll();
  }
}

/* =========================================================
   5. SCROLL REVEAL
   ========================================================= */
class RevealManager {
  static _observer = null;

  static init() {
    if (!('IntersectionObserver' in window)) {
      document.querySelectorAll('.reveal').forEach(el => el.classList.add('revealed'));
      return;
    }
    RevealManager._observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          const delay = el.dataset.delay ? parseInt(el.dataset.delay, 10) : 0;
          setTimeout(() => el.classList.add('revealed'), delay);
          RevealManager._observer.unobserve(el);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    document.querySelectorAll('.reveal').forEach(el => RevealManager._observer.observe(el));
  }

  static observe(el) {
    if (RevealManager._observer) RevealManager._observer.observe(el);
    else el.classList.add('revealed');
  }
}

/* =========================================================
   6. API CLIENT
   ========================================================= */
class ApiClient {
  static baseURL = API_BASE_URL;
  static _activeRequests = 0;

  static _onLoadingChange(isLoading) {
    const loader = document.getElementById('global-loader');
    if (loader) loader.style.display = isLoading ? 'block' : 'none';
  }

  static _startRequest() {
    ApiClient._activeRequests++;
    if (ApiClient._activeRequests === 1) ApiClient._onLoadingChange(true);
  }

  static _endRequest() {
    ApiClient._activeRequests = Math.max(0, ApiClient._activeRequests - 1);
    if (ApiClient._activeRequests === 0) ApiClient._onLoadingChange(false);
  }

  static async post(endpoint, data = {}) {
    ApiClient._startRequest();
    try {
      const response = await fetch(`${ApiClient.baseURL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || json.message || `HTTP ${response.status}`);
      return json;
    } catch (err) {
      if (err.name === 'TypeError') throw new Error('Unable to reach server. Please check your connection.');
      throw err;
    } finally {
      ApiClient._endRequest();
    }
  }

  static async get(endpoint) {
    ApiClient._startRequest();
    try {
      const response = await fetch(`${ApiClient.baseURL}${endpoint}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || json.message || `HTTP ${response.status}`);
      return json;
    } catch (err) {
      if (err.name === 'TypeError') throw new Error('Unable to reach server. Please check your connection.');
      throw err;
    } finally {
      ApiClient._endRequest();
    }
  }
}

/* =========================================================
   7. UTILITY FUNCTIONS
   ========================================================= */
function formatNumber(n, decimals = 0) {
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatPercent(n) {
  return `${Number(n).toFixed(2)}%`;
}

function clamp(val, min, max) {
  return Math.min(Math.max(val, min), max);
}

function debounce(fn, delay = 300) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

function throttle(fn, delay = 100) {
  let lastCall = 0;
  return function (...args) {
    const now = Date.now();
    if (now - lastCall >= delay) {
      lastCall = now;
      return fn.apply(this, args);
    }
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function animateCounter(element, from, to, duration = 1200, suffix = '', decimals = 0) {
  if (!element) return;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) {
    element.textContent = formatNumber(to, decimals) + suffix;
    return;
  }
  const startTime = performance.now();
  const range = to - from;
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function step(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = clamp(elapsed / duration, 0, 1);
    const current = from + range * easeOutCubic(progress);
    element.textContent = formatNumber(current, decimals) + suffix;
    if (progress < 1) requestAnimationFrame(step);
    else element.textContent = formatNumber(to, decimals) + suffix;
  }
  requestAnimationFrame(step);
}

/* =========================================================
   8. PAGE TRANSITION
   ========================================================= */
function initPageTransition() {
  document.body.classList.add('page-enter');
  requestAnimationFrame(() => {
    setTimeout(() => {
      document.body.classList.remove('page-enter');
      document.body.classList.add('page-entered');
    }, 50);
  });
}

/* =========================================================
   9. KEYBOARD SHORTCUTS
   ========================================================= */
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) ||
      document.activeElement?.isContentEditable;

    if (e.key === '/' && !isTyping) {
      e.preventDefault();
      const firstInput = document.querySelector('input:not([type="hidden"]):not([disabled])');
      if (firstInput) firstInput.focus();
    }

    if (e.key === 't' && !isTyping && !e.ctrlKey && !e.metaKey) {
      ThemeManager.toggle();
    }

    if (e.key === 'Escape') {
      if (NavManager._mobileOpen) NavManager._closeMobileNav();
      document.querySelectorAll('.modal.open, .modal[aria-hidden="false"]').forEach(modal => {
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');
      });
      document.querySelectorAll('.dropdown.open').forEach(dd => dd.classList.remove('open'));
    }
  });
}

/* =========================================================
   10. INIT
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
  initPageTransition();
  ThemeManager.init();
  NavManager.init();
  ScrollTopManager.init();
  RevealManager.init();
  initKeyboardShortcuts();

  console.log(
    `%c⚡ Digital Twin Prediction System %cv${APP_VERSION}`,
    'color:#06b6d4;font-weight:bold;font-size:14px;background:#0f172a;padding:4px 8px;border-radius:4px 0 0 4px;',
    'color:#a78bfa;font-size:14px;background:#1e1b4b;padding:4px 8px;border-radius:0 4px 4px 0;'
  );
});

/* =========================================================
   GLOBAL EXPORTS
   ========================================================= */
window.DT = window.DT || {};
Object.assign(window.DT, {
  ThemeManager, NavManager, Toast, RevealManager, ApiClient,
  formatNumber, formatPercent, clamp, debounce, throttle, sleep, animateCounter, APP_VERSION,
});
