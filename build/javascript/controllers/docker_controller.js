const DockerController = {
    index() {
        const root = app.el('docker');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';
        app.el('docker-refresh').addEventListener('click', () => void this.refresh());
        void this.refresh();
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
        const res = await this.call('containers');
        if (!res.ok) return this.setStatus(res.error, true);

        const rows = res.data.map((c) => {
            const li = app.item('li', '', `${c.name} (${c.image}): ${c.status} `);
            const actions = c.state === 'running' ? ['restart', 'stop'] : ['start'];
            li.append(
                this.button('logs', () => this.logs(c.id)),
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

    async logs(id) {
        const res = await this.call(`logs/${id}`);
        app.el('docker-output').textContent = res.ok ? res.data || '(no output)' : res.error;
    },

    async act(action, container, button) {
        // Stop and restart interrupt a running service, so ask for a second click.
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
