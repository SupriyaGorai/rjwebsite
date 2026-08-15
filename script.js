// ============================================================
// Ranjit Electronics — Main Script
// Dynamic product rendering, search, cart, modal, pagination
// ============================================================

(function () {
  'use strict';

  // ── Category icons & display names ──────────────────────────────────────
  const CAT_META = {
    'DIP, SOP, ZIP, 220F6':              { icon: '🔌', short: 'ICs & DIP' },
    'TO220, TO126':                       { icon: '⚡', short: 'MOSFETs TO220' },
    'TO92, TO18, D, D2, SOT23, SOT223':  { icon: '🔬', short: 'Small Transistors' },
    'TO247, TO264':                       { icon: '💪', short: 'Power MOSFETs' },
    'Diode, Rectifier':                   { icon: '➡️', short: 'Diodes' },
    'Remote':                             { icon: '📺', short: 'Remotes' },
    'Backlight':                          { icon: '🌟', short: 'Backlights' },
    'EHT':                                { icon: '🔆', short: 'EHT Transformers' },
    'Led Lights':                         { icon: '💡', short: 'LED Lights' },
    'DIY Project':                        { icon: '🛠️', short: 'DIY Projects' },
    'Audio':                              { icon: '🔊', short: 'Audio' },
    'Sensors Transducers':                { icon: '📡', short: 'Sensors' },
    'CRT Base':                           { icon: '📻', short: 'CRT Base' },
    'Deflection Yoke Coil':               { icon: '🌀', short: 'Yoke Coils' },
    'Polarizer':                          { icon: '🔭', short: 'Polarizers' },
    'T03':                                { icon: '🔩', short: 'T03 Transistors' },
    'Atomberg BLDC Fan':                  { icon: '🌀', short: 'BLDC Fans' },
    'General':                            { icon: '📦', short: 'General' },
  };

  function getCatIcon(cat) { return (CAT_META[cat] || {}).icon || '📦'; }
  function getCatShort(cat) { return (CAT_META[cat] || {}).short || cat; }

  // ── State ────────────────────────────────────────────────────────────────
  const state = {
    allProducts: [],
    filtered: [],
    activeCategory: 'All',
    searchQuery: '',
    sortBy: 'default',
    priceMin: 0,
    priceMax: Infinity,
    inStockOnly: false,
    hasImageOnly: false,
    currentPage: 1,
    perPage: 40,
    viewMode: 'grid',
    cart: [],
    cartOpen: false,
    modalProduct: null,
    modalQty: 1,
  };

  // ── Init ─────────────────────────────────────────────────────────────────
  function init() {
    // Load products
    if (typeof PRODUCTS !== 'undefined') {
      state.allProducts = PRODUCTS;
    } else {
      console.error('PRODUCTS not loaded');
      return;
    }

    // Load cart
    try { state.cart = JSON.parse(localStorage.getItem('re_cart') || '[]'); } catch (e) { state.cart = []; }

    // Apply admin settings
    applyAdminSettings();

    // Build UI
    buildCategoryGrid();
    buildFeaturedGrid();
    buildCategoryPills();
    renderProducts();
    updateCartUI();
    updateSyncBadge();
    updateStats();

    // Bind events
    bindSearch();
    bindSort();
    bindFilters();
    bindCart();
    bindModal();
    bindScrollTop();
    bindHeaderScroll();

    // Scroll top button
    const scrollBtn = document.createElement('button');
    scrollBtn.className = 'scroll-top';
    scrollBtn.innerHTML = '↑';
    scrollBtn.title = 'Back to top';
    scrollBtn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    document.body.appendChild(scrollBtn);
  }

  // ── Admin settings ───────────────────────────────────────────────────────
  function applyAdminSettings() {
    try {
      const s = JSON.parse(localStorage.getItem('re_admin_settings') || '{}');
      const overlay = document.getElementById('site-disabled-overlay');
      const banner = document.getElementById('buying-disabled-banner');
      const repairSection = document.getElementById('repair-section');
      const repairNavBtn = document.getElementById('repair-nav-btn');
      if (overlay) overlay.style.display = s.siteDisabled ? 'flex' : 'none';
      if (banner) banner.style.display = s.buyingDisabled ? 'flex' : 'none';
      // Repair section: hidden only when explicitly disabled
      const repairOff = s.repairDisabled === true;
      if (repairSection) repairSection.style.display = repairOff ? 'none' : '';
      if (repairNavBtn) repairNavBtn.style.display = repairOff ? 'none' : '';
    } catch (e) {}
  }

  // ── Sync badge ───────────────────────────────────────────────────────────
  function updateSyncBadge() {
    const el = document.getElementById('sync-text');
    const footer = document.getElementById('footer-sync-time');
    let label = 'Live data';
    if (typeof SYNC_META !== 'undefined' && SYNC_META.synced_at) {
      const d = new Date(SYNC_META.synced_at);
      const now = new Date();
      const diffH = Math.floor((now - d) / 3600000);
      if (diffH < 1) label = 'Synced just now';
      else if (diffH < 24) label = `Synced ${diffH}h ago`;
      else label = `Synced ${Math.floor(diffH/24)}d ago`;
      if (footer) footer.textContent = d.toLocaleString('en-IN');
    }
    if (el) el.textContent = label;
  }

  // ── Stats ────────────────────────────────────────────────────────────────
  function updateStats() {
    const el = document.getElementById('stat-products');
    if (el) el.textContent = state.allProducts.length.toLocaleString('en-IN');
  }

  // ── Category grid (homepage) ─────────────────────────────────────────────
  function buildCategoryGrid() {
    const grid = document.getElementById('categories-grid');
    if (!grid) return;

    // Count products per category
    const counts = {};
    state.allProducts.forEach(p => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });

    const cats = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    grid.innerHTML = '';

    cats.forEach((cat, i) => {
      const card = document.createElement('div');
      card.className = 'cat-card fade-up';
      card.style.animationDelay = `${i * 0.04}s`;
      card.innerHTML = `
        <span class="cat-icon">${getCatIcon(cat)}</span>
        <div class="cat-name">${getCatShort(cat)}</div>
        <div class="cat-count">${counts[cat]} items</div>
      `;
      card.addEventListener('click', () => {
        filterByCategory(cat);
        document.getElementById('products-section').scrollIntoView({ behavior: 'smooth' });
      });
      grid.appendChild(card);
    });
  }

  // ── Featured grid (homepage) ─────────────────────────────────────────────
  function buildFeaturedGrid() {
    const grid = document.getElementById('featured-grid');
    if (!grid) return;

    // Pick 2 products with images from each of the top 8 categories
    const counts = {};
    state.allProducts.forEach(p => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const topCats = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 8);

    const featured = [];
    topCats.forEach(cat => {
      const withImg = state.allProducts.filter(p => p.category === cat && p.image && p.price > 0);
      const noImg   = state.allProducts.filter(p => p.category === cat && !p.image && p.price > 0);
      const picks = withImg.slice(0, 2).concat(noImg.slice(0, 2 - Math.min(2, withImg.length)));
      featured.push(...picks.slice(0, 2));
    });

    grid.innerHTML = '';
    featured.slice(0, 16).forEach(p => {
      grid.appendChild(createProductCard(p));
    });
  }

  // ── Category pills (products section) ───────────────────────────────────
  function buildCategoryPills() {
    const nav = document.getElementById('cat-nav-inner');
    if (!nav) return;

    const counts = {};
    state.allProducts.forEach(p => { counts[p.category] = (counts[p.category] || 0) + 1; });

    nav.innerHTML = '';
    const allPill = makePill('All', state.allProducts.length, state.activeCategory === 'All');
    nav.appendChild(allPill);

    const cats = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    cats.forEach(cat => {
      nav.appendChild(makePill(cat, counts[cat], state.activeCategory === cat));
    });
  }

  function makePill(cat, count, active) {
    const btn = document.createElement('button');
    btn.className = 'cat-pill' + (active ? ' active' : '');
    btn.innerHTML = `${getCatIcon(cat)} ${getCatShort(cat)} <span class="cat-pill-count">(${count})</span>`;
    btn.addEventListener('click', () => {
      state.activeCategory = cat;
      state.currentPage = 1;
      document.querySelectorAll('.cat-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.cat-card').forEach(c => {
        c.classList.toggle('active', c.querySelector('.cat-name')?.textContent === getCatShort(cat));
      });
      applyFiltersAndRender();
    });
    return btn;
  }

  // ── Filter & render ──────────────────────────────────────────────────────
  function applyFiltersAndRender() {
    let list = state.allProducts;

    // Category
    if (state.activeCategory !== 'All') {
      list = list.filter(p => p.category === state.activeCategory);
    }

    // Search
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.code && p.code.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    }

    // Price
    if (state.priceMin > 0) list = list.filter(p => p.price >= state.priceMin);
    if (state.priceMax < Infinity) list = list.filter(p => p.price <= state.priceMax);

    // Stock
    if (state.inStockOnly) list = list.filter(p => p.in_stock || p.stock > 0);

    // Image
    if (state.hasImageOnly) list = list.filter(p => p.image);

    // Sort
    switch (state.sortBy) {
      case 'price-asc':  list = [...list].sort((a, b) => a.price - b.price); break;
      case 'price-desc': list = [...list].sort((a, b) => b.price - a.price); break;
      case 'name-asc':   list = [...list].sort((a, b) => a.name.localeCompare(b.name)); break;
      case 'stock':      list = [...list].sort((a, b) => (b.in_stock ? 1 : 0) - (a.in_stock ? 1 : 0)); break;
    }

    state.filtered = list;
    renderProducts();
  }

  function renderProducts() {
    const grid = document.getElementById('products-grid');
    const badge = document.getElementById('product-count-badge');
    const pager = document.getElementById('pagination');
    if (!grid) return;

    const list = state.filtered.length > 0 || hasActiveFilters() ? state.filtered : state.allProducts;
    const total = list.length;
    const pages = Math.ceil(total / state.perPage);
    if (state.currentPage > pages) state.currentPage = 1;

    const start = (state.currentPage - 1) * state.perPage;
    const page = list.slice(start, start + state.perPage);

    if (badge) badge.textContent = `${total.toLocaleString('en-IN')} products`;

    grid.className = 'products-grid' + (state.viewMode === 'list' ? ' list-view' : '');
    grid.innerHTML = '';

    if (page.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🔍</div>
          <h3>No products found</h3>
          <p>Try adjusting your search or filters</p>
        </div>`;
    } else {
      page.forEach(p => grid.appendChild(createProductCard(p)));
    }

    renderPagination(pages);
  }

  function hasActiveFilters() {
    return state.activeCategory !== 'All' || state.searchQuery ||
           state.priceMin > 0 || state.priceMax < Infinity ||
           state.inStockOnly || state.hasImageOnly;
  }

  // ── Product card ─────────────────────────────────────────────────────────
  function createProductCard(p) {
    const inStock = p.in_stock !== undefined ? p.in_stock : p.stock > 0;
    const discount = p.mrp > p.price && p.price > 0 ? Math.round((1 - p.price / p.mrp) * 100) : 0;

    const card = document.createElement('div');
    card.className = 'product-card';
    card.dataset.id = p.id;

    const imgHtml = p.image
      ? `<img class="card-img" src="${p.image}" alt="${escHtml(p.name)}" loading="lazy" onerror="this.parentNode.innerHTML='<div class=\\'card-img-placeholder\\'>${getCatIcon(p.category)}</div>'">`
      : `<div class="card-img-placeholder">${getCatIcon(p.category)}</div>`;

    const priceHtml = p.price > 0
      ? `<span class="card-price">₹${fmt(p.price)}</span>${discount > 0 ? `<span class="card-mrp">₹${fmt(p.mrp)}</span><span class="card-discount">-${discount}%</span>` : ''}`
      : `<span class="card-price" style="color:var(--gray-500)">Price on request</span>`;

    card.innerHTML = `
      <div class="card-img-wrap">
        ${imgHtml}
        <span class="stock-badge ${inStock ? 'in-stock' : 'out-of-stock'}">${inStock ? '✓ In Stock' : 'Out of Stock'}</span>
        <button class="card-add-btn" title="Add to cart" data-id="${p.id}">+</button>
      </div>
      <div class="card-body">
        <div class="card-category">${getCatShort(p.category)}</div>
        <div class="card-name">${escHtml(p.name)}</div>
        ${p.code ? `<div class="card-code">${escHtml(p.code)}</div>` : ''}
        <div class="card-price-row">${priceHtml}</div>
      </div>`;

    // Click card → open modal
    card.addEventListener('click', (e) => {
      if (e.target.closest('.card-add-btn')) return;
      openModal(p);
    });

    // Add to cart button
    card.querySelector('.card-add-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      addToCart(p);
    });

    return card;
  }

  // ── Product modal ────────────────────────────────────────────────────────
  function openModal(p) {
    state.modalProduct = p;
    state.modalQty = 1;
    const overlay = document.getElementById('modal-overlay');
    const modal = document.getElementById('product-modal');
    const inner = document.getElementById('modal-inner');
    if (!modal || !inner) return;

    const inStock = p.in_stock !== undefined ? p.in_stock : p.stock > 0;
    const discount = p.mrp > p.price && p.price > 0 ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    const savings = p.mrp > p.price ? p.mrp - p.price : 0;

    const imgHtml = p.image
      ? `<img class="modal-img" src="${p.image}" alt="${escHtml(p.name)}" onerror="this.parentNode.innerHTML='<div class=\\'modal-img-placeholder\\'>${getCatIcon(p.category)}</div>'">`
      : `<div class="modal-img-placeholder">${getCatIcon(p.category)}</div>`;

    inner.innerHTML = `
      <div class="modal-img-side">${imgHtml}</div>
      <div class="modal-info">
        <div class="modal-cat">${getCatShort(p.category)}</div>
        <h2 class="modal-name">${escHtml(p.name)}</h2>
        <div class="modal-stock-row">
          <span class="modal-stock-badge ${inStock ? 'in-stock' : 'out-of-stock'}">
            ${inStock ? '✓ In Stock' : '✗ Out of Stock'}
          </span>
          ${p.stock > 0 ? `<span class="modal-stock-qty">${p.stock} units available</span>` : ''}
        </div>
        <div class="modal-price-block">
          <span class="modal-price">${p.price > 0 ? '₹' + fmt(p.price) : 'Price on request'}</span>
          ${discount > 0 ? `<span class="modal-mrp">₹${fmt(p.mrp)}</span>` : ''}
          ${savings > 0 ? `<span class="modal-savings">You save ₹${fmt(savings)} (${discount}% off)</span>` : ''}
        </div>
        ${p.description ? `<p class="modal-desc">${escHtml(p.description)}</p>` : ''}
        <div class="modal-meta">
          ${p.code ? `<div class="modal-meta-item"><div class="modal-meta-label">Item Code</div><div class="modal-meta-value">${escHtml(p.code)}</div></div>` : ''}
          ${p.hsn ? `<div class="modal-meta-item"><div class="modal-meta-label">HSN Code</div><div class="modal-meta-value">${escHtml(p.hsn)}</div></div>` : ''}
          <div class="modal-meta-item"><div class="modal-meta-label">Category</div><div class="modal-meta-value">${escHtml(p.category)}</div></div>
        </div>
        <div class="modal-actions">
          <div class="modal-qty-row">
            <button class="qty-btn" id="modal-qty-minus">−</button>
            <span class="qty-display" id="modal-qty-display">1</span>
            <button class="qty-btn" id="modal-qty-plus">+</button>
            <span style="font-size:0.8rem;color:var(--gray-500);margin-left:4px">qty</span>
          </div>
          <button class="btn-primary" id="modal-add-cart" ${!inStock ? 'disabled style="opacity:0.5;cursor:not-allowed"' : ''}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
            ${inStock ? 'Add to Cart' : 'Out of Stock'}
          </button>
          <a href="https://wa.me/919800000000?text=${encodeURIComponent(`Hi, I want to enquire about: ${p.name}${p.code ? ' (Code: ' + p.code + ')' : ''}`)}" class="btn-whatsapp" target="_blank">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
            Enquire on WhatsApp
          </a>
        </div>
      </div>`;

    // Qty controls
    document.getElementById('modal-qty-minus').addEventListener('click', () => {
      if (state.modalQty > 1) { state.modalQty--; document.getElementById('modal-qty-display').textContent = state.modalQty; }
    });
    document.getElementById('modal-qty-plus').addEventListener('click', () => {
      state.modalQty++; document.getElementById('modal-qty-display').textContent = state.modalQty;
    });
    document.getElementById('modal-add-cart').addEventListener('click', () => {
      addToCart(p, state.modalQty);
      closeModal();
    });

    overlay.classList.add('open');
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    document.getElementById('modal-overlay')?.classList.remove('open');
    document.getElementById('product-modal')?.classList.remove('open');
    document.body.style.overflow = '';
  }

  function bindModal() {
    document.getElementById('modal-close')?.addEventListener('click', closeModal);
    document.getElementById('modal-overlay')?.addEventListener('click', closeModal);
  }

  // ── Search ───────────────────────────────────────────────────────────────
  function bindSearch() {
    const input = document.getElementById('search-input');
    const clear = document.getElementById('search-clear');
    const dropdown = document.getElementById('search-dropdown');
    if (!input) return;

    let debounceTimer;
    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const q = input.value.trim();
        state.searchQuery = q;
        clear.style.display = q ? 'block' : 'none';
        if (q.length >= 2) {
          showSearchDropdown(q, dropdown);
        } else {
          dropdown.style.display = 'none';
        }
        state.currentPage = 1;
        applyFiltersAndRender();
      }, 200);
    });

    clear.addEventListener('click', () => {
      input.value = '';
      state.searchQuery = '';
      clear.style.display = 'none';
      dropdown.style.display = 'none';
      state.currentPage = 1;
      applyFiltersAndRender();
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.header-search')) dropdown.style.display = 'none';
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        dropdown.style.display = 'none';
        document.getElementById('products-section')?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }

  function showSearchDropdown(q, dropdown) {
    const results = state.allProducts
      .filter(p => p.name.toLowerCase().includes(q.toLowerCase()) ||
                   (p.code && p.code.toLowerCase().includes(q.toLowerCase())))
      .slice(0, 8);

    if (!results.length) {
      dropdown.innerHTML = `<div class="search-no-results">No results for "${escHtml(q)}"</div>`;
      dropdown.style.display = 'block';
      return;
    }

    dropdown.innerHTML = results.map(p => `
      <div class="search-item" data-id="${p.id}">
        ${p.image
          ? `<img class="search-item-img" src="${p.image}" alt="" onerror="this.style.display='none'">`
          : `<div class="search-item-img" style="display:flex;align-items:center;justify-content:center;font-size:1.4rem">${getCatIcon(p.category)}</div>`}
        <div class="search-item-info">
          <div class="search-item-name">${escHtml(p.name)}</div>
          <div class="search-item-cat">${getCatShort(p.category)}</div>
        </div>
        <div class="search-item-price">${p.price > 0 ? '₹' + fmt(p.price) : '–'}</div>
      </div>`).join('');

    dropdown.querySelectorAll('.search-item').forEach(item => {
      item.addEventListener('click', () => {
        const p = state.allProducts.find(x => x.id == item.dataset.id);
        if (p) { dropdown.style.display = 'none'; openModal(p); }
      });
    });

    dropdown.style.display = 'block';
  }

  // ── Sort ─────────────────────────────────────────────────────────────────
  function bindSort() {
    const sel = document.getElementById('sort-select');
    if (!sel) return;
    sel.addEventListener('change', () => {
      state.sortBy = sel.value;
      state.currentPage = 1;
      applyFiltersAndRender();
    });
  }

  // ── Filters ──────────────────────────────────────────────────────────────
  function bindFilters() {
    document.getElementById('price-apply')?.addEventListener('click', () => {
      state.priceMin = parseFloat(document.getElementById('price-min').value) || 0;
      state.priceMax = parseFloat(document.getElementById('price-max').value) || Infinity;
      state.currentPage = 1;
      applyFiltersAndRender();
    });

    document.getElementById('in-stock-only')?.addEventListener('change', (e) => {
      state.inStockOnly = e.target.checked;
      state.currentPage = 1;
      applyFiltersAndRender();
    });

    document.getElementById('has-image-only')?.addEventListener('change', (e) => {
      state.hasImageOnly = e.target.checked;
      state.currentPage = 1;
      applyFiltersAndRender();
    });

    document.getElementById('filter-reset')?.addEventListener('click', () => {
      state.priceMin = 0; state.priceMax = Infinity;
      state.inStockOnly = false; state.hasImageOnly = false;
      state.activeCategory = 'All'; state.searchQuery = '';
      state.sortBy = 'default'; state.currentPage = 1;
      document.getElementById('price-min').value = '';
      document.getElementById('price-max').value = '';
      document.getElementById('in-stock-only').checked = false;
      document.getElementById('has-image-only').checked = false;
      document.getElementById('sort-select').value = 'default';
      document.getElementById('search-input').value = '';
      document.getElementById('search-clear').style.display = 'none';
      document.querySelectorAll('.cat-pill').forEach(b => b.classList.toggle('active', b.textContent.includes('All')));
      applyFiltersAndRender();
    });

    // View toggle
    document.getElementById('view-grid')?.addEventListener('click', () => {
      state.viewMode = 'grid';
      document.getElementById('view-grid').classList.add('active');
      document.getElementById('view-list').classList.remove('active');
      renderProducts();
    });
    document.getElementById('view-list')?.addEventListener('click', () => {
      state.viewMode = 'list';
      document.getElementById('view-list').classList.add('active');
      document.getElementById('view-grid').classList.remove('active');
      renderProducts();
    });
  }

  // ── Pagination ───────────────────────────────────────────────────────────
  function renderPagination(totalPages) {
    const pager = document.getElementById('pagination');
    if (!pager) return;
    pager.innerHTML = '';
    if (totalPages <= 1) return;

    const cur = state.currentPage;

    const mkBtn = (label, page, disabled = false, active = false) => {
      const btn = document.createElement('button');
      btn.className = 'page-btn' + (active ? ' active' : '');
      btn.textContent = label;
      btn.disabled = disabled;
      btn.addEventListener('click', () => {
        state.currentPage = page;
        renderProducts();
        document.getElementById('products-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return btn;
    };

    pager.appendChild(mkBtn('←', cur - 1, cur === 1));

    const range = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) range.push(i);
    } else {
      range.push(1);
      if (cur > 3) range.push('…');
      for (let i = Math.max(2, cur - 1); i <= Math.min(totalPages - 1, cur + 1); i++) range.push(i);
      if (cur < totalPages - 2) range.push('…');
      range.push(totalPages);
    }

    range.forEach(r => {
      if (r === '…') {
        const span = document.createElement('span');
        span.textContent = '…'; span.style.padding = '0 6px'; span.style.color = 'var(--gray-500)';
        pager.appendChild(span);
      } else {
        pager.appendChild(mkBtn(r, r, false, r === cur));
      }
    });

    pager.appendChild(mkBtn('→', cur + 1, cur === totalPages));
  }

  // ── Cart ─────────────────────────────────────────────────────────────────
  function addToCart(p, qty = 1) {
    const existing = state.cart.find(i => i.id === p.id);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({ id: p.id, name: p.name, price: p.price, image: p.image, category: p.category, qty });
    }
    saveCart();
    updateCartUI();
    showToast(`${p.name} added to cart`, 'success');
  }

  function removeFromCart(id) {
    state.cart = state.cart.filter(i => i.id !== id);
    saveCart();
    updateCartUI();
    renderCartBody();
  }

  function updateCartQty(id, delta) {
    const item = state.cart.find(i => i.id === id);
    if (!item) return;
    item.qty = Math.max(1, item.qty + delta);
    saveCart();
    updateCartUI();
    renderCartBody();
  }

  function saveCart() {
    localStorage.setItem('re_cart', JSON.stringify(state.cart));
  }

  function updateCartUI() {
    const count = state.cart.reduce((s, i) => s + i.qty, 0);
    const total = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
    const countEl = document.getElementById('cart-count');
    const totalEl = document.getElementById('cart-total-amount');
    if (countEl) countEl.textContent = count;
    if (totalEl) totalEl.textContent = '₹' + fmt(total);

    // WhatsApp cart link
    const waBtn = document.getElementById('cart-whatsapp-btn');
    if (waBtn && state.cart.length > 0) {
      const lines = state.cart.map(i => `• ${i.name} x${i.qty} = ₹${fmt(i.price * i.qty)}`).join('\n');
      const total2 = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
      const msg = `Hi Ranjit Electronics, I'd like to order:\n\n${lines}\n\nTotal: ₹${fmt(total2)}`;
      waBtn.href = `https://wa.me/919800000000?text=${encodeURIComponent(msg)}`;
    }
  }

  function renderCartBody() {
    const body = document.getElementById('cart-body');
    const footer = document.getElementById('cart-footer');
    if (!body) return;

    if (state.cart.length === 0) {
      body.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon">🛒</div>
          <p>Your cart is empty</p>
          <button class="btn-primary" onclick="document.getElementById('cart-close').click()">Browse Products</button>
        </div>`;
      if (footer) footer.style.display = 'none';
      return;
    }

    body.innerHTML = state.cart.map(item => `
      <div class="cart-item">
        ${item.image
          ? `<img class="cart-item-img" src="${item.image}" alt="" onerror="this.style.display='none'">`
          : `<div class="cart-item-img" style="display:flex;align-items:center;justify-content:center;font-size:1.6rem;background:var(--gray-100)">${getCatIcon(item.category)}</div>`}
        <div class="cart-item-info">
          <div class="cart-item-name">${escHtml(item.name)}</div>
          <div class="cart-item-cat">${getCatShort(item.category)}</div>
          <div class="cart-item-controls">
            <button class="cart-qty-btn" data-id="${item.id}" data-delta="-1">−</button>
            <span class="cart-qty">${item.qty}</span>
            <button class="cart-qty-btn" data-id="${item.id}" data-delta="1">+</button>
            <button class="cart-item-remove" data-id="${item.id}">✕ Remove</button>
          </div>
        </div>
        <div class="cart-item-price">₹${fmt(item.price * item.qty)}</div>
      </div>`).join('');

    body.querySelectorAll('.cart-qty-btn').forEach(btn => {
      btn.addEventListener('click', () => updateCartQty(parseInt(btn.dataset.id), parseInt(btn.dataset.delta)));
    });
    body.querySelectorAll('.cart-item-remove').forEach(btn => {
      btn.addEventListener('click', () => removeFromCart(parseInt(btn.dataset.id)));
    });

    if (footer) footer.style.display = 'flex';
    updateCartUI();
  }

  function bindCart() {
    const cartBtn = document.getElementById('cart-btn');
    const cartClose = document.getElementById('cart-close');
    const cartOverlay = document.getElementById('cart-overlay');
    const cartDrawer = document.getElementById('cart-drawer');

    const openCart = () => {
      state.cartOpen = true;
      cartDrawer?.classList.add('open');
      cartOverlay?.classList.add('open');
      document.body.style.overflow = 'hidden';
      renderCartBody();
    };
    const closeCart = () => {
      state.cartOpen = false;
      cartDrawer?.classList.remove('open');
      cartOverlay?.classList.remove('open');
      document.body.style.overflow = '';
    };

    cartBtn?.addEventListener('click', openCart);
    cartClose?.addEventListener('click', closeCart);
    cartOverlay?.addEventListener('click', closeCart);
  }

  // ── Toast ────────────────────────────────────────────────────────────────
  function showToast(msg, type = '') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `${type === 'success' ? '✓' : type === 'error' ? '✗' : 'ℹ'} ${escHtml(msg)}`;
    container.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(20px)'; setTimeout(() => toast.remove(), 300); }, 2500);
  }

  // ── Scroll top ───────────────────────────────────────────────────────────
  function bindScrollTop() {
    window.addEventListener('scroll', () => {
      const btn = document.querySelector('.scroll-top');
      if (btn) btn.classList.toggle('visible', window.scrollY > 400);
    });
  }

  // ── Header scroll ────────────────────────────────────────────────────────
  function bindHeaderScroll() {
    const header = document.getElementById('header');
    window.addEventListener('scroll', () => {
      if (header) header.classList.toggle('scrolled', window.scrollY > 60);
    });
  }

  // ── Global filterByCategory (used by footer links) ───────────────────────
  window.filterByCategory = function (cat) {
    state.activeCategory = cat;
    state.currentPage = 1;
    document.querySelectorAll('.cat-pill').forEach(b => {
      b.classList.toggle('active', b.textContent.includes(getCatShort(cat)));
    });
    applyFiltersAndRender();
    document.getElementById('products-section')?.scrollIntoView({ behavior: 'smooth' });
    return false;
  };

  // ── Helpers ──────────────────────────────────────────────────────────────
  function fmt(n) {
    return Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }
  function escHtml(s) {
    if (!s) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ── Boot ─────────────────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();