    /* =========================================================
       MODELS & MOTION HELPERS
       ========================================================= */

    const STORAGE_KEYS = Object.freeze({
      cart: "premier-station-cart-v1"
    });

    const MAX_QUANTITY = 20;
    const CONTACT_EMAIL = "hello@premier.example";

    // MOTION: Generated looping assets placed under ./assets/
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

    const prefersReducedMotion = () =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // MOTION: Subtle staggered card entrance respecting reduced-motion preferences
    function animateCardEntrance(containerEl) {
      if (!containerEl || prefersReducedMotion()) return;
      const cards = containerEl.querySelectorAll(".card");
      cards.forEach((card, index) => {
        card.classList.add("is-entering");
        const delay = Math.min(index * 30, 180);
        window.setTimeout(() => {
          requestAnimationFrame(() => {
            card.classList.remove("is-entering");
            card.classList.add("is-entered");
          });
        }, delay);
      });
    }

    // MOTION: Subtle feedback badge pulse when basket count updates
    function pulseBasketCount(el) {
      if (!el || prefersReducedMotion()) return;
      el.classList.remove("is-updated");
      void el.offsetWidth;
      el.classList.add("is-updated");
      window.setTimeout(() => {
        el.classList.remove("is-updated");
      }, 220);
    }

    // MOTION: Passive scroll progress variable for top hairline indicator
    function initScrollProgress() {
      if (prefersReducedMotion()) {
        document.documentElement.style.setProperty("--scroll-progress", "0");
        return;
      }

      let ticking = false;
      const update = () => {
        const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
        const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
        document.documentElement.style.setProperty("--scroll-progress", progress.toFixed(4));
        ticking = false;
      };

      window.addEventListener("scroll", () => {
        if (!ticking) {
          requestAnimationFrame(update);
          ticking = true;
        }
      }, { passive: true });
    }

    initScrollProgress();

const ROUTES = Object.freeze({
  "/": "home",
  "/fuel": "fuel",
  "/services": "services",
});

function renderAsset(asset, className = "") {
  const img = document.createElement("img");
  img.src = asset.src;
  img.width = asset.width;
  img.height = asset.height;
  img.alt = asset.alt;
  if (className) img.className = className;
  return img;
}

function renderView() {
  const appEl = document.getElementById("app");
  if (!appEl) return;

  const hash = (window.location.hash || "#/").replace(/^#/, "");
  const route = ROUTES[hash] || "home";
  appEl.replaceChildren();

  if (route === "fuel") {
    const frame = document.createElement("div");
    frame.className = "media-loop-frame";
    frame.appendChild(renderAsset(MOTION_ASSETS.fuelLoop));
    appEl.appendChild(frame);
    return;
  }

  if (route === "services") {
    const grid = document.createElement("div");
    grid.className = "card-grid";

    [MOTION_ASSETS.coffeeLoop, MOTION_ASSETS.carCareLoop].forEach((asset) => {
      const frame = document.createElement("div");
      frame.className = "media-loop-frame";
      frame.appendChild(renderAsset(asset));
      grid.appendChild(frame);
    });

    appEl.appendChild(grid);
    return;
  }

  const hero = document.createElement("section");
  hero.className = "hero";

  const copy = document.createElement("div");
  copy.className = "hero-copy";
  copy.innerHTML = `
    <p class="eyebrow">Premier Service Station</p>
    <h1>Fuel, coffee and everyday essentials</h1>
    <p>Fast forecourt refuelling, fresh coffee, and convenience essentials on your route.</p>
  `;

  const art = document.createElement("div");
  art.className = "hero-art";
  art.appendChild(renderAsset(MOTION_ASSETS.fuelLoop));

  hero.append(copy, art);
  appEl.appendChild(hero);
}

window.addEventListener("hashchange", renderView);
renderView();
