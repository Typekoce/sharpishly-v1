const HomeController = Object.assign(Object.create(RenderController), {
    init() {
        this.records();
    },

    async records() {
        this._clearEditState();
        await this.index('home', 'todo/read');
    },

    renderRecords(container, records) {
        RenderController.renderRecords.call(this, container, records);

        const labels = container.querySelectorAll('.metric-item .metric-label');
        records.forEach((record, index) => {
            const labelSpan = labels[index];
            if (!labelSpan) return;

            labelSpan.onclick = () => {
                app.dBug('HomeController', 'labelSpan clicked', { index, id: record?.id });
                this.editRecords(record);
            };
        });
    },

    editRecords(record) {
        if (!record?.id) return;

        const form = this._ensureForm();
        if (!form) return;

        app.data.editingId = record.id;
        this._populateForm(form, record);
        this._setSubmitAction(form, 'Update Record', () => this._submitUpdate(form));
        this._ensureCancelButton(form);
    },

    async _submitUpdate(form) {
        const payload = this._readFormPayload(form, { id: app.data.editingId });
        if (!payload.id || !payload.title) {
            alert('Title is required.');
            return;
        }

        const res = await app.post('todo/update', payload);
        app.dBug('todo/update',{res:res});
        if (res?.success) {
            await this.records();
        } else {
            alert(res?.error || 'Unable to update record.');
        }
    },

    _ensureForm() {
        const container = app.getDom('home');
        if (!container) return null;
        return container.querySelector('.render-form') || this.createForm(container).querySelector('.render-form');
    },

    _populateForm(form, record) {
        const title = form.querySelector('[name="title"]');
        const description = form.querySelector('[name="description"]');
        if (title) title.value = record.title ?? '';
        if (description) description.value = record.description ?? '';
        title?.focus();
    },

    _readFormPayload(form, extra = {}) {
        return {
            ...extra,
            title: form.querySelector('[name="title"]')?.value.trim() || '',
            description: form.querySelector('[name="description"]')?.value.trim() || ''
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
        app.data.editingId = null;
    }
});