const app = {
    currentPage: 'home',
    dom: {},
    data: {},
    get baseUrl() { return DomainController.url('php/'); },

    url(endpoint) {
        const cleanEndpoint = String(endpoint).replace(/^\/+/, '');
        const fullUrl = `${this.baseUrl}${cleanEndpoint}`;
        this.dBug('URL', fullUrl);
        return fullUrl;
    },

    setDom(key, val) {
        this.dom[key] = val;
    },

    getDom(page) {
        return this.dom[page];
    },

    setPage(page) {
        this.currentPage = page;
        console.log({ currentPage: page });
    },

    init() {
        const start = window.location.hash === '#login' ? 'login' : 'home';
        if (start === 'login') history.replaceState(null, '', '/');
        void this.getPage(start);
        this.gotoPage();
        // The login page reads its own status, including one-time error messages.
        if (start !== 'login') void this.greet();
    },

    async getPage(page) {
        this.setPage(page);
        const container = this.el('app');
        if (!container) return;

        try {
            const template = `/views/pages/${encodeURIComponent(page)}.html`;
            this.dBug('Template', template);
            const res = await fetch(template);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            container.innerHTML = await res.text();
            this.setDom(page, this.el(page));
            this.navigation();
        } catch (error) {
            console.error(`Failed to load page: ${page}`, error);
        }
    },

    gotoPage() {
        document.addEventListener('click', (event) => {
            const target = event.target.closest('[data-page]');
            if (!target) return;
            event.preventDefault();
            const page = target.getAttribute('data-page');
            if (page) void this.getPage(page);
        });
    },

    async request(url, options = {}) {
        try {
            const res = await fetch(url, options);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error(`Failed request to URL: ${url}`, error);
            return null;
        }
    },

    el(id) {
        return document.getElementById(id);
    },

    get(endpoint) {
        return this.request(this.url(endpoint));
    },

    async post(endpoint, data) {
        const targetUrl = this.url(endpoint);
        try {
            const res = await fetch(targetUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error(`Failed to post to URL: ${endpoint}`, error);
            return { success: false, error: error.message };
        }
    },

    item(tag, className = '', text = '') {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text) el.textContent = text;
        return el;
    },

    dBug(key, val) {
        console.log({ key, value: val });
    },

    loadingSpinner(label = 'Thinking…') {
        const wrapper = this.item('div', 'loading-spinner-wrapper');
        wrapper.style.display = 'inline-flex';
        wrapper.style.alignItems = 'center';
        wrapper.style.gap = '0.5rem';
        wrapper.style.fontFamily = 'var(--font-mono)';
        wrapper.style.fontSize = '0.85rem';
        wrapper.style.color = 'var(--accent-cyan)';

        const spinnerSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        spinnerSvg.setAttribute('width', '16');
        spinnerSvg.setAttribute('height', '16');
        spinnerSvg.setAttribute('viewBox', '0 0 24 24');
        spinnerSvg.setAttribute('fill', 'none');
        spinnerSvg.setAttribute('stroke', 'currentColor');
        spinnerSvg.setAttribute('stroke-width', '2');
        spinnerSvg.style.animation = 'spin 1s linear infinite';

        spinnerSvg.innerHTML = `
            <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
            <path d="M12 2 a10 10 0 0 1 10 10" stroke="currentColor"></path>
        `;

        const textSpan = this.item('span', 'spinner-label', label);
        wrapper.appendChild(spinnerSvg);
        wrapper.appendChild(textSpan);

        return wrapper;
    },
    // Shows one alert in #flash. type: info, success or error. link: { text, page }.
    flash(msg, type = 'info', link = null) {
        const box = this.el('flash');
        if (!box) return;
        if (!msg) return box.replaceChildren();

        const alert = this.item('div', `alert alert-${type}`, msg);
        alert.setAttribute('role', type === 'error' ? 'alert' : 'status');
        if (link) {
            const a = this.item('a', '', link.text);
            a.href = '#';
            a.dataset.page = link.page; // handled by gotoPage()
            alert.append(' ', a);
        }
        const close = this.item('button', 'alert-close', '×');
        close.type = 'button';
        close.setAttribute('aria-label', 'Dismiss');
        close.onclick = () => alert.remove();
        alert.append(close);
        box.replaceChildren(alert);
    },

    // The PHP session decides who is signed in.
    async greet() {
        const res = await this.get('auth/status');
        if (!res?.authenticated || !res.user) return;
        const name = res.user.display_name || res.user.email;
        this.flash(`Signed in as ${name}.`, 'success', { text: 'View profile', page: 'profile' });
    },
};
