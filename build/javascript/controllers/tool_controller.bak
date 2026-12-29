// Shared tool-builder UI. Each call returns a controller with its own state.
const createToolController = (pageId, prefix = pageId) => {
    const apiBase = `${pageId}/tools`;

    return {
        selected: null,
        armed: false,

        index() {
            const root = app.el(pageId);
            if (!root || root.dataset.bound) return;
            root.dataset.bound = '1';

            app.el(`${prefix}-form`).addEventListener('submit', (e) => {
                e.preventDefault();
                void this.build();
            });
            app.el(`${prefix}-validate`).addEventListener('click', () => void this.validate());
            app.el(`${prefix}-delete`).addEventListener('click', () => void this.remove());

            void this.refresh();
        },

        // app.post() drops the server's error body on 4xx/5xx, so fetch directly.
        async call(path, body, query) {
            try {
                let url = app.url(`${apiBase}${path}`);
                if (query) url += (url.includes('?') ? '&' : '?') + new URLSearchParams(query);
                const res = await fetch(url, body ? {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                } : undefined);
                const data = await res.json();
                return { ...data, ok: res.ok && data.ok !== false };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        },

        // Accepts ['a'], [{ name: 'a' }] or { a: {...} }.
        names(list) {
            if (!Array.isArray(list)) return Object.keys(list ?? {});
            return list.map((item) => typeof item === 'string' ? item : item.name ?? item.id);
        },

        async refresh() {
            const res = await this.call('');
            if (!res.ok) {
                this.setStatus(`Could not load tools. ${this.message(res)}`, true);
                return;
            }

            const select = app.el(`${prefix}-form`).elements.template;
            const current = select.value;
            select.replaceChildren(...this.names(res.templates).map((name) => {
                const option = app.item('option', '', name);
                option.value = name;
                return option;
            }));
            if (this.names(res.templates).includes(current)) select.value = current;

            const rows = this.names(res.tools).map((name) => {
                const li = app.item('li');
                const button = app.item('button', '', name);
                button.type = 'button';
                button.dataset.name = name;
                button.setAttribute('aria-pressed', String(name === this.selected));
                button.onclick = () => void this.show(name);
                li.appendChild(button);
                return li;
            });
            if (!rows.length) rows.push(app.item('li', '', 'No tools yet. Build one with the form.'));
            app.el(`${prefix}-tools`).replaceChildren(...rows);
        },

        select(name) {
            this.selected = name;
            this.disarm();
            app.el(`${prefix}-selected`).hidden = !name;
            app.el(`${prefix}-selected-name`).textContent = name ?? '';
            app.el(`${prefix}-tools`).querySelectorAll('button').forEach((b) => {
                b.setAttribute('aria-pressed', String(b.dataset.name === name));
            });
        },

        async show(name) {
            this.select(name);
            this.print('Loading…');
            this.setStatus('');

            const res = await this.call('/show', null, { name });
            if (name !== this.selected) return; // another tool was picked meanwhile
            if (!res.ok) {
                this.print('');
                this.setStatus(this.message(res), true);
                return;
            }
            const tool = res.tool;
            this.print(tool?.source ?? tool?.code ?? tool?.content ?? tool);
        },

        async build() {
            const form = app.el(`${prefix}-form`);
            const { name, template, description, params } = form.elements;
            let parsed;
            try {
                parsed = JSON.parse(params.value.trim() || '[]');
            } catch {
                parsed = null;
            }
            if (!Array.isArray(parsed)) {
                this.setStatus('Parameters must be a valid JSON array.', true);
                params.focus();
                return;
            }

            const button = app.el(`${prefix}-build`);
            button.disabled = true;
            this.setStatus('Building…');
            const body = {
                name: name.value.trim(), template: template.value,
                description: description.value.trim(), params: parsed
            };
            const res = await this.call('/build', body);
            button.disabled = false;

            if (!res.ok) {
                this.setStatus(this.message(res), true);
                this.print(res);
                return;
            }
            await this.refresh();
            await this.show(body.name);
            this.setStatus(`Built ${body.name}.`);
        },

        async validate() {
            const name = this.selected;
            const button = app.el(`${prefix}-validate`);
            this.disarm();
            button.disabled = true;
            this.setStatus(`Checking ${name}…`);

            const res = await this.call('/validate', { name });
            button.disabled = false;
            if (name !== this.selected) return;

            this.setStatus(res.ok ? `${name} passed the syntax check.` : this.message(res), !res.ok);
            if (!res.ok) this.print(res);
        },

        async remove() {
            const name = this.selected;
            const button = app.el(`${prefix}-delete`);
            if (!this.armed) {
                this.armed = true;
                button.textContent = `Confirm delete ${name}`;
                return;
            }
            this.disarm();
            button.disabled = true;
            const res = await this.call('/delete', { name });
            button.disabled = false;

            if (!res.ok) {
                this.setStatus(this.message(res), true);
                return;
            }
            if (name === this.selected) {
                this.select(null);
                this.print('Select a tool or build a new one.');
            }
            this.setStatus(`Deleted ${name}.`);
            await this.refresh();
        },

        message(res) {
            const detail = res.error ?? res.errors ?? res.output ?? 'Request failed. See the response below.';
            return typeof detail === 'string' ? detail : JSON.stringify(detail);
        },

        print(value) {
            app.el(`${prefix}-output`).textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
        },

        disarm() {
            this.armed = false;
            app.el(`${prefix}-delete`).textContent = 'Delete tool';
        },

        setStatus(text, isError = false) {
            const status = app.el(`${prefix}-status`);
            status.textContent = text;
            status.classList.toggle('is-error', isError);
        }
    };
};
