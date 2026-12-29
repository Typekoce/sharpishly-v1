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
