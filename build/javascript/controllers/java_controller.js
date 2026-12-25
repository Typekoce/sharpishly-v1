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
