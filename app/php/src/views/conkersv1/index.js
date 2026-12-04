/* MOTION: Centralised MOTION_ASSETS registry served via ImagesController::image */
const MOTION_ASSETS = Object.freeze({
  heroApothecary: {
    type: 'image',
    src: 'http://sharpishly2.test/php/images/image/conkersv1/assets/bottle.jpeg',
    width: 1200,
    height: 900,
    alt: 'Three glossy British conkers in split spiky green husks beside an amber glass refill bottle of golden saponin laundry concentrate'
  },
  foragerLab: {
    type: 'image',
    src: 'http://sharpishly2.test/php/images/image/conkersv1/assets/conkeroil.jpeg',
    width: 1200,
    height: 900,
    alt: 'Dried wild British horse chestnuts in a willow basket with brass apothecary weights and golden saponin extract'
  },
  tradeStation: {
    type: 'image',
    src: 'http://sharpishly2.test/php/images/image/conkersv1/assets/conkers.jpeg',
    width: 1200,
    height: 900,
    alt: 'Commercial 5-litre matte amber glass refill dispenser with brass pump and reusable aluminium bottles on reclaimed British oak'
  },
  saponinLoop: {
    type: 'gif',
    src: 'http://sharpishly2.test/php/images/image/conkersv1/assets/oil.gif',
    posterSrc: '/php/images/image/manufacturing/assets/saponin-extraction-poster.jpg',
    width: 960,
    height: 720,
    alt: 'Macro loop of golden amber conker saponin extract gently swirling with rising natural micro-bubbles'
  }
});

const PRODUCTS = [
  { id: 'laundry-1l', name: 'Chestnut Saponin Laundry Concentrate (1L)', price: 14.50, tag: '40 Washes', asset: 'heroApothecary', desc: 'Cold-pressed British horse chestnut aescin + English ivy extract in returnable amber glass.' },
  { id: 'surface-500', name: 'All-Purpose Botanical Surface Refill (500ml)', price: 8.50, tag: 'Zero VOC', asset: 'foragerLab', desc: 'Streak-free worktop and glass cleaner with soapwort root and Scottish pine hydrosol.' },
  { id: 'trade-5l', name: 'Hospitality & Refill Drum (5L Returnable)', price: 48.00, tag: 'Trade Tier', asset: 'tradeStation', desc: 'Closed-loop 5-litre refill vessel with brass dispensing pump compatibility and batch QR.' }
];

const BATCHES = {
  'CNK-2026-084': {
    id: 'CNK-2026-084',
    harvestRegion: 'Peak District & Cheshire Woodlands',
    foragerLots: 14,
    dryWeightKg: 640,
    aescinYield: '14.8%',
    bottledDate: '2026-11-18',
    carbonSavedKg: 412
  }
};

const state = {
  role: localStorage.getItem('cnk_role') || 'consumer',
  theme: localStorage.getItem('cnk_theme') || 'system',
  reducedMotion: localStorage.getItem('cnk_reduced_motion') === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  cart: JSON.parse(localStorage.getItem('cnk_cart') || '[]'),
  activeViewCleanup: null
};

const prefersReducedMotion = () =>
  state.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function renderMediaAsset(key, { eager = false, frameClass = 'card-art' } = {}) {
  const asset = MOTION_ASSETS[key];
  if (!asset) return '';
  const isReduced = prefersReducedMotion();
  const activeSrc = (asset.type === 'gif' && isReduced && asset.posterSrc) ? asset.posterSrc : asset.src;
  const loadAttr = eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" decoding="async"';
  const badge = asset.type === 'gif'
    ? `<span class="media-loop-badge">${isReduced ? 'Static preview (Reduced motion)' : 'Live cold-extraction loop'}</span>`
    : '';
  return `
    <figure class="${frameClass}" data-motion-asset="${key}">
      <img src="${activeSrc}" width="${asset.width}" height="${asset.height}" alt="${asset.alt}" ${loadAttr}>
      ${badge}
    </figure>
  `;
}

function applyRevealStagger(root) {
  const items = [...root.querySelectorAll('.card, .metric, .pipe, .step')];
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    items.forEach((el) => { el.dataset.reveal = ''; el.classList.add('is-visible'); });
    return () => {};
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -24px 0px' });

  items.forEach((el, idx) => {
    el.dataset.reveal = '';
    el.style.setProperty('--stagger-i', Math.min(idx, 6));
    io.observe(el);
  });
  return () => io.disconnect();
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.hidden = true; }, 3200);
}

function updateCartBadge(animate = false) {
  const total = state.cart.reduce((sum, i) => sum + i.qty, 0);
  const badge = document.getElementById('cartCount');
  badge.textContent = total;
  if (animate && !prefersReducedMotion()) {
    badge.classList.remove('pop');
    void badge.offsetWidth;
    badge.classList.add('pop');
  }
}

function addToCart(productId) {
  const item = state.cart.find((i) => i.id === productId);
  if (item) item.qty += 1;
  else state.cart.push({ id: productId, qty: 1 });
  localStorage.setItem('cnk_cart', JSON.stringify(state.cart));
  updateCartBadge(true);
  renderCartDrawer();
  showToast('Added to your refill basket');
}

function renderCartDrawer() {
  const body = document.getElementById('cartDrawerBody');
  if (!state.cart.length) {
    body.innerHTML = '<div class="empty">Your refill basket is empty. Explore concentrated saponin refills in the storefront.</div>';
    return;
  }
  body.innerHTML = state.cart.map((entry) => {
    const p = PRODUCTS.find((item) => item.id === entry.id);
    const asset = MOTION_ASSETS[p.asset];
    return `
      <div class="cart-item">
        <div class="cart-thumb"><img src="${asset.src}" width="70" height="70" alt="" loading="lazy"></div>
        <div>
          <strong>${p.name}</strong>
          <div class="small muted mono">£${(p.price * entry.qty).toFixed(2)}</div>
        </div>
        <div class="qty">
          <button type="button" data-qty="${p.id}:-1" aria-label="Decrease quantity">−</button>
          <span class="mono">${entry.qty}</span>
          <button type="button" data-qty="${p.id}:1" aria-label="Increase quantity">+</button>
        </div>
      </div>
    `;
  }).join('');
}

const VIEWS = {
  home() {
    return `
      <section class="view stack">
        <div class="split">
          <div class="stack">
            <p class="eyebrow">Wild British Conkers · Zero Synthetics</p>
            <h1>Circular cleaning extracted from British woodlands.</h1>
            <p class="lede">We turn autumn horse chestnuts into high-yield aescin saponin detergents—paying local foragers per dried kilo and refilling returnable amber glass across the UK.</p>
            <div class="row">
              <a class="btn btn-primary" href="#/store">Shop Refill Concentrates</a>
              <a class="btn" href="#/supply">Sell Harvested Conkers</a>
            </div>
          </div>
          ${renderMediaAsset('heroApothecary', { eager: true, frameClass: 'hero-art' })}
        </div>

        <div class="metrics mt-lg">
          <div class="metric"><strong>14.8%</strong><span class="small muted">Active aescin saponin yield</span></div>
          <div class="metric"><strong>£1.40/kg</strong><span class="small muted">Grade A dried forager rate</span></div>
          <div class="metric"><strong>94%</strong><span class="small muted">Amber glass bottle return rate</span></div>
          <div class="metric"><strong>0%</strong><span class="small muted">Petrochemicals or optical brighteners</span></div>
        </div>

        <div class="split mt-lg">
          ${renderMediaAsset('saponinLoop', { eager: false, frameClass: 'media-loop-frame' })}
          <div class="stack">
            <p class="eyebrow">Cold-Aqueous Extraction</p>
            <h2>Gentle chemistry, unbroken circularity.</h2>
            <p class="lede">Every batch is cold-macerated in Ancoats, Manchester without harsh solvents—preserving natural foaming saponins while returning spent seed meal to local agroforestry compost.</p>
            <div class="row">
              <a class="btn btn-brass" href="#/manufacturing">Inspect Extraction Line</a>
            </div>
          </div>
        </div>
      </section>
    `;
  },
  store() {
    return `
      <section class="view stack">
        <div class="between">
          <div><p class="eyebrow">Refill Storefront</p><h1>Concentrated Saponin Formulations</h1></div>
          <span class="tag">Closed-loop bottle deposit included</span>
        </div>
        <div class="grid">
          ${PRODUCTS.map((p) => `
            <article class="card">
              ${renderMediaAsset(p.asset, { frameClass: 'card-art' })}
              <div class="card-body">
                <div class="between"><span class="tag">${p.tag}</span><span class="price">£${p.price.toFixed(2)}</span></div>
                <h3>${p.name}</h3>
                <p class="small muted">${p.desc}</p>
              </div>
              <div class="card-foot">
                <button class="btn btn-primary btn-sm" data-add="${p.id}">Add to Basket</button>
                <a class="btn btn-ghost btn-sm" href="#/manufacturing">Trace Batch</a>
              </div>
            </article>
          `).join('')}
        </div>
      </section>
    `;
  },
  supply() {
    return `
      <section class="view stack">
        <div class="split">
          <div class="stack">
            <p class="eyebrow">Forager & Estate Portal</p>
            <h1>Turn fallen autumn conkers into local income.</h1>
            <p class="lede">Parks, schools, community groups and estates register dried lots (&lt;14% moisture) for Manchester hub drop-off or pallet collection.</p>
            <div class="notice success"><strong>Intake Open:</strong> Grade A whole dried conkers paying £1.40/kg · Grade B split shells £0.95/kg.</div>
          </div>
          ${renderMediaAsset('foragerLab', { frameClass: 'hero-art' })}
        </div>
      </section>
    `;
  },
  manufacturing() {
    return `
      <section class="view stack">
        <div class="between">
          <div><p class="eyebrow">Ancoats Extraction Hub</p><h1>Cold-Aqueous Saponin Processing</h1></div>
          <span class="tag warn">Active Batch: CNK-2026-084</span>
        </div>
        <div class="split">
          ${renderMediaAsset('saponinLoop', { frameClass: 'media-loop-frame' })}
          <div class="pipeline">
            <div class="pipe active"><strong>01 · Sort & Mill</strong><p class="small muted">Optical moisture check & coarse hammer-milling.</p></div>
            <div class="pipe active"><strong>02 · Cold Maceration</strong><p class="small muted">42 °C aqueous agitation releases pure aescin.</p></div>
            <div class="pipe"><strong>03 · Cross-Flow Filter</strong><p class="small muted">Ceramic membrane clarification to golden amber.</p></div>
            <div class="pipe"><strong>04 · QR Bottling</strong><p class="small muted">Batch-stamped into sterilised returnable glass.</p></div>
          </div>
        </div>
      </section>
    `;
  },
  trade() {
    return `
      <section class="view stack trade-panel">
        <div class="split">
          <div class="stack">
            <p class="eyebrow">Trade & Hospitality</p>
            <h1>Zero-waste refill stations for shops, hotels & workspaces.</h1>
            <p class="lede">5L and 20L closed-loop drums with brass counter pumps, full COSHH documentation, and quarterly empty-vessel backhaul.</p>
            <div class="row">
              <button class="btn btn-primary" id="openSampleBtn">Request Sample Pack</button>
            </div>
          </div>
          ${renderMediaAsset('tradeStation', { frameClass: 'hero-art' })}
        </div>
      </section>
    `;
  },
  cart() {
    const total = state.cart.reduce((sum, i) => {
      const p = PRODUCTS.find((x) => x.id === i.id);
      return sum + (p ? p.price * i.qty : 0);
    }, 0);
    return `
      <section class="view stack">
        <p class="eyebrow">Checkout</p>
        <h1>Your Circular Refill Order</h1>
        <div class="panel stack">
          ${state.cart.length ? state.cart.map((i) => {
            const p = PRODUCTS.find((x) => x.id === i.id);
            return `<div class="between"><span>${p.name} × ${i.qty}</span><strong class="mono">£${(p.price * i.qty).toFixed(2)}</strong></div>`;
          }).join('') : '<p class="muted">No items in basket yet.</p>'}
          <hr style="border:0;border-top:1px solid var(--line)">
          <div class="between"><strong>Total (incl. returnable glass deposit)</strong><strong class="mono">£${total.toFixed(2)}</strong></div>
        </div>
      </section>
    `;
  }
};

function renderRoute() {
  if (typeof state.activeViewCleanup === 'function') {
    state.activeViewCleanup();
    state.activeViewCleanup = null;
  }
  const hash = (location.hash || '#/home').replace(/^#\/?/, '').split('?')[0] || 'home';
  const route = VIEWS[hash] ? hash : 'home';
  const app = document.getElementById('app');
  app.innerHTML = VIEWS[route]();

  document.querySelectorAll('.primary-nav a').forEach((link) => {
    link.setAttribute('aria-current', link.getAttribute('href') === `#/${route}` ? 'page' : 'false');
  });

  state.activeViewCleanup = applyRevealStagger(app);

  const sampleTrigger = document.getElementById('openSampleBtn');
  if (sampleTrigger) {
    sampleTrigger.addEventListener('click', () => document.getElementById('sampleDialog').showModal());
  }
}

function syncReducedMotion(reduced) {
  state.reducedMotion = reduced;
  localStorage.setItem('cnk_reduced_motion', String(reduced));
  document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false';
  const toggle = document.getElementById('motionToggle');
  if (toggle) toggle.checked = reduced;
  renderRoute();
}

document.addEventListener('click', (e) => {
  const addBtn = e.target.closest('[data-add]');
  if (addBtn) addToCart(addBtn.dataset.add);

  const qtyBtn = e.target.closest('[data-qty]');
  if (qtyBtn) {
    const [id, delta] = qtyBtn.dataset.qty.split(':');
    const idx = state.cart.findIndex((i) => i.id === id);
    if (idx > -1) {
      state.cart[idx].qty += Number(delta);
      if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
      localStorage.setItem('cnk_cart', JSON.stringify(state.cart));
      updateCartBadge(false);
      renderCartDrawer();
      if ((location.hash || '').includes('cart')) renderRoute();
    }
  }

  const roleBtn = e.target.closest('[data-role]');
  if (roleBtn) {
    state.role = roleBtn.dataset.role;
    localStorage.setItem('cnk_role', state.role);
    document.querySelectorAll('[data-role]').forEach((b) => b.setAttribute('aria-current', String(b === roleBtn)));
    const map = { consumer: '#/store', supplier: '#/supply', manufacturer: '#/manufacturing', trade: '#/trade' };
    location.hash = map[state.role] || '#/home';
  }

  const themeBtn = e.target.closest('[data-theme]');
  if (themeBtn && themeBtn.closest('#settingsDialog')) {
    const t = themeBtn.dataset.theme;
    state.theme = t;
    localStorage.setItem('cnk_theme', t);
    if (t === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    document.querySelectorAll('#settingsDialog [data-theme]').forEach((b) => b.setAttribute('aria-pressed', String(b === themeBtn)));
  }

  if (e.target.closest('[data-close]')) e.target.closest('dialog')?.close();
  if (e.target.closest('[data-close-drawer]')) {
    const drawer = document.getElementById('cartDrawer');
    drawer.classList.remove('open');
    drawer.hidden = true;
  }
});

document.getElementById('settingsBtn').addEventListener('click', () => document.getElementById('settingsDialog').showModal());
document.getElementById('sdsBtn').addEventListener('click', () => document.getElementById('sdsDialog').showModal());
document.getElementById('cartBtn').addEventListener('click', () => {
  renderCartDrawer();
  const drawer = document.getElementById('cartDrawer');
  drawer.hidden = false;
  drawer.classList.add('open');
});
document.getElementById('menuBtn').addEventListener('click', (e) => {
  const nav = document.getElementById('mobileNav');
  const open = nav.hidden;
  nav.hidden = !open;
  e.currentTarget.setAttribute('aria-expanded', String(open));
});
document.getElementById('motionToggle').addEventListener('change', (e) => syncReducedMotion(e.target.checked));

document.getElementById('batchSearchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = document.getElementById('batchSearch').value.trim().toUpperCase();
  if (BATCHES[code]) {
    location.hash = '#/manufacturing';
    showToast(`Verified batch ${code} · ${BATCHES[code].harvestRegion}`);
  } else {
    showToast('Batch not found — try CNK-2026-084');
  }
});

document.getElementById('postcodeForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('postcode');
  const err = document.getElementById('postcodeError');
  const res = document.getElementById('postcodeResult');
  if (!input.checkValidity()) {
    err.textContent = 'Enter a valid UK postcode (e.g. M4 6DE).';
    res.textContent = '';
    return;
  }
  err.textContent = '';
  res.textContent = `✓ Doorstep glass bottle exchange & refill delivery active for ${input.value.toUpperCase()}.`;
});

window.addEventListener('hashchange', renderRoute);
document.getElementById('year').textContent = new Date().getFullYear();
syncReducedMotion(state.reducedMotion);
updateCartBadge(false);
renderCartDrawer();
