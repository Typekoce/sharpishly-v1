const DockerController = {
    async command() {
        const select = app.el('docker-command');
        const verb   = select.value;
        const target = app.el('docker-target').value.trim();
        const line   = target ? `${verb} ${target}` : verb;

        this.setStatus(`Running ${line}…`);
        this.busy(`Running ${line}…`);

        const res = await this.call('action', {
            action: 'command',
            command: line
        });

        app.el('docker-output').textContent =
            res.ok ? (res.data || '(no output)') : res.error;
        this.setStatus(res.ok ? 'Done.' : res.error, !res.ok);
    },

    async index() {
        const root = app.el('docker');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';
        app.el('docker-refresh').addEventListener('click', () => void this.refresh());
        app.el('docker-test').addEventListener('click', () => void this.createTest());
        app.el('docker-terminal').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.command();
        });
        app.el('docker-command').addEventListener('change', () => this.showTarget());
        app.el('docker-target').addEventListener('input', () => this.disarm());
        await this.loadCommands();
        void this.refresh();
    },

    async loadCommands() {
        const res = await this.call('commands');
        if (!res.ok) return this.setStatus(res.error, true);
        const options = res.data.map((c) => {
            const option = new Option(c.name, c.name);
            if (c.target) option.setAttribute('data-target', '');
            return option;
        });
        app.el('docker-command').replaceChildren(...options);
        this.showTarget();
    },

    busy(label) {
        app.el('docker-output').replaceChildren(app.loadingSpinner(label));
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
        await Promise.all([this.loadStatus(), this.loadContainers()]);
    },

    async loadStatus() {
        const res = await this.call('status');
        const box = app.el('docker-summary');
        if (!res.ok) {
            box.textContent = res.error;
            return;
        }
        const s = res.data;
        box.textContent = `Docker ${s.version}: ${s.running} running, ${s.stopped} stopped, `
            + `${s.total} containers, ${s.images} images`;
    },

    async loadContainers() {
        const res = await this.call('containers');
        if (!res.ok) return this.setStatus(res.error, true);

        const rows = res.data.map((c) => {
            const li = app.item('li', '', `${c.name} (${c.image}): ${c.status} `);
            const actions = c.state === 'running' ? ['restart', 'stop'] : ['start', 'rm'];
            li.append(
                this.button('logs', () => this.logs(c.id)),
                ...(c.state === 'running' ? [this.button('shell', () => this.shell(c.name))] : []),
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

    async create() {
        const image = app.el('docker-image').value.trim();
        const name = app.el('docker-name').value.trim();
        const button = app.el('docker-create-run');
        button.disabled = true;
        this.setStatus(`Creating container from ${image}…`);
        const res = await this.call('action', { action: 'create', image, name });
        button.disabled = false;
        if (res.ok) {
            this.setStatus(`Container ${res.data.name} created.`);
            this.showCommand(res.data.shell);
            app.el('docker-name').value = '';
        } else {
            this.setStatus(res.error, true);
        }
        await this.refresh();
    },

    shell(name) {
        this.showCommand(`docker exec -it ${name} sh`);
    },

    showCommand(command) {
        const out = app.el('docker-output');
        const copy = this.button('copy', async (b) => {
            try {
                await navigator.clipboard.writeText(command);
                b.textContent = 'copied';
            } catch (error) {
                b.textContent = 'copy failed';
            }
        });
        out.replaceChildren(
            document.createTextNode(`Run this in a terminal to log in:\n${command}\n`),
            copy
        );
    },

    async logs(id) {
        this.busy('Loading logs…');
        const res = await this.call(`logs/${id}`);
        app.el('docker-output').textContent =
            res.ok ? (res.data || '(no output)') : res.error;
    },

    async act(action, container, button) {
        // Everything except start interrupts or removes something, so confirm it.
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