    /* ========== STATE ========== */
    const STORAGE_KEY = "pennypincher-v1";
    const defaultState = {
      theme: "system",
      stash: [],
      agents: {
        negotiator: false,
        sniper: false,
        watchdog: false,
        scout: false
      },
      syndicates: {}
    };

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(defaultState);
        const parsed = JSON.parse(raw);
        return { ...structuredClone(defaultState), ...parsed };
      } catch {
        return structuredClone(defaultState);
      }
    }

    function saveState(state) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          theme: state.theme,
          stash: state.stash,
          agents: state.agents,
          syndicates: state.syndicates
        }));
      } catch { /* quota / private mode */ }
    }

    const state = loadState();
    const listeners = new Set();
    function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
    function notify() { listeners.forEach(fn => fn(state)); saveState(state); }

    /* ========== DATA ========== */
    const CATEGORIES = [
      { id: "vouchers", name: "Shopping & Discount Vouchers", group: "Everyday & Retail", blurb: "Verified stackable codes, cashback stacking and price-history trackers.", save: "£180–£600/yr", tags: ["vouchers", "cashback", "retail"] },
      { id: "group", name: "Group Bargaining (Bulk Power)", group: "Everyday & Retail", blurb: "Syndicate deals for heat pumps, energy tariffs and bulk goods.", save: "15–28% off", tags: ["syndicate", "bulk"] },
      { id: "switching", name: "Switching Providers", group: "Everyday & Retail", blurb: "Broadband, energy, mobile SIM and current account switching bonuses.", save: "£200–£450/yr", tags: ["broadband", "energy", "mobile"] },
      { id: "hmrc", name: "HMRC & Tax Optimisation", group: "Tax & Finance", blurb: "Tax code decoder, Marriage Allowance, WFH rebate, ISA/SIPP relief.", save: "Up to £1,260+", tags: ["tax", "hmrc", "isa"] },
      { id: "loans", name: "Payday Loan Alternatives", group: "Tax & Finance", blurb: "APR shock calculator vs Credit Unions, 0% cards and salary advances.", save: "Avoid 4-digit APR", tags: ["credit", "apr"] },
      { id: "invest", name: "Investments & Wealth", group: "Tax & Finance", blurb: "S&S ISA vs Cash ISA, low-fee index funds, round-up micro-investing.", save: "Fee drag ↓", tags: ["isa", "invest"] },
      { id: "motoring", name: "Buy Any Car & Motoring", group: "Tech & Auto", blurb: "Depreciation curves, PCP vs HP, fuel finder, insurance renewal sweet-spot.", save: "£150–£400/yr", tags: ["car", "insurance", "fuel"] },
      { id: "nos", name: "New Old Stock & Liquidation", group: "Tech & Auto", blurb: "Brand-new previous-gen electronics and surplus at 40–75% off RRP.", save: "40–75% off", tags: ["nos", "surplus"] },
      { id: "b2b", name: "Enterprise & B2B Procurement", group: "B2B & Industrial", blurb: "SaaS negotiation scripts, corporate card cashback, R&D tax credits.", save: "10–30% SaaS", tags: ["saas", "b2b"] },
      { id: "supply", name: "Manufacturing & Supply Chain", group: "B2B & Industrial", blurb: "Surplus raw materials, off-peak industrial energy, pallet auctions.", save: "Variable", tags: ["industrial"] },
      { id: "science", name: "Science & Energy Efficiency", group: "B2B & Industrial", blurb: "Insulation ROI (U-values), LED wattage cost, water thermodynamics.", save: "£120–£800/yr", tags: ["energy", "insulation"] },
      { id: "tech", name: "Technology & Software", group: "Tech & Auto", blurb: "Open-source alternatives, VPN regional pricing, refurbished enterprise hardware.", save: "£100–£500/yr", tags: ["software", "vpn"] },
      { id: "events", name: "Events & Entertainment", group: "Everyday & Retail", blurb: "Presale alerts, seat-filler networks, National Trust / cinema 2-for-1.", save: "£50–£200/yr", tags: ["tickets"] },
      { id: "sports", name: "Sports & Fitness", group: "Everyday & Retail", blurb: "Off-peak gym arbitrage, council leisure hacks, end-of-season gear.", save: "£80–£300/yr", tags: ["gym", "fitness"] }
    ];

    const SYNDICATES = [
      { id: "heatpump", title: "Heat Pump Installation Bulk", target: 500, joined: 412, discount: "28% off labour + kit", region: "England & Wales" },
      { id: "agile", title: "Octopus Agile Collective Tariff", target: 2000, joined: 1540, discount: "Collective standing charge cut", region: "GB" },
      { id: "sim", title: "Business SIM Pool (50GB)", target: 300, joined: 187, discount: "£6.50/mo unlocked", region: "UK" },
      { id: "insulation", title: "Loft Insulation Collective", target: 800, joined: 623, discount: "22% off materials + fit", region: "Scotland & N. England" }
    ];

    const QUICK_WINS = [
      { title: "Marriage Allowance", desc: "Transfer £1,260 of PA if eligible. Up to £252 tax saved.", action: "Check eligibility", route: "calculators" },
      { title: "Tax code 1257L?", desc: "Wrong code can cost hundreds. Decode yours in seconds.", action: "Decode tax code", route: "calculators" },
      { title: "Insurance renewal window", desc: "Best rates typically 21–26 days before renewal.", action: "Set reminder", route: "categories" }
    ];

    const AI_RESPONSES = {
      "Audit my £45/mo broadband bill": `**Broadband audit (£45/mo)**\n\n1. Check contract end date — most UK deals drop to standard variable after 12–24 months.\n2. Typical retention offers right now: Virgin/EE/Vodafone fibre from ~£28–£35/mo.\n3. Action: Call retention, state competitor price, ask for loyalty discount or early exit if OOC.\n4. Estimated annual saving if you land £32/mo: **£156**.\n\nWant a script? Toggle the Bill Negotiator Agent.`,
      "Check if I'm owed an HMRC WFH tax rebate": `**Working From Home rebate**\n\n- Flat rate: £6/week (£312/year) without receipts if you work from home (employer doesn’t already pay).\n- Claim via personal tax account or P87.\n- If you have higher actual costs (utilities, equipment), keep records and claim actuals instead.\n- Marriage Allowance / high-income PA taper are separate — check those too.\n\nThis is general information, not personalised tax advice.`,
      "Find New Old Stock alternatives to a Dyson V15": `**NOS / previous-gen alternatives to Dyson V15**\n\n- Look for sealed V11 / V12 Absolute or Gen5detect open-box from authorised liquidators.\n- Typical street: 40–55% below current V15 RRP when available.\n- Also consider: Shark Detect Pro, Samsung Bespoke Jet (frequent NOS/refurb).\n- Check: battery cycles, seal integrity, full accessories.\n\nEnable the NOS & Liquidation Scout agent to watch drops.`,
      "Compare payday loan APR to Credit Union": `**APR reality check**\n\n- Many payday products advertise ~1,000–1,500% APR.\n- Credit Unions often 12–26% APR for small short-term loans (subject to membership).\n- 0% money-transfer credit cards (if you have good credit) can bridge short gaps with a fee but no interest for the promo period.\n- Employer salary-advance schemes (where available) are usually cheaper still.\n\nUse the Payday vs Smart calculator on this site for exact numbers on your amount and term.`,
      "Best time to renew car insurance": `**Insurance renewal sweet-spot**\n\nResearch consistently shows the lowest premiums for many UK drivers appear when comparing **21–26 days before** the renewal date. Booking on the day of renewal or very early (60+ days) is often more expensive.\n\nTips:\n- Set a calendar alert at day 26.\n- Compare at least 3 aggregators + direct.\n- Check excess, optional extras, and NCB protection carefully.`
    };

    const DEFAULT_AI = `I can help with UK tax codes, provider switching, NOS alternatives, group deals and APR comparisons. Try one of the preset prompts or ask about a specific bill or rebate.`;

    /* ========== UTILS ========== */
    const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
    const gbp2 = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 2 });

    function $(sel, root = document) { return root.querySelector(sel); }
    function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

    function toast(msg) {
      const el = document.createElement("div");
      el.className = "toast";
      el.textContent = msg;
      $("#toasts").append(el);
      setTimeout(() => el.remove(), 3200);
    }

    function applyTheme() {
      const root = document.documentElement;
      if (state.theme === "system") root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", state.theme);
    }

    /* ========== ROUTER ========== */
    const routes = ["home", "categories", "ai-agents", "calculators", "apps-extensions", "group-buying", "capabilities"];

    function currentRoute() {
      const hash = (location.hash || "#home").slice(1).split("?")[0];
      return routes.includes(hash) ? hash : "home";
    }

    function navigate(route, replace = false) {
      const url = "#" + route;
      if (replace) history.replaceState(null, "", url);
      else history.pushState(null, "", url);
      renderRoute();
    }

    function renderRoute() {
      const route = currentRoute();
      $$(".view").forEach(v => {
        const on = v.dataset.view === route;
        v.classList.toggle("active", on);
        v.hidden = !on;
      });
      $$("[data-route]").forEach(a => {
        a.setAttribute("aria-current", a.dataset.route === route ? "page" : "false");
      });
      document.title = `Penny Pincher — ${route.replace(/-/g, " ")}`;
      closeMobile();
      if (route === "calculators") updateAllCalcs();
      if (route === "group-buying") renderSyndicates();
      if (route === "ai-agents") renderAgents();
      if (route === "capabilities") renderCaps();
    }

    /* ========== RENDER HELPERS ========== */
    function iconSvg(name) {
      const icons = {
        tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><circle cx="7" cy="7" r="1.5" fill="currentColor"/>',
        users: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>',
        refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>',
        file: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
        alert: '<path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><path d="M12 9v4M12 17h.01"/>',
        trend: '<path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
        car: '<path d="M5 17h14v2a1 1 0 01-1 1h-1a1 1 0 01-1-1v-1H8v1a1 1 0 01-1 1H6a1 1 0 01-1-1v-2z"/><path d="M5 17l-1-7h16l-1 7M7 10V7a1 1 0 011-1h8a1 1 0 011 1v3"/>',
        package: '<path d="M16.5 9.4l-9-5.19M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12"/>',
        briefcase: '<path d="M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/>',
        factory: '<path d="M2 20h20M5 20V10l5 4V10l5 4V4h5v16"/>',
        zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
        cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
        ticket: '<path d="M3 9V7a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4z"/>',
        activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'
      };
      const path = icons[name] || icons.tag;
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
    }

    const catIcons = {
      vouchers: "tag", group: "users", switching: "refresh", hmrc: "file", loans: "alert",
      invest: "trend", motoring: "car", nos: "package", b2b: "briefcase", supply: "factory",
      science: "zap", tech: "cpu", events: "ticket", sports: "activity"
    };

    function renderQuickWins() {
      const root = $("#quick-wins");
      root.replaceChildren();
      QUICK_WINS.forEach(w => {
        const card = document.createElement("article");
        card.className = "card";
        card.innerHTML = `
          <h3 class="text-sm">${w.title}</h3>
          <p class="text-sm text-muted mt-2">${w.desc}</p>
          <a href="#${w.route}" class="btn btn-sm btn-ghost mt-3" data-nav>${w.action} →</a>`;
        root.append(card);
      });
    }

    function renderCategories(filter = "All") {
      const grid = $("#cat-grid");
      grid.replaceChildren();
      const list = filter === "All" ? CATEGORIES : CATEGORIES.filter(c => c.group === filter);
      list.forEach(c => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "card cat-card";
        btn.innerHTML = `
          <div class="icon-wrap">${iconSvg(catIcons[c.id] || "tag")}</div>
          <div>
            <h3 class="text-sm">${c.name}</h3>
            <p class="text-xs text-muted mt-1">${c.blurb}</p>
          </div>
          <div class="flex justify-between items-center mt-auto">
            <span class="badge">${c.save}</span>
            <span class="text-xs text-muted">${c.group}</span>
          </div>`;
        btn.addEventListener("click", () => openCategory(c));
        grid.append(btn);
      });
    }

    function openCategory(c) {
      $("#cat-dialog-title").textContent = c.name;
      const body = $("#cat-dialog-body");
      body.replaceChildren();
      const p = document.createElement("p");
      p.className = "text-sm mb-4";
      p.textContent = c.blurb;
      body.append(p);
      const tips = document.createElement("ul");
      tips.className = "text-sm";
      tips.style.display = "flex";
      tips.style.flexDirection = "column";
      tips.style.gap = "8px";
      const sampleTips = {
        vouchers: ["Stack manufacturer + retailer + cashback where T&Cs allow.", "Copy codes with one click — we never auto-submit without confirmation.", "Track price history before claiming ‘deal’."],
        hmrc: ["1257L ≈ £12,570 Personal Allowance (2026/27 illustrative).", "BR = basic rate on all income (no PA).", "Marriage Allowance can transfer £1,260 of PA."],
        nos: ["Prefer sealed units with full accessory kits.", "Cross-check serial / model against current RRP.", "Liquidation stock can be previous season but brand new."],
        switching: ["Broadband: threaten to leave in last 4–6 weeks of contract.", "Energy: compare fixed vs tracker; check exit fees.", "Current accounts: switching service protects payments."]
      };
      (sampleTips[c.id] || ["Explore related calculators and AI prompts for step-by-step actions.", "Save this vertical to My Stash for later.", "Enable relevant agents for ongoing monitoring."]).forEach(t => {
        const li = document.createElement("li");
        li.textContent = "• " + t;
        tips.append(li);
      });
      body.append(tips);
      const actions = document.createElement("div");
      actions.className = "flex flex-wrap gap-2 mt-4";
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btn-primary btn-sm";
      saveBtn.textContent = "Save to Stash";
      saveBtn.addEventListener("click", () => {
        if (!state.stash.find(s => s.id === c.id)) {
          state.stash.push({ id: c.id, title: c.name, save: c.save, ts: Date.now() });
          notify();
          toast("Saved to My Stash");
          renderStash();
        } else toast("Already in Stash");
      });
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "btn btn-secondary btn-sm";
      closeBtn.textContent = "Close";
      closeBtn.addEventListener("click", () => $("#cat-dialog").close());
      actions.append(saveBtn, closeBtn);
      body.append(actions);
      $("#cat-dialog").showModal();
    }

    function renderCatFilters() {
      const groups = ["All", "Everyday & Retail", "Tax & Finance", "B2B & Industrial", "Tech & Auto"];
      const row = $("#cat-filters");
      row.replaceChildren();
      groups.forEach((g, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pill";
        b.textContent = g;
        b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
        b.addEventListener("click", () => {
          $$(".pill", row).forEach(p => p.setAttribute("aria-pressed", "false"));
          b.setAttribute("aria-pressed", "true");
          renderCategories(g);
        });
        row.append(b);
      });
    }

    function renderSyndicates() {
      const grid = $("#syndicate-grid");
      grid.replaceChildren();
      SYNDICATES.forEach(s => {
        const joined = state.syndicates[s.id] ?? s.joined;
        const pct = Math.min(100, Math.round((joined / s.target) * 100));
        const card = document.createElement("article");
        card.className = "card";
        card.innerHTML = `
          <div class="flex justify-between items-start gap-2">
            <h3 class="text-sm">${s.title}</h3>
            <span class="badge badge-copper">${s.discount}</span>
          </div>
          <p class="text-xs text-muted mt-2">${s.region}</p>
          <div class="mt-3">
            <div class="flex justify-between text-xs mb-1">
              <span class="mono">${joined} / ${s.target}</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-bar"><span style="width:${pct}%"></span></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm mt-4 join-btn">Join Syndicate</button>`;
        card.querySelector(".join-btn").addEventListener("click", () => {
          const next = (state.syndicates[s.id] ?? s.joined) + 1;
          state.syndicates[s.id] = next;
          notify();
          toast(`Joined “${s.title}” — ${next}/${s.target}`);
          renderSyndicates();
        });
        grid.append(card);
      });
    }

    function renderAgents() {
      const defs = [
        { key: "negotiator", title: "Bill Negotiator Agent", desc: "Drafts retention and cancellation scripts for broadband, mobile and energy." },
        { key: "sniper", title: "Voucher & Basket Sniper", desc: "Tests codes at checkout and stacks cashback where rules allow." },
        { key: "watchdog", title: "HMRC & Subscription Watchdog", desc: "Flags stealth price hikes and unused direct debits." },
        { key: "scout", title: "NOS & Liquidation Scout", desc: "Monitors wholesale and surplus drops for target SKUs." }
      ];
      const grid = $("#agent-grid");
      grid.replaceChildren();
      defs.forEach(d => {
        const card = document.createElement("article");
        card.className = "card agent-card";
        const on = !!state.agents[d.key];
        card.innerHTML = `
          <div class="flex justify-between items-center">
            <h3 class="text-sm">${d.title}</h3>
            <button type="button" class="toggle" role="switch" aria-checked="${on}" data-agent="${d.key}" aria-label="Toggle ${d.title}"></button>
          </div>
          <p class="text-sm text-muted">${d.desc}</p>
          <p class="text-xs ${on ? "" : "text-muted"}">${on ? "● Active — scanning in background (simulated)" : "○ Inactive"}</p>`;
        card.querySelector(".toggle").addEventListener("click", (e) => {
          const btn = e.currentTarget;
          const key = btn.dataset.agent;
          state.agents[key] = !state.agents[key];
          notify();
          toast(`${d.title} ${state.agents[key] ? "enabled" : "disabled"}`);
          renderAgents();
        });
        grid.append(card);
      });
    }

    function renderStash() {
      const body = $("#stash-body");
      body.replaceChildren();
      if (!state.stash.length) {
        const p = document.createElement("p");
        p.className = "text-sm text-muted";
        p.textContent = "No saved deals yet. Browse categories and hit “Save to Stash”.";
        body.append(p);
        return;
      }
      const total = document.createElement("p");
      total.className = "text-sm mb-4";
      total.innerHTML = `<strong>${state.stash.length}</strong> items saved`;
      body.append(total);
      state.stash.forEach((item, idx) => {
        const row = document.createElement("div");
        row.className = "card mb-2";
        row.style.padding = "var(--space-3)";
        row.innerHTML = `
          <div class="flex justify-between items-start gap-2">
            <div>
              <p class="text-sm font-bold">${item.title}</p>
              <p class="text-xs text-muted">${item.save || ""}</p>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" data-idx="${idx}">Remove</button>
          </div>`;
        row.querySelector("button").addEventListener("click", () => {
          state.stash.splice(idx, 1);
          notify();
          toast("Removed from Stash");
          renderStash();
        });
        body.append(row);
      });
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "btn btn-secondary btn-sm mt-4";
      clear.textContent = "Clear Stash";
      clear.addEventListener("click", () => {
        state.stash = [];
        notify();
        toast("Stash cleared");
        renderStash();
      });
      body.append(clear);
    }

    /* ========== CALCULATORS ========== */
    function paydayCalc() {
      const amount = +$("#pd-amount").value || 0;
      const days = +$("#pd-days").value || 30;
      const aprHigh = +$("#pd-apr").value || 1500;
      const aprLow = +$("#pd-cu").value || 12.9;
      const interest = (principal, apr, d) => principal * (apr / 100) * (d / 365);
      const iHigh = interest(amount, aprHigh, days);
      const iLow = interest(amount, aprLow, days);
      $("#pd-total-high").textContent = gbp2.format(amount + iHigh);
      $("#pd-interest-high").textContent = `Interest: ${gbp2.format(iHigh)}`;
      $("#pd-total-low").textContent = gbp2.format(amount + iLow);
      $("#pd-interest-low").textContent = `Interest: ${gbp2.format(iLow)}`;
      $("#pd-save").textContent = `You could avoid ${gbp2.format(Math.max(0, iHigh - iLow))} in interest`;
    }

    function taxCalc() {
      // Simplified 2026/27 England-style bands (illustrative)
      const gross = +$("#tax-salary").value || 0;
      const penPct = +$("#tax-pension").value || 0;
      const code = $("#tax-code").value;
      const student = $("#tax-student").value;
      const pension = gross * (penPct / 100);
      let taxableIncome = Math.max(0, gross - pension);
      let pa = 12570;
      if (code === "BR" || code === "0T") pa = 0;
      if (code === "K") pa = -2000;
      if (gross > 100000) pa = Math.max(0, pa - Math.floor((gross - 100000) / 2));
      const taxable = Math.max(0, taxableIncome - pa);
      let incomeTax = 0;
      if (taxable > 0) {
        const basic = Math.min(taxable, 37700);
        incomeTax += basic * 0.2;
        if (taxable > 37700) {
          const higher = Math.min(taxable - 37700, 87440);
          incomeTax += higher * 0.4;
          if (taxable > 37700 + 87440) incomeTax += (taxable - 37700 - 87440) * 0.45;
        }
      }
      // Employee NI simplified (class 1)
      const niThreshold = 12570;
      const niUpper = 50270;
      let ni = 0;
      if (gross > niThreshold) {
        const band = Math.min(gross, niUpper) - niThreshold;
        ni += band * 0.08;
        if (gross > niUpper) ni += (gross - niUpper) * 0.02;
      }
      let studentLoan = 0;
      if (student === "plan2" && gross > 27295) studentLoan = (gross - 27295) * 0.09;
      if (student === "plan5" && gross > 25000) studentLoan = (gross - 25000) * 0.09;
      const net = gross - incomeTax - ni - studentLoan - pension;
      $("#tax-net").textContent = gbp.format(net);
      $("#tax-income").textContent = gbp.format(incomeTax);
      $("#tax-ni").textContent = gbp.format(ni);
      $("#tax-monthly").textContent = gbp.format(net / 12);
    }

    function compoundCalc() {
      const monthly = +$("#cp-monthly").value || 0;
      const r = (+$("#cp-return").value || 0) / 100 / 12;
      function fv(months) {
        if (r === 0) return monthly * months;
        return monthly * ((Math.pow(1 + r, months) - 1) / r);
      }
      $("#cp-5").textContent = gbp.format(fv(60));
      $("#cp-10").textContent = gbp.format(fv(120));
      $("#cp-20").textContent = gbp.format(fv(240));
    }

    function updateAllCalcs() {
      paydayCalc();
      taxCalc();
      compoundCalc();
    }

    /* ========== HABIT ESTIMATOR ========== */
    function updateHabits() {
      let annual = 0;
      $$("#habit-toggles .habit-toggle").forEach(b => {
        if (b.getAttribute("aria-pressed") === "true") annual += +b.dataset.save;
      });
      $("#habit-annual").textContent = gbp.format(annual);
      // Future value of annual savings invested monthly at 7% for 10y
      const monthly = annual / 12;
      const r = 0.07 / 12;
      const fv = monthly === 0 ? 0 : monthly * ((Math.pow(1 + r, 120) - 1) / r);
      $("#habit-compound").textContent = gbp.format(fv);
    }

    /* ========== CHAT ========== */
    function addMsg(text, who) {
      const box = $("#chat-messages");
      const div = document.createElement("div");
      div.className = `msg msg-${who}`;
      // Simple markdown-ish: **bold** and newlines
      const html = text
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\n/g, "<br>");
      div.innerHTML = html;
      box.append(div);
      box.scrollTop = box.scrollHeight;
    }

    function handlePrompt(q) {
      addMsg(q, "user");
      const answer = AI_RESPONSES[q] || DEFAULT_AI;
      setTimeout(() => addMsg(answer, "ai"), 400);
    }

    /* ========== EXTENSION SIM ========== */
    function simExtension() {
      const steps = [
        "Applied code SAVE15 (−£28.11)",
        "Applied code FREESHIP (−£4.99)",
        "Cashback activated 6.5% (+£10.03 tracked)",
        "NOS alternative found: same SKU −£41.00",
        "Final payable ≈ £113.30 (was £187.40)"
      ];
      const ul = $("#ext-steps");
      ul.replaceChildren();
      $("#ext-status").textContent = "Running auto-apply…";
      steps.forEach((s, i) => {
        setTimeout(() => {
          const li = document.createElement("li");
          li.textContent = "✓ " + s;
          li.style.color = "var(--emerald-deep)";
          ul.append(li);
          if (i === steps.length - 1) {
            $("#ext-status").textContent = "Simulation complete — £74.10 potential saving";
            toast("Extension simulation finished");
          }
        }, 500 * (i + 1));
      });
    }

    /* ========== CAPABILITIES ========== */
    function renderCaps() {
      const checks = [
        { label: "View Transitions API", on: !!document.startViewTransition, note: "Smooth route morphing" },
        { label: "Scroll-driven animations", on: CSS.supports("animation-timeline: scroll()"), note: "Ticker / progress effects" },
        { label: "Container queries", on: CSS.supports("container-type: inline-size"), note: "Component-level responsive" },
        { label: "CSS nesting", on: CSS.supports("selector(&)"), note: "Cleaner component CSS" },
        { label: "@scope", on: CSS.supports("at-rule(@scope)"), note: "Scoped component styles" },
        { label: "Anchor positioning", on: CSS.supports("anchor-name: --a"), note: "Popover placement" },
        { label: "Popover API", on: HTMLElement.prototype.hasOwnProperty("popover"), note: "Light-dismiss menus" },
        { label: "<dialog>", on: typeof HTMLDialogElement === "function", note: "Modals & search" },
        { label: ":has()", on: CSS.supports("selector(:has(*))"), note: "Parent-state styling" },
        { label: "Navigation API", on: !!window.navigation, note: "Modern SPA routing" },
        { label: "Web Animations API", on: !!Element.prototype.animate, note: "JS-driven motion" },
        { label: "Canvas 2D", on: !!document.createElement("canvas").getContext, note: "Charts / visuals" },
        { label: "Clipboard API", on: !!navigator.clipboard, note: "Copy voucher codes" },
        { label: "localStorage", on: (() => { try { localStorage.setItem("_t", "1"); localStorage.removeItem("_t"); return true; } catch { return false; } })(), note: "Stash & agent prefs" }
      ];
      const grid = $("#cap-grid");
      grid.replaceChildren();
      checks.forEach(c => {
        const el = document.createElement("div");
        el.className = "cap-item";
        el.innerHTML = `
          <span class="cap-dot ${c.on ? "on" : "off"}" aria-hidden="true"></span>
          <div>
            <strong>${c.label}</strong>
            <span class="text-muted"> — ${c.on ? "available" : "unavailable"}</span>
            <p class="text-xs text-muted">${c.note}</p>
          </div>`;
        grid.append(el);
      });
    }

    /* ========== SEARCH ========== */
    function runSearch(q) {
      const results = $("#search-results");
      results.replaceChildren();
      if (!q.trim()) {
        results.textContent = "Type to search categories, tools and deals…";
        return;
      }
      const ql = q.toLowerCase();
      const hits = [
        ...CATEGORIES.filter(c => c.name.toLowerCase().includes(ql) || c.blurb.toLowerCase().includes(ql) || c.tags.some(t => t.includes(ql))),
        ...QUICK_WINS.filter(w => w.title.toLowerCase().includes(ql) || w.desc.toLowerCase().includes(ql))
      ];
      if (!hits.length) {
        results.textContent = "No matches.";
        return;
      }
      hits.slice(0, 12).forEach(h => {
        const a = document.createElement("button");
        a.type = "button";
        a.className = "btn btn-ghost";
        a.style.width = "100%";
        a.style.justifyContent = "flex-start";
        a.textContent = h.name || h.title;
        a.addEventListener("click", () => {
          $("#search-dialog").close();
          if (h.id) {
            navigate("categories");
            openCategory(h);
          } else navigate(h.route || "home");
        });
        results.append(a);
      });
    }

    /* ========== SAVINGS COUNTER ========== */
    function animateCounter() {
      const el = $("#savings-counter");
      const target = 42890410;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        el.textContent = gbp.format(target);
        return;
      }
      const start = performance.now();
      const dur = 2200;
      function frame(t) {
        const p = Math.min(1, (t - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = gbp.format(Math.round(target * eased));
        if (p < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    /* ========== MOBILE NAV ========== */
    function openMobile() {
      const m = $("#mobile-nav");
      m.hidden = false;
      m.classList.add("open");
      $("#btn-menu").setAttribute("aria-expanded", "true");
    }
    function closeMobile() {
      const m = $("#mobile-nav");
      m.classList.remove("open");
      m.hidden = true;
      $("#btn-menu").setAttribute("aria-expanded", "false");
    }

    /* ========== INIT ========== */
    function init() {
      applyTheme();
      renderQuickWins();
      renderCatFilters();
      renderCategories();
      renderStash();
      renderRoute();
      animateCounter();

      // Seed chat
      addMsg("Hi — I’m Penny AI. Ask about bills, tax codes, NOS or APR comparisons.", "ai");

      // Events
      document.addEventListener("click", (e) => {
        const a = e.target.closest("[data-nav]");
        if (a && a.getAttribute("href")?.startsWith("#")) {
          e.preventDefault();
          navigate(a.getAttribute("href").slice(1));
        }
      });

      window.addEventListener("hashchange", renderRoute);
      window.addEventListener("popstate", renderRoute);

      $("#btn-theme").addEventListener("click", () => {
        const order = ["system", "light", "dark"];
        const i = order.indexOf(state.theme);
        state.theme = order[(i + 1) % order.length];
        applyTheme();
        notify();
        toast(`Theme: ${state.theme}`);
      });

      $("#btn-menu").addEventListener("click", openMobile);
      $("#btn-menu-close").addEventListener("click", closeMobile);

      $("#btn-stash").addEventListener("click", () => {
        renderStash();
        $("#stash-drawer").classList.add("open");
        $("#drawer-backdrop").classList.add("open");
        $("#stash-drawer").setAttribute("aria-hidden", "false");
      });
      $("#btn-stash-close").addEventListener("click", closeDrawer);
      $("#drawer-backdrop").addEventListener("click", closeDrawer);
      function closeDrawer() {
        $("#stash-drawer").classList.remove("open");
        $("#drawer-backdrop").classList.remove("open");
        $("#stash-drawer").setAttribute("aria-hidden", "true");
      }

      $("#btn-search").addEventListener("click", () => {
        $("#search-dialog").showModal();
        $("#search-input").value = "";
        $("#search-results").textContent = "";
        $("#search-input").focus();
      });
      $("#search-close").addEventListener("click", () => $("#search-dialog").close());
      $("#search-input").addEventListener("input", (e) => runSearch(e.target.value));
      document.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "k") {
          e.preventDefault();
          $("#btn-search").click();
        }
        if (e.key === "Escape") {
          closeMobile();
          closeDrawer();
        }
      });

      $$("#habit-toggles .habit-toggle").forEach(b => {
        b.addEventListener("click", () => {
          const on = b.getAttribute("aria-pressed") === "true";
          b.setAttribute("aria-pressed", on ? "false" : "true");
          updateHabits();
        });
      });
      updateHabits();

      // Calc tabs
      $$("[data-calc]").forEach(tab => {
        tab.addEventListener("click", () => {
          $$("[data-calc]").forEach(t => t.setAttribute("aria-selected", "false"));
          tab.setAttribute("aria-selected", "true");
          $$(".calc-panel").forEach(p => p.classList.remove("active"));
          $(`#calc-${tab.dataset.calc}`).classList.add("active");
          updateAllCalcs();
        });
      });
      ["pd-amount", "pd-days", "pd-apr", "pd-cu"].forEach(id => $(`#${id}`)?.addEventListener("input", paydayCalc));
      ["tax-salary", "tax-pension", "tax-code", "tax-student"].forEach(id => $(`#${id}`)?.addEventListener("input", taxCalc));
      ["cp-monthly", "cp-return"].forEach(id => $(`#${id}`)?.addEventListener("input", compoundCalc));

      // Chat
      $$("[data-prompt]").forEach(b => {
        b.addEventListener("click", () => handlePrompt(b.dataset.prompt));
      });
      $("#chat-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const q = $("#chat-input").value.trim();
        if (!q) return;
        $("#chat-input").value = "";
        handlePrompt(q);
      });

      $("#btn-sim-ext").addEventListener("click", simExtension);
      $("#btn-notify-ios").addEventListener("click", () => toast("We’ll notify you when the iOS app ships"));
      $("#btn-notify-android").addEventListener("click", () => toast("We’ll notify you when the Android app ships"));

      $("#cat-dialog-close").addEventListener("click", () => $("#cat-dialog").close());
      $("#cat-dialog").addEventListener("click", (e) => {
        if (e.target === $("#cat-dialog")) $("#cat-dialog").close();
      });
    }

    init();
