// Builds one labelled control from a field definition.
const buildField = (field) => {
    const label = app.item('label', field.type === 'checkbox' ? 'crud-check' : '');
    const tag = ['textarea', 'select'].includes(field.type) ? field.type : 'input';
    const input = app.item(tag);
    input.name = field.name;
    input.required = Boolean(field.required);
    if (tag === 'input') input.type = field.type;
    if (field.type === 'number') input.step = 'any';
    (field.options ?? []).forEach((value) => {
        const option = app.item('option', '', value);
        option.value = value;
        input.append(option);
    });
    if (field.type === 'checkbox') label.append(input, field.label);
    else label.append(field.label, input);
    return label;
};

const readField = (input) => input.type === 'checkbox' ? input.checked : input.value.trim();

const apiCall = async (path, body) => {
    try {
        const res = await fetch(app.url(path), body ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        } : undefined);
        return await res.json();
    } catch (error) {
        return { ok: false, error: error.message };
    }
};

const setStatus = (id, text, isError = false) => {
    const status = app.el(id);
    status.textContent = text;
    status.classList.toggle('is-error', isError);
};

// The list, add and delete screen used by every baked module.
const createCrudController = (slug, fields) => ({
    fields,

    index() {
        const form = app.el(`${slug}-form`);
        if (!form || form.dataset.bound) return;
        form.dataset.bound = '1';

        const save = app.item('button', '', 'Save');
        save.type = 'submit';
        form.replaceChildren(...this.fields.map(buildField), save);
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            save.disabled = true;
            const body = Object.fromEntries(this.fields.map((f) => [f.name, readField(form.elements.namedItem(f.name))]));
            const res = await apiCall(`${slug}/save`, body);
            save.disabled = false;
            setStatus(`${slug}-status`, res.ok ? 'Saved.' : res.error, !res.ok);
            if (!res.ok) return;
            form.reset();
            await this.refresh();
        });
        void this.refresh();
    },

    async refresh() {
        const res = await apiCall(`${slug}/list`);
        if (!res.ok) return setStatus(`${slug}-status`, res.error, true);

        const rows = res.data.map((row) => {
            const text = this.fields.map((f) => `${f.label}: ${row[f.name] ?? ''}`).join(' | ');
            const li = app.item('li', '', `${text} `);
            const button = app.item('button', '', 'Delete');
            button.type = 'button';
            button.onclick = async () => {
                if (!button.dataset.armed) {
                    button.dataset.armed = '1';
                    button.textContent = 'Confirm delete';
                    return;
                }
                const gone = await apiCall(`${slug}/delete`, { id: row.id });
                if (!gone.ok) return setStatus(`${slug}-status`, gone.error, true);
                await this.refresh();
            };
            li.append(button);
            return li;
        });
        if (!rows.length) rows.push(app.item('li', '', 'Nothing saved yet.'));
        app.el(`${slug}-list`).replaceChildren(...rows);
    }
});
