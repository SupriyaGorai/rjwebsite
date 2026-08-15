// ============================================================
// RANJIT ELECTRONICS - Admin Logic (shared across all pages)
// Reads admin settings from localStorage and applies them
// on every page load. No password required.
// ============================================================

(function () {
  'use strict';

  // ---- Read settings ----
  const settings = JSON.parse(
    localStorage.getItem('re_admin_settings') ||
    '{"siteDisabled":false,"buyingDisabled":false}'
  );

  // ---- Apply site-disabled overlay (index.html only) ----
  const overlay = document.getElementById('site-disabled-overlay');
  if (overlay) {
    overlay.style.display = settings.siteDisabled ? 'flex' : 'none';
  }

  // ---- Apply buying-disabled banner (index + cart pages) ----
  const banner = document.getElementById('buying-disabled-banner');
  if (banner) {
    banner.style.display = settings.buyingDisabled ? 'block' : 'none';
  }

  // ---- Apply Google rating overrides (index.html only) ----
  const gRating = JSON.parse(
    localStorage.getItem('re_google_rating') ||
    '{"rating":4.5,"count":128}'
  );

  const gScoreEl = document.getElementById('g-score');
  const gCountEl = document.getElementById('g-count');
  const gStarsEl = document.getElementById('g-stars');

  if (gScoreEl) gScoreEl.textContent = gRating.rating;
  if (gCountEl) gCountEl.textContent = gRating.count + ' reviews';
  if (gStarsEl) {
    const r = parseFloat(gRating.rating);
    const full = Math.floor(r);
    const half = r % 1 >= 0.5;
    let stars = '★'.repeat(full);
    if (half) stars += '½';
    stars += '☆'.repeat(Math.max(0, 5 - full - (half ? 1 : 0)));
    gStarsEl.textContent = stars;
  }

  // ---- Expose settings globally for other scripts ----
  window.adminSettings = settings;

})();