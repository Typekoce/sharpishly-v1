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