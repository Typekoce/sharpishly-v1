    const BASE_ASSET_URL = 'http://sharpishly2.test/php/images/image/chemistv1/assets';

    const ASSETS = Object.freeze({ // AUD-05: compressed dimensions + base names for WebP & JPEG
      consultation: { base: 'consultation', alt: 'Sunlit community pharmacy consultation corner', w: 800, h: 597 },
      pills: { base: 'pills', alt: 'Amber medicine bottle beside a ceramic dish', w: 800, h: 597 },
      shelf: { base: 'shelf', alt: 'Family health essentials including gauze and balm', w: 800, h: 597 },
      towels: { base: 'towels', alt: 'Dispensary shelf with bottles and tea tins', w: 800, h: 597 }
    });

    // --- Base Model ---
    class BaseModel {
      constructor() {
        this._listeners = new Map();
      }

      on(event, fn) {
        if (!this._listeners.has(event)) this._listeners.set(event, new Set());
        this._listeners.get(event).add(fn);
      }

      emit(event, payload) {
        for (const fn of this._listeners.get(event) ?? []) fn(payload);
      }

      static formatGBP(amount) {
        return `£${Number(amount).toFixed(2)}`;
      }
    }

    // --- Domain Models ---
    class CatalogModel extends BaseModel {
      constructor() {
        super();
        this.items = [
          { id: 'otc-1', title: 'Daily Relief Tablets (24 pack)', price: 4.50, stock: 'In stock', asset: 'pills' },
          { id: 'otc-2', title: 'Family First-Aid Gauze & Balm Kit', price: 8.95, stock: 'Low stock', asset: 'shelf' },
          { id: 'otc-3', title: 'Botanical Throat & Chest Lozenges', price: 5.20, stock: 'In stock', asset: 'towels' }
        ];
        this.savedIds = new Set();
      }

      findById(id) {
        return this.items.find((item) => item.id === id) ?? null;
      }

      toggleSaved(id) {
        if (this.savedIds.has(id)) this.savedIds.delete(id);
        else this.savedIds.add(id);
        this.emit('saved:changed', this.savedIds);
        return this.savedIds.has(id);
      }
    }

    class BasketModel extends BaseModel {
      constructor() {
        super();
        this.lines = new Map(); // productId -> { item, qty }
      }

      addItem(item) {
        const current = this.lines.get(item.id);
        this.lines.set(item.id, { item, qty: (current?.qty ?? 0) + 1 });
        this.emit('changed', this.snapshot());
      }

      setQty(productId, qty) {
        if (qty <= 0) this.lines.delete(productId);
        else if (this.lines.has(productId)) this.lines.get(productId).qty = qty;
        this.emit('changed', this.snapshot());
      }

      clear() {
        this.lines.clear();
        this.emit('changed', this.snapshot());
      }

      snapshot() {
        const entries = [...this.lines.values()];
        const count = entries.reduce((sum, row) => sum + row.qty, 0);
        const subtotal = entries.reduce((sum, row) => sum + row.item.price * row.qty, 0);
        return { entries, count, subtotal };
      }
    }

    class PrescriptionModel extends BaseModel {
      constructor() {
        super();
        this.requests = [
          { id: 'rx-1', title: 'Repeat prescription — Counter A', status: 'ready', label: 'Ready for collection', note: 'Pharmacist-checked for collection or local delivery.' },
          { id: 'rx-2', title: 'Monthly maintenance item', status: 'pending', label: 'Awaiting GP sign-off', note: 'Submitted to local practice.' }
        ];
      }

      requestRefill(title) {
        this.requests.unshift({
          id: `rx-${Date.now()}`,
          title,
          status: 'pending',
          label: 'Refill requested',
          note: 'Queued for pharmacist and GP check.'
        });
        this.emit('changed', this.requests);
      }
    }

    // --- Base Controller ---
    class BaseController {
      constructor(rootEl) {
        this.root = rootEl;
        this._cleanupReveal = null;
      }

      renderImage(assetKey, eager = false) { // AUD-05: WebP with JPEG fallback + width/height
        const asset = ASSETS[assetKey];
        if (!asset) return '';
        const webpSrc = `${BASE_ASSET_URL}/${asset.base}.webp`;
        const jpegSrc = `${BASE_ASSET_URL}/${asset.base}.jpeg`;
        const loading = eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" decoding="async"';
        return `
          <div class="thumb">
            <picture>
              <source srcset="${webpSrc}" type="image/webp" />
              <img src="${jpegSrc}" alt="${asset.alt}" width="${asset.w}" height="${asset.h}" ${loading} />
            </picture>
          </div>
        `;
      }

      mount(html) {
        if (this._cleanupReveal) this._cleanupReveal();
        this.root.innerHTML = html;
        this._cleanupReveal = this._observeCards();
      }

      _observeCards() {
        const cards = [...this.root.querySelectorAll('.card')];
        if (!cards.length) return null;
        if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          cards.forEach((c) => c.classList.add('is-visible'));
          return null;
        }
        const io = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              io.unobserve(entry.target);
            }
          }
        }, { threshold: 0.1 });
        cards.forEach((c) => io.observe(c));
        return () => io.disconnect();
      }

      static toast(message) {
        const host = document.getElementById('toastHost');
        const el = document.createElement('div');
        el.className = 'toast';
        el.textContent = message;
        host.appendChild(el);
        setTimeout(() => el.remove(), 3000);
      }
    }

    // --- Domain Controllers ---
    class HomeController extends BaseController {
      show() {
        this.mount(`
          <section class="hero">
            <div>
              <h1>Calm, personal pharmacy care for every household.</h1>
              <p>Order repeat prescriptions, pick up everyday family health essentials, or speak with your local pharmacist.</p>
              <div class="cta-row">
                <a href="#/prescriptions" class="btn btn-primary">Manage Prescriptions</a>
                <a href="#/store" class="btn btn-secondary">Browse Health &amp; OTC</a>
              </div>
            </div>
            ${this.renderImage('consultation', true)}
          </section>
          <div class="grid">
            <div class="card"><div class="card-body"><strong>24h</strong><span class="muted">Repeat turnaround</span></div></div>
            <div class="card"><div class="card-body"><strong>7 days</strong><span class="muted">Pharmacist guidance</span></div></div>
            <div class="card"><div class="card-body"><strong>Local</strong><span class="muted">Home delivery option</span></div></div>
          </div>
        `);
      }
    }

    class StoreController extends BaseController {
      constructor(rootEl, catalogModel, basketModel) {
        super(rootEl);
        this.catalog = catalogModel;
        this.basket = basketModel;
      }

      show() {
        const cards = this.catalog.items.map((item) => {
          const saved = this.catalog.savedIds.has(item.id);
          return `
            <article class="card">
              ${this.renderImage(item.asset)}
              <div class="card-body">
                <span class="muted">${item.stock}</span>
                <h3>${item.title}</h3>
                <span class="price tabular">${BaseModel.formatGBP(item.price)}</span>
                <div class="card-actions">
                  <button type="button" class="btn btn-primary btn-sm" data-add="${item.id}">Add to basket</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-save="${item.id}" aria-pressed="${saved}">
                    ${saved ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>
            </article>
          `;
        }).join('');

        this.mount(`<h1 style="margin-bottom:1.25rem;">Over-the-Counter &amp; Family Essentials</h1><div class="grid">${cards}</div>`);
      }

      handleClick(target) {
        const addBtn = target.closest('[data-add]');
        if (addBtn) {
          const item = this.catalog.findById(addBtn.dataset.add);
          if (item) {
            this.basket.addItem(item);
            BaseController.toast(`Added ${item.title} to basket.`);
          }
          return true;
        }
        const saveBtn = target.closest('[data-save]');
        if (saveBtn) {
          const isSaved = this.catalog.toggleSaved(saveBtn.dataset.save);
          saveBtn.setAttribute('aria-pressed', String(isSaved));
          saveBtn.textContent = isSaved ? 'Saved' : 'Save';
          return true;
        }
        return false;
      }
    }

    class PrescriptionController extends BaseController {
      constructor(rootEl, rxModel) {
        super(rootEl);
        this.rx = rxModel;
      }

      show() {
        const items = this.rx.requests.map((r) => `
          <article class="card">
            <div class="card-body">
              <span class="pill ${r.status}">${r.label}</span>
              <h3>${r.title}</h3>
              <p class="muted">${r.note}</p>
            </div>
          </article>
        `).join('');

        this.mount(`
          <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:1.25rem;flex-wrap:wrap;">
            <h1>Prescriptions &amp; Dispensary Status</h1>
            <button type="button" class="btn btn-primary btn-sm" id="requestRefillBtn">Request Repeat Refill</button>
          </div>
          <div class="grid">${items}</div>
        `);
      }

      handleClick(target) {
        if (target.closest('#requestRefillBtn')) {
          this.rx.requestRefill('Repeat prescription — Standard monthly refill');
          this.show();
          BaseController.toast('Repeat refill request submitted.');
          return true;
        }
        return false;
      }
    }

    class ServicesController extends BaseController {
      show() {
        this.mount(`
          <h1 style="margin-bottom:1.25rem;">Family Health Services</h1>
          <div class="grid">
            <article class="card">
              ${this.renderImage('shelf')}
              <div class="card-body"><h3>Travel &amp; Seasonal Advice</h3><p class="muted">Private consultation room guidance and family care support.</p></div>
            </article>
            <article class="card">
              ${this.renderImage('pills')}
              <div class="card-body"><h3>Medication Review</h3><p class="muted">Clear guidance on dosage timing, storage, and safe home first aid.</p></div>
            </article>
          </div>
        `);
      }
    }

    class BasketController { // AUD-02: Escape, focus trap, focus return, aria-expanded
      constructor(basketModel) {
        this.basket = basketModel;
        this.drawer = document.getElementById('basketDrawer');
        this.backdrop = document.getElementById('basketBackdrop');
        this.openBtn = document.getElementById('openBasketBtn');
        this.closeBtn = document.getElementById('closeBasketBtn');
        this.itemsEl = document.getElementById('basketItems');
        this.subtotalEl = document.getElementById('basketSubtotal');
        this.badgeEl = document.getElementById('basketBadge');
        this._lastFocus = null;

        this.basket.on('changed', (snap) => this.render(snap));
        this.render(this.basket.snapshot());

        document.addEventListener('keydown', (e) => {
          if (this.drawer.hidden) return;
          if (e.key === 'Escape') {
            this.setOpen(false);
          } else if (e.key === 'Tab') {
            this._trapFocus(e);
          }
        });
      }

      _trapFocus(e) {
        const focusables = [...this.drawer.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')];
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }

      setOpen(open) {
        this.drawer.hidden = !open;
        this.backdrop.hidden = !open;
        document.body.classList.toggle('drawer-open', open);
        this.openBtn?.setAttribute('aria-expanded', String(open));

        if (open) {
          this._lastFocus = document.activeElement;
          this.closeBtn?.focus();
        } else if (this._lastFocus && typeof this._lastFocus.focus === 'function') {
          this._lastFocus.focus();
          this._lastFocus = null;
        }
      }

      render({ entries, count, subtotal }) {
        this.badgeEl.textContent = String(count);
        this.subtotalEl.textContent = BaseModel.formatGBP(subtotal);

        if (!entries.length) {
          this.itemsEl.innerHTML = '<p class="muted">Your basket is empty.</p>';
          return;
        }

        this.itemsEl.innerHTML = entries.map(({ item, qty }) => `
          <div class="basket-row">
            <div>
              <div><strong>${item.title}</strong></div>
              <div class="muted tabular">${BaseModel.formatGBP(item.price)} each</div>
            </div>
            <div class="qty-box">
              <button type="button" data-qty-delta="-1" data-id="${item.id}" aria-label="Decrease quantity">−</button>
              <span class="tabular">${qty}</span>
              <button type="button" data-qty-delta="1" data-id="${item.id}" aria-label="Increase quantity">+</button>
            </div>
          </div>
        `).join('');
      }
    }

    // --- App Bootstrap (Single Instances) ---
    const appEl = document.getElementById('app');
    const catalogModel = new CatalogModel();
    const basketModel = new BasketModel();
    const rxModel = new PrescriptionModel();

    const routes = {
      home: new HomeController(appEl),
      store: new StoreController(appEl, catalogModel, basketModel),
      prescriptions: new PrescriptionController(appEl, rxModel),
      services: new ServicesController(appEl)
    };
    const basketCtrl = new BasketController(basketModel);

    function navigate() {
      const route = (location.hash || '#/home').replace(/^#\/?/, '') || 'home';
      const ctrl = routes[route] ?? routes.home;
      ctrl.show();
      document.querySelectorAll('.nav a[data-route]').forEach((link) => {
        link.setAttribute('aria-current', link.dataset.route === route ? 'page' : 'false');
      });
    }

    document.getElementById('openBasketBtn').addEventListener('click', () => basketCtrl.setOpen(true));
    document.getElementById('closeBasketBtn').addEventListener('click', () => basketCtrl.setOpen(false));
    document.getElementById('basketBackdrop').addEventListener('click', () => basketCtrl.setOpen(false));

    document.getElementById('basketItems').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qty-delta]');
      if (!btn) return;
      const id = btn.dataset.id;
      const current = basketModel.lines.get(id)?.qty ?? 0;
      basketModel.setQty(id, current + Number(btn.dataset.qtyDelta));
    });

    document.getElementById('checkoutBtn').addEventListener('click', () => {
      const snap = basketModel.snapshot();
      if (!snap.entries.length) {
        BaseController.toast('Add an item before requesting collection or delivery.');
        return;
      }
      basketModel.clear();
      basketCtrl.setOpen(false);
      BaseController.toast('Collection / delivery request sent to the pharmacy.');
    });

    document.addEventListener('click', (e) => {
      const route = (location.hash || '#/home').replace(/^#\/?/, '') || 'home';
      const ctrl = routes[route];
      if (typeof ctrl?.handleClick === 'function') ctrl.handleClick(e.target);
    });

    window.addEventListener('hashchange', navigate);
    navigate();
