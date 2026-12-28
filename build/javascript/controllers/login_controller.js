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
