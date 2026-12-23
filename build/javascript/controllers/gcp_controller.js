const GcpController = {
    services: {},
    service: '',
    drafts: {}, // parameters typed per service and action
    armed: false,

    index() {
        const root = app.el('gcp');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        app.el('gcp-services').addEventListener('click', (e) => {
            const tab = e.target.closest('[data-gcp-service]');
            if (tab) this.selectService(tab.dataset.gcpService);
        });
        app.el('gcp-action').addEventListener('change', () => this.loadDraft());
        app.el('gcp-params').addEventListener('input', (e) => {
            this.drafts[this.draftKey()] = e.target.value;
            this.disarm();
        });
        app.el('gcp-form').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.run();
        });

        void this.load();
    },

    async request(endpoint, body) {
        try {
            const res = await fetch(app.url(endpoint), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json(); // keeps the server's error body on 4xx/5xx
        } catch (error) {
            return { success: false, code: 'REQUEST_FAILED', error: error.message };
        }
    },

    async load() {
        this.setStatus('Loading services…');
        const res = await this.request('gcp/services');
        if (!res.success) {
            this.setStatus(`Could not load services. ${res.code}: ${res.error}`, true);
            return;
        }
        this.services = res.services;

        app.el('gcp-services').replaceChildren(...Object.keys(this.services).map((name) => {
            const button = app.item('button', '', name);
            button.type = 'button';
            button.dataset.gcpService = name;
            return button;
        }));
        this.setStatus('');
        this.selectService(this.services[this.service] ? this.service : Object.keys(this.services)[0]);
    },

    selectService(service) {
        if (!service) return;
        this.service = service;

        app.el('gcp-services').querySelectorAll('button').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.gcpService === service));
        });
        app.el('gcp-action').replaceChildren(...this.services[service].map((name) => {
            const option = app.item('option', '', name);
            option.value = name;
            return option;
        }));
        app.el('gcp-run').disabled = false;
        app.el('gcp-output').textContent = 'Run an action to see the response.';
        this.setStatus('');
        this.loadDraft();
    },

    draftKey() {
        return `${this.service}.${app.el('gcp-action').value}`;
    },

    loadDraft() {
        app.el('gcp-params').value = this.drafts[this.draftKey()] ?? '';
        this.disarm();
    },

    parseParams() {
        const text = app.el('gcp-params').value.trim();
        if (!text) return {};
        try {
            const value = JSON.parse(text);
            return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
        } catch {
            return null;
        }
    },

    async run() {
        const service = this.service;
        const action = app.el('gcp-action').value;
        const button = app.el('gcp-run');
        const params = this.parseParams();

        if (!params) {
            this.setStatus('Parameters must be a JSON object, such as {"name": "demo"}.', true);
            return;
        }
        if (/delete|terminate|remove|purge/i.test(action) && !this.armed) {
            this.armed = true;
            button.textContent = `Confirm ${action}`;
            return;
        }
        this.disarm();
        button.disabled = true;
        this.setStatus(`Running ${action}…`);

        const res = await this.request('gcp/request', { service, action, params });
        button.disabled = false;
        if (service !== this.service) return; // tab changed while waiting

        this.setStatus(res.success ? `${action} succeeded.` : `${res.code}: ${res.error}`, !res.success);
        app.el('gcp-output').textContent = JSON.stringify(res.success ? res.data : res, null, 2);
    },

    disarm() {
        this.armed = false;
        const button = app.el('gcp-run');
        if (button) button.textContent = 'Run action';
    },

    setStatus(text, isError = false) {
        const status = app.el('gcp-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};