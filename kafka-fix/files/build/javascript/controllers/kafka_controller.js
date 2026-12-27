const KafkaController = {
    index() {
        const root = app.el('kafka');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        app.el('kafka-refresh-topics').addEventListener('click', () => void this.refreshTopics());
        app.el('kafka-refresh-groups').addEventListener('click', () => void this.refreshGroups());
        app.el('kafka-create-topic').addEventListener('click', () => void this.createTopic());

        void this.refreshTopics();
        void this.refreshGroups();
    },

    async call(path, body) {
        try {
            const res = await fetch(app.url(`kafka/${path}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async refreshTopics() {
        const res = await this.call('topics');
        if (!res.ok) return this.setStatus(res.error, true);

        const rows = res.data.map((t) => {
            const li = app.item('li', '', t.name + ' ');
            li.append(
                this.button('describe', () => this.describeTopic(t.name)),
                this.button('first 20 messages', () => this.messages(t.name)),
                this.button('delete', (b) => this.deleteTopic(t.name, b))
            );
            return li;
        });
        if (!rows.length) rows.push(app.item('li', '', 'No topics found.'));
        app.el('kafka-topic-list').replaceChildren(...rows);
        this.setStatus(`Loaded ${res.data.length} topic(s).`);
    },

    async refreshGroups() {
        const res = await this.call('groups');
        if (!res.ok) return this.setStatus(res.error, true);

        const rows = res.data.map((g) => {
            const li = app.item('li', '', g.id + ' ');
            li.append(this.button('describe', () => this.describeGroup(g.id)));
            return li;
        });
        if (!rows.length) rows.push(app.item('li', '', 'No consumer groups found.'));
        app.el('kafka-group-list').replaceChildren(...rows);
    },

    button(label, onClick) {
        const button = app.item('button', '', label);
        button.type = 'button';
        button.onclick = () => void onClick(button);
        return button;
    },

    async describeTopic(name) {
        this.setStatus(`Describing topic ${name}…`);
        const res = await this.call(`topic?name=${encodeURIComponent(name)}`);
        app.el('kafka-output').textContent = res.ok
            ? (res.data.description || '(empty)')
            : res.error;
        this.setStatus(res.ok ? `Topic ${name}` : res.error, !res.ok);
    },

    async describeGroup(id) {
        this.setStatus(`Describing group ${id}…`);
        const res = await this.call(`group?name=${encodeURIComponent(id)}`);
        app.el('kafka-output').textContent = res.ok
            ? (res.data.description || '(empty)')
            : res.error;
        this.setStatus(res.ok ? `Group ${id}` : res.error, !res.ok);
    },

    async messages(topic) {
        this.setStatus(`Reading messages from ${topic}…`);
        const res = await this.call(`messages?name=${encodeURIComponent(topic)}`);
        app.el('kafka-output').textContent = res.ok
            ? (res.data || '(no messages or timeout)')
            : res.error;
        this.setStatus(res.ok ? `Messages from ${topic}` : res.error, !res.ok);
    },

    async createTopic() {
        const name = (app.el('kafka-new-topic').value || '').trim();
        if (!name) return this.setStatus('Enter a topic name', true);

        const partitions = parseInt(app.el('kafka-partitions').value, 10) || 1;
        const replication = parseInt(app.el('kafka-replication').value, 10) || 1;

        this.setStatus(`Creating topic ${name}…`);
        const res = await this.call('action', {
            action: 'create-topic',
            name,
            options: { partitions, replication }
        });
        this.setStatus(res.ok ? `Created topic ${name}` : res.error, !res.ok);
        if (res.ok) {
            app.el('kafka-new-topic').value = '';
            await this.refreshTopics();
        }
    },

    async deleteTopic(name, button) {
        // Destructive: require a second click to confirm.
        if (!button.dataset.armed) {
            button.dataset.armed = '1';
            button.textContent = 'Confirm delete';
            button.onblur = () => {
                delete button.dataset.armed;
                button.textContent = 'delete';
            };
            button.focus(); // Safari does not focus buttons on click
            return;
        }
        button.disabled = true;
        this.setStatus(`Deleting topic ${name}…`);
        const res = await this.call('action', { action: 'delete-topic', name });
        this.setStatus(res.ok ? `Deleted topic ${name}` : res.error, !res.ok);
        await this.refreshTopics();
    },

    setStatus(text, isError = false) {
        const status = app.el('kafka-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};
