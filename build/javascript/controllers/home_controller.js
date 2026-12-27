const HomeController = Object.assign(Object.create(RenderController), {
    // init() {
    //     this.records();
    // },

    init() {
        this.records();
        void this.showUser();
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