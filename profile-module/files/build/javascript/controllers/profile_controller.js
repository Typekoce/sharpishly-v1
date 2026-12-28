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
