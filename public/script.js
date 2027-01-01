const DomainController = {
    override: null,

    // Get: host() returns the host and port, like $_SERVER['HTTP_HOST'].
    // Set: host('example.test:8080') overrides it, host(null) resets it.
    host(value) {
        if (value !== undefined) this.override = value;
        return this.override ?? window.location.host;
    },

    // Full URL on the current host, using the page's protocol (http or https).
    url(path = '') {
        return `${window.location.protocol}//${this.host()}/${String(path).replace(/^\/+/, '')}`;
    }
};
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

app.routes = function() {
    console.log({'routes': this.currentPage});
};

app.navigation = function() {

const pages = {
        webpack: () => WebpackController.index(),
        jquery: () => JqueryController.index(),
        sass: () => SassController.index(),
        nurelic: () => NurelicController.index(),
        prometheus: () => PrometheusController.index(),
        grafana: () => GrafanaController.index(),
        unity: () => UnityController.index(),
        twilio: () => TwilioController.index(),
        zoho: () => ZohoController.index(),
        ajbell: () => AjbellController.index(),
        sendgrid: () => SendgridController.index(),
        nodejs: () => NodejsController.index(),
        users: () => UsersController.index(),
        testcases: () => TestcasesController.index(),
        dockerfile: () => DockerfileController.index(),
        bake: () => BakeController.index(),
        profile: () => ProfileController.index(),
        home: () => HomeController.init(),
        ai: () => AiController.index(),
        articles: () => ArticlesController.index(),
        agent: () => AgentController.index(),
        chat: () => ChatController.index(),
        phd: () => PhdController.init(),
        jobs: () =>JobApplyController.index(),
        audio: () =>AudioController.index(),
        hcm: () =>HcmController.index(),
        grok: () =>GrokController.init(),
        oracle: () =>OracleController.init(),
        modules: () => ModulesController.init(),
        aws: () => AwsController.index(),
        gcp: () => GcpController.index(),
        typescript: () => TypescriptController.index(),
        go: () => GoController.index(),
        rust: () => RustController.index(),
        kubernetes: () => KubernetesController.index(),
        boomi: () => BoomiController.index(),
        docker: () => DockerController.index(),
        java: () => JavaController.index(),
        kotlin: () => KotlinController.index(),
        react: () => ReactController.index(),
        azure: () => AzureController.index(),
        python: () => PythonController.index(),
        login: () => LoginController.index(),
        agentic: () => AgenticController.index(),
        kafka: () => KafkaController.index(),

    };

    // A page with no route may be a module baked since the last build.
    if (!pages[this.currentPage]) void BakedModules.open(this.currentPage);

    for (const page in pages) {
        if (this.currentPage === page && typeof pages[page] === 'function') {
            pages[page]();
            break;
        }
    }

};

// Builds one labelled control from a field definition.
const buildField = (field) => {
    const label = app.item('label', field.type === 'checkbox' ? 'crud-check' : '');
    const tag = ['textarea', 'select'].includes(field.type) ? field.type : 'input';
    const input = app.item(tag);
    input.name = field.name;
    input.required = Boolean(field.required);
    if (tag === 'input') input.type = field.type;
    if (field.type === 'number') input.step = 'any';
    (field.options ?? []).forEach((value) => {
        const option = app.item('option', '', value);
        option.value = value;
        input.append(option);
    });
    if (field.type === 'checkbox') label.append(input, field.label);
    else label.append(field.label, input);
    return label;
};

const readField = (input) => input.type === 'checkbox' ? input.checked : input.value.trim();

const apiCall = async (path, body) => {
    try {
        const res = await fetch(app.url(path), body ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        } : undefined);
        return await res.json();
    } catch (error) {
        return { ok: false, error: error.message };
    }
};

const setStatus = (id, text, isError = false) => {
    const status = app.el(id);
    status.textContent = text;
    status.classList.toggle('is-error', isError);
};

// The list, add and delete screen used by every baked module.
const createCrudController = (slug, fields) => ({
    fields,

    index() {
        const form = app.el(`${slug}-form`);
        if (!form || form.dataset.bound) return;
        form.dataset.bound = '1';

        const save = app.item('button', '', 'Save');
        save.type = 'submit';
        form.replaceChildren(...this.fields.map(buildField), save);
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            save.disabled = true;
            const body = Object.fromEntries(this.fields.map((f) => [f.name, readField(form.elements.namedItem(f.name))]));
            const res = await apiCall(`${slug}/save`, body);
            save.disabled = false;
            setStatus(`${slug}-status`, res.ok ? 'Saved.' : res.error, !res.ok);
            if (!res.ok) return;
            form.reset();
            await this.refresh();
        });
        void this.refresh();
    },

    async refresh() {
        const res = await apiCall(`${slug}/list`);
        if (!res.ok) return setStatus(`${slug}-status`, res.error, true);

        const rows = res.data.map((row) => {
            const text = this.fields.map((f) => `${f.label}: ${row[f.name] ?? ''}`).join(' | ');
            const li = app.item('li', '', `${text} `);
            const button = app.item('button', '', 'Delete');
            button.type = 'button';
            button.onclick = async () => {
                if (!button.dataset.armed) {
                    button.dataset.armed = '1';
                    button.textContent = 'Confirm delete';
                    return;
                }
                const gone = await apiCall(`${slug}/delete`, { id: row.id });
                if (!gone.ok) return setStatus(`${slug}-status`, gone.error, true);
                await this.refresh();
            };
            li.append(button);
            return li;
        });
        if (!rows.length) rows.push(app.item('li', '', 'Nothing saved yet.'));
        app.el(`${slug}-list`).replaceChildren(...rows);
    }
});

const BakeController = {
    // The bake form is generated from these two arrays.
    fields: [
        { name: 'slug', label: 'Module name (lowercase, e.g. notes)', type: 'text', required: true },
        { name: 'title', label: 'Title', type: 'text', required: true },
        { name: 'tag', label: 'Tag', type: 'text', required: true }
    ],
    columns: [
        { name: 'name', label: 'Field name', type: 'text', required: true },
        { name: 'label', label: 'Label', type: 'text' },
        { name: 'type', label: 'Type', type: 'select', options: ['text', 'textarea', 'number', 'email', 'date', 'checkbox'] },
        { name: 'required', label: 'Required', type: 'checkbox' }
    ],

    index() {
        const form = app.el('bake-form');
        if (!form || form.dataset.bound) return;
        form.dataset.bound = '1';

        app.el('bake-meta').replaceChildren(...this.fields.map(buildField));
        app.el('bake-add').addEventListener('click', () => this.addRow());
        const button = app.el('bake-run');
        const disarm = () => {
            delete button.dataset.armed;
            button.textContent = 'Bake module';
        };
        form.addEventListener('input', disarm);
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!button.dataset.armed) {
                button.dataset.armed = '1';
                button.textContent = 'Confirm: create files and table';
                return;
            }
            disarm();
            button.disabled = true;
            const body = Object.fromEntries(this.fields.map((f) => [f.name, readField(form.elements.namedItem(f.name))]));
            body.fields = [...app.el('bake-rows').children].map((row) => Object.fromEntries(
                this.columns.map((c) => [c.name, readField(row.querySelector(`[name="${c.name}"]`))])
            ));
            const res = await apiCall('bake/save', body);
            button.disabled = false;
            setStatus('bake-status', res.ok ? `Baked ${res.data.slug}. ${res.data.next}` : res.error, !res.ok);
            if (res.ok) await this.refresh();
        });
        this.addRow();
        void this.refresh();
    },

    addRow() {
        const row = app.item('div', 'bake-row');
        const remove = app.item('button', '', 'Remove');
        remove.type = 'button';
        remove.onclick = () => row.remove();
        row.append(...this.columns.map(buildField), remove);
        app.el('bake-rows').append(row);
    },

    async refresh() {
        const res = await apiCall('bake/list');
        if (!res.ok) return setStatus('bake-status', res.error, true);
        app.el('bake-history').replaceChildren(...res.data.map((b) =>
            app.item('li', '', `${b.title} (${b.slug}), ${b.created_at}`)));
    }
};

// Shows and runs baked modules that are not in script.js yet.
const BakedModules = {
    async records() {
        const res = await apiCall('bake/list');
        return res.ok ? res.data : []; // empty when not signed in as an admin
    },

    // Returns the baked cards whose page is not already in the list.
    async missing(links) {
        const known = new Set(links.map((link) => link.datapage));
        return (await this.records())
            .filter((b) => !known.has(b.slug))
            .map((b) => ({ datapage: b.slug, tag: b.tag, title: b.title, route: b.slug }));
    },

    async open(page) {
        if (!app.el(`${page}-form`)) return;
        const bake = (await this.records()).find((b) => b.slug === page);
        if (bake && app.currentPage === page) createCrudController(page, JSON.parse(bake.fields)).index();
    }
};

const RenderController = {
    prefs: [
        { value: '', label: '-- Select Pref --', badge: 'No Pref' },
        { value: 'phd', label: 'PhD', badge: 'PhD' },
        { value: 'php', label: 'PHP', badge: 'PHP' },
        { value: 'portfolio', label: 'PORTFOLIO', badge: 'PORTFOLIO' },
        { value: 'vacancies', label: 'VACANCIES', badge: 'VACANCIES' },
        { value: 'startup', label: 'STARTUP', badge: 'STARTUP' }
    ],

    async index(page, url) {
        app.dBug('RenderController', 'index() start', { page, url });
        const container = app.getDom(page);
        if (!container) {
            app.dBug('RenderController', 'index() container not found', page);
            return;
        }

        const existing = container.querySelector('.' + page + '-records');
        if (existing) existing.remove();

        const wrapper = app.item('div', page + '-records');
        container.appendChild(wrapper);

        const spinner = app.loadingSpinner('Loading records...');
        wrapper.appendChild(spinner);

        const result = await app.get(url);
        wrapper.innerHTML = '';

        const records = result?.records || result?.data || [];
        app.dBug('RenderController', 'index() records fetched', { count: records.length, url });

        if (records.length === 0) {
            this.renderEmpty(wrapper);
        } else {
            this.renderRecords(wrapper, records);
        }
    },

    renderEmpty(container) {
        app.dBug('RenderController', 'renderEmpty()');
        this.menu(container);
        container.appendChild(app.item('p', 'text-muted', 'No records found.'));
    },

    formatPref(pref) {
        const key = String(pref ?? '').trim().toLowerCase();
        const found = this.prefs.find(item => item.value === key);
        return found ? found.badge : (key ? key.toUpperCase() : 'No Pref');
    },

    createPref(selectedValue = '', select = app.el('pref')) {
        if (!select) {
            console.warn('RenderController.createPref: pref select element not found.');
            return;
        }

        const target = String(selectedValue ?? '').trim().toLowerCase();
        select.innerHTML = '';

        this.prefs.forEach(item => {
            const option = app.item('option', 'render-form-input render-option', item.label);
            option.value = item.value;
            option.selected = item.value === target;
            select.appendChild(option);
        });

        select.value = target;
    },

    createValueElement(record) {
        const text = String(record.description || JSON.stringify(record)).trim();
        const label = String(record.link || text).trim();
        const isUrl = /^https?:\/\/\S+$/i.test(text);

        if (isUrl) {
            const link = app.item('a', 'metric-value', label);
            link.href = text;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            return link;
        }

        return app.item('span', 'metric-value', text);
    },

    renderRecords(container, records) {
        app.dBug('RenderController', 'renderRecords()', { count: records.length });
        this.createForm(container);
        this.menu(container);

        records.forEach((record, index) => {
            const metricItem = app.item('div', 'metric-item');

            const labelSpan = app.item('span', 'metric-label', 'Edit');
            labelSpan.setAttribute('style', 'cursor:pointer');
            labelSpan.onclick = () => {
                app.dBug('RenderController', 'labelSpan clicked', { index, id: record?.id });
                this.editRecords?.(record);
            };

            const prefSpan = app.item('span', 'metric-pref', this.formatPref(record?.pref));
            const valueEl = this.createValueElement(record);

            metricItem.appendChild(labelSpan);
            metricItem.appendChild(prefSpan);
            metricItem.appendChild(valueEl);

            container.appendChild(metricItem);
        });
    },

    createForm(container) {
        const form = app.item('div', 'render-form');

        const fields = [
            { label: 'Title', type: 'input', inputType: 'text', name: 'title', placeholder: 'Enter todo title...' },
            { label: 'Description', type: 'textarea', name: 'description', placeholder: 'Enter todo details...' },
            { label: 'Pref', type: 'select', id: 'pref', name: 'pref', placeholder: 'Pref...' }
        ];

        fields.forEach(field => {
            const group = app.item('div', 'render-form-group');
            group.appendChild(app.item('label', 'render-form-label', field.label));

            let input;
            if (field.type === 'select') {
                input = app.item('select', 'render-form-input render-select');
            } else if (field.type === 'textarea') {
                input = app.item('textarea', 'render-form-input render-textarea');
                input.rows = 3;
            } else {
                input = app.item('input', 'render-form-input');
                input.type = field.inputType || 'text';
            }

            if (field.id) input.id = field.id;
            input.name = field.name;
            input.placeholder = field.placeholder;
            group.appendChild(input);
            form.appendChild(group);
        });

        const submitBtn = app.item('button', 'render-submit-btn', 'Save Record');
        submitBtn.type = 'button';
        submitBtn.onclick = () => this.create();
        form.appendChild(submitBtn);

        container.appendChild(form);
        this.createPref('', form.querySelector('[name="pref"]'));
        return container;
    },

    menu(container) {
        const menuBar = app.item('div', 'render-menu-bar');

        const menuItems = [
            { title: 'Update', action: () => this.update() },
            { title: 'Delete', action: () => this.delete() },
            { title: 'Previous', action: () => this.previous() },
            { title: 'Next', action: () => this.next() }
        ];

        menuItems.forEach(item => {
            const btn = app.item('button', 'render-menu-btn', item.title);
            btn.type = 'button';
            btn.onclick = item.action;
            menuBar.appendChild(btn);
        });

        container.appendChild(menuBar);
        return container;
    },

    async create() {
        app.dBug('RenderController', 'create()');

        const form = document.querySelector('.render-form');
        if (!form) return;

        const submitBtn = form.querySelector('.render-submit-btn');
        const payload = {
            title: form.querySelector('[name="title"]')?.value.trim() || '',
            description: form.querySelector('[name="description"]')?.value.trim() || '',
            pref: form.querySelector('[name="pref"]')?.value.trim() || ''
        };

        if (!payload.title) {
            alert('Please enter a title.');
            return;
        }

        if (submitBtn) submitBtn.disabled = true;
        const spinner = app.loadingSpinner('Saving...');
        form.appendChild(spinner);

        try {
            const result = await app.post('todo/create', payload);
            if (result?.success) {
                await this.read();
            } else {
                alert(result?.error || 'Unable to save record.');
            }
        } catch (error) {
            console.error(error);
            alert('Unable to save record.');
        } finally {
            if (spinner.isConnected) spinner.remove();
            if (submitBtn?.isConnected) submitBtn.disabled = false;
        }
    },

    async read() {
        app.dBug('RenderController', 'read()');

        const container = app.getDom('home');
        if (container) {
            container.innerHTML = '';
            await this.index('home', 'todo/read');
        }
    },

    async update() { app.dBug('RenderController', 'update()'); },
    async delete() { app.dBug('RenderController', 'delete()'); },
    async previous() { app.dBug('RenderController', 'previous()'); },
    async next() { app.dBug('RenderController', 'next()'); }
};
const HomeController = Object.assign(Object.create(RenderController), {
    // init() {
    //     this.records();
    // },

    init() {
        this.records();
    },

    // The PHP session decides who is signed in; nothing is kept in the browser.
    async showUser() {
        const res = await LoginController.call('status');
        const root = app.el('home');
        if (!root || !res.ok || !res.authenticated || !res.user) return;

        root.querySelector('#home-user')?.remove();
        const note = app.item('p', '', `Signed in as ${res.user.display_name || res.user.email}.`);
        note.id = 'home-user';
        root.prepend(note);
    },

    async records() {
        this._clearEditState();
        await this.index('home', 'todo/read');
    },

    async update() {
        return this._submitUpdate(this._ensureForm());
    },

    editRecords(record) {
        if (!record?.id) return;

        const form = this._ensureForm();
        if (!form) return;

        this.editingId = record.id;
        this._populateForm(form, record);
        this._setSubmitAction(form, 'Update Record', () => this._submitUpdate(form));
        this._ensureCancelButton(form);
    },

    async _submitUpdate(form) {
        if (!this.editingId) {
            alert('Please select a record to update first.');
            return;
        }
        if (!form) return;
        
        const payload = this._readFormPayload(form, { id: this.editingId });
                app.dBug('_submitUpdate()',{payload:payload});

        if (!payload.title) {
            alert('Title is required.');
            return;
        }

        const btn = form.querySelector('.render-submit-btn');
        if (btn) btn.disabled = true;

        const spinner = app.loadingSpinner('Updating...');
        form.appendChild(spinner);

        try {
            const res = await app.post('todo/update', payload);
            app.dBug('todo/update', { res });
            if (res?.success) {
                await this.records();
            } else {
                alert(res?.error || 'Unable to update record.');
            }
        } catch (error) {
            console.error(error);
            alert('Unable to update record.');
        } finally {
            if (spinner.isConnected) spinner.remove();
            if (btn?.isConnected) btn.disabled = false;
        }
    },

    _ensureForm() {
        const wrapper = app.getDom('home')?.querySelector('.home-records');
        if (!wrapper) return null;
        return wrapper.querySelector('.render-form') || this.createForm(wrapper).querySelector('.render-form');
    },

    _populateForm(form, record) {
        const title = form.querySelector('[name="title"]');
        const description = form.querySelector('[name="description"]');
        const pref = form.querySelector('[name="pref"]');

        if (title) title.value = record.title ?? '';
        if (description) description.value = record.description ?? '';
        // if (pref) this.createOption(pref, record.pref ?? '');
        if (pref) this.createPref(record.pref ?? '', pref);
        title?.focus();
    },

    _readFormPayload(form, extra = {}) {
        return {
            ...extra,
            title: form.querySelector('[name="title"]')?.value.trim() || '',
            description: form.querySelector('[name="description"]')?.value.trim() || '',
            pref: form.querySelector('[name="pref"]')?.value.trim() || ''
        };
    },

    _setSubmitAction(form, label, handler) {
        const btn = form.querySelector('.render-submit-btn');
        if (!btn) return;
        btn.textContent = label;
        btn.onclick = handler;
    },

    _ensureCancelButton(form) {
        let cancel = form.querySelector('.render-cancel-btn');
        if (!cancel) {
            cancel = app.item('button', 'render-cancel-btn', 'Cancel');
            cancel.type = 'button';
            form.querySelector('.render-submit-btn')?.after(cancel);
        }
        cancel.onclick = () => this.records();
    },

    _clearEditState() {
        this.editingId = null;
    }
});
const LoginController = {
    mode: 'login',

    index() {
        const root = app.el('login');
        if (!root) return;

        if (!root.dataset.bound) {
            root.dataset.bound = '1';
            root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => this.setMode(b.dataset.mode)));
            root.querySelectorAll('[data-provider]').forEach((b) => b.addEventListener('click', () => void this.startProvider(b.dataset.provider)));
            app.el('auth-form').addEventListener('submit', (e) => { e.preventDefault(); void this.submitAuth(); });
            app.el('profile-form').addEventListener('submit', (e) => { e.preventDefault(); void this.saveProfile(); });
            app.el('auth-logout').addEventListener('click', () => void this.logout());
        }

        this.setMode(this.mode);
        void this.status();
    },

    setMode(mode) {
        this.mode = mode === 'register' ? 'register' : 'login';
        const reg = this.mode === 'register';
        document.querySelectorAll('#login [data-mode]').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === this.mode));
        app.el('auth-name-wrap').classList.toggle('is-hidden', !reg);
        app.el('auth-password').autocomplete = reg ? 'new-password' : 'current-password';
        app.el('auth-terms').required = false; // requireTerms() checks it
        app.el('auth-submit').textContent = reg ? 'Create account' : 'Sign in';
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`auth/${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(body)
            } : { credentials: 'same-origin' });

            const text = await res.text();
            try {
                return JSON.parse(text);
            } catch {
                return { ok: false, error: text || `HTTP ${res.status}` };
            }
        } catch (err) {
            return { ok: false, error: err?.message || 'Network error' };
        }
    },

    async status() {
        const data = await this.call('status');
        if (!data.ok) return this.setStatus(data.error || 'Unable to check session.', true);

        document.querySelectorAll('#login [data-provider]').forEach((b) => b.classList.toggle('is-hidden', !data.providers.includes(b.dataset.provider)));
        if (data.error) this.setStatus(data.error, true);
        if (data.authenticated && data.user) {
            this.showProfile(data.user);
            this.setStatus(`Signed in as ${data.user.email}.`);
        }
        else this.showGuest();
    },

    async startProvider(provider) {
        if (!this.requireTerms()) return;
        const res = await this.call(`${provider}Start`, {
            terms_accepted: app.el('auth-terms').checked,
            marketing_opt_in: app.el('auth-promo').checked
        });
        if (!res.ok || !res.url) return this.setStatus(res.error || 'Unable to start sign-in.', true);
        window.location.assign(res.url);
    },

    showGuest() {
        app.el('auth-guest').classList.remove('is-hidden');
        app.el('auth-profile').classList.add('is-hidden');
    },

    showProfile(u) {
        app.el('auth-guest').classList.add('is-hidden');
        app.el('auth-profile').classList.remove('is-hidden');
        app.el('profile-name').textContent = u.display_name || u.email;
        app.el('profile-email').textContent = `${u.email} (${u.provider})`;
        app.el('profile-name-input').value = u.display_name || '';
        app.el('profile-terms').checked = Boolean(u.terms_accepted);
        app.el('profile-promo').checked = Boolean(u.marketing_opt_in);
    },

    requireTerms() {
        const box = app.el('auth-terms');
        if (box.checked) return true;

        const message = 'Please tick the terms and conditions box first.';
        app.flash(message, 'error');
        this.setStatus(message, true);
        app.el('flash').scrollIntoView({ block: 'nearest' });
        box.addEventListener('change', () => { app.flash(''); this.setStatus(''); }, { once: true });
        return false;
    },

    async submitAuth() {
        if (!this.requireTerms()) return;
        const isReg = this.mode === 'register';
        const payload = {
            email: app.el('auth-email').value.trim(),
            password: app.el('auth-password').value,
            display_name: app.el('auth-name').value.trim(),
            terms_accepted: app.el('auth-terms').checked,
            marketing_opt_in: app.el('auth-promo').checked
        };
        const res = await this.call(isReg ? 'register' : 'login', payload);
        if (!res.ok) return this.setStatus(res.error, true);

        app.el('auth-password').value = '';
        this.showProfile(res.user);
        void app.greet();
        this.setStatus(isReg ? 'Account created.' : 'Signed in.');
    },

    async saveProfile() {
        const res = await this.call('updateProfile', {
            display_name: app.el('profile-name-input').value.trim(),
            terms_accepted: app.el('profile-terms').checked,
            marketing_opt_in: app.el('profile-promo').checked
        });
        if (!res.ok) return this.setStatus(res.error, true);
        this.showProfile(res.user);
        this.setStatus('Profile saved.');
    },

    async logout() {
        await this.call('logout', {});
        this.showGuest();
        app.flash('');
        this.setStatus('Signed out.');
    },

    setStatus(msg, err = false) {
        const el = app.el('auth-status');
        el.textContent = msg;
        el.classList.toggle('is-error', err);
    }
};

const AiConfig = {
  get apiBaseUrl() { return DomainController.url('py'); }
};

const AiController = {
  toolsEndpoint: `${AiConfig.apiBaseUrl}/mcp/tools`,
  executeEndpoint: `${AiConfig.apiBaseUrl}/mcp/execute`,

  index() {
    app.dBug('toolsEndpoint', this.toolsEndpoint);
    app.dBug('executeEndpoint', this.executeEndpoint);
    const form = app.el('ai-prompt-form');
    const input = app.el('ai-prompt-input');
    if (!form || form.dataset.initialized) return;

    form.dataset.initialized = 'true';
    this.bindEvents(form, input);
    this.getModel();
    this.loadToolsDropdown();

    // Load historical messages on startup
    this.loadChatHistory();
  },

  async loadChatHistory(realityId = 1) {
    try {
      const data = await app.get(`chat/history?reality_id=${realityId}`);
      if (data && data.success && Array.isArray(data.records)) {
        const stream = app.el('ai-chat-stream');
        if (stream) stream.innerHTML = ''; // Clear stream before rendering history

        data.records.forEach((record) => {
          const role = record.role === 'user' ? 'user' : 'assistant';
          this.appendMessage(role, app.item('p', '', record.content));
        });

        this.scrollToBottom();
      }
    } catch (error) {
      console.error('Failed to load chat history:', error);
    }
  },

  bindEvents(form, input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handlePromptSubmit(input);
    });

    if (!input) return;

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
    });
  },

  async loadToolsDropdown() {
    const select = app.el('tool-select');
    if (!select) return;

    try {
      const response = await fetch(this.toolsEndpoint);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data.tools) || data.tools.length === 0) {
        throw new Error('No MCP tools available.');
      }

      select.innerHTML = '';

      data.tools.forEach((tool) => {
        const option = app.item('option', '', `${tool.name} — ${tool.description}`);
        option.value = tool.name;
        select.appendChild(option);
      });
    } catch (error) {
      console.error('Failed to load MCP tools:', error);

      select.innerHTML = '';
      const fallback = app.item('option', '', 'MCP tools unavailable');
      fallback.value = '';
      fallback.disabled = true;
      fallback.selected = true;
      select.appendChild(fallback);
    }
  },

  async handlePromptSubmit(input) {
    const prompt = input.value.trim();
    const toolSelect = app.el('tool-select');
    const tool = toolSelect?.value;

    if (!prompt) return;

    // Save the user prompt using ContextController
    if (typeof ContextController !== 'undefined' && ContextController.saveUserPrompt) {
      ContextController.saveUserPrompt(prompt);
    }

    this.appendUserMessage(prompt);
    input.value = '';
    input.style.height = 'auto';

    this.setBusyState(true);
    const loadingMessage = this.appendLoadingMessage();

    if (!loadingMessage) {
      this.setBusyState(false);
      return;
    }

    try {
      if (!tool) {
        throw new Error('No MCP tool is available.');
      }

      const result = await this.executeTool(tool, prompt);
      this.renderAssistantResponse(loadingMessage, tool, prompt, result);
    } catch (error) {
      this.renderError(loadingMessage, error.message);
    } finally {
      this.setBusyState(false);
      this.scrollToBottom();
    }
  },

  async executeTool(tool, prompt) {
    let args = {};
    const cleanPrompt = prompt.trim();

    if (tool === 'himalaya') {
      if (cleanPrompt.startsWith('{') && cleanPrompt.endsWith('}')) {
        try {
          const parsed = JSON.parse(cleanPrompt);
          args = parsed.args || parsed;
        } catch (e) {
          args = { action: 'list', folder: 'INBOX', json: false };
        }
      } else if (/^list(\s+inbox)?$/i.test(cleanPrompt) || cleanPrompt === '') {
        args = { action: 'list', folder: 'INBOX', json: false };
      } else if (/^read\s+/i.test(cleanPrompt)) {
        args = { action: 'read', message_id: cleanPrompt.replace(/^read\s+/i, '').trim() };
      } else if (/^folders?$/i.test(cleanPrompt)) {
        args = { action: 'folders' };
      } else if (/^accounts?$/i.test(cleanPrompt)) {
        args = { action: 'accounts' };
      } else {
        args = { action: 'search', query: cleanPrompt, json: false };
      }
    } else if (tool === 'gmail') {
      if (cleanPrompt.startsWith('{') && cleanPrompt.endsWith('}')) {
        try {
          const parsed = JSON.parse(cleanPrompt);
          args = parsed.args || parsed;
        } catch (e) {
          args = { action: 'list', query: cleanPrompt };
        }
      } else if (cleanPrompt.toLowerCase().startsWith('read ')) {
        args = { action: 'read', query: cleanPrompt.substring(5).trim() };
      } else if (cleanPrompt.toLowerCase() === 'list' || cleanPrompt === '') {
        args = { action: 'list', query: '' };
      } else {
        args = { action: 'search', query: cleanPrompt };
      }
    } else if (tool === 'calculator') {
      args = { expression: prompt };
    } else if (tool === 'stock_quote') {
      args = { ticker: prompt.toUpperCase() };
    } else {
      args = { query: prompt };
    }

    const response = await fetch(this.executeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, args })
    });

    const result = await response.json();
    if (!response.ok || result.status !== 'success') {
      throw new Error(result.error?.message || result.message || 'Tool execution failed.');
    }

    return result.output;
  },

  renderAssistantResponse(messageEl, tool, prompt, output) {
    const content = messageEl.querySelector('.message-content');
    if (!content) return;
    content.innerHTML = '';

    content.appendChild(app.item('div', 'tool-call-badge', `⚡ Executed [${tool}]`));

    if ((tool === 'gmail' || tool === 'himalaya') && output && typeof output === 'object') {
      const textBlock = output.raw_output ?? output.content ?? output.output;
      if (typeof textBlock === 'string') {
        content.appendChild(app.item('pre', 'himalaya-output', textBlock));
        return;
      }
    }

    content.appendChild(app.item('pre', 'tool-output', this.formatToolOutput(tool, output)));
  },

  renderError(messageEl, errorMessage) {
    const content = messageEl.querySelector('.message-content');
    if (!content) return;
    content.innerHTML = '';
    content.appendChild(app.item('p', 'chat-error', `[Error]: ${errorMessage}`));
  },

  getModel() {
    const badge = app.el('model-badge');
    if (badge) badge.textContent = 'qwen2.5:0.5b';
  },

  appendUserMessage(text) {
    return this.appendMessage('user', app.item('p', '', text));
  },

  appendLoadingMessage() {
    const spinner = app.loadingSpinner('Executing MCP tool…');
    return this.appendMessage('assistant', spinner);
  },

  formatToolOutput(tool, output) {
    if (typeof output !== 'object' || output === null) {
      return String(output);
    }

    if (tool === 'calculator' && output.result !== undefined) {
      return String(output.result);
    }

    if (tool === 'stock_quote' && output.price !== undefined) {
      return `${output.ticker}: ${output.price} ${output.currency ?? ''}`.trim();
    }

    return JSON.stringify(output, null, 2);
  },

  appendMessage(role, childNode) {
    const stream = app.el('ai-chat-stream');
    if (!stream) return null;

    const message = app.item('div', `chat-message ${role}-message`);
    const content = app.item('div', 'message-content');

    content.appendChild(childNode);
    message.append(
      app.item('div', 'avatar', role === 'user' ? 'You' : 'AI'),
      content
    );

    stream.appendChild(message);
    this.scrollToBottom();

    return message;
  },

  setBusyState(isBusy) {
    const sendBtn = app.el('ai-send-btn');
    const input = app.el('ai-prompt-input');

    if (sendBtn) sendBtn.disabled = isBusy;
    if (input) input.disabled = isBusy;
  },

  scrollToBottom() {
    const stream = app.el('ai-chat-stream');
    if (stream) stream.scrollTop = stream.scrollHeight;
  }
};

const ArticlesController = {
    index(){
        app.dBug('Controller','ArticlesController');
        //this.init();
    },
    async init() {
        const container = document.getElementById('articles-records');
        if (!container) return;

        try {
            const res = await fetch(app.get('todo/read'));
            const result = await res.json();
            
            container.textContent = '';
            if (result.status === 'success' && result.records.length > 0) {
                const ul = App.item('ul');
                result.records.forEach(item => {
                    const li = App.item('li');
                    li.textContent = item.title || JSON.stringify(item);
                    ul.appendChild(li);
                });
                container.appendChild(ul);
            } else {
                const p = App.item('p');
                p.textContent = 'No records found.';
                container.appendChild(p);
            }
        } catch (err) {
            console.error('Failed to load articles records:', err);
        }
    }
};

const AgentController = {
    nodes: [],
    running: false,

    index() {
        const root = document.getElementById('agent');
        globalThis.app?.dBug?.('AgentController', 'init()');

        if (!root) {
            return;
        }

        this.bindEvents(root);
    },

    bindEvents(root) {
        const dropzone = root.querySelector('#agent-nodes-dropzone');
        const runButton = root.querySelector('#agent-run-btn');
        const clearButton = root.querySelector('#agent-clear-btn');

        if (!dropzone) {
            return;
        }

        // Re-bind palette items cleanly across SPA view remounts
        root.querySelectorAll('.agent-tool-item').forEach((item) => {
            item.ondragstart = (event) => {
                if (this.running) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.setData(
                    'application/json',
                    JSON.stringify({
                        tool: item.dataset.tool,
                        type: item.dataset.type,
                        title: item.textContent.trim()
                    })
                );
            };

            item.onclick = () => {
                if (this.running) return;
                this.addNode({
                    tool: item.dataset.tool,
                    type: item.dataset.type,
                    title: item.textContent.trim()
                });
            };
        });

        dropzone.ondragover = (event) => {
            if (this.running) return;
            event.preventDefault();
            dropzone.classList.add('drag-over');
        };

        dropzone.ondragleave = () => {
            dropzone.classList.remove('drag-over');
        };

        dropzone.ondrop = (event) => {
            if (this.running) return;
            event.preventDefault();
            dropzone.classList.remove('drag-over');

            const raw = event.dataTransfer.getData('application/json')
                || event.dataTransfer.getData('text/plain');

            try {
                this.addNode(JSON.parse(raw));
            } catch (error) {
                console.error('Invalid workflow node data.', error);
            }
        };

        dropzone.onclick = (event) => {
            if (this.running) return;
            const removeButton = event.target.closest('.node-delete');
            if (removeButton) {
                this.removeNode(removeButton.dataset.nodeId);
            }
        };

        dropzone.oninput = (event) => {
            if (this.running) return;
            const input = event.target.closest('.node-query');
            if (input) {
                this.updateQuery(input.dataset.nodeId, input.value);
            }
        };

        if (runButton) {
            runButton.onclick = () => this.runWorkflow();
        }

        if (clearButton) {
            clearButton.onclick = () => this.clearWorkflow();
        }
    },

    addNode(data) {
        if (this.running || !data?.tool) {
            return;
        }

        const root = document.getElementById('agent');
        const dropzone = root?.querySelector('#agent-nodes-dropzone');
        const emptyState = root?.querySelector('#agent-empty-msg');

        if (!dropzone) {
            return;
        }

        if (emptyState) {
            emptyState.hidden = true;
        }

        const nodeId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const node = {
            id: nodeId,
            tool: data.tool,
            type: data.type ?? 'tool',
            title: data.title ?? data.tool,
            query: ''
        };

        this.nodes.push(node);

        const element = document.createElement('div');
        element.className = 'agent-workflow-node';
        element.id = nodeId;

        const title = document.createElement('span');
        title.className = 'node-title';
        title.textContent = `${node.title} (${node.type})`;

        const removeButton = document.createElement('button');
        removeButton.className = 'node-delete';
        removeButton.type = 'button';
        removeButton.dataset.nodeId = nodeId;
        removeButton.textContent = '×';
        removeButton.setAttribute('aria-label', `Remove ${node.title}`);

        const header = document.createElement('div');
        header.className = 'node-header';
        header.append(title, removeButton);

        const inputId = `query_${nodeId}`;
        const label = document.createElement('label');
        label.htmlFor = inputId;
        label.textContent = 'Service Endpoint / Query';

        const input = document.createElement('input');
        input.id = inputId;
        input.type = 'text';
        input.className = 'node-query';
        input.dataset.nodeId = nodeId;
        input.placeholder = `Enter endpoint for ${node.tool}...`;

        const output = document.createElement('pre');
        output.className = 'node-output-preview';
        output.id = `output_${nodeId}`;
        output.textContent = 'Ready for execution...';

        const body = document.createElement('div');
        body.className = 'node-body';
        body.append(label, input, output);

        element.append(header, body);
        dropzone.appendChild(element);

        this.updateMetrics();
    },

    removeNode(nodeId) {
        if (this.running) return;

        this.nodes = this.nodes.filter((node) => node.id !== nodeId);
        const root = document.getElementById('agent');
        root?.querySelector(`#${nodeId}`)?.remove();

        if (this.nodes.length === 0) {
            const emptyState = root?.querySelector('#agent-empty-msg');
            if (emptyState) {
                emptyState.hidden = false;
            }
        }

        this.updateMetrics();
    },

    updateQuery(nodeId, value) {
        if (this.running) return;
        const node = this.nodes.find((item) => item.id === nodeId);
        if (node) {
            node.query = value;
        }
    },

    clearWorkflow() {
        if (this.running) return;

        this.nodes = [];
        const root = document.getElementById('agent');

        root?.querySelectorAll('.agent-workflow-node').forEach((node) => node.remove());

        const emptyState = root?.querySelector('#agent-empty-msg');
        if (emptyState) {
            emptyState.hidden = false;
        }

        this.updateMetrics();

        const status = root?.querySelector('#agent-status-text');
        const execution = root?.querySelector('#exec-status');

        if (status) status.textContent = 'Ready';
        if (execution) execution.textContent = 'Idle';
    },

    updateMetrics() {
        const root = document.getElementById('agent');
        const count = root?.querySelector('#node-count');
        if (count) {
            count.textContent = String(this.nodes.length);
        }
    },

    async runWorkflow() {
        if (this.running) return;

        if (!this.nodes.length) {
            alert('Add at least one tool node before running the workflow.');
            return;
        }

        const root = document.getElementById('agent');
        const execution = root?.querySelector('#exec-status');
        const status = root?.querySelector('#agent-status-text');
        const runBtn = root?.querySelector('#agent-run-btn');
        const clearBtn = root?.querySelector('#agent-clear-btn');

        this.running = true;
        if (runBtn) runBtn.disabled = true;
        if (clearBtn) clearBtn.disabled = true;

        const nodesSnapshot = this.nodes.map((n) => ({ ...n }));
        let failures = 0;

        if (execution) execution.textContent = 'Running...';
        if (status) status.textContent = `Executing ${nodesSnapshot.length} node(s)...`;

        try {
            for (const node of nodesSnapshot) {
                const output = root?.querySelector(`#output_${node.id}`);

                if (output) {
                    output.textContent = 'Executing...';
                    output.classList.remove('success', 'error');
                }

                try {
                    const endpoint = node.query.trim();
                    if (!endpoint) {
                        throw new Error(`Enter an endpoint for ${node.tool}.`);
                    }

                    const response = await fetch('/php/api/index', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Accept': 'application/json'
                        },
                        body: JSON.stringify({
                            service: node.tool,
                            endpoint,
                            method: 'GET'
                        })
                    });

                    const payload = await response.json();

                    if (!response.ok) {
                        throw new Error(payload?.error ?? `HTTP ${response.status}`);
                    }

                    if (output) {
                        output.textContent = JSON.stringify(payload, null, 2);
                        output.classList.add('success');
                    }
                } catch (error) {
                    failures++;
                    console.error(`Workflow node failed: ${node.tool}`, error);

                    if (output) {
                        output.textContent = `Execution failed: ${error.message}`;
                        output.classList.add('error');
                    }
                }
            }
        } finally {
            this.running = false;
            if (runBtn) runBtn.disabled = false;
            if (clearBtn) clearBtn.disabled = false;

            if (execution) {
                execution.textContent = failures ? 'Completed with errors' : 'Completed';
            }

            if (status) {
                status.textContent = `${nodesSnapshot.length - failures} succeeded; ${failures} failed.`;
            }
        }
    }
};
const ContextController = {
   async saveUserPrompt(prompt, realityId = 1) {
      app.dBug('ContextController: Saving user prompt', prompt);
      
      const response = await app.post('chat/save', { 
          prompt: prompt, 
          reality_id: realityId 
      });
      
      app.dBug('ChatController save response', response);
      return response;
   } 
};
const MultiplePromptsController = Object.assign(Object.create(AiController), {
    defaultTool: 'qwen',

    splitPrompt(prompt) {
        if (!prompt || typeof prompt !== 'string') return [];
        return prompt.split(/\s*(?:&&|;|\r?\n)\s*/).map((s) => s.trim()).filter(Boolean);
    },

    inferTool(segment, fallbackTool = this.defaultTool) {
        const lower = segment.toLowerCase();
        if (/^(?:gmail|email|mail|inbox|read\s+\S+|list)$/i.test(lower) || /@[\w.-]+\.\w+/.test(segment)) return 'gmail';
        if (/^(?:calc|calculator)\b/i.test(lower) || (/^[0-9+\-*/().%\s^]+$/.test(segment.trim()) && /[+\-*/^]/.test(segment))) return 'calculator';
        if (/^(?:stock|quote|ticker)\s+[A-Za-z]{1,5}$/i.test(lower)) return 'stock_quote';
        return fallbackTool;
    },

    async _tools(promptOrInput, fallbackTool = this.defaultTool) {
        const raw = typeof promptOrInput === 'string' ? promptOrInput : (promptOrInput?.value ?? '');
        const segments = this.splitPrompt(raw);
        if (!segments.length) return [];

        return Promise.all(segments.map(async (segment, index) => {
            const tool = this.inferTool(segment, fallbackTool);
            const prompt = segment.replace(/^(?:calc|calculator|stock|quote|ticker)\s*:?\s*/i, '').trim();
            app.dBug('MultiplePromptsController task', { index, tool, prompt });
            try {
                const output = await AiController.executeTool.call(this, tool, prompt);
                return { index, tool, prompt, status: 'fulfilled', output };
            } catch (error) {
                app.dBug('MultiplePromptsController task error', error.message);
                return { index, tool, prompt, status: 'rejected', error: error.message };
            }
        }));
    }
});
const ChatController = Object.assign(Object.create(AiController), {
    defaultTool: 'qwen',
    lastMessageId: null,

    // =====================================================================
    // GENERAL HELPERS
    // =====================================================================

    _resolveUrl(path) {
        return typeof app.url === 'function' ? app.url(path) : path;
    },

    async _withToolFallback(fn) {
        const existing = app.el('tool-select');
        let tempSelect = null;

        if (!existing && this.defaultTool) {
            tempSelect = document.createElement('select');
            tempSelect.id = 'tool-select';
            tempSelect.style.display = 'none';

            const opt = document.createElement('option');
            opt.value = this.defaultTool;
            opt.selected = true;

            tempSelect.appendChild(opt);
            document.body.appendChild(tempSelect);
        }

        try {
            return await fn();
        } finally {
            if (tempSelect) tempSelect.remove();
        }
    },

    _bindSubmit(target, input) {
        if (!target) return;

        target.addEventListener('submit', async (event) => {
            event.preventDefault();

            const prompt = input.value;

            app.dBug('ChatController submit', prompt);

            Object.create(MultiplePromptsController)._tools(
                prompt,
                this.defaultTool
            );

            try {
                await this._withToolFallback(
                    () => this.handlePromptSubmit(input)
                );
            } catch (error) {
                app.dBug('ChatController submit ERROR', error.message);

                this.appendMessage(
                    'assistant',
                    app.item('p', 'chat-error', error.message)
                );
            }
        });
    },

    setSavedMessageId(res) {
        const id = res?.message_id ?? res?.id ?? null;

        if (id) {
            this.lastMessageId = id;
        }

        app.dBug('ChatController lastMessageId', this.lastMessageId);

        return this.lastMessageId;
    },

    async saveResponsePref(
        responseText,
        prompt = '',
        messageId = this.lastMessageId
    ) {
        app.dBug('ChatController saveResponsePref', {
            id: messageId,
            pref: responseText,
            prompt
        });

        if (!messageId) return null;

        try {
            const res = await app.post('chat/update', {
                id: messageId,
                pref: responseText
            });

            app.dBug('ChatController chat/update result', res);

            return res;
        } catch (error) {
            app.dBug(
                'ChatController saveResponsePref ERROR',
                error.message
            );

            return null;
        }
    },

    renderSuccess(messageEl, text) {
        app.dBug('ChatController renderSuccess', text);

        const content = messageEl?.querySelector('.message-content');

        if (!content) return;

        content.replaceChildren(
            app.item('p', 'chat-success', text)
        );
    },

    // =====================================================================
    // ORIGINAL SINGLE-TOOL EXECUTION
    // =====================================================================

    async _executeSingleTool(tool, prompt) {
        app.dBug('ChatController executeTool', {
            tool,
            prompt
        });

        try {
            const output = await AiController.executeTool.call(
                this,
                tool,
                prompt
            );

            const text = this.formatToolOutput(tool, output);
            const targetId = this.lastMessageId || 1;

            await this.saveResponsePref(text, prompt, targetId);
            await this.reply(targetId);

            return output;

        } catch (error) {
            app.dBug(
                'ChatController executeTool fallback',
                error.message
            );

            const label = prompt
                ? `Message saved: "${prompt}"`
                : 'Message saved successfully.';

            const targetId = this.lastMessageId || 1;

            await this.saveResponsePref(
                label,
                prompt,
                targetId
            );

            const lastMessage =
                app.el('ai-chat-stream')?.lastElementChild;

            if (lastMessage) {
                this.renderSuccess(lastMessage, label);
                return null;
            }

            throw error;
        }
    },

    // =====================================================================
    // TOOL CHAIN CONFIGURATION
    // =====================================================================

    chainConfig: {
        listPageSize: 20,

        skipSenders: /no-?reply|do-?not-?reply|mailer-daemon/i,

        requireSendConfirmation: true
    },

    // =====================================================================
    // MCP TRANSPORT ADAPTER
    // =====================================================================

    async _callTool(tool, args) {
        app.dBug('ChatController MCP request', {
            tool,
            args
        });

        const raw = await this._withToolFallback(
            () => AiController.executeTool.call(
                this,
                tool,
                JSON.stringify(args)
            )
        );

        const result = this._unwrap(raw);

        app.dBug('ChatController MCP response', result);

        return result;
    },

    _unwrap(value) {
        let current = value;

        for (let i = 0; i < 4; i++) {

            if (typeof current === 'string') {
                try {
                    current = JSON.parse(current);
                } catch (e) {
                    return current;
                }
            }

            if (
                current &&
                typeof current === 'object' &&
                !Array.isArray(current)
            ) {

                if (
                    current.status === 'error' &&
                    current.error
                ) {
                    throw new Error(
                        current.error.message || 'Tool error'
                    );
                }

                if (
                    'output' in current &&
                    (
                        'status' in current ||
                        'tool' in current
                    )
                ) {
                    current = current.output;
                    continue;
                }

                if (
                    Object.keys(current).length === 1 &&
                    'result' in current
                ) {
                    current = current.result;
                    continue;
                }
            }

            break;
        }

        return current;
    },

    // =====================================================================
    // CHAIN PLANNER
    // =====================================================================

    chainRules: [

        // -------------------------------------------------------------
        // 1. SHOW EMAILS
        // -------------------------------------------------------------

        {
            name: 'show-emails',

            match(p) {
                return /\b(show|list|display|get|check|view)\b/i.test(p)
                    && /\b(my\s+)?(emails?|inbox|mail)\b/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'My emails',

                    steps: [
                        {
                            label: 'Retrieve emails',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepListEmails(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 2. READ EMAIL FROM REED AND REPLY
        // -------------------------------------------------------------

        {
            name: 'read-reed-and-reply',

            match(p) {
                return /\b(read|open|check|find)\b/i.test(p)
                    && /\bfrom\s+Reed\b/i.test(p)
                    && /\b(reply|respond|answer)\b/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'Read Reed’s email and reply',

                    steps: [
                        {
                            label: 'Find Reed’s email',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepFindSender(ctx, 'Reed')
                        },

                        {
                            label: 'Read email',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepReadEmail(ctx)
                        },

                        {
                            label: 'Prepare courteous reply',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepReplyCourteously(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 3. GENERAL EMAIL THANK-YOU
        // -------------------------------------------------------------

        {
            name: 'email-thank-you',

            match(p) {
                return /\b(open|check|read|look at|go through)\b[^.]*\b(e-?mails?|inbox|mail)\b/i.test(p)
                    && /\b(reply|respond|answer)\b[^.]*\bthank/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'Email workflow',

                    steps: [
                        {
                            label: 'Open inbox',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepOpenInbox(ctx)
                        },

                        {
                            label: 'Send thank-you',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepSendThankYou(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 4. SECURITY CHECKS
        // -------------------------------------------------------------

        {
            name: 'security-checks',

            match(p) {
                const hasCheckVerb =
                    /\b(check|test|analy[sz]e|audit|scan|assess)\b/i.test(p);

                const hasPassword =
                    /\bpassword\b/i.test(p);

                const hasUrlWord =
                    /\b(url|link|website|site)\b/i.test(p);

                return hasCheckVerb && (
                    Boolean(ChatController._extractUrl(p)) ||
                    Boolean(ChatController._extractPassword(p)) ||
                    (hasPassword && hasUrlWord)
                );
            },

            plan(p, self) {
                const wantsPassword =
                    /\bpassword\b/i.test(p);

                const password = wantsPassword
                    ? self._extractPassword(p)
                    : null;

                const url = self._extractUrl(p);

                const steps = [];

                if (password) {
                    steps.push({
                        label: 'Password check',

                        run: () =>
                            self._stepPasswordCheck(password)
                    });
                }

                if (url) {
                    steps.push({
                        label: 'URL check',

                        run: () =>
                            self._stepUrlCheck(url)
                    });
                }

                const missing = [];

                if (wantsPassword && !password) {
                    missing.push(
                        'the password (e.g. password: MyPass123)'
                    );
                }

                if (
                    /\b(url|link|website|site)\b/i.test(p) &&
                    !url
                ) {
                    missing.push(
                        'the URL (e.g. https://example.com)'
                    );
                }

                if (!steps.length) {
                    return {
                        title: 'Security checks',
                        steps: [],

                        message:
                            `Please include ${missing.join(' and ')}.`
                    };
                }

                return {
                    title: 'Security checks',
                    steps,

                    note: missing.length
                        ? `Skipped: please also include ${missing.join(' and ')}.`
                        : ''
                };
            }
        }
    ],

    // =====================================================================
    // PLAN MATCHING
    // =====================================================================

    planChain(prompt) {
        const text = String(prompt || '');

        for (const rule of this.chainRules) {

            if (rule.match(text)) {
                app.dBug(
                    'ChatController chain matched',
                    rule.name
                );

                return rule.plan(text, this);
            }
        }

        return null;
    },

    // =====================================================================
    // VALUE EXTRACTION
    // =====================================================================

    _extractUrl(text) {
        const direct = String(text).match(
            /\bhttps?:\/\/[^\s"'<>]+|\bwww\.[^\s"'<>]+/i
        );

        const labelled = String(text).match(
            /\b(?:url|link|website|site)\b\s*(?:is\s*|:\s*|=\s*)?(?:this\s+)?(\S+\.\S+)/i
        );

        const found = direct
            ? direct[0]
            : (labelled ? labelled[1] : null);

        return found
            ? found.replace(/[),.;!?]+$/, '')
            : null;
    },

    _extractPassword(text) {
        const m = String(text).match(
            /\bpassword\b\s*(?:strength\s*)?(?:is\s*|:\s*|=\s*)?(?:this\s+|my\s+|the\s+)?("[^"]+"|'[^']+'|\S+)/i
        );

        if (!m) return null;

        const token = m[1].replace(/^["']|["']$/g, '');

        const stop =
            /^(and|or|then|also|check|strength|url|link|this|that|is|for|please|too|as|well|with|again|\?|\.)$/i;

        return stop.test(token) ? null : token;
    },

    // =====================================================================
    // SECURITY TOOL STEPS
    // =====================================================================

    async _stepPasswordCheck(password) {
        const r = await this._callTool('cyber_security', {
            action: 'password_strength',
            value: password
        });

        const findings = Array.isArray(r?.findings)
            ? r.findings.slice(0, 3).join(' ')
            : '';

        return (
            `rated ${r?.rating ?? 'unknown'} ` +
            `(~${r?.estimated_entropy_bits ?? '?'} bits). ${findings}`
        ).trim();
    },

    async _stepUrlCheck(url) {
        const r = await this._callTool('cyber_security', {
            action: 'url_risk',
            value: url
        });

        const reasons = Array.isArray(r?.reasons)
            ? r.reasons.join(' ')
            : '';

        return (
            `${r?.host ?? url} is ` +
            `${r?.risk_level ?? 'unknown'} risk ` +
            `(score ${r?.risk_score ?? '?'}). ${reasons}`
        ).trim();
    },

    // =====================================================================
    // EMAIL TOOL STEPS
    // =====================================================================

    // -------------------------------------------------------------
    // LIST EMAILS
    // -------------------------------------------------------------

    async _stepListEmails(ctx) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        if (!envelopes.length) {
            return 'No emails were returned.';
        }

        ctx.emails = envelopes.map((e) => ({
            raw: e,
            ...this._describeEnvelope(e)
        }));

        return ctx.emails.map((email) => {
            return [
                `ID: ${email.id}`,
                `From: ${email.name || email.address}`,
                `Subject: ${email.subject}`
            ].join(' | ');
        }).join('\n');
    },

    // -------------------------------------------------------------
    // OPEN INBOX
    // -------------------------------------------------------------

    async _stepOpenInbox(ctx) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        const candidate = envelopes
            .map((e) => ({
                raw: e,
                ...this._describeEnvelope(e)
            }))
            .find((e) =>
                e.id &&
                e.address &&
                !this.chainConfig.skipSenders.test(e.address)
            );

        if (!candidate) {
            throw new Error(
                'No replyable email found in the latest messages.'
            );
        }

        ctx.email = candidate;

        return (
            `Latest email is from ` +
            `${candidate.name || candidate.address} - ` +
            `"${candidate.subject}"`
        );
    },

    // -------------------------------------------------------------
    // FIND EMAIL FROM A SPECIFIC SENDER
    // -------------------------------------------------------------

    async _stepFindSender(ctx, senderName) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        const matches = envelopes
            .map((e) => ({
                raw: e,
                ...this._describeEnvelope(e)
            }))
            .filter((e) => {
                if (
                    !e.id ||
                    !e.address ||
                    this.chainConfig.skipSenders.test(e.address)
                ) {
                    return false;
                }

                return (
                    e.name.toLowerCase().includes(senderName.toLowerCase()) ||
                    e.address.toLowerCase().includes(senderName.toLowerCase())
                );
            });

        if (!matches.length) {
            throw new Error(
                `No email from ${senderName} found in the messages returned.`
            );
        }

        if (matches.length > 1) {
            ctx.emailMatches = matches;

            throw new Error(
                `Found ${matches.length} emails from ${senderName}. ` +
                `Please identify the email by its subject or ID before replying.`
            );
        }

        ctx.email = matches[0];

        return (
            `Found "${ctx.email.subject}" from ` +
            `${ctx.email.name || ctx.email.address} ` +
            `(ID ${ctx.email.id})`
        );
    },

    // -------------------------------------------------------------
    // READ INDIVIDUAL EMAIL
    // -------------------------------------------------------------

    async _stepReadEmail(ctx) {
        if (!ctx.email?.id) {
            throw new Error('No email selected to read.');
        }

        const out = await this._callTool('himalaya', {
            action: 'read',
            message_id: String(ctx.email.id),
            folder: 'INBOX'
        });

        ctx.emailBody = typeof out === 'string'
            ? out
            : JSON.stringify(out);

        if (!ctx.emailBody) {
            throw new Error(
                `Email ${ctx.email.id} returned no readable content.`
            );
        }

        return `Successfully read email ID ${ctx.email.id}.`;
    },

    // -------------------------------------------------------------
    // COURTEOUS REPLY TO REED
    // -------------------------------------------------------------

    async _stepReplyCourteously(ctx) {
        const email = ctx.email;

        if (!email) {
            throw new Error('No email selected.');
        }

        const subject = /^re:/i.test(email.subject)
            ? email.subject
            : `Re: ${email.subject}`;

        const greeting = email.name
            ? `Hi ${email.name.trim().split(/\s+/)[0]},`
            : 'Hello,';

        const body =
            `${greeting}\n\n` +
            `Thank you for your email. I appreciate you getting in touch. ` +
            `I will review the details and get back to you if anything further is needed.\n\n` +
            `Kind regards`;

        if (this.chainConfig.requireSendConfirmation) {
            const ok = await this.confirmAction(
                `Send this reply?\n\n` +
                `To: ${email.address}\n` +
                `Subject: ${subject}\n\n` +
                `${body}`
            );

            if (!ok) {
                return 'Reply not sent. You cancelled the operation.';
            }
        }

        await this._callTool('himalaya', {
            action: 'send',
            recipient: email.address,
            subject,
            body,
            message: body
        });

        return (
            `Reply sent to ${email.address} ` +
            `("${subject}")`
        );
    },

    // -------------------------------------------------------------
    // GENERAL THANK-YOU REPLY
    // -------------------------------------------------------------

    async _stepSendThankYou(ctx) {
        const email = ctx.email;

        if (!email) {
            throw new Error('No email selected.');
        }

        const subject = /^re:/i.test(email.subject)
            ? email.subject
            : `Re: ${email.subject}`;

        const greeting = email.name
            ? `Hi ${email.name.split(' ')[0]},`
            : 'Hello,';

        const body =
            `${greeting}\n\n` +
            `Thank you for your email. I really appreciate you getting in touch ` +
            `and will follow up if anything further is needed.\n\n` +
            `Kind regards`;

        if (this.chainConfig.requireSendConfirmation) {
            const ok = await this.confirmAction(
                `Send this reply?\n\n` +
                `To: ${email.address}\n` +
                `Subject: ${subject}\n\n` +
                `${body}`
            );

            if (!ok) {
                return (
                    `Reply not sent. Draft prepared for ` +
                    `${email.address}.`
                );
            }
        }

        await this._callTool('himalaya', {
            action: 'send',
            recipient: email.address,
            subject,
            body,
            message: body
        });

        return `Reply sent to ${email.address}.`;
    },

    // =====================================================================
    // EMAIL CONFIRMATION
    // =====================================================================

    confirmAction(message) {
        return Promise.resolve(
            window.confirm(message)
        );
    },

    // =====================================================================
    // EMAIL RESULT HELPERS
    // =====================================================================

    _findEnvelopes(value) {
        const v = this._unwrap(value);

        if (Array.isArray(v)) {
            return v;
        }

        if (v && typeof v === 'object') {
            for (const key of Object.keys(v)) {
                const found = this._findEnvelopes(v[key]);

                if (found.length) {
                    return found;
                }
            }
        }

        return [];
    },

    _describeEnvelope(e) {
        const from = e?.from;

        let name = '';
        let address = '';

        if (from && typeof from === 'object') {
            name = from.name || '';
            address = from.addr || from.address || '';

        } else if (typeof from === 'string') {
            const m = from.match(
                /^(.*?)\s*<([^>]+)>$/
            );

            name = m
                ? m[1].replace(/^"|"$/g, '')
                : '';

            address = m
                ? m[2]
                : from;
        }

        return {
            id: e?.id ?? e?.uid ?? null,
            subject: e?.subject || '(no subject)',
            name,
            address
        };
    },

    // =====================================================================
    // CHAIN RUNNER
    // =====================================================================

    async runChain(plan, prompt) {
        const targetId = this.lastMessageId || 1;

        const lines = [];
        const ctx = { prompt };

        if (plan.message) {
            lines.push(plan.message);
        }

        for (const step of plan.steps) {
            try {
                const result = await step.run(ctx);

                lines.push(
                    `OK  ${step.label}: ${result}`
                );

            } catch (error) {
                app.dBug(
                    'ChatController chain step ERROR',
                    {
                        step: step.label,
                        error: error.message
                    }
                );

                lines.push(
                    `FAILED  ${step.label}: ${error.message}`
                );

                if (step.stopOnError) {
                    lines.push(
                        'Stopped: later steps depend on this one.'
                    );

                    break;
                }
            }
        }

        if (plan.note) {
            lines.push(plan.note);
        }

        const text = [
            plan.title,
            ...lines
        ].join('\n');

        await this.saveResponsePref(
            text,
            prompt,
            targetId
        );

        await this.reply(targetId);

        return text;
    },

    // =====================================================================
    // MAIN TOOL ROUTER
    // =====================================================================

    async executeTool(tool, prompt) {
        app.dBug('ChatController executeTool router', {
            tool,
            prompt
        });

        const plan = tool === 'qwen'
            ? this.planChain(prompt)
            : null;

        if (plan) {
            app.dBug(
                'ChatController executing chain',
                plan.title
            );

            return this.runChain(plan, prompt);
        }

        return this._executeSingleTool(tool, prompt);
    },

    // =====================================================================
    // ASSISTANT RESPONSE RENDERING
    // =====================================================================

    renderAssistantResponse(
        messageEl,
        tool,
        prompt,
        output
    ) {
        if (
            output === null ||
            output === undefined
        ) {
            const label = prompt
                ? `Message saved: "${prompt}"`
                : 'Message saved successfully.';

            this.renderSuccess(messageEl, label);
            return;
        }

        AiController.renderAssistantResponse.call(
            this,
            messageEl,
            tool,
            prompt,
            output
        );
    },

    // =====================================================================
    // CHAT HISTORY
    // =====================================================================

    renderHistory(records) {
        if (
            !Array.isArray(records) ||
            !records.length
        ) {
            return;
        }

        const stream = app.el('ai-chat-stream');

        if (stream) {
            stream.replaceChildren();
        }

        records.forEach((record) => {
            const role = record.role === 'user'
                ? 'user'
                : 'assistant';

            const text = role === 'assistant'
                ? (record.pref ?? record.content ?? '')
                : (record.content ?? record.pref ?? '');

            this.appendMessage(
                role,
                app.item('p', '', text)
            );
        });

        this.scrollToBottom();
    },

    extractSavedResponse(data) {
        app.dBug(
            'ChatController extractSavedResponse data',
            data
        );

        if (!data) return '';

        const records = Array.isArray(data.records)
            ? data.records
            : (data.record ? [data.record] : []);

        if (records.length > 0) {
            const first = records[0];

            app.dBug(
                'ChatController first record',
                first
            );

            const val =
                first.pref ??
                first.content ??
                first.response ??
                first.message ??
                '';

            if (String(val).trim() !== '') {
                return String(val);
            }
        }

        return data.pref ?? data.message ?? '';
    },

    // =====================================================================
    // RELOAD SAVED CHAT RESPONSE
    // =====================================================================

    async reply(id = this.lastMessageId || 1) {
        app.dBug('ChatController.reply()', { id });

        const loadingEl = this.appendLoadingMessage();

        const url = this._resolveUrl(
            `ai/reply/${id}`
        );

        app.dBug(
            'ChatController.reply() url',
            url
        );

        try {
            const raw = await app.request(url);

            const data = typeof raw === 'string'
                ? JSON.parse(raw)
                : raw;

            app.dBug(
                'ChatController.reply() data',
                data
            );

            const savedText =
                this.extractSavedResponse(data) ||
                'No saved AI response found.';

            app.dBug(
                'ChatController.reply() savedText',
                savedText
            );

            const target =
                loadingEl?.querySelector('.message-content');

            if (target) {
                target.replaceChildren(
                    app.item('p', '', savedText)
                );
            } else {
                this.appendMessage(
                    'assistant',
                    app.item('p', '', savedText)
                );
            }

            this.scrollToBottom();

            return savedText;

        } catch (error) {
            app.dBug(
                'ChatController.reply() ERROR',
                error.message
            );

            if (loadingEl) {
                this.renderError(
                    loadingEl,
                    error.message
                );
            } else {
                this.appendMessage(
                    'assistant',
                    app.item(
                        'p',
                        'chat-error',
                        `[Error]: ${error.message}`
                    )
                );
            }

            this.scrollToBottom();

            return null;
        }
    },

    // =====================================================================
    // INITIALIZATION
    // =====================================================================

    index() {
        app.dBug(
            'ChatController',
            'index()'
        );

        const container = app.el('ai');
        const form = app.el('ai-prompt-form');
        const input = app.el('ai-prompt-input');
        const button = app.el('ai-send-btn');

        if (
            !container ||
            !button ||
            !input
        ) {
            return;
        }

        if (form) {
            this._bindSubmit(form, input);

        } else {
            button.addEventListener(
                'click',
                async (event) => {
                    event.preventDefault();

                    try {
                        await this._withToolFallback(
                            () => this.handlePromptSubmit(input)
                        );
                    } catch (error) {
                        app.dBug(
                            'ChatController button ERROR',
                            error.message
                        );

                        this.appendMessage(
                            'assistant',
                            app.item(
                                'p',
                                'chat-error',
                                error.message
                            )
                        );
                    }
                }
            );
        }

        this.getModel();
        this.loadChatHistory();
    }
});
const PhdController = Object.assign(Object.create(RenderController), {
    defaultTool: 'qwen',
    lastMessageId: null,
    currentRecordId: null,
    phdRecords: [],

    init() {
        this.records();
    },

    async records() {
        await this.index('phd', 'phd/index');
    },

    renderRecords(container, records) {
        this.phdRecords = Array.isArray(records) ? records : [];

        RenderController.renderRecords.call(this, container, this.phdRecords);

        const target =
            container.querySelector('[data-phd-link-target]') ||
            container.querySelector('.render-menu-bar') ||
            container;

        target.querySelectorAll('.phd-external-link').forEach((el) => el.remove());

        this.phdRecords.forEach((record) => {
            const linkEl = this.createLink(record);

            if (linkEl) {
                target.appendChild(linkEl);
            }
        });
    },

    getActiveRecord() {
        if (this.currentRecordId !== null && this.currentRecordId !== undefined) {
            return this.phdRecords.find((item) => item?.id === this.currentRecordId) || null;
        }

        return this.phdRecords.find((item) => item?.link) || null;
    },

    createLink(record = null) {
        const source = record || this.getActiveRecord();
        const rawLink = typeof source?.link === 'string' ? source.link.trim() : '';

        if (!rawLink) {
            app.dBug('PhdController', 'createLink() no link present', {
                recordId: source?.id ?? null
            });

            return null;
        }

        let href = null;

        try {
            const parsed = new URL(rawLink);

            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                href = parsed.href;
            }
        } catch {
            href = null;
        }

        if (!href) {
            app.dBug('PhdController', 'createLink() invalid URL format', { rawLink });

            return null;
        }

        const label =
            typeof source?.title === 'string' && source.title.trim()
                ? source.title.trim()
                : href;

        const link =
            typeof app.item === 'function'
                ? app.item('a', 'phd-external-link', label)
                : app.el('a');

        if (!link.textContent) {
            link.textContent = label;
        }

        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        app.dBug('PhdController', 'createLink() created anchor', {
            href,
            label
        });

        return link;
    }
});
const JobApplyController = {
    async index(page = 'jobs', url = 'jobapply/index') {
        app.dBug('JobApplyController', 'index()', { page, url });
        const container = app.getDom(page);
        if (!container) return;

        container.innerHTML = '';
        const wrapper = app.item('div', 'job-apply-wrapper');
        container.appendChild(wrapper);

        this.renderInputForm(wrapper);

        const listEl = app.item('div', 'job-apply-list');
        wrapper.appendChild(listEl);

        const res = await app.get(url);
        const records = res?.records || res?.data || [];
        app.dBug('JobApplyController records', { count: records.length });

        this.renderJobs(listEl, records);
    },

    renderInputForm(container) {
        const form = app.item('div', 'job-apply-form');

        const fields = [
            { tag: 'input', type: 'text', name: 'title', placeholder: 'Role title (e.g. Senior Backend Engineer)' },
            { tag: 'input', type: 'text', name: 'company', placeholder: 'Company name' },
            { tag: 'input', type: 'text', name: 'location', placeholder: 'Location / Hybrid / Remote' },
            { tag: 'input', type: 'url', name: 'apply_url', placeholder: 'https://uk.indeed.com/...' },
            { tag: 'textarea', name: 'cv_summary', rows: 4, placeholder: 'Paste base CV / key skills...' },
            { tag: 'textarea', name: 'job_description', rows: 6, placeholder: 'Paste single Indeed job description...' }
        ];

        fields.forEach((f) => {
            const el = app.item(f.tag, 'job-apply-input');
            el.name = f.name;
            el.placeholder = f.placeholder;
            if (f.type) el.type = f.type;
            if (f.rows) el.rows = f.rows;
            form.appendChild(el);
        });

        const btn = app.item('button', 'job-apply-submit', 'Score & Tailor with Qwen');
        btn.type = 'button';
        btn.onclick = () => this.prepare(form, btn);
        form.appendChild(btn);

        container.appendChild(form);
    },

    formatTrackerRow(job) {
        const date = (job.created_at || new Date().toISOString().slice(0, 10)).slice(0, 10);
        const title = String(job.title || '').replace(/\|/g, '/');
        const company = String(job.company || '').replace(/\|/g, '/');
        const score = job.fit_score ?? 'N/A';
        const url = job.apply_url || '';
        const status = job.status || 'ready_for_review';
        return `| ${date} | ${company} | ${title} | ${score} | ${url} | ${status} |`;
    },

    createApplyLink(applyUrl) {
        const clean = String(applyUrl || '').trim();
        if (/^https?:\/\/\S+$/i.test(clean)) {
            const link = app.item('a', 'job-apply-link', 'Open Indeed Listing (Manual Apply)');
            link.href = clean;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            return link;
        }
        return app.item('span', 'text-muted', 'No valid apply URL');
    },

    renderJobs(container, records) {
        container.replaceChildren();
        if (!records.length) {
            container.appendChild(app.item('p', 'text-muted', 'No tailored job records yet.'));
            return;
        }

        records.forEach((job) => {
            const card = app.item('div', 'job-apply-card');

            const header = app.item('p', 'job-apply-header',
                `${job.title} — ${job.company || 'Company'} (Fit: ${job.fit_score ?? '?'}/100 | ${job.status || 'reviewed'})`
            );
            card.appendChild(header);

            if (job.missing_keywords) {
                card.appendChild(app.item('p', 'job-apply-keywords', `Missing Keywords: ${job.missing_keywords}`));
            }
            if (job.cv_bullets) {
                card.appendChild(app.item('pre', 'job-apply-bullets', job.cv_bullets));
            }
            if (job.cover_letter) {
                card.appendChild(app.item('pre', 'job-apply-letter', job.cover_letter));
            }
            if (job.screening_qa) {
                card.appendChild(app.item('pre', 'job-apply-qa', job.screening_qa));
            }

            card.appendChild(this.createApplyLink(job.apply_url));

            const markAppliedBtn = app.item('button', 'job-apply-mark-btn', 'Mark Manually Applied');
            markAppliedBtn.type = 'button';
            markAppliedBtn.onclick = () => this.markApplied(job.id);
            card.appendChild(markAppliedBtn);

            card.appendChild(app.item('code', 'job-apply-tracker-row', this.formatTrackerRow(job)));

            container.appendChild(card);
        });
    },

    async prepare(form, btn) {
        app.dBug('JobApplyController', 'prepare()');
        const val = (name) => form.querySelector(`[name="${name}"]`)?.value.trim() || '';

        const payload = {
            title: val('title'),
            company: val('company'),
            location: val('location'),
            apply_url: val('apply_url'),
            cv_summary: val('cv_summary'),
            job_description: val('job_description')
        };

        if (!payload.title || !payload.job_description) {
            alert('Please provide a role title and job description.');
            return;
        }

        if (btn) btn.disabled = true;
        try {
            const res = await app.post('jobapply/prepare', payload);
            app.dBug('JobApplyController prepare result', res);
            if (res?.success) {
                await this.index();
            } else {
                alert(res?.error || 'Could not tailor job posting.');
            }
        } catch (err) {
            app.dBug('JobApplyController prepare ERROR', err.message);
            alert('Error preparing job application.');
        } finally {
            if (btn) btn.disabled = false;
        }
    },

    async markApplied(id) {
        app.dBug('JobApplyController', 'markApplied()', { id });
        const res = await app.post('jobapply/status', { id, status: 'applied_manually' });
        if (res?.success) {
            await this.index();
        }
    }
};
const AudioController = {
    pollTimer: null,

    async index(page = 'audio') {
        app.dBug('AudioController', 'index()', { page });
        const container = app.getDom(page);
        if (!container) return;

        let root = container.querySelector('.audio-module');
        if (!root) {
            root = app.item('div', 'audio-module');
            container.appendChild(root);
            this.renderForm(root);
            root.appendChild(app.item('div', 'audio-jobs'));
        }

        await this.refreshJobs();
        this.startPolling();
    },

    renderForm(container) {
        const form = app.item('div', 'audio-form');

        const urlInput = app.item('input', 'audio-input');
        urlInput.type = 'url';
        urlInput.name = 'doc_url';
        urlInput.placeholder = 'https://example.com/document.pdf or article URL...';

        const modeSelect = app.item('select', 'audio-select');
        modeSelect.name = 'mode';
        [
            ['full', 'Full Extracted Text (Piper TTS)'],
            ['summary', 'Summarize with qwen2.5:0.5b then Speak (Piper TTS)']
        ].forEach(([val, label]) => {
            const opt = app.item('option', '', label);
            opt.value = val;
            modeSelect.appendChild(opt);
        });

        const btn = app.item('button', 'audio-btn', 'Queue Audio Conversion');
        btn.type = 'button';
        btn.onclick = () => this.enqueue(urlInput, modeSelect, btn);

        form.appendChild(urlInput);
        form.appendChild(modeSelect);
        form.appendChild(btn);
        container.appendChild(form);
    },

    async enqueue(urlInput, modeSelect, btn) {
        const docUrl = urlInput.value.trim();
        const mode = modeSelect.value || 'full';

        if (!/^https?:\/\/\S+$/i.test(docUrl)) {
            alert('Please enter a valid http:// or https:// document URL.');
            return;
        }

        btn.disabled = true;
        try {
            const res = await app.post('audio/enqueue', { doc_url: docUrl, mode });
            app.dBug('AudioController enqueue', res);
            if (res?.success) {
                urlInput.value = '';
                await this.refreshJobs();
            } else {
                alert(res?.error || 'Failed to queue audio job.');
            }
        } catch (err) {
            app.dBug('AudioController enqueue error', err.message);
            alert('Error queueing audio job.');
        } finally {
            btn.disabled = false;
        }
    },

stopPolling() {
    if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
    }
},

async refreshJobs() {
    const listEl = document.querySelector('#audio .audio-jobs');

    if (!listEl) {
        this.stopPolling();
        return;
    }

    try {
        const res = await app.get('audio/status');
        const jobs = res?.jobs || [];

        listEl.replaceChildren();

        if (!jobs.length) {
            listEl.appendChild(
                app.item('p', 'text-muted', 'No audio jobs yet.')
            );
            return;
        }

        jobs.forEach((job) => {
            const card = app.item('div', 'audio-job-card');
            const info = app.item(
                'span',
                '',
                `[${job.status}] ${job.doc_url} (${job.job_id})`
            );

            card.appendChild(info);

            if (job.status === 'completed' && job.download_url) {
                const link = app.item(
                    'a',
                    'audio-download-link',
                    'Download Audio'
                );

                link.href = job.download_url;
                link.setAttribute('download', `${job.job_id}.wav`);
                card.appendChild(link);
            }

            listEl.appendChild(card);
        });
    } catch (error) {
        app.dBug(
            'AudioController refreshJobs error',
            error.message
        );

        this.stopPolling();
    }
},

startPolling() {
    if (this.pollTimer) {
        return;
    }

    this.pollTimer = setInterval(() => this.refreshJobs(), 4000);
},
};
const HcmController = Object.assign(Object.create(RenderController), {
    presets: {
        'valid-assignment': JSON.stringify({ eventType: 'ASSIGNMENT_TRANSFER', workerId: 'WRK-1001', departmentId: 'DEPT-ENG', effectiveDate: '2027-01-01' }, null, 2),
        'bad-comp': JSON.stringify({ eventType: 'COMPENSATION_CHANGE', workerId: 'WRK-1002', departmentId: 'DEPT-PAY', effectiveDate: '2026-12-10', deltaAmount: -450, currency: '' }, null, 2),
        'csv-absence': 'workerId,departmentId,absenceType,days,effectiveDate\nWRK-1001,DEPT-ENG,Annual Leave,3,2026-12-18\nWRK-1002,DEPT-PAY,Annual Leave,19,2026-12-22'
    },

    rcaScenarios: {
        'inc-comp-01': 'ROOT CAUSE: CMP-502 negative delta (-450) missing ISO-4217 currency.\nFIX: Enforce 3-letter currency & route to POL-COMP-02.',
        'inc-abs-02': 'ROOT CAUSE: Year-end leave spike before POL-LEAVE-04 cutoff.\nFIX: Trigger carryover reminders 30 days early.',
        'inc-idm-03': 'ROOT CAUSE: Mid-cycle transfer effectiveDate misaligned with pay period.\nFIX: Enforce 1st-of-month effectiveDate.'
    },

    index() {
        return this.init();
    },

    async init() {
        if (!app.el('hcm')) return;
        app.data.hcm = app.data.hcm || { records: [], auditLogs: [], departments: {}, lastTriage: null };
        this.bindEvents();
        await this.load();
    },

    async load() {
        const res = await this._withSpinner('hcm-status', 'Loading HCM data...', () => app.get('hcm/index'));
        if (!res?.success) return;
        Object.assign(app.data.hcm, {
            records: res.records || [],
            auditLogs: res.auditLogs || [],
            departments: res.departments || {}
        });
        this.renderAll();
    },

    async _withSpinner(targetId, label, fn) {
        const host = app.el(targetId);
        const spinner = app.loadingSpinner(label);
        if (host) host.replaceChildren(spinner);
        try {
            return await fn();
        } finally {
            if (spinner.isConnected) spinner.remove();
        }
    },

    bindEvents() {
        const root = app.el('hcm');
        if (!root || root.dataset.bound === '1') return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-hcm-tab]');
            if (tab) this.switchTab(root, tab.dataset.hcmTab);

            const sample = e.target.closest('[data-hcm-sample]');
            if (sample) this.fillSamplePrompt(sample.dataset.hcmSample);

            const bm = e.target.closest('[data-hcm-bookmark]');
            if (bm) void this.toggleBookmark(bm.dataset.hcmBookmark);
        });

        const preset = app.el('hcm-sync-preset');
        const payload = app.el('hcm-sync-payload');
        if (preset && payload) {
            payload.value = this.presets[preset.value];
            preset.addEventListener('change', () => { payload.value = this.presets[preset.value] || ''; });
        }

        app.el('hcm-sync-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitSync();
        });

        app.el('hcm-triage-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitTriage();
        });

        app.el('hcm-save-ticket')?.addEventListener('click', () => void this.saveTriagedTicket());
        app.el('hcm-add-release')?.addEventListener('click', () => void this.createReleaseItem());
        app.el('hcm-cat-search')?.addEventListener('input', () => this.renderCatalog());
        app.el('hcm-cat-domain')?.addEventListener('change', () => this.renderCatalog());
        app.el('hcm-rca-select')?.addEventListener('change', () => this.renderRca());
    },

    switchTab(root, target) {
        root.querySelectorAll('[data-hcm-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.hcmTab === target));
        root.querySelectorAll('[data-hcm-panel]').forEach((p) => p.classList.toggle('is-active', p.dataset.hcmPanel === target));
        if (target === 'diagnostics') this.renderChart();
    },

    fillSamplePrompt(kind) {
        const prompts = {
            carryover: 'Can I carry over 5 annual leave days into Q1 before cutoff?',
            transfer: 'I need a cost-center and line-manager transfer effective next pay cycle.',
            sensitive: 'There is a confidential pay dispute and disputed salary deduction.'
        };
        const input = app.el('hcm-triage-prompt');
        if (input) input.value = prompts[kind] || '';
    },

    async submitSync() {
        const res = await this._withSpinner('hcm-sync-result', 'Validating payload...', () =>
            app.post('hcm/sync', {
                source: app.el('hcm-sync-system')?.value || 'HCM-Sync',
                payload: app.el('hcm-sync-payload')?.value || ''
            })
        );
        if (!res?.success) return;
        app.data.hcm.auditLogs = res.auditLogs || [];
        this.renderAudit();
        this.renderKpis();

        const box = app.el('hcm-sync-result');
        if (!box) return;
        box.replaceChildren(
            app.item('span', `hcm-badge ${res.valid ? 'hcm-badge--ok' : 'hcm-badge--err'}`, res.valid ? 'Validated & Staged' : 'Validation Failed'),
            ...(res.errors?.length ? res.errors : [res.message]).map((m) => app.item('p', '', `• ${m}`))
        );
    },

    async submitTriage() {
        const prompt = app.el('hcm-triage-prompt')?.value.trim();
        if (!prompt) return;

        const res = await this._withSpinner('hcm-triage-result', 'Triaging request...', () =>
            app.post('hcm/triage', {
                workerId: app.el('hcm-triage-worker')?.value || 'WRK-1001',
                prompt
            })
        );
        if (!res?.success || !res.triage) return;
        app.data.hcm.lastTriage = res.triage;

        const box = app.el('hcm-triage-result');
        box?.replaceChildren(
            app.item('span', 'hcm-badge hcm-badge--info', `${res.triage.category} · ${res.triage.citedPolicy}`),
            app.item('p', '', `Routing: ${res.triage.escalation}`),
            app.item('pre', 'hcm-code', JSON.stringify(res.triage.draftPayload, null, 2))
        );
    },

    async saveTriagedTicket() {
        const t = app.data.hcm.lastTriage;
        if (!t) return;
        const res = await app.post('hcm/create', {
            record_code: t.draftPayload.requestId,
            domain: 'absence',
            title: `Triage · ${t.category} (${t.draftPayload.requesterName})`,
            department_id: t.draftPayload.departmentId,
            status: t.escalation.includes('Human') ? 'Escalated' : 'Pending Approval',
            risk_score: t.escalation.includes('Human') ? 4 : 2,
            meta: t.draftPayload
        });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    async createReleaseItem() {
        const title = window.prompt('Quarterly Release Change Title:');
        if (!title?.trim()) return;
        const res = await app.post('hcm/create', {
            record_code: `REL-${Date.now().toString().slice(-5)}`,
            domain: 'release',
            title: title.trim(),
            department_id: 'DEPT-OPS',
            status: 'Conditional',
            risk_score: 3,
            meta: { regressionSuite: 'REG-CUSTOM-01', signOff: 'Pending' }
        });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    async toggleBookmark(code) {
        const res = await app.post('hcm/bookmark', { record_code: code });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    renderAll() {
        this.renderKpis();
        this.renderWorkers();
        this.renderAudit();
        this.renderCatalog();
        this.renderRca();
        this.renderChart();
    },

    renderKpis() {
        const wrap = app.el('hcm-kpis');
        if (!wrap) return;
        const { records, auditLogs } = app.data.hcm;
        const items = [
            ['Workers', records.filter((r) => r.domain === 'worker').length],
            ['Release Items', records.filter((r) => r.domain === 'release').length],
            ['Bookmarked', records.filter((r) => Number(r.bookmarked) === 1).length],
            ['Audit Errors', auditLogs.filter((a) => a.status === 'Error').length]
        ];
        wrap.replaceChildren(...items.map(([lbl, val]) => {
            const card = app.item('div', 'hcm-kpi');
            card.append(app.item('span', 'hcm-kpi__lbl', lbl), app.item('span', 'hcm-kpi__val', String(val)));
            return card;
        }));
    },

    renderWorkers() {
        const sel = app.el('hcm-triage-worker');
        if (!sel) return;
        sel.replaceChildren(...app.data.hcm.records
            .filter((r) => r.domain === 'worker')
            .map((w) => Object.assign(app.item('option', '', `${w.record_code} · ${w.title}`), { value: w.record_code }))
        );
    },

    renderAudit() {
        const tbody = app.el('hcm-audit-tbody');
        if (!tbody) return;
        tbody.replaceChildren(...app.data.hcm.auditLogs.map((row) => {
            const tr = document.createElement('tr');
            const badge = app.item('span', `hcm-badge ${row.status === 'Error' ? 'hcm-badge--err' : 'hcm-badge--ok'}`, row.status);
            const tdStatus = document.createElement('td');
            tdStatus.appendChild(badge);
            tr.append(
                app.item('td', '', row.created_at || ''),
                app.item('td', '', row.source),
                app.item('td', '', row.entity),
                tdStatus,
                app.item('td', '', row.message)
            );
            return tr;
        }));
    },

    renderCatalog() {
        const grid = app.el('hcm-catalog-grid');
        if (!grid) return;
        const q = (app.el('hcm-cat-search')?.value || '').toLowerCase();
        const domain = app.el('hcm-cat-domain')?.value || 'all';

        const filtered = app.data.hcm.records.filter((r) =>
            (domain === 'all' || r.domain === domain) &&
            (!q || `${r.record_code} ${r.title} ${r.department_name} ${r.status}`.toLowerCase().includes(q))
        );

        grid.replaceChildren(...filtered.map((rec) => {
            const card = app.item('article', 'hcm-card');
            const btn = app.item('button', 'hcm-btn', Number(rec.bookmarked) ? 'Saved' : 'Bookmark');
            btn.type = 'button';
            btn.dataset.hcmBookmark = rec.record_code;
            card.append(
                app.item('span', 'hcm-badge hcm-badge--info', `${rec.domain.toUpperCase()} · ${rec.record_code}`),
                app.item('h4', '', rec.title),
                app.item('small', '', `${rec.department_name} · ${rec.status} · Risk ${rec.risk_score}/5`),
                btn
            );
            return card;
        }));
    },

    renderRca() {
        const sel = app.el('hcm-rca-select');
        const out = app.el('hcm-rca-detail');
        if (sel && out) out.textContent = this.rcaScenarios[sel.value] || '';
    },

    renderChart() {
        const canvas = app.el('hcm-metrics-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const { departments, records } = app.data.hcm;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        Object.keys(departments).forEach((deptId, idx) => {
            const hc = records.filter((r) => r.domain === 'worker' && r.department_id === deptId).length;
            const days = records
                .filter((r) => r.domain === 'absence' && r.department_id === deptId)
                .reduce((s, r) => s + (Number(r.meta?.days) || 0), 0);

            const x = 40 + idx * 120;
            ctx.fillStyle = '#e5a93c';
            ctx.fillRect(x, 180 - hc * 20, 24, hc * 20);
            ctx.fillStyle = '#58a6ff';
            ctx.fillRect(x + 28, 180 - days * 10, 24, days * 10);
            ctx.fillStyle = '#8b949e';
            ctx.font = '11px monospace';
            ctx.fillText(deptId.replace('DEPT-', ''), x + 4, 200);
        });
    }
});
// =========================================================================
// Comment: GrokController (frontend)
// Chat UI for the Grok page. Sends prompts to the Qwen/MCP backend, saves each
// Q&A pair via grok/ask, and replays saved records via grok/read.
// Himalaya inbox tables are converted to JSON before saving, and the saved JSON
// is rendered as div rows (renderInbox) both live and after reload.
// =========================================================================
const GrokConfig = {
    get baseUrl() { return DomainController.url('py'); },
    defaultModel: 'qwen2.5:0.5b',
    defaultTool: 'qwen',
    // =========================================================================
    // Comment: chatOrder
    // 'desc' = newest first, 'asc' = oldest first. records() sorts client-side
    // because the backend ORDER BY was not reflected in the display.
    // =========================================================================
    chatOrder: 'desc',
    // =========================================================================
    // Comment: prefMaxLength
    // Size of the grok.pref column (live table is VARCHAR(255)). After running
    //   ALTER TABLE grok MODIFY pref LONGTEXT NULL;
    // set this to null to disable the inbox-size guard in saveChat().
    // =========================================================================
    prefMaxLength: null
};

const GrokController = Object.assign(Object.create(RenderController), {
    defaultTool: GrokConfig.defaultTool,
    model: GrokConfig.defaultModel,
    lastMessageId: null,
    _bootedPage: null,

    // =========================================================================
    // Comment: endpoint()
    // Builds a full URL from GrokConfig.baseUrl, tolerating extra slashes.
    // =========================================================================
    endpoint(path) {
        return `${GrokConfig.baseUrl.replace(/\/+$/, '')}/${String(path).replace(/^\/+/, '')}`;
    },

    // =========================================================================
    // Comment: init()
    // Guarded so navigating back to the page does not bind handlers twice
    // (see _bootedPage and the app.navigation wrapper at the bottom of the file).
    // =========================================================================
    init() {
        const currentPage = typeof app !== 'undefined' ? (app.currentPage ?? 'grok') : 'grok';
        if (this._bootedPage === currentPage) {
            return;
        }
        this._bootedPage = currentPage;

        app.dBug?.('GrokController', 'init()');
        this.renderModelBadge();
        this.records();
        this.submit();
    },

    renderModelBadge() {
        const badge = app.el?.('grok-model-badge') || app.el?.('model-badge');
        if (badge) badge.textContent = this.model;
    },

    // =========================================================================
    // Comment: askQwen()
    // POSTs the prompt to mcp/execute (tool 'qwen'). The backend's /inbox shortcut
    // is handled server-side in _run_qwen. Returns display text via extractText().
    // =========================================================================
    async askQwen(prompt, model = this.model) {
        const res = await fetch(this.endpoint('mcp/execute'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tool: 'qwen',
                args: { prompt, model }
            })
        });

        let data = null;
        try {
            data = await res.json();
        } catch (_) {
            data = null;
        }

        if (!res.ok || data?.status === 'error') {
            throw new Error(data?.error?.message || data?.message || `Request failed (${res.status})`);
        }

        return this.extractText(data.output ?? data);
    },

    // =========================================================================
    // Comment: extractText()
    // Normalises the many response shapes (Ollama message, answer, raw_output,
    // nested output) into a plain string. Falls back to pretty JSON.
    // =========================================================================
    extractText(output) {
        if (output == null) return '';
        if (typeof output === 'string') return output;

        const msg = output?.response?.message?.content ?? output?.message?.content ?? output?.answer;
        if (typeof msg === 'string') return msg;
        if (typeof output.raw_output === 'string') return output.raw_output;
        if (typeof output?.output?.raw_output === 'string') return output.output.raw_output;
        if (typeof output?.output === 'string') return output.output;
        if (typeof output?.output?.text === 'string') return output.output.text;
        if (typeof output?.output?.response === 'string') return output.output.response;

        return JSON.stringify(output, null, 2);
    },

    // =========================================================================
    // Comment: formatMessageContent()
    // Single entry point for turning message text into a DOM node, used for both
    // live replies and records reloaded by records()/bubble().
    // Order matters: 1) saved inbox JSON -> div rows, 2) legacy box-drawing table
    // -> <pre>, 3) anything else -> plain text node.
    // =========================================================================
    formatMessageContent(text) {
        const str = String(text ?? '');

        // Saved inbox JSON -> render as elements (live and after reload)
        const inbox = this.parseInboxJson(str);
        if (inbox) return this.renderInbox(inbox);

        const isBoxTable = /[┌┐└┘│┆╞═╪]/.test(str);

        if (!isBoxTable) {
            return document.createTextNode(str);
        }

        const pre = document.createElement('pre');
        pre.className = 'grok-table-output';
        pre.style.margin = '0';
        pre.style.whiteSpace = 'pre';
        pre.style.overflowX = 'auto';
        pre.style.fontFamily = 'monospace';
        pre.style.fontSize = '0.85em';
        pre.style.lineHeight = '1.35';
        pre.textContent = str;
        return pre;
    },

    // =========================================================================
    // Comment: saveChat()
    // Persists one Q&A pair via grok/ask (answer goes in the 'pref' column).
    // Guard: inbox JSON is much larger than a normal reply, so if pref is too small
    // we fail early with a clear reason instead of a silent truncation that would
    // corrupt the JSON. Throws on failure; submit() catches and marks the message.
    // =========================================================================
    async saveChat(question, answer) {
        if (typeof app.post !== 'function') {
            throw new Error('Persistence client (app.post) is unavailable.');
        }

        const limit = GrokConfig.prefMaxLength;
        if (limit && this.parseInboxJson(answer)) {
            const length = Array.from(String(answer)).length;
            if (length > limit) {
                throw new Error(
                    `Inbox JSON is ${length} characters but grok.pref holds ${limit}. ` +
                    `Run: ALTER TABLE grok MODIFY pref LONGTEXT NULL;`
                );
            }
        }

        const res = await app.post('grok/ask', {
            title: question,
            description: question,
            pref: answer,
            status: 'completed'
        });

        if (!res || res.success === false) {
            throw new Error(res?.error || 'Failed to save chat record.');
        }

        this.lastMessageId = res?.record?.id ?? this.lastMessageId;
        return res;
    },

    // =========================================================================
    // Comment: markUnsaved()
    // Flags a live message whose save failed (CSS class grok-unsaved) and shows
    // the reason inline, so the real error is visible and not only in app.dBug.
    // =========================================================================
    markUnsaved(messageEl, reason) {
        if (!messageEl) return;
        messageEl.classList.add('grok-unsaved');
        messageEl.querySelector('.message-content')
            ?.appendChild(app.item('div', 'grok-unsaved-note', `Not saved: ${reason || 'unknown error'}`));
    },

    // =========================================================================
    // Comment: detectInbox()
    // If the answer contains a Himalaya box-drawing table, convert it to JSON via
    // the PHP endpoint grok/inbox and return the JSON string (which then replaces
    // 'answer' and is what gets saved).
    // Safe by design: on no table, or any failure, the original answer is returned
    // unchanged so a conversion problem never loses the reply.
    // =========================================================================
    async detectInbox(answer) {
        const text = String(answer ?? '');

        // From the top border (┌) to the bottom border (┘); ignores code fences/chatter around it.
        const match = text.match(/┌[\s\S]*?┘/);
        if (!match || !match[0].includes('┆')) return text;

        // Strip pasted Markdown links: [a@b.com](mailto:a@b.com) -> a@b.com
        const table = match[0].replace(/\[([^\]]*)\]\((?:mailto:)?[^)]*\)/g, '$1');

        try {
            const res = await app.post('grok/inbox', { table });

            if (!res || !Array.isArray(res.inbox)) {
                throw new Error(res?.error || 'Inbox conversion failed.');
            }

            app.dBug?.('GrokController detectInbox converted', { count: res.count });

            return JSON.stringify({ count: res.count, inbox: res.inbox }, null, 2);
        } catch (err) {
            app.dBug?.('GrokController detectInbox error', { message: err?.message });
            return text; // fall back to the raw answer
        }
    },

    // =========================================================================
    // Comment: parseInboxJson()
    // Returns the parsed {count, inbox: [...]} object if the string is saved inbox
    // JSON, otherwise null. Cheap pre-checks avoid JSON.parse on normal chat text.
    // =========================================================================
    parseInboxJson(str) {
        const s = String(str ?? '').trim();
        if (!s.startsWith('{') || !s.includes('"inbox"')) return null;
        try {
            const data = JSON.parse(s);
            return Array.isArray(data?.inbox) ? data : null;
        } catch (_) {
            return null;
        }
    },

    // =========================================================================
    // Comment: renderInbox()
    // Builds the inbox as div rows with app.item('div', ...): wrapper, count header,
    // then one row per message (id, subject, from, date, size).
    // SECURITY: values come from email, so app.item() must set textContent, never
    // innerHTML. Style hooks: .grok-inbox, .grok-inbox-row, .is-unread, cell classes.
    // =========================================================================
    renderInbox(data) {
        const wrap = app.item('div', 'grok-inbox');
        wrap.appendChild(app.item('div', 'grok-inbox-count', `Inbox (${data.count ?? data.inbox.length})`));

        data.inbox.forEach((m) => {
            // In Himalaya's table, "*" in FLAGS means unseen
            const row = app.item('div', 'grok-inbox-row' + (m.flags ? ' is-unread' : ''));
            row.dataset.id = m.id;

            row.append(
                app.item('div', 'grok-inbox-id', `#${m.id}`),
                app.item('div', 'grok-inbox-subject', m.subject),
                app.item('div', 'grok-inbox-from', m.from),
                app.item('div', 'grok-inbox-date', m.date),
                app.item('div', 'grok-inbox-size', m.size)
            );

            wrap.appendChild(row);
        });

        return wrap;
    },

    // =========================================================================
    // Comment: submit()
    // Binds the prompt form. Flow per submit:
    //  1. show optimistic user message + loading bubble
    //  2. askQwen() -> detectInbox() (table -> JSON) -> show live reply
    //  3. saveChat(); on success remove the live reply (records() re-renders it),
    //     on failure keep it and mark it unsaved
    //  4. finally: always refresh via records(), preserving the optimistic user
    //     message if nothing was saved
    // Errors before the reply restore the question text into the input.
    // =========================================================================
    submit() {
        const form = app.el('grok-prompt-form') || app.el('ai-prompt-form');
        const input = app.el('grok-prompt-input') || app.el('ai-prompt-input');
        const btn = app.el('grok-send-btn') || app.el('ai-send-btn');

        app.dBug?.('GrokController submit() elements', {
            hasForm: Boolean(form),
            hasInput: Boolean(input),
            hasBtn: Boolean(btn)
        });

        if (!form || !input) return;

        form.onsubmit = async (e) => {
            e.preventDefault();

            const question = input.value.trim();
            app.dBug?.('GrokController onsubmit triggered', { question });
            if (!question) return;

            const stream = document.querySelector('#grok .ai-chat-stream') || app.el?.('grok-chat-stream');
            app.dBug?.('GrokController submit stream lookup', {
                foundStream: Boolean(stream),
                streamId: stream?.id || null
            });

            stream?.querySelectorAll('.grok-transient-error').forEach((el) => el.remove());

            if (btn) btn.disabled = true;
            input.value = '';

            const userMsg = this.appendMessage('user', question);
            const loading = this.appendLoadingMessage();
            let saved = false;
            let liveReply = null;

            try {
                app.dBug?.('GrokController calling askQwen', {
                    question,
                    model: this.model
                });
                let answer = String(await this.askQwen(question)).trim();
                app.dBug?.('GrokController askQwen response', { answer });

                // If the answer is a Himalaya inbox table, convert it to JSON (saved as the answer)
                answer = await this.detectInbox(answer);

                if (!answer) {
                    throw new Error('Qwen returned an empty response.');
                }

                liveReply = this.appendMessage('assistant', answer);
                loading?.remove();

                try {
                    app.dBug?.('GrokController calling saveChat', {
                        question,
                        answerLength: answer.length
                    });
                    const saveRes = await this.saveChat(question, answer);
                    app.dBug?.('GrokController saveChat response', saveRes);
                    saved = true;
                    liveReply?.remove();
                } catch (saveErr) {
                    app.dBug?.('GrokController save failed', { message: saveErr?.message });
                    this.markUnsaved(liveReply, saveErr?.message);
                }
            } catch (err) {
                app.dBug?.('GrokController submit error', {
                    message: err?.message,
                    err
                });
                userMsg?.remove();
                input.value = question;
                const errNode = app.item('p', 'chat-error', `[Error]: ${err.message}`);
                const errRow = this.appendMessage('assistant', errNode);
                errRow?.classList.add('grok-transient-error');
            } finally {
                loading?.remove();
                if (btn) btn.disabled = false;
                app.dBug?.('GrokController submit finally -> records()', { saved });
                await this.records({ preserveOptimisticUserMsg: saved ? null : userMsg });
            }
        };
    },

    appendLoadingMessage() {
        const node = typeof app.loadingSpinner === 'function'
            ? app.loadingSpinner('Thinking…')
            : 'Thinking…';
        return this.appendMessage('assistant', node);
    },

    // =========================================================================
    // Comment: appendMessage()
    // Adds a live bubble to the stream. Strings go through formatMessageContent()
    // (so inbox JSON renders as rows); DOM nodes are appended as-is.
    // =========================================================================
    appendMessage(role, childOrText) {
        const stream = document.querySelector('#grok .ai-chat-stream') || app.el?.('grok-chat-stream');
        if (!stream) return null;

        const childNode = typeof childOrText === 'string'
            ? this.formatMessageContent(childOrText)
            : childOrText;

        const message = app.item('div', `chat-message ${role}-message`);
        const content = app.item('div', 'message-content');
        content.appendChild(childNode);

        message.append(
            app.item('div', 'avatar', role === 'user' ? 'U' : 'AI'),
            content
        );

        stream.appendChild(message);
        this.scrollToBottom();
        return message;
    },

    scrollToBottom() {
        const stream = document.querySelector('#grok .ai-chat-stream') || app.el?.('grok-chat-stream');
        stream?.scrollTo({ top: stream.scrollHeight });
    },

    // =========================================================================
    // Comment: records()
    // Reloads saved chats via grok/read and re-renders them. Removes old .chat-row
    // elements first; stray user bubbles are removed too except the optimistic one
    // when the latest save failed. Sorted client-side by id (see GrokConfig.chatOrder)
    // and scrolled to the top for 'desc', bottom for 'asc'.
    // =========================================================================
    async records(options = {}) {
        if (typeof app.post !== 'function') return;

        try {
            const result = await app.post('grok/read', {});
            const list = result?.records || result?.data || [];

            const stream = document.querySelector('#grok .ai-chat-stream');
            stream?.querySelectorAll('.chat-row').forEach((r) => r.remove());

            if (options.preserveOptimisticUserMsg) {
                stream?.querySelectorAll('.chat-message.user-message').forEach((el) => {
                    if (el !== options.preserveOptimisticUserMsg) el.remove();
                });
            } else {
                stream?.querySelectorAll('.chat-message.user-message').forEach((el) => el.remove());
            }

            // Sort here so the display order doesn't depend on the backend honouring ORDER BY
            const desc = GrokConfig.chatOrder !== 'asc';
            const ordered = [...list].sort((a, b) =>
                desc ? Number(b.id) - Number(a.id) : Number(a.id) - Number(b.id)
            );

            ordered.forEach((record) => this.chat(record));
            stream?.scrollTo({ top: desc ? 0 : stream.scrollHeight });
        } catch (err) {
            app.dBug?.('GrokController records error', err);
        }
    },

    // =========================================================================
    // Comment: chat()
    // Renders one saved record as a row: question (description/title) plus the
    // answer (pref). Tracks the highest record id seen in lastMessageId.
    // =========================================================================
    chat(record) {
        const stream = document.querySelector('#grok .ai-chat-stream');
        if (!stream) return;

        const question = String(record.description || record.title || '').trim();
        const answer = String(record.pref ?? '').trim();

        const row = app.item('div', 'chat-row');
        row.dataset.id = record.id;
        row.appendChild(this.bubble('user-message', 'U', question));

        if (answer) {
            row.appendChild(this.bubble('assistant-message', 'AI', answer));
        }

        stream.appendChild(row);
        this.lastMessageId = Math.max(Number(this.lastMessageId) || 0, Number(record.id) || 0);
    },

    bubble(roleClass, avatarText, text) {
        const message = app.item('div', 'chat-message ' + roleClass);
        const content = app.item('div', 'message-content');
        content.appendChild(this.formatMessageContent(text));

        message.append(
            app.item('div', 'avatar', avatarText),
            content
        );
        return message;
    }
});

// =========================================================================
// Comment: navigation hook
// Wraps app.navigation once (_grokNavWrapped) so GrokController.init() runs
// whenever the 'grok' page is shown.
// =========================================================================
if (typeof app !== 'undefined' && typeof app.navigation === 'function' && !app._grokNavWrapped) {
    app._grokNavWrapped = true;
    const _prevNav = app.navigation.bind(app);
    app.navigation = function () {
        _prevNav();
        if (this.currentPage === 'grok' && typeof GrokController?.init === 'function') {
            GrokController.init();
        }
    };
}
const OracleController = Object.assign(Object.create(RenderController), {
    presets: {
        'valid-assignment': JSON.stringify({
            eventType: 'ASSIGNMENT_TRANSFER',
            workerId: 'WRK-1001',
            departmentId: 'DEPT-ENG',
            effectiveDate: '2027-01-01'
        }, null, 2),
        'bad-comp': JSON.stringify({
            eventType: 'COMPENSATION_CHANGE',
            workerId: 'WRK-1002',
            departmentId: 'DEPT-PAY',
            effectiveDate: '2026-12-10',
            deltaAmount: -450,
            currency: ''
        }, null, 2),
        'csv-absence': 'workerId,departmentId,absenceType,days,effectiveDate\nWRK-1001,DEPT-ENG,Annual Leave,3,2026-12-18\nWRK-1002,DEPT-PAY,Annual Leave,19,2026-12-22'
    },

    index() {
        return this.init();
    },

    async init() {
        if (!app.el('oracle')) return;

        app.data.oracle = app.data.oracle || {
            overview: null,
            requirements: [],
            diagnostics: [],
            releases: []
        };

        this.bindEvents();
        await this.loadAll();
    },

    async _withSpinner(targetId, label, fn) {
        const host = app.el(targetId);
        const spinner = app.loadingSpinner(label);
        if (host) host.replaceChildren(spinner);
        try {
            return await fn();
        } finally {
            if (spinner.isConnected) spinner.remove();
        }
    },

    bindEvents() {
        const root = app.el('oracle');
        if (!root || root.dataset.bound === '1') return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-oracle-tab]');
            if (tab) this.switchTab(root, tab.dataset.oracleTab);

            const sample = e.target.closest('[data-oracle-sample]');
            if (sample) this.fillSamplePrompt(sample.dataset.oracleSample);
        });

        const preset = app.el('oracle-sync-preset');
        const payload = app.el('oracle-sync-payload');
        if (preset && payload) {
            payload.value = this.presets[preset.value] || '';
            preset.addEventListener('change', () => {
                payload.value = this.presets[preset.value] || '';
            });
        }

        app.el('oracle-worker-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.lookupWorker();
        });

        app.el('oracle-triage-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitTriage();
        });

        app.el('oracle-automate-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitAutomation();
        });

        app.el('oracle-sync-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitSync();
        });

        app.el('oracle-report-btn')?.addEventListener('click', () => {
            void this.loadReport();
        });

        app.el('oracle-req-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitRequirement();
        });

        app.el('oracle-cfg-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitConfig();
        });

        app.el('oracle-diag-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitDiagnostic();
        });

        app.el('oracle-rel-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitRelease();
        });
    },

    switchTab(root, target) {
        root.querySelectorAll('[data-oracle-tab]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.oracleTab === target);
        });
        root.querySelectorAll('[data-oracle-panel]').forEach((panel) => {
            panel.classList.toggle('is-active', panel.dataset.oraclePanel === target);
        });
    },

    fillSamplePrompt(kind) {
        const samples = {
            leave: 'Can I carry over 5 annual leave days into Q1 before cutoff?',
            pay: 'There is a salary dispute and unexpected deduction on my payslip.',
            transfer: 'I need a cost-center and line-manager transfer effective next pay cycle.'
        };
        const input = app.el('oracle-triage-prompt');
        if (input) input.value = samples[kind] || '';
    },

    async loadAll() {
        await this._withSpinner('oracle-status', 'Loading Oracle HCM platform...', async () => {
            const [overviewRes, reqRes, diagRes, relRes] = await Promise.all([
                app.get('oracle/index'),
                app.get('oracle/requirements'),
                app.get('oracle/diagnostics'),
                app.get('oracle/releases')
            ]);

            if (overviewRes?.success) {
                app.data.oracle.overview = overviewRes.data;
                const roleLabel = app.el('oracle-role-label');
                if (roleLabel && overviewRes.role) roleLabel.textContent = overviewRes.role;
            }
            if (reqRes?.success) app.data.oracle.requirements = reqRes.records || [];
            if (diagRes?.success) app.data.oracle.diagnostics = diagRes.incidents || [];
            if (relRes?.success) app.data.oracle.releases = relRes.records || [];

            this.renderOverview();
            this.renderRequirements();
            this.renderDiagnostics();
            this.renderReleases();
        });
    },

    renderOverview() {
        const data = app.data.oracle.overview;
        if (!data) return;

        const kpiWrap = app.el('oracle-kpis');
        if (kpiWrap && data.kpis) {
            const items = [
                ['Workflows', data.kpis.workflows ?? 0],
                ['Requirements', data.kpis.requirements ?? 0],
                ['Releases', data.kpis.releases ?? 0],
                ['Audit Errors', data.kpis.audit_errors ?? 0]
            ];
            kpiWrap.replaceChildren(...items.map(([label, val]) => {
                const card = app.item('div', 'oracle-kpi');
                card.append(
                    app.item('span', 'oracle-kpi__lbl', label),
                    app.item('span', 'oracle-kpi__val', String(val))
                );
                return card;
            }));
        }

        const modWrap = app.el('oracle-modules-list');
        if (modWrap && Array.isArray(data.modules)) {
            modWrap.replaceChildren(...data.modules.map((m) => app.item('span', 'oracle-badge', m)));
        }

        const reminder = app.el('oracle-auth-reminder');
        if (reminder) reminder.textContent = data.auth_reminder || '';

        this.renderMiniList('oracle-recent-workflows', data.recent_workflows || [], (w) =>
            `#${w.id ?? '?'} [${w.status ?? 'unknown'}] ${w.title ?? w.source_system ?? 'Workflow'}`
        );

        this.renderMiniList('oracle-recent-jobs', data.recent_jobs || [], (j) =>
            `#${j.id ?? '?'} [${j.status ?? 'pending'}] ${j.current_step ?? j.pref ?? 'Job'}`
        );
    },

    renderMiniList(containerId, items, formatter) {
        const el = app.el(containerId);
        if (!el) return;
        if (!items.length) {
            el.replaceChildren(app.item('p', 'text-muted', 'No records found.'));
            return;
        }
        el.replaceChildren(...items.map((item) => app.item('div', 'oracle-list-row', formatter(item))));
    },

    async lookupWorker() {
        const workerId = app.el('oracle-worker-id')?.value.trim();
        if (!workerId) return;

        const res = await this._withSpinner('oracle-worker-result', 'Searching worker records...', () =>
            app.get(`oracle/user/${encodeURIComponent(workerId)}`)
        );

        const box = app.el('oracle-worker-result');
        if (!box) return;

        if (!res?.success || !res.worker) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || `Worker '${workerId}' not found.`));
            return;
        }

        box.replaceChildren(
            app.item('span', 'oracle-badge oracle-badge--ok', `${res.worker.worker_id} · ${res.worker.status}`),
            app.item('pre', 'oracle-code', JSON.stringify(res.worker, null, 2))
        );
    },

    async submitTriage() {
        const prompt = app.el('oracle-triage-prompt')?.value.trim();
        const workerId = app.el('oracle-triage-worker')?.value.trim() || '';
        if (!prompt) return;

        const res = await this._withSpinner('oracle-triage-result', 'Triaging colleague request...', () =>
            app.post('oracle/triage', { workerId, prompt })
        );

        const box = app.el('oracle-triage-result');
        if (!box) return;

        if (!res?.success || !res.triage) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Triage failed.'));
            return;
        }

        const t = res.triage;
        const aiStatus = t.ai_service?.reachable ? 'AI Service Reachable' : 'AI Fallback Mode';
        box.replaceChildren(
            app.item('span', 'oracle-badge', `${t.category} · ${t.cited_policy} · ${aiStatus}`),
            app.item('p', '', `Routing: ${t.escalation}`),
            app.item('pre', 'oracle-code', JSON.stringify(t.draft_payload, null, 2))
        );
    },

    async submitAutomation() {
        const workflow = app.el('oracle-automate-workflow')?.value.trim();
        const rawCtx = app.el('oracle-automate-context')?.value.trim() || '{}';
        if (!workflow) return;

        let context = {};
        try {
            const parsed = JSON.parse(rawCtx);
            context = parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            const box = app.el('oracle-automate-result');
            box?.replaceChildren(app.item('p', 'oracle-error', 'Context must be valid JSON.'));
            return;
        }

        const res = await this._withSpinner('oracle-automate-result', 'Queueing automation...', () =>
            app.post('oracle/automate', { workflow, context })
        );

        const box = app.el('oracle-automate-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Unable to queue workflow.'));
            return;
        }

        box.replaceChildren(app.item('pre', 'oracle-code', JSON.stringify(res.execution, null, 2)));
        await this.loadAll();
    },

    async submitSync() {
        const source = app.el('oracle-sync-source')?.value.trim() || 'HCM-Sync';
        const payload = app.el('oracle-sync-payload')?.value || '';
        if (!payload.trim()) return;

        const res = await this._withSpinner('oracle-sync-result', 'Validating payload...', () =>
            app.post('oracle/sync', { source, payload })
        );

        const box = app.el('oracle-sync-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Sync request failed.'));
            return;
        }

        const msgs = res.errors?.length ? res.errors : [res.message];
        box.replaceChildren(
            app.item('span', `oracle-badge ${res.valid ? 'oracle-badge--ok' : 'oracle-badge--err'}`, res.valid ? 'Validated & Staged' : 'Validation Failed'),
            ...msgs.map((m) => app.item('p', '', `• ${m}`))
        );
        await this.loadAll();
    },

    async loadReport() {
        const domain = app.el('oracle-report-domain')?.value || 'workforce';
        const res = await this._withSpinner('oracle-report-result', 'Building report...', () =>
            app.get(`oracle/reports?domain=${encodeURIComponent(domain)}`)
        );

        const box = app.el('oracle-report-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Report generation failed.'));
            return;
        }

        box.replaceChildren(app.item('pre', 'oracle-code', JSON.stringify(res.report, null, 2)));
    },

    async submitRequirement() {
        const payload = {
            team: app.el('oracle-req-team')?.value.trim() || 'HR',
            hcm_module: app.el('oracle-req-module')?.value || 'Core HR',
            title: app.el('oracle-req-title')?.value.trim() || '',
            problem_statement: app.el('oracle-req-problem')?.value.trim() || '',
            proposed_solution: app.el('oracle-req-solution')?.value.trim() || '',
            automation_candidate: Boolean(app.el('oracle-req-auto')?.checked)
        };

        if (!payload.title || !payload.problem_statement) return;

        const res = await app.post('oracle/requirements', payload);
        if (!res?.success) {
            alert(res?.error || 'Failed to save requirement.');
            return;
        }

        app.el('oracle-req-title').value = '';
        app.el('oracle-req-problem').value = '';
        app.el('oracle-req-solution').value = '';
        await this.loadAll();
    },

    renderRequirements() {
        const list = app.el('oracle-req-list');
        if (!list) return;
        const records = app.data.oracle.requirements || [];

        if (!records.length) {
            list.replaceChildren(app.item('p', 'text-muted', 'No requirements captured yet.'));
            return;
        }

        list.replaceChildren(...records.map((r) => {
            const card = app.item('article', 'oracle-list-row');
            card.append(
                app.item('strong', '', `${r.title} (${r.hcm_module} · ${r.team})`),
                app.item('p', '', r.problem_statement),
                app.item('small', 'text-muted', `Solution: ${r.proposed_solution}`)
            );
            return card;
        }));
    },

    async submitConfig() {
        const module = app.el('oracle-cfg-module')?.value || 'Core HR';
        const config_key = app.el('oracle-cfg-key')?.value.trim() || '';
        const config_value = app.el('oracle-cfg-value')?.value.trim() || '';
        if (!config_key) return;

        const res = await this._withSpinner('oracle-cfg-result', 'Applying configuration...', () =>
            app.post('oracle/configure', { module, config_key, config_value })
        );

        const box = app.el('oracle-cfg-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Configuration failed.'));
            return;
        }

        box.replaceChildren(app.item('pre', 'oracle-code', JSON.stringify(res.config, null, 2)));
    },

    async submitDiagnostic() {
        const incident_code = app.el('oracle-diag-code')?.value.trim() || '';
        const symptom = app.el('oracle-diag-symptom')?.value.trim() || '';
        if (!symptom) return;

        const res = await app.post('oracle/diagnostics', { incident_code, symptom });
        if (!res?.success) {
            alert(res?.error || 'Diagnostic analysis failed.');
            return;
        }

        app.el('oracle-diag-code').value = '';
        app.el('oracle-diag-symptom').value = '';
        await this.loadAll();
    },

    renderDiagnostics() {
        const list = app.el('oracle-diag-list');
        if (!list) return;
        const records = app.data.oracle.diagnostics || [];

        if (!records.length) {
            list.replaceChildren(app.item('p', 'text-muted', 'No incidents analysed yet.'));
            return;
        }

        list.replaceChildren(...records.map((d) => {
            const card = app.item('article', 'oracle-list-row');
            card.append(
                app.item('strong', '', `${d.incident_code}: ${d.symptom}`),
                app.item('p', '', `Root Cause: ${d.root_cause}`),
                app.item('small', 'text-muted', `Action: ${d.recommended}`)
            );
            return card;
        }));
    },

    async submitRelease() {
        const payload = {
            release_cycle: app.el('oracle-rel-cycle')?.value.trim() || '26D',
            title: app.el('oracle-rel-title')?.value.trim() || '',
            hcm_module: app.el('oracle-rel-module')?.value.trim() || 'Core HR',
            impact_level: app.el('oracle-rel-impact')?.value || 'Medium',
            regression_suite: app.el('oracle-rel-suite')?.value.trim() || 'REG-CORE-01',
            adopt_ai_feature: Boolean(app.el('oracle-rel-ai')?.checked)
        };

        if (!payload.title) return;

        const res = await app.post('oracle/releases', payload);
        if (!res?.success) {
            alert(res?.error || 'Failed to record release assessment.');
            return;
        }

        app.el('oracle-rel-title').value = '';
        await this.loadAll();
    },

    renderReleases() {
        const list = app.el('oracle-rel-list');
        if (!list) return;
        const records = app.data.oracle.releases || [];

        if (!records.length) {
            list.replaceChildren(app.item('p', 'text-muted', 'No quarterly release assessments yet.'));
            return;
        }

        list.replaceChildren(...records.map((r) => {
            const card = app.item('article', 'oracle-list-row');
            card.append(
                app.item('strong', '', `[${r.release_cycle}] ${r.title}`),
                app.item('small', 'text-muted', `${r.hcm_module} · Impact: ${r.impact_level} · Suite: ${r.regression_suite} · AI: ${r.adopt_ai_feature ? 'Yes' : 'No'}`)
            );
            return card;
        }));
    }
});

const ModulesController = {
    allLinks: null,

    init() {
        const root = app.el('modules') || app.getDom('modules') || document.getElementById('modules');
        if (!root) return;

        const grid = root.querySelector('.modules-grid');
        if (!grid) return;

        this.allLinks = this.allLinks || this.links();
        this.ensureFilterInput(root, grid);

        const input = root.querySelector('#modules-filter');
        this.filterModules(input ? input.value : '', root, grid);
        void this.addBaked(root, grid, input);
    },

    async addBaked(root, grid, input) {
        const extra = await BakedModules.missing(this.allLinks);
        if (!extra.length || !grid.isConnected) return;
        // Check again, in case an earlier call added them while this one waited.
        const known = new Set(this.allLinks.map((link) => link.datapage));
        this.allLinks.push(...extra.filter((link) => !known.has(link.datapage)));
        this.filterModules(input ? input.value : '', root, grid);
    },

    ensureFilterInput(root, grid) {
        let input = root.querySelector('#modules-filter');
        if (!input) {
            const bar = app.item('div', 'modules-toolbar');
            input = app.item('input', 'modules-filter-input');
            input.id = 'modules-filter';
            input.type = 'search';
            input.placeholder = 'Filter modules by name, tag, or route…';
            input.setAttribute('aria-label', 'Filter modules');

            bar.appendChild(input);
            grid.before(bar);
        }

        if (input.dataset.bound) return;
        input.dataset.bound = '1';

        input.addEventListener('input', () => {
            this.filterModules(input.value, root, grid);
        });
    },

    filterModules(query = '', root = app.el('modules'), grid = root?.querySelector('.modules-grid')) {
        if (!root || !grid) return;

        const items = this.allLinks || this.links();
        const needle = String(query).trim().toLowerCase();

        const filtered = needle
            ? items.filter((item) =>
                [item.title, item.tag, item.route, item.datapage]
                    .filter(Boolean)
                    .some((val) => String(val).toLowerCase().includes(needle))
            )
            : items;

        this.renderLinks(grid, filtered);
        this.updateCount(root, filtered.length, items.length);
    },

    links() {
        return [
            { datapage: 'webpack', tag: "webpack", title: "Webpack", route: 'webpack' },
            { datapage: 'jquery', tag: "jquery", title: "jQuery", route: 'jquery' },
            { datapage: 'sass', tag: "sass", title: "Sass", route: 'sass' },
            { datapage: 'nurelic', tag: "nurelic", title: "Nurelic", route: 'nurelic' },
            { datapage: 'prometheus', tag: "prometheus", title: "Prometheus", route: 'prometheus' },
            { datapage: 'grafana', tag: "grafana", title: "Grafana", route: 'grafana' },
            { datapage: 'unity', tag: "unit", title: "Unity", route: 'unity' },
            { datapage: 'twilio', tag: "twilio", title: "Twilio", route: 'twilio' },
            { datapage: 'zoho', tag: "zoho", title: "Zoho", route: 'zoho' },
            { datapage: 'ajbell', tag: "ajbell", title: "AJ Bell", route: 'ajbell' },
            { datapage: 'sendgrid', tag: "sendgrid", title: "Send Grid", route: 'sendgrid' },
            { datapage: 'nodejs', tag: "nodejs", title: "NodeJs", route: 'nodejs' },
            { datapage: 'users', tag: "users", title: "Users", route: 'users' },
            { datapage: 'testcases', tag: "Testing", title: "TDD", route: 'testcases' },
            { datapage: 'dockerfile', tag: "docker", title: "Dockerfile", route: 'dockerfile' },
            { datapage: 'bake', tag: 'Tools', title: 'Bake', route: 'bake' },
            {
                datapage: 'oracle',
                tag: 'API',
                title: 'Oracle HCM & AI Operations',
                route: 'oracle'
            },
            {
                datapage: 'aws',
                tag: 'API',
                title: 'Amazon Web Services',
                route: 'aws'
            },
            {
                datapage: 'grok',
                tag: 'API',
                title: 'Grok',
                route: 'grok'
            },
            {
                datapage: 'gcp',
                tag: 'API',
                title: 'Google Cloud Platform',
                route: 'gcp'
            },
            {
                datapage: 'todo',
                tag: 'API',
                title: 'Todo',
                route: 'todo'
            },
            {
                datapage: 'ai',
                tag: 'LLM',
                title: 'Qwen',
                route: 'qwen'
            },
            {
                datapage: 'chat',
                tag: 'LLM',
                title: 'Chat',
                route: 'chat'
            },
            {
                datapage: 'phd',
                tag: 'API',
                title: 'PhD',
                route: 'phd'
            },
            {
                datapage: 'jobs',
                tag: 'API',
                title: 'jobs',
                route: 'jobs'
            },
            {
                datapage: 'audio',
                tag: 'PhD',
                title: 'Audio Journals',
                route: 'audio'
            },
            {
                datapage: 'hcm',
                tag: 'API',
                title: 'HCM Assistant',
                route: 'todo'
            },
            {
                datapage: 'grok',
                tag: 'Agentic',
                title: 'Grok',
                route: 'grok'
            },
            {
                datapage: 'syncapply',
                tag: 'Agentic',
                title: 'Sync Apply',
                route: 'syncapply'
            },
            {
                datapage: 'typescript',
                tag: 'Programming',
                title: 'Typescript',
                route: 'typescript'
            },
            {
                datapage: 'go',
                tag: 'Programming',
                title: 'Go',
                route: 'go'
            },
            {
                datapage: 'rust',
                tag: 'Programming',
                title: 'rust',
                route: 'rust'
            },
            {
                datapage: 'kubernetes',
                tag: 'Programming',
                title: 'Kubernetes',
                route: 'kubernetes'
            },
            {
                datapage: 'boomi',
                tag: 'Programming',
                title: 'Boomi',
                route: 'boomi'
            },
            {
                datapage: 'docker',
                tag: 'Containers',
                title: 'docker',
                route: 'docker'
            },
            {
                datapage: 'java',
                tag: 'Programming',
                title: 'java',
                route: 'java'
            },
            {
                datapage: 'kotlin',
                tag: 'Programming',
                title: 'kotlin',
                route: 'kotlin'
            },
            {
                datapage: 'react',
                tag: 'Programming',
                title: 'react',
                route: 'react'
            },
            {
                datapage: 'azure',
                tag: 'Programming',
                title: 'azure',
                route: 'azure'
            },
            {
                datapage: 'python',
                tag: 'Programming',
                title: 'python',
                route: 'python'
            },
            {
                datapage: 'login',
                tag: 'Programming',
                title: 'login',
                route: 'login'
            },
            {
                datapage: 'agentic',
                tag: 'Programming',
                title: 'agentic',
                route: 'agentic'
            },
            {
                datapage: 'kafka',
                tag: 'Programming',
                title: 'kafka',
                route: 'kafka'
            }
        ];
    },

    renderLinks(grid, items = this.links()) {
        const list = Array.isArray(items) ? items : [];
        if (!list.length) {
            grid.replaceChildren(app.item('p', 'modules-empty', 'No matching modules.'));
            return;
        }

        const cards = list.map((item) => {
            const card = app.item('a', 'modules-card');
            card.href = '#';
            card.rel = 'noopener noreferrer';

            if (item.datapage) {
                card.dataset.page = item.datapage;
            }

            const tag = app.item('span', 'modules-tag', item.tag || 'API');
            const title = app.item('h2', 'modules-card-title', item.title || 'Module');
            const route = app.item('span', 'modules-route', item.route || '');

            card.append(tag, title, route);
            return card;
        });

        grid.replaceChildren(...cards);
    },

    updateCount(root, visibleCount, totalCount = visibleCount) {
        const counter = root.querySelector('.modules-count');
        if (!counter) return;

        counter.textContent = visibleCount === totalCount
            ? `${visibleCount} ${visibleCount === 1 ? 'Module' : 'Modules'}`
            : `${visibleCount} of ${totalCount} Modules`;
        counter.setAttribute('aria-label', `Showing ${visibleCount} of ${totalCount} modules`);
    }
};
const AwsController = {
    // Action -> input fields, per service. Mirrors AwsModel::SERVICE_ACTIONS.
    actions: {
        ec2: {
            DescribeInstances: [], RunInstances: ['InstanceType', 'ImageId', 'MaxCount'],
            StartInstances: ['InstanceIds'], StopInstances: ['InstanceIds'],
            TerminateInstances: ['InstanceIds'], DescribeRegions: []
        },
        buckets: {
            ListBuckets: [], CreateBucket: ['Bucket'], DeleteBucket: ['Bucket'], HeadBucket: ['Bucket'],
            PutObject: ['Bucket', 'Key', 'Body'], GetObject: ['Bucket', 'Key'],
            ListObjectsV2: ['Bucket'], DeleteObject: ['Bucket', 'Key']
        },
        lambda: {
            ListFunctions: [], CreateFunction: ['FunctionName', 'Runtime', 'Handler'],
            GetFunction: ['FunctionName'], Invoke: ['FunctionName', 'Payload'],
            DeleteFunction: ['FunctionName'], ListEventSourceMappings: []
        },
        sqs: {
            ListQueues: [], CreateQueue: ['QueueName'], SendMessage: ['QueueUrl', 'MessageBody'],
            ReceiveMessage: ['QueueUrl', 'MaxNumberOfMessages', 'VisibilityTimeout'],
            DeleteMessage: ['QueueUrl', 'ReceiptHandle']
        },
        sms: {
            ListTopics: [], CreateTopic: ['Name'], Subscribe: ['TopicArn', 'Protocol', 'Endpoint'],
            Publish: ['PhoneNumber', 'TopicArn', 'Message'], GetSMSAttributes: []
        },
        iam: { ListUsers: [], CreateUser: ['UserName'], ListRoles: [], GetCallerIdentity: [] }
    },

    listActions: {
        ec2: 'DescribeInstances', buckets: 'ListBuckets', lambda: 'ListFunctions',
        sqs: 'ListQueues', sms: 'ListTopics', iam: 'ListUsers'
    },

    service: 'ec2',
    values: {},
    armed: false,

    index() {
        const root = app.el('aws');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-aws-service]');
            if (tab) void this.selectService(tab.dataset.awsService);
        });
        app.el('aws-action').addEventListener('change', () => this.renderFields());
        app.el('aws-fields').addEventListener('input', (e) => {
            this.values[e.target.name] = e.target.value;
            this.disarm();
        });
        app.el('aws-form').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.run();
        });

        void this.selectService(this.service);
    },

    async selectService(service) {
        this.service = service;
        this.values = {};

        app.el('aws').querySelectorAll('[data-aws-service]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.awsService === service));
        });
        app.el('aws-action').replaceChildren(...Object.keys(this.actions[service]).map((name) => {
            const option = app.item('option', '', name);
            option.value = name;
            return option;
        }));

        this.renderFields();
        app.el('aws-resources').replaceChildren();
        app.el('aws-results').replaceChildren();
        app.el('aws-output').textContent = 'Run an action to see the response.';
        this.setStatus('');
        await this.refresh();
    },

    renderFields() {
        const action = app.el('aws-action').value;

        app.el('aws-fields').replaceChildren(...this.actions[this.service][action].map((name) => {
            const label = app.item('label', '', name);
            const long = ['Body', 'Payload', 'Message', 'MessageBody'].includes(name);
            const input = app.item(long ? 'textarea' : 'input');
            input.name = name;
            input.value = this.values[name] ?? '';
            if (name === 'InstanceIds') input.placeholder = 'Comma-separated';
            label.appendChild(input);
            return label;
        }));
        this.disarm();
    },

    // app.post() drops the server's error body on 4xx/5xx, so fetch directly.
    async call(service, action, params = {}) {
        try {
            const res = await fetch(app.url('aws/request'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ service, action, params })
            });
            return await res.json();
        } catch (error) {
            return { success: false, code: 'RequestFailed', error: error.message };
        }
    },

    collectParams() {
        const params = {};
        app.el('aws-fields').querySelectorAll('input, textarea').forEach((input) => {
            if (input.value === '') return; // let the model apply its default
            params[input.name] = input.value;
            if (input.name === 'Payload') {
                try { params.Payload = JSON.parse(input.value); } catch { /* send as text */ }
            }
        });
        return params;
    },

    async run() {
        const service = this.service;
        const action = app.el('aws-action').value;
        const button = app.el('aws-run');

        if (/^(Delete|Terminate)/.test(action) && !this.armed) {
            this.armed = true;
            button.textContent = `Confirm ${action}`;
            return;
        }
        this.disarm();
        button.disabled = true;
        this.setStatus(`Running ${action}…`);

        const res = await this.call(service, action, this.collectParams());
        button.disabled = false;
        if (service !== this.service) return; // tab changed while waiting

        this.setStatus(res.success ? `${action} succeeded.` : `${res.code}: ${res.error}`, !res.success);
        app.el('aws-output').textContent = JSON.stringify(res.success ? res.data : res, null, 2);

        const isMainList = action === this.listActions[service];
        this.renderRows('aws-results', res.success && !isMainList ? this.toRows(res.data) : []);
        if (res.success) await this.refresh();
    },

    async refresh() {
        const service = this.service;
        const res = await this.call(service, this.listActions[service]);
        if (service !== this.service) return;

        if (!res.success) {
            this.setStatus(`Could not load resources. ${res.code}: ${res.error}`, true);
            return;
        }
        this.renderRows('aws-resources', this.toRows(res.data), 'Nothing here yet. Create one with the form.');
    },

    // Turns any list response into clickable rows that prefill the form.
    toRows(data) {
        const source = Array.isArray(data) ? data[0] : data;
        const key = ['Instances', 'Buckets', 'Contents', 'Functions', 'QueueUrls', 'Messages', 'Topics', 'Users', 'Roles']
            .find((k) => Array.isArray(source?.[k]));
        if (!key) return [];

        return source[key].map((item) => {
            switch (key) {
                case 'Instances': return { text: `${item.InstanceId} (${item.InstanceType}, ${item.State.Name})`, fill: { InstanceIds: item.InstanceId } };
                case 'Buckets': return { text: item.Name, fill: { Bucket: item.Name } };
                case 'Contents': return { text: `${item.Key} (${item.Size} bytes)`, fill: { Key: item.Key } };
                case 'Functions': return { text: item.FunctionName, fill: { FunctionName: item.FunctionName } };
                case 'QueueUrls': return { text: item, fill: { QueueUrl: item } };
                case 'Messages': return { text: item.Body, fill: { ReceiptHandle: item.ReceiptHandle } };
                case 'Topics': return { text: item.TopicArn, fill: { TopicArn: item.TopicArn } };
                case 'Users': return { text: item.UserName, fill: { UserName: item.UserName } };
                default: return { text: item.RoleName, fill: {} };
            }
        });
    },

    renderRows(targetId, rows, emptyText = '') {
        const nodes = rows.map(({ text, fill }) => {
            const li = app.item('li');
            const button = app.item('button', '', text || '(empty)');
            button.type = 'button';
            button.onclick = () => {
                Object.assign(this.values, fill);
                this.renderFields();
            };
            li.appendChild(button);
            return li;
        });
        if (!nodes.length && emptyText) nodes.push(app.item('li', '', emptyText));
        app.el(targetId).replaceChildren(...nodes);
    },

    disarm() {
        this.armed = false;
        const button = app.el('aws-run');
        if (button) button.textContent = 'Run action';
    },

    setStatus(text, isError = false) {
        const status = app.el('aws-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};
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
// Shared tool-builder UI. Each call returns a controller with its own state.
const createToolController = (pageId, prefix = pageId, { deploy = false } = {}) => {
    const apiBase = `${pageId}/tools`;

    return {
        selected: null,
        armed: false,

        index() {
            const root = app.el(pageId);
            if (!root || root.dataset.bound) return;
            root.dataset.bound = '1';

            app.el(`${prefix}-form`).addEventListener('submit', (e) => {
                e.preventDefault();
                void this.build();
            });
            app.el(`${prefix}-validate`).addEventListener('click', () => void this.validate());
            app.el(`${prefix}-delete`).addEventListener('click', () => void this.remove());

            void this.refresh();
        },

        // Reads text first so empty/HTML error bodies (e.g. 500s) stay readable.
        async request(url, options) {
            try {
                const res = await fetch(url, options);
                const text = await res.text();
                app.dBug('tool.request', { url, status: res.status, body: text.slice(0, 300) });
                let data;
                try {
                    data = text ? JSON.parse(text) : {};
                } catch {
                    data = { error: `HTTP ${res.status}: ${text.slice(0, 200) || 'empty response'}` };
                }
                return { ...data, ok: res.ok && data.ok !== false };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        },

        // app.post() drops the server's error body on 4xx/5xx, so use request().
        async call(path, body, query) {
            let url = app.url(`${apiBase}${path}`);
            if (query) url += (url.includes('?') ? '&' : '?') + new URLSearchParams(query);
            return this.request(url, body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(body)
            } : { credentials: 'same-origin' });
        },

        // Accepts ['a'], [{ name: 'a' }] or { a: {...} }.
        names(list) {
            if (!Array.isArray(list)) return Object.keys(list ?? {});
            return list.map((item) => typeof item === 'string' ? item : item.name ?? item.id);
        },

        async refresh() {
            const res = await this.call('');
            app.dBug('tool.refresh', { keys: Object.keys(res), tools: res.tools, templates: res.templates });
            if (!res.ok) {
                this.setStatus(`Could not load tools. ${this.message(res)}`, true);
                return;
            }

            const select = app.el(`${prefix}-form`).elements.template;
            const current = select.value;
            select.replaceChildren(...this.names(res.templates).map((name) => {
                const option = app.item('option', '', name);
                option.value = name;
                return option;
            }));
            if (this.names(res.templates).includes(current)) select.value = current;

            const rows = this.names(res.tools).map((name) => {
                const li = app.item('li');
                const button = app.item('button', '', name);
                button.type = 'button';
                button.dataset.name = name;
                button.setAttribute('aria-pressed', String(name === this.selected));
                button.onclick = () => void this.show(name);

                li.append(button);

                if (deploy) {
                    const deployBtn = app.item('button', 'tool-deploy-btn', 'Deploy');
                    deployBtn.type = 'button';
                    deployBtn.dataset.deploy = name;
                    deployBtn.onclick = (e) => {
                        e.stopPropagation();
                        void this.deploy(name);
                    };
                    li.append(' ', deployBtn);
                }

                return li;
            });
            if (!rows.length) rows.push(app.item('li', '', 'No tools yet. Build one with the form.'));
            app.el(`${prefix}-tools`).replaceChildren(...rows);
        },

        select(name) {
            this.selected = name;
            this.disarm();
            app.el(`${prefix}-selected`).hidden = !name;
            app.el(`${prefix}-selected-name`).textContent = name ?? '';
            app.el(`${prefix}-tools`).querySelectorAll('button[data-name]').forEach((b) => {
                b.setAttribute('aria-pressed', String(b.dataset.name === name));
            });
        },

        async show(name) {
            this.select(name);
            this.print('Loading…');
            this.setStatus('');

            const res = await this.call('/show', null, { name });
            app.dBug('tool.show', { name, res });
            if (name !== this.selected) return; // another tool was picked meanwhile
            if (!res.ok) {
                this.print('');
                this.setStatus(this.message(res), true);
                return;
            }
            const tool = res.tool;
            this.print(tool?.source ?? tool?.code ?? tool?.content ?? tool);
        },

        async build() {
            const form = app.el(`${prefix}-form`);
            const { name, template, description, params } = form.elements;
            let parsed;
            try {
                parsed = JSON.parse(params.value.trim() || '[]');
            } catch {
                parsed = null;
            }
            if (!Array.isArray(parsed)) {
                this.setStatus('Parameters must be a valid JSON array.', true);
                params.focus();
                return;
            }

            const button = app.el(`${prefix}-build`);
            button.disabled = true;
            this.setStatus('Building…');
            const body = {
                name: name.value.trim(), template: template.value,
                description: description.value.trim(), params: parsed
            };
            const res = await this.call('/build', body);
            button.disabled = false;

            if (!res.ok) {
                this.setStatus(this.message(res), true);
                this.print(res);
                return;
            }
            await this.refresh();
            await this.show(body.name);
            this.setStatus(`Built ${body.name}.`);
        },

        async validate() {
            const name = this.selected;
            const button = app.el(`${prefix}-validate`);
            this.disarm();
            button.disabled = true;
            this.setStatus(`Checking ${name}…`);

            const res = await this.call('/validate', { name });
            button.disabled = false;
            if (name !== this.selected) return;

            this.setStatus(res.ok ? `${name} passed the syntax check.` : this.message(res), !res.ok);
            if (!res.ok) this.print(res);
        },

        async deploy(name) {
            this.select(name);
            const list = app.el(`${prefix}-tools`);
            const buttons = list ? [...list.querySelectorAll('button')] : [];
            const deployBtn = buttons.find((b) => b.dataset.deploy === name) ?? null;

            if (deployBtn) {
                deployBtn.disabled = true;
                deployBtn.textContent = 'Deploying…';
            }
            this.setStatus(`Compiling and running ${name}…`);
            this.print('');

            let res;
            try {
                res = await this.request(app.url(`${pageId}/deploy`), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({ name })
                });
            } finally {
                if (deployBtn) {
                    deployBtn.disabled = false;
                    deployBtn.textContent = 'Deploy';
                }
            }

            if (name !== this.selected) return; // another tool was picked meanwhile

            if (!res.ok) {
                this.setStatus(this.message(res), true);
                this.print(res.output || res);
                return;
            }

            this.setStatus(`Compiled and ran ${name}.`);
            this.print(res.output || '(no output)');
        },

        async remove() {
            const name = this.selected;
            const button = app.el(`${prefix}-delete`);
            if (!this.armed) {
                this.armed = true;
                button.textContent = `Confirm delete ${name}`;
                return;
            }
            this.disarm();
            button.disabled = true;
            const res = await this.call('/delete', { name });
            button.disabled = false;

            if (!res.ok) {
                this.setStatus(this.message(res), true);
                return;
            }
            if (name === this.selected) {
                this.select(null);
                this.print('Select a tool or build a new one.');
            }
            this.setStatus(`Deleted ${name}.`);
            await this.refresh();
        },

        message(res) {
            const detail = res.error ?? res.errors ?? res.output ?? 'Request failed. See the response below.';
            return typeof detail === 'string' ? detail : JSON.stringify(detail);
        },

        print(value) {
            app.el(`${prefix}-output`).textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
        },

        disarm() {
            this.armed = false;
            app.el(`${prefix}-delete`).textContent = 'Delete tool';
        },

        setStatus(text, isError = false) {
            const status = app.el(`${prefix}-status`);
            status.textContent = text;
            status.classList.toggle('is-error', isError);
        }
    };
};
// TODO: Deploy button is wired ({ deploy: true }) and tool_controller.js / TypescriptToolModel::deploy()
// are in place, but visibility/testing is parked due to unrelated plumbing:
// 1. Verify ./build.sh bundles tool-deploy-btn into public/script.js and bypass browser cache.
// 2. Unify storage paths (app/php/storage/ts-tools vs app/php/src/cmd/storage) and /work mount.
// 3. Fix App\Exceptions\ToolNotFoundException autoloading (500s on show).
const TypescriptController = createToolController('typescript', 'ts', { deploy: true });

const GoController = createToolController('go');

const RustController = createToolController('rust');

const KubernetesController = createToolController('kubernetes');

const BoomiController = {
    armed: false,

    index() {
        const root = app.el('boomi');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        app.el('boomi-form').addEventListener('change', () => this.disarm());
        app.el('boomi-form').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.execute();
        });

        void this.load('processes', 'boomi-process');
        void this.load('atoms', 'boomi-atom');
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`boomi/${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async load(action, selectId) {
        const res = await this.call(action);
        if (!res.ok) return this.setStatus(`Could not load ${action}. ${res.error}`, true);

        app.el(selectId).replaceChildren(...res.data.map(({ id, name }) => {
            const option = app.item('option', '', name || id);
            option.value = id;
            return option;
        }));
    },

    async execute() {
        const processId = app.el('boomi-process').value;
        const atomId = app.el('boomi-atom').value;
        if (!processId || !atomId) return this.setStatus('Choose a process and a runtime.', true);

        const button = app.el('boomi-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = 'Confirm run';
            return;
        }
        this.disarm();
        button.disabled = true;
        this.setStatus('Requesting execution…');
        const res = await this.call('execute', { processId, atomId });
        button.disabled = false;

        this.setStatus(res.ok ? 'Execution requested.' : res.error, !res.ok);
        app.el('boomi-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        app.el('boomi-run').textContent = 'Run process';
    },

    setStatus(text, isError = false) {
        const status = app.el('boomi-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

const DockerController = {
    async command() {
        const select = app.el('docker-command');
        const verb   = select.value;
        const target = app.el('docker-target').value.trim();
        const line   = target ? `${verb} ${target}` : verb;

        this.setStatus(`Running ${line}…`);
        this.busy(`Running ${line}…`);

        const res = await this.call('action', {
            action: 'command',
            command: line
        });

        app.el('docker-output').textContent =
            res.ok ? (res.data || '(no output)') : res.error;
        this.setStatus(res.ok ? 'Done.' : res.error, !res.ok);
    },

    async index() {
        const root = app.el('docker');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';
        app.el('docker-refresh').addEventListener('click', () => void this.refresh());
        app.el('docker-test').addEventListener('click', () => void this.createTest());
        app.el('docker-terminal').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.command();
        });
        app.el('docker-command').addEventListener('change', () => this.showTarget());
        app.el('docker-target').addEventListener('input', () => this.disarm());
        await this.loadCommands();
        void this.refresh();
    },

    async loadCommands() {
        const res = await this.call('commands');
        if (!res.ok) return this.setStatus(res.error, true);
        const options = res.data.map((c) => {
            const option = new Option(c.name, c.name);
            if (c.target) option.setAttribute('data-target', '');
            return option;
        });
        app.el('docker-command').replaceChildren(...options);
        this.showTarget();
    },

    busy(label) {
        app.el('docker-output').replaceChildren(app.loadingSpinner(label));
    },

    async call(path, body) {
        try {
            const res = await fetch(app.url(`docker/${path}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async refresh() {
        await Promise.all([this.loadStatus(), this.loadContainers()]);
    },

    async loadStatus() {
        const res = await this.call('status');
        const box = app.el('docker-summary');
        if (!res.ok) {
            box.textContent = res.error;
            return;
        }
        const s = res.data;
        box.textContent = `Docker ${s.version}: ${s.running} running, ${s.stopped} stopped, `
            + `${s.total} containers, ${s.images} images`;
    },

    async loadContainers() {
        const res = await this.call('containers');
        if (!res.ok) return this.setStatus(res.error, true);

        const rows = res.data.map((c) => {
            const li = app.item('li', '', `${c.name} (${c.image}): ${c.status} `);
            const actions = c.state === 'running' ? ['restart', 'stop'] : ['start', 'rm'];
            li.append(
                this.button('logs', () => this.logs(c.id)),
                ...(c.state === 'running' ? [this.button('shell', () => this.shell(c.name))] : []),
                ...actions.map((a) => this.button(a, (b) => this.act(a, c, b)))
            );
            return li;
        });
        if (!rows.length) rows.push(app.item('li', '', 'No containers found.'));
        app.el('docker-list').replaceChildren(...rows);
    },

    button(label, onClick) {
        const button = app.item('button', '', label);
        button.type = 'button';
        button.onclick = () => void onClick(button);
        return button;
    },

    async create() {
        const image = app.el('docker-image').value.trim();
        const name = app.el('docker-name').value.trim();
        const button = app.el('docker-create-run');
        button.disabled = true;
        this.setStatus(`Creating container from ${image}…`);
        const res = await this.call('action', { action: 'create', image, name });
        button.disabled = false;
        if (res.ok) {
            this.setStatus(`Container ${res.data.name} created.`);
            this.showCommand(res.data.shell);
            app.el('docker-name').value = '';
        } else {
            this.setStatus(res.error, true);
        }
        await this.refresh();
    },

    shell(name) {
        this.showCommand(`docker exec -it ${name} sh`);
    },

    showCommand(command) {
        const out = app.el('docker-output');
        const copy = this.button('copy', async (b) => {
            try {
                await navigator.clipboard.writeText(command);
                b.textContent = 'copied';
            } catch (error) {
                b.textContent = 'copy failed';
            }
        });
        out.replaceChildren(
            document.createTextNode(`Run this in a terminal to log in:\n${command}\n`),
            copy
        );
    },

    async logs(id) {
        this.busy('Loading logs…');
        const res = await this.call(`logs/${id}`);
        app.el('docker-output').textContent =
            res.ok ? (res.data || '(no output)') : res.error;
    },

    async act(action, container, button) {
        // Everything except start interrupts or removes something, so confirm it.
        if (action !== 'start' && !button.dataset.armed) {
            button.dataset.armed = '1';
            button.textContent = `Confirm ${action}`;
            return;
        }
        button.disabled = true;
        this.setStatus(`Running ${action} on ${container.name}…`);
        const res = await this.call('action', { action, id: container.id });
        this.setStatus(res.ok ? `${action} finished for ${container.name}.` : res.error, !res.ok);
        await this.refresh();
    },

    setStatus(text, isError = false) {
        const status = app.el('docker-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};
const JavaController = {
    armed: false,

    index() {
        const root = app.el('java');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        const form = app.el('java-form');
        form.addEventListener('change', () => this.disarm());
        form.addEventListener('input', () => this.disarm());
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.generate();
        });
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`java/${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async generate() {
        const module = app.el('java-module').value.trim();
        const pkg = app.el('java-package').value.trim();
        const targetDir = app.el('java-target').value.trim();
        if (!module || !pkg) {
            return this.setStatus('Module name and package are required.', true);
        }

        const button = app.el('java-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = 'Confirm generate';
            return;
        }

        this.disarm();
        button.disabled = true;
        this.setStatus('Generating Java module…');

        const payload = { module, package: pkg };
        if (targetDir) payload.targetDir = targetDir;

        const res = await this.call('generate', payload);
        button.disabled = false;

        this.setStatus(res.ok ? 'Java module generated.' : res.error, !res.ok);
        app.el('java-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        const button = app.el('java-run');
        if (button) button.textContent = 'Generate module';
    },

    setStatus(text, isError = false) {
        const status = app.el('java-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

const KotlinController = {
    armed: false,

    index() {
        const root = app.el('kotlin');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        const form = app.el('kotlin-form');
        form.addEventListener('change', () => this.disarm());
        form.addEventListener('input', () => this.disarm());
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.generate();
        });
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`kotlin/${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async generate() {
        const module = app.el('kotlin-module').value.trim();
        const pkg = app.el('kotlin-package').value.trim();
        const targetDir = app.el('kotlin-target').value.trim();
        if (!module || !pkg) {
            return this.setStatus('Module name and package are required.', true);
        }

        const button = app.el('kotlin-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = 'Confirm generate';
            return;
        }

        this.disarm();
        button.disabled = true;
        this.setStatus('Generating Kotlin module…');

        const payload = { module, package: pkg };
        if (targetDir) payload.targetDir = targetDir;

        const res = await this.call('generate', payload);
        button.disabled = false;

        this.setStatus(res.ok ? 'Kotlin module generated.' : res.error, !res.ok);
        app.el('kotlin-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        const button = app.el('kotlin-run');
        if (button) button.textContent = 'Generate module';
    },

    setStatus(text, isError = false) {
        const status = app.el('kotlin-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

const ReactController = {
    armed: false,

    index() {
        const root = app.el('react');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        const form = app.el('react-form');
        form.addEventListener('change', () => this.disarm());
        form.addEventListener('input', () => this.disarm());
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.generate();
        });
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`react/${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async generate() {
        const module = app.el('react-module').value.trim();
        const namespace = app.el('react-namespace').value.trim();
        const targetDir = app.el('react-target').value.trim();
        if (!module || !namespace) {
            return this.setStatus('Module name and namespace are required.', true);
        }

        const button = app.el('react-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = 'Confirm generate';
            return;
        }

        this.disarm();
        button.disabled = true;
        this.setStatus('Generating React JS module…');

        const payload = { module, namespace };
        if (targetDir) payload.targetDir = targetDir;

        const res = await this.call('generate', payload);
        button.disabled = false;

        this.setStatus(res.ok ? 'React JS module generated.' : res.error, !res.ok);
        app.el('react-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        const button = app.el('react-run');
        if (button) button.textContent = 'Generate module';
    },

    setStatus(text, isError = false) {
        const status = app.el('react-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

const AzureController = {
    armed: false,
    vmMeta: new Map(),

    index() {
        const root = app.el('azure');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        const form = app.el('azure-form');
        form.addEventListener('change', (e) => {
            this.disarm();
            if (e.target.id === 'azure-subscription') {
                void this.loadVms();
            }
        });
        form.addEventListener('input', (e) => {
            this.disarm();
            if (e.target.id === 'azure-rg') {
                clearTimeout(this._rgTimer);
                this._rgTimer = setTimeout(() => void this.loadVms(), 300);
            }
        });
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.execute();
        });

        app.el('azure-refresh').addEventListener('click', () => {
            this.disarm();
            void this.loadVms();
        });

        void this.loadSubscriptions();
    },

    async call(path, body) {
        try {
            const res = await fetch(app.url(`azure/${path}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async loadSubscriptions() {
        const res = await this.call('subscriptions');
        if (!res.ok) return this.setStatus(`Could not load subscriptions. ${res.error}`, true);

        const select = app.el('azure-subscription');
        select.replaceChildren(...res.data.map(({ id, name, state }) => {
            const option = app.item('option', '', `${name || id}${state ? ` (${state})` : ''}`);
            option.value = id;
            return option;
        }));

        if (select.value) {
            void this.loadVms();
        }
    },

    async loadVms() {
        const subscriptionId = app.el('azure-subscription').value;
        if (!subscriptionId) return;

        const rg = app.el('azure-rg').value.trim();
        const qs = new URLSearchParams({ subscriptionId });
        if (rg) qs.set('resourceGroup', rg);

        const res = await this.call(`vms?${qs.toString()}`);
        if (!res.ok) return this.setStatus(`Could not load virtual machines. ${res.error}`, true);

        this.vmMeta.clear();
        const select = app.el('azure-vm');
        select.replaceChildren(...res.data.map((vm) => {
            this.vmMeta.set(vm.name, vm);
            const label = vm.resourceGroup ? `${vm.name} (${vm.resourceGroup})` : vm.name;
            const option = app.item('option', '', label);
            option.value = vm.name;
            return option;
        }));
    },

    async execute() {
        const subscriptionId = app.el('azure-subscription').value;
        const vmName = app.el('azure-vm').value;
        const action = app.el('azure-action').value;
        const rgInput = app.el('azure-rg').value.trim();
        const resourceGroup = rgInput || this.vmMeta.get(vmName)?.resourceGroup || '';

        if (!subscriptionId || !resourceGroup || !vmName) {
            return this.setStatus('Choose a subscription, resource group, and virtual machine.', true);
        }

        const button = app.el('azure-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = `Confirm ${action}`;
            return;
        }

        this.disarm();
        this.setBusy(true);
        this.setStatus(`Requesting ${action} on ${vmName}…`);

        const res = await this.call('execute', { subscriptionId, resourceGroup, vmName, action });
        this.setBusy(false);

        this.setStatus(res.ok ? `Action "${action}" accepted.` : res.error, !res.ok);
        app.el('azure-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        const action = app.el('azure-action')?.value || 'action';
        const button = app.el('azure-run');
        if (button) button.textContent = `Run ${action}`;
    },

    setBusy(busy) {
        for (const id of ['azure-run', 'azure-refresh']) {
            const el = app.el(id);
            if (el) el.disabled = busy;
        }
    },

    setStatus(text, isError = false) {
        const status = app.el('azure-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

const PythonController = {
    armed: false,

    index() {
        const root = app.el('python');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        const form = app.el('python-form');
        form.addEventListener('change', () => this.disarm());
        form.addEventListener('input', () => this.disarm());
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.generate();
        });
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`python/${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async generate() {
        const module = app.el('python-module').value.trim();
        const namespace = app.el('python-namespace').value.trim();
        const targetDir = app.el('python-target').value.trim();
        if (!module || !namespace) {
            return this.setStatus('Module name and namespace are required.', true);
        }

        const button = app.el('python-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = 'Confirm generate';
            return;
        }

        this.disarm();
        button.disabled = true;
        this.setStatus('Generating Python module…');

        const payload = { module, namespace };
        if (targetDir) payload.targetDir = targetDir;

        const res = await this.call('generate', payload);
        button.disabled = false;

        this.setStatus(res.ok ? 'Python module generated.' : res.error, !res.ok);
        app.el('python-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        const button = app.el('python-run');
        if (button) button.textContent = 'Generate module';
    },

    setStatus(text, isError = false) {
        const status = app.el('python-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

class AgenticController {
    constructor() {
        this.selectedAgentId = null;
        this.initElements();
        this.bindEvents();
        this.loadAgents();
    }

    // Called by app.navigation each time the page is loaded.
    static index() {
        window.agenticController = new AgenticController();
    }

    initElements() {
        this.btnRefresh = document.getElementById('btnRefreshAgents');
        this.btnCreate = document.getElementById('btnCreateAgent');
        this.btnRunTask = document.getElementById('btnRunTask');
        this.inputName = document.getElementById('agentName');
        this.inputRole = document.getElementById('agentRole');
        this.selectModel = document.getElementById('agentModel');
        this.inputTask = document.getElementById('taskPrompt');
        this.statusEl = document.getElementById('agenticStatus');
        this.tableBody = document.getElementById('agentsTableBody');
        this.logsEl = document.getElementById('agenticLogs');
    }

    bindEvents() {
        if (this.btnRefresh) {
            this.btnRefresh.addEventListener('click', () => this.loadAgents());
        }
        if (this.btnCreate) {
            this.btnCreate.addEventListener('click', () => this.createAgent());
        }
        if (this.btnRunTask) {
            this.btnRunTask.addEventListener('click', () => this.runTask());
        }
    }

    setStatus(message) {
        if (this.statusEl) {
            this.statusEl.textContent = message;
        }
    }

    setLogs(text) {
        if (this.logsEl) {
            this.logsEl.textContent = text;
        }
    }

    async request(action, payload = {}, method = 'POST') {
        const url = app.url(`agentic/${action}`);
        const options = {
            method,
            headers: { 'Content-Type': 'application/json' }
        };
        if (method !== 'GET') {
            options.body = JSON.stringify(payload);
        }
        const response = await fetch(url, options);
        return response.json();
    }

    async loadAgents() {
        this.setStatus('Loading agents...');
        try {
            const data = await this.request('list', {}, 'GET');
            if (data.success) {
                this.renderAgents(data.agents || []);
                this.setStatus(`Loaded ${(data.agents || []).length} agent(s).`);
            } else {
                this.setStatus(`Error: ${data.error || 'Failed to load agents.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    renderAgents(agents) {
        if (!this.tableBody) return;
        this.tableBody.innerHTML = '';

        if (agents.length === 0) {
            this.tableBody.innerHTML = '<tr><td colspan="6" class="empty-row">No agents found.</td></tr>';
            return;
        }

        agents.forEach(agent => {
            const tr = document.createElement('tr');
            if (agent.id === this.selectedAgentId) {
                tr.classList.add('selected');
            }

            tr.addEventListener('click', (e) => {
                if (e.target.tagName.toLowerCase() === 'button') return;
                this.selectedAgentId = agent.id;
                document.querySelectorAll('#agentsTableBody tr').forEach(r => r.classList.remove('selected'));
                tr.classList.add('selected');
                this.setStatus(`Selected agent: ${agent.name} (${agent.id})`);
            });

            const statusClass = agent.status === 'running'
                ? 'status-running'
                : agent.status === 'stopped' ? 'status-stopped' : 'status-idle';

            tr.innerHTML = `
                <td>${this.escapeHtml(agent.id)}</td>
                <td>${this.escapeHtml(agent.name)}</td>
                <td>${this.escapeHtml(agent.role)}</td>
                <td>${this.escapeHtml(agent.model)}</td>
                <td><span class="status-badge ${statusClass}">${this.escapeHtml(agent.status)}</span></td>
                <td>
                    <div class="action-buttons">
                        <button class="btn-success" data-action="start">Start</button>
                        <button class="btn-warning" data-action="stop">Stop</button>
                        <button class="btn-primary" data-action="logs">Logs</button>
                        <button class="btn-danger" data-action="delete">Delete</button>
                    </div>
                </td>
            `;

            tr.querySelector('[data-action="start"]').addEventListener('click', () => this.controlAgent(agent.id, 'start'));
            tr.querySelector('[data-action="stop"]').addEventListener('click', () => this.controlAgent(agent.id, 'stop'));
            tr.querySelector('[data-action="logs"]').addEventListener('click', () => this.fetchLogs(agent.id));
            tr.querySelector('[data-action="delete"]').addEventListener('click', () => this.deleteAgent(agent.id));

            this.tableBody.appendChild(tr);
        });
    }

    async createAgent() {
        const name = (this.inputName?.value || '').trim();
        const role = (this.inputRole?.value || '').trim();
        const model = this.selectModel?.value || 'default';

        if (!name) {
            this.setStatus('Please enter an agent name.');
            return;
        }

        this.setStatus('Creating agent...');
        try {
            const data = await this.request('create', { name, role, model });
            if (data.success) {
                this.inputName.value = '';
                this.inputRole.value = '';
                this.setStatus(`Created agent "${name}".`);
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Could not create agent.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async controlAgent(id, action) {
        this.setStatus(`Sending "${action}" to agent ${id}...`);
        try {
            const data = await this.request(action, { id });
            if (data.success) {
                this.setStatus(data.message || `Action "${action}" succeeded.`);
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Action failed.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async deleteAgent(id) {
        if (!confirm(`Delete agent ${id}?`)) return;
        this.setStatus(`Deleting agent ${id}...`);
        try {
            const data = await this.request('delete', { id });
            if (data.success) {
                if (this.selectedAgentId === id) this.selectedAgentId = null;
                this.setStatus(`Deleted agent ${id}.`);
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Delete failed.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async runTask() {
        const prompt = (this.inputTask?.value || '').trim();
        if (!this.selectedAgentId) {
            this.setStatus('Please select an agent row first.');
            return;
        }
        if (!prompt) {
            this.setStatus('Please enter a task prompt.');
            return;
        }

        this.setStatus(`Running task on ${this.selectedAgentId}...`);
        try {
            const data = await this.request('run_task', {
                id: this.selectedAgentId,
                prompt
            });
            if (data.success) {
                this.inputTask.value = '';
                this.setStatus(`Task completed by ${this.selectedAgentId}.`);
                this.setLogs(data.output || 'Task completed.');
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Task execution failed.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async fetchLogs(id) {
        this.setStatus(`Fetching logs for ${id}...`);
        try {
            const data = await this.request('logs', { id });
            if (data.success) {
                this.setLogs((data.logs || []).join('\n') || 'No logs recorded.');
                this.setStatus(`Loaded logs for ${id}.`);
            } else {
                this.setStatus(`Error: ${data.error || 'Could not load logs.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
}

const KafkaController = {
    index() {
        const root = app.el('kafka');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        app.el('kafka-refresh-topics').addEventListener('click', () => void this.refreshTopics());
        app.el('kafka-refresh-groups').addEventListener('click', () => void this.refreshGroups());
        app.el('kafka-create-topic').addEventListener('click', () => void this.createTopic());

        void this.refreshTopics();
        void this.refreshGroups();
    },

    async call(path, body) {
        try {
            const res = await fetch(app.url(`kafka/${path}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async refreshTopics() {
        const res = await this.call('topics');
        if (!res.ok) return this.setStatus(res.error, true);

        const rows = res.data.map((t) => {
            const li = app.item('li', '', t.name + ' ');
            li.append(
                this.button('describe', () => this.describeTopic(t.name)),
                this.button('first 20 messages', () => this.messages(t.name)),
                this.button('delete', (b) => this.deleteTopic(t.name, b))
            );
            return li;
        });
        if (!rows.length) rows.push(app.item('li', '', 'No topics found.'));
        app.el('kafka-topic-list').replaceChildren(...rows);
        this.setStatus(`Loaded ${res.data.length} topic(s).`);
    },

    async refreshGroups() {
        const res = await this.call('groups');
        if (!res.ok) return this.setStatus(res.error, true);

        const rows = res.data.map((g) => {
            const li = app.item('li', '', g.id + ' ');
            li.append(this.button('describe', () => this.describeGroup(g.id)));
            return li;
        });
        if (!rows.length) rows.push(app.item('li', '', 'No consumer groups found.'));
        app.el('kafka-group-list').replaceChildren(...rows);
    },

    button(label, onClick) {
        const button = app.item('button', '', label);
        button.type = 'button';
        button.onclick = () => void onClick(button);
        return button;
    },

    async describeTopic(name) {
        this.setStatus(`Describing topic ${name}…`);
        const res = await this.call(`topic?name=${encodeURIComponent(name)}`);
        app.el('kafka-output').textContent = res.ok
            ? (res.data.description || '(empty)')
            : res.error;
        this.setStatus(res.ok ? `Topic ${name}` : res.error, !res.ok);
    },

    async describeGroup(id) {
        this.setStatus(`Describing group ${id}…`);
        const res = await this.call(`group?name=${encodeURIComponent(id)}`);
        app.el('kafka-output').textContent = res.ok
            ? (res.data.description || '(empty)')
            : res.error;
        this.setStatus(res.ok ? `Group ${id}` : res.error, !res.ok);
    },

    async messages(topic) {
        this.setStatus(`Reading messages from ${topic}…`);
        const res = await this.call(`messages?name=${encodeURIComponent(topic)}`);
        app.el('kafka-output').textContent = res.ok
            ? (res.data || '(no messages or timeout)')
            : res.error;
        this.setStatus(res.ok ? `Messages from ${topic}` : res.error, !res.ok);
    },

    async createTopic() {
        const name = (app.el('kafka-new-topic').value || '').trim();
        if (!name) return this.setStatus('Enter a topic name', true);

        const partitions = parseInt(app.el('kafka-partitions').value, 10) || 1;
        const replication = parseInt(app.el('kafka-replication').value, 10) || 1;

        this.setStatus(`Creating topic ${name}…`);
        const res = await this.call('action', {
            action: 'create-topic',
            name,
            options: { partitions, replication }
        });
        this.setStatus(res.ok ? `Created topic ${name}` : res.error, !res.ok);
        if (res.ok) {
            app.el('kafka-new-topic').value = '';
            await this.refreshTopics();
        }
    },

    async deleteTopic(name, button) {
        // Destructive: require a second click to confirm.
        if (!button.dataset.armed) {
            button.dataset.armed = '1';
            button.textContent = 'Confirm delete';
            button.onblur = () => {
                delete button.dataset.armed;
                button.textContent = 'delete';
            };
            button.focus(); // Safari does not focus buttons on click
            return;
        }
        button.disabled = true;
        this.setStatus(`Deleting topic ${name}…`);
        const res = await this.call('action', { action: 'delete-topic', name });
        this.setStatus(res.ok ? `Deleted topic ${name}` : res.error, !res.ok);
        await this.refreshTopics();
    },

    setStatus(text, isError = false) {
        const status = app.el('kafka-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

const ProfileController = {
    // Add a field here to show it. To save a new one, PHP and the database need it too.
    fields: [
        { name: 'display_name', label: 'Display name', type: 'text', required: true, autocomplete: 'name' },
        { name: 'email', label: 'Email', type: 'email', readonly: true },
        { name: 'provider', label: 'Signed in with', type: 'text', readonly: true },
        { name: 'marketing_opt_in', label: 'Occasional promotional emails', type: 'checkbox' },
        { name: 'terms_accepted', label: 'Consumer Terms & Usage Policy accepted', type: 'checkbox', required: true }
    ],

    async index() {
        const form = app.el('profile-fields');
        if (!form || form.dataset.bound) return;
        form.dataset.bound = '1';

        const res = await this.call('profile');
        if (!res.ok || !res.user) {
            app.flash('Please sign in to see your profile.', 'error', { text: 'Sign in', page: 'login' });
            return;
        }

        const save = app.item('button', '', 'Save profile');
        save.type = 'submit';
        form.replaceChildren(...this.fields.map((field) => this.input(field, res.user)), save);
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.save(form, save);
        });
    },

    input(field, user) {
        const label = app.item('label', field.type === 'checkbox' ? 'profile-check' : '');
        const input = app.item('input');
        input.name = field.name;
        input.type = field.type;
        input.required = Boolean(field.required);
        input.readOnly = Boolean(field.readonly);
        if (field.autocomplete) input.autocomplete = field.autocomplete;

        if (field.type === 'checkbox') {
            input.checked = Boolean(user[field.name]);
            label.append(input, field.label);
        } else {
            input.value = user[field.name] ?? '';
            label.append(field.label, input);
        }
        return label;
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`auth/${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async save(form, button) {
        const body = Object.fromEntries(this.fields.filter((f) => !f.readonly).map((f) => {
            const input = form.elements.namedItem(f.name);
            return [f.name, f.type === 'checkbox' ? input.checked : input.value.trim()];
        }));
        button.disabled = true;
        const res = await this.call('updateProfile', body);
        button.disabled = false;
        app.flash(res.ok ? 'Profile saved.' : res.error, res.ok ? 'success' : 'error');
    }
};

const DockerfileController = createCrudController('dockerfile', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

const TestcasesController = createCrudController('testcases', [
    {
        "name": "title",
        "label": "Test name",
        "type": "text",
        "required": true
    },
    {
        "name": "feature",
        "label": "Feature or class",
        "type": "text",
        "required": true
    },
    {
        "name": "scenario",
        "label": "Given \/ when",
        "type": "textarea",
        "required": true
    },
    {
        "name": "expected",
        "label": "Then (expected result)",
        "type": "textarea",
        "required": true
    },
    {
        "name": "test_file",
        "label": "Test file path",
        "type": "text",
        "required": false
    },
    {
        "name": "passing",
        "label": "Passing",
        "type": "checkbox",
        "required": false
    },
    {
        "name": "refactored",
        "label": "Refactored",
        "type": "checkbox",
        "required": false
    },
    {
        "name": "notes",
        "label": "Notes",
        "type": "text",
        "required": false
    }
]);

const UsersController = createCrudController('users', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
    }
]);

// Base CRUD controller for the "nodejs" module (list, save, delete).
const base = createCrudController('nodejs', [
    { name: 'name', label: 'Name', type: 'text', required: false }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves NodejsController.
const NodejsController = Object.assign(Object.create(base), {
    // Preserve CRUD lifecycle setup, bind UI actions once, and fetch the generator payload.
    index() {
        base.index?.call(this);
        this._bindGeneratorUi();
        this.loadGenerator().catch((err) => console.error('nodejs/app failed:', err));
    },

    // Retrieve TypeScript generator source from nodejs/app and store it in state.
    async loadGenerator() {
        const payload = this._unwrapPayload(await app.get('nodejs/app'));
        if (!payload?.file) return null;

        this.generator = {
            filename: payload.filename || 'generate-mvc.ts',
            file: payload.file
        };
        return this.generator;
    },

    // Trigger a browser download using the cached or newly fetched generator.
    async downloadGenerator() {
        const gen = this.generator || await this.loadGenerator();
        if (!gen?.file) return null;

        this._triggerDownload(gen.filename, gen.file);
        return gen.filename;
    },

    // =====================================================================
    // GENERAL HELPERS
    // =====================================================================

    _unwrapPayload(res) {
        return res?.data ?? res ?? null;
    },

    _triggerDownload(filename, content) {
        const blob = new Blob([content], { type: 'text/typescript;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    _bindGeneratorUi() {
        const root = app.el('nodejs');
        if (!root || root.dataset.uiBound === '1') return;
        root.dataset.uiBound = '1';

        const status = app.el('nodejs-gen-status') || app.el('nodejs-status');
        const downloadBtn = app.el('nodejs-download-btn');
        const previewBtn = app.el('nodejs-preview-btn');
        const previewWrap = app.el('nodejs-preview-wrap');
        const previewCode = app.el('nodejs-preview-code');

        const setStatus = (msg, isError = false) => {
            if (!status) return;
            status.textContent = msg;
            status.classList.toggle('is-error', isError);
        };

        downloadBtn?.addEventListener('click', async () => {
            downloadBtn.disabled = true;
            setStatus('Fetching generator...');
            try {
                const filename = await this.downloadGenerator();
                setStatus(
                    filename ? `Downloaded ${filename}.` : 'Could not download generator from nodejs/app.',
                    !filename
                );
            } finally {
                downloadBtn.disabled = false;
            }
        });

        previewBtn?.addEventListener('click', async () => {
            if (!previewWrap || !previewCode) return;
            if (!previewWrap.hidden) {
                previewWrap.hidden = true;
                return;
            }
            const gen = this.generator || await this.loadGenerator();
            if (!gen?.file) {
                setStatus('Generator source unavailable.', true);
                return;
            }
            previewCode.textContent = gen.file;
            previewWrap.hidden = false;
            setStatus(`Loaded ${gen.filename} preview.`);
        });
    }
});

const SendgridController = createCrudController('sendgrid', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

const AjbellController = createCrudController('ajbell', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
    }
]);

const ZohoController = createCrudController('zoho', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
    }
]);

const TwilioController = createCrudController('twilio', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
    }
]);

// Base CRUD controller for the "unity" module (list, save, delete).
const UnityBase = createCrudController('unity', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves UnityController.
const UnityController = Object.assign(Object.create(UnityBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        UnityBase.index?.call(this);
        this.alert();
    },
    async alert(){
	alert("Unity 3D");
    }
});

// Base CRUD controller for the "grafana" module (list, save, delete).
const GrafanaBase = createCrudController('grafana', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves GrafanaController.
const GrafanaController = Object.assign(Object.create(GrafanaBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        GrafanaBase.index?.call(this);
    }
});

// Base CRUD controller for the "prometheus" module (list, save, delete).
const PrometheusBase = createCrudController('prometheus', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves PrometheusController.
const PrometheusController = Object.assign(Object.create(PrometheusBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        PrometheusBase.index?.call(this);
    }
});

// Base CRUD controller for the "nurelic" module (list, save, delete).
const NurelicBase = createCrudController('nurelic', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves NurelicController.
const NurelicController = Object.assign(Object.create(NurelicBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        NurelicBase.index?.call(this);
    }
});

// Base CRUD controller for the "sass" module (list, save, delete).
const SassBase = createCrudController('sass', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves SassController.
const SassController = Object.assign(Object.create(SassBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        SassBase.index?.call(this);
    }
});

// Base CRUD controller for the "jquery" module (list, save, delete).
const JqueryBase = createCrudController('jquery', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves JqueryController.
const JqueryController = Object.assign(Object.create(JqueryBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        JqueryBase.index?.call(this);
    }
});

// Base CRUD controller for the "webpack" module (list, save, delete).
const WebpackBase = createCrudController('webpack', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves WebpackController.
const WebpackController = Object.assign(Object.create(WebpackBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        WebpackBase.index?.call(this);
    }
});

document.addEventListener('DOMContentLoaded', () => {

    app.init();

    const toggleBtn = document.getElementById('menu-toggle');
    const menu = document.getElementById('nav-menu');

    const setMenuState = (open) => {
        menu?.classList.toggle('show', open);
        toggleBtn?.setAttribute('aria-expanded', String(open));
    };

    toggleBtn?.addEventListener('click', () => {
        setMenuState(!menu.classList.contains('show'));
    });

    // Close menu on nav item selection (SPA navigation friendly)
    menu?.addEventListener('click', (event) => {
        const link = event.target.closest('.nav-link');
        if (link) {
            setMenuState(false);
        }
    });

    // Close menu on Escape key press
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            setMenuState(false);
        }
    });
});
