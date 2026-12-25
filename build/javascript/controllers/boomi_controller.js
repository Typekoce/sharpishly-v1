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
