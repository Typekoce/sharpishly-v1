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
