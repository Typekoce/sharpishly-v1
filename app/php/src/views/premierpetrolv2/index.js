const STORAGE_KEY = "premier-station-cart-v1";
const MAX_QUANTITY = 20;

const MOTION_ASSETS = Object.freeze({
  fuelLoop: {
    src: "http://sharpishly2.test/php/images/image/premierpetrolv2/assets/fuel.gif",
    width: 800,
    height: 450,
    alt: "Warm amber fuel droplets and a forest-green forecourt nozzle glinting in soft light"
  },
  coffeeLoop: {
    src: "http://sharpishly2.test/php/images/image/premierpetrolv2/assets/coffee.gif",
    width: 640,
    height: 480,
    alt: "Gentle steam rising from a freshly brewed cup of coffee against a soft cream and forest green backdrop"
  },
  carCareLoop: {
    src: "http://sharpishly2.test/php/images/image/premierpetrolv2/assets/carcare.gif",
    width: 640,
    height: 480,
    alt: "Soft light reflection sweeping smoothly across glossy forest-green car paint with crisp water droplets"
  }
});

/* =========================================================
   BASE & DOMAIN MODELS
   ========================================================= */

class BaseModel {
  formatMoney(amount) {
    return `£${Number(amount || 0).toFixed(2)}`;
  }

  clampQty(qty) {
    const n = Number(qty);
    if (!Number.isFinite(n)) return 1;
    return Math.min(MAX_QUANTITY, Math.max(0, Math.floor(n)));
  }
}

class ShopModel extends BaseModel {
  constructor() {
    super();
    this.items = [
      { id: "flat-white", name: "Barista Flat White", category: "Hot Drinks", price: 2.95, icon: "☕", desc: "Freshly ground double-shot espresso with steamed milk." },
      { id: "blt-meal", name: "BLT Meal Deal", category: "Food to Go", price: 4.50, icon: "🥪", desc: "Smoked bacon, crisp lettuce and tomato sandwich with snack and drink." },
      { id: "screenwash-5l", name: "All-Season Screenwash 5L", category: "Car Care", price: 6.49, icon: "🧴", desc: "Ready-to-use windscreen wash rated down to -10°C." },
      { id: "oil-5w30", name: "Synthetic Engine Oil 5W-30", category: "Car Care", price: 11.99, icon: "🛢️", desc: "1L top-up motor oil for petrol and diesel vehicles." },
      { id: "milk-2l", name: "Semi-Skimmed Milk 2L", category: "Essentials", price: 1.65, icon: "🥛", desc: "Fresh British dairy milk for everyday home use." },
      { id: "bloomer", name: "Thick Sliced White Loaf", category: "Essentials", price: 1.40, icon: "🍞", desc: "Soft bakery white loaf for toast or sandwiches." }
    ];
  }

  all(category = "All") {
    if (!category || category === "All") return this.items;
    return this.items.filter((item) => item.category === category);
  }

  categories() {
    return ["All", ...new Set(this.items.map((item) => item.category))];
  }

  find(id) {
    return this.items.find((item) => item.id === id) || null;
  }
}

class CartModel extends BaseModel {
  constructor(shopModel) {
    super();
    this.shop = shopModel;
  }

  raw() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  save(entries) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  items() {
    return this.raw()
      .map((entry) => {
        const product = this.shop.find(entry.id);
        if (!product) return null;
        const qty = this.clampQty(entry.qty);
        if (qty <= 0) return null;
        return { ...product, qty, subtotal: product.price * qty };
      })
      .filter(Boolean);
  }

  add(productId, qty = 1) {
    if (!this.shop.find(productId)) return;
    const entries = this.raw();
    const found = entries.find((e) => e.id === productId);
    const nextQty = this.clampQty((found ? found.qty : 0) + qty);

    if (nextQty <= 0) {
      this.save(entries.filter((e) => e.id !== productId));
      return;
    }

    if (found) found.qty = nextQty;
    else entries.push({ id: productId, qty: nextQty });
    this.save(entries);
  }

  setQty(productId, qty) {
    const cleanQty = this.clampQty(qty);
    const entries = this.raw().filter((e) => e.id !== productId);
    if (cleanQty > 0) entries.push({ id: productId, qty: cleanQty });
    this.save(entries);
  }

  clear() {
    localStorage.removeItem(STORAGE_KEY);
  }

  count() {
    return this.items().reduce((sum, item) => sum + item.qty, 0);
  }

  total() {
    return this.items().reduce((sum, item) => sum + item.subtotal, 0);
  }
}

/* =========================================================
   BASE & DOMAIN CONTROLLERS
   ========================================================= */

class BaseController {
  constructor(appEl, cartModel) {
    this.appEl = appEl;
    this.cart = cartModel;
  }

  el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== "") node.textContent = String(text);
    return node;
  }

  button(label, className, onClick, attrs = {}) {
    const btn = this.el("button", className, label);
    btn.type = "button";
    Object.entries(attrs).forEach(([k, v]) => {
      if (v !== null && v !== undefined) btn.setAttribute(k, String(v));
    });
    btn.addEventListener("click", onClick);
    return btn;
  }

  link(href, label, className = "button") {
    const a = this.el("a", className, label);
    a.href = href;
    return a;
  }

  renderAsset(asset, className = "") {
    const img = this.el("img", className);
    img.src = asset.src;
    img.width = asset.width;
    img.height = asset.height;
    img.alt = asset.alt;
    return img;
  }

  mount(...nodes) {
    this.appEl.replaceChildren(...nodes);
  }

  syncBadge() {
    const badge = document.getElementById("cart-count");
    if (!badge) return;
    badge.textContent = String(this.cart.count());
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      badge.classList.remove("is-updated");
      void badge.offsetWidth;
      badge.classList.add("is-updated");
      window.setTimeout(() => badge.classList.remove("is-updated"), 220);
    }
  }
}

class HomeController extends BaseController {
  index() {
    const copy = this.el("div", "hero-copy");
    copy.append(
      this.el("p", "eyebrow", "Premier Service Station"),
      this.el("h1", "", "Fuel, coffee and everyday essentials"),
      this.el("p", "", "Fast forecourt refuelling, fresh coffee, and convenience essentials on your route.")
    );

    const actions = this.el("div", "hero-actions");
    actions.append(
      this.link("#/shop", "Browse Shop", "button"),
      this.link("#/fuel", "Forecourt Fuel", "button button-secondary")
    );
    copy.appendChild(actions);

    const art = this.el("div", "hero-art");
    art.appendChild(this.renderAsset(MOTION_ASSETS.fuelLoop));

    const hero = this.el("section", "hero");
    hero.append(copy, art);
    this.mount(hero);
  }
}

class FuelController extends BaseController {
  index() {
    const frame = this.el("div", "media-loop-frame");
    frame.appendChild(this.renderAsset(MOTION_ASSETS.fuelLoop));
    this.mount(frame);
  }
}

class ServicesController extends BaseController {
  index() {
    const grid = this.el("div", "card-grid");
    [MOTION_ASSETS.coffeeLoop, MOTION_ASSETS.carCareLoop].forEach((asset) => {
      const frame = this.el("div", "media-loop-frame");
      frame.appendChild(this.renderAsset(asset));
      grid.appendChild(frame);
    });
    this.mount(grid);
  }
}

class ShopController extends BaseController {
  constructor(appEl, cartModel, shopModel) {
    super(appEl, cartModel);
    this.shop = shopModel;
    this.category = "All";
  }

  index() {
    const intro = this.el("div", "page-intro");
    intro.append(
      this.el("p", "eyebrow", "Click & Collect"),
      this.el("h1", "", "Forecourt Shop"),
      this.el("p", "muted", "Reserve hot drinks, food to go, car care and household essentials.")
    );

    const bar = this.el("div", "filter-bar");
    const label = this.el("label", "", "Category:");
    label.htmlFor = "shop-category";

    const select = this.el("select");
    select.id = "shop-category";
    this.shop.categories().forEach((cat) => {
      const opt = this.el("option", "", cat);
      opt.value = cat;
      opt.selected = cat === this.category;
      select.appendChild(opt);
    });
    select.addEventListener("change", () => {
      this.category = select.value;
      this.renderCards(grid);
    });

    bar.append(label, select, this.link("#/cart", "View Basket", "button button-secondary button-small"));

    const grid = this.el("div", "card-grid");
    this.renderCards(grid);
    this.mount(intro, bar, grid);
  }

  renderCards(grid) {
    grid.replaceChildren();
    this.shop.all(this.category).forEach((product) => {
      const addBtn = this.button("Add to basket", "button button-small", () => {
        this.cart.add(product.id, 1);
        this.syncBadge();
        addBtn.textContent = "Added ✓";
        window.setTimeout(() => { addBtn.textContent = "Add to basket"; }, 800);
      });

      const footer = this.el("div", "card-footer");
      footer.append(this.el("span", "price", this.cart.formatMoney(product.price)), addBtn);

      const content = this.el("div", "card-content");
      content.append(
        this.el("span", "pill", product.category),
        this.el("h3", "", product.name),
        this.el("p", "muted", product.desc),
        footer
      );

      const art = this.el("div", "card-art", product.icon);
      art.setAttribute("aria-hidden", "true");

      const card = this.el("article", "card");
      card.append(art, content);
      grid.appendChild(card);
    });
  }
}

class CartController extends BaseController {
  constructor(appEl, cartModel) {
    super(appEl, cartModel);
    this.reserved = false;
  }

  index() {
    const header = this.el("div", "section-heading");
    const titleWrap = this.el("div");
    titleWrap.append(
      this.el("p", "eyebrow", "Click & Collect"),
      this.el("h1", "", "Your Basket")
    );
    header.append(titleWrap, this.link("#/shop", "Continue shopping", "button button-secondary button-small"));

    if (this.reserved) {
      this.reserved = false;
      const panel = this.el("div", "content-panel");
      panel.append(
        this.el("p", "eyebrow", "Order Reserved"),
        this.el("h2", "", "Ready for collection at the till"),
        this.el("p", "muted", "Your items are reserved for forecourt collection."),
        this.link("#/shop", "Back to Shop", "button")
      );
      this.mount(header, panel);
      return;
    }

    const items = this.cart.items();
    if (!items.length) {
      const empty = this.el("div", "empty-state");
      const icon = this.el("div", "empty-icon", "🛒");
      icon.setAttribute("aria-hidden", "true");
      empty.append(
        icon,
        this.el("h2", "", "Your basket is empty"),
        this.el("p", "muted", "Add items from the shop to reserve them for collection."),
        this.link("#/shop", "Browse Shop", "button")
      );
      this.mount(header, empty);
      return;
    }

    const list = this.el("div", "cart-list");
    items.forEach((item) => list.appendChild(this.renderItem(item)));

    const totalRow = this.el("div", "cart-total");
    totalRow.append(
      this.el("span", "", `Total (${this.cart.count()} items)`),
      this.el("span", "", this.cart.formatMoney(this.cart.total()))
    );

    const actions = this.el("div", "hero-actions");
    actions.append(
      this.button("Reserve Order", "button button-gold", () => {
        this.cart.clear();
        this.reserved = true;
        this.syncBadge();
        this.index();
      }),
      this.button("Clear Basket", "button button-secondary", () => {
        this.cart.clear();
        this.syncBadge();
        this.index();
      })
    );

    const summary = this.el("div", "cart-summary");
    summary.append(totalRow, actions);
    this.mount(header, list, summary);
  }

  renderItem(item) {
    const refresh = () => {
      this.syncBadge();
      this.index();
    };

    const controls = this.el("div", "cart-item-actions");
    controls.append(
      this.button("−", "button button-secondary button-small", () => {
        this.cart.setQty(item.id, item.qty - 1);
        refresh();
      }, { "aria-label": `Decrease ${item.name}` }),
      this.el("strong", "", item.qty),
      this.button("+", "button button-secondary button-small", () => {
        this.cart.setQty(item.id, item.qty + 1);
        refresh();
      }, { "aria-label": `Increase ${item.name}`, disabled: item.qty >= MAX_QUANTITY ? "disabled" : null }),
      this.button("Remove", "button button-secondary button-small", () => {
        this.cart.setQty(item.id, 0);
        refresh();
      })
    );

    const main = this.el("div", "cart-item-main");
    main.append(
      this.el("h3", "", item.name),
      this.el("p", "muted", `${this.cart.formatMoney(item.price)} each · ${item.category}`),
      controls
    );

    const art = this.el("div", "cart-item-art", item.icon);
    art.setAttribute("aria-hidden", "true");

    const row = this.el("article", "cart-item");
    row.append(art, main, this.el("div", "price", this.cart.formatMoney(item.subtotal)));
    return row;
  }
}

/* =========================================================
   ROUTER BOOTSTRAP
   ========================================================= */

const appEl = document.getElementById("app");
const shopModel = new ShopModel();
const cartModel = new CartModel(shopModel);

const controllers = {
  "/": new HomeController(appEl, cartModel),
  "/fuel": new FuelController(appEl, cartModel),
  "/services": new ServicesController(appEl, cartModel),
  "/shop": new ShopController(appEl, cartModel, shopModel),
  "/cart": new CartController(appEl, cartModel)
};

function dispatch() {
  if (!appEl) return;
  const hash = (window.location.hash || "#/").replace(/^#/, "");
  const route = controllers[hash] ? hash : "/";

  document.querySelectorAll(".site-nav a[data-nav]").forEach((a) => {
    if (a.getAttribute("data-nav") === route) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  controllers[route].syncBadge();
  controllers[route].index();
}

window.addEventListener("hashchange", dispatch);
dispatch();