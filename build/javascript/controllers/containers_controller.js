const ContainersController = Object.assign(Object.create(RenderController), {
    index() {
        return this.records();
    },

    async records() {
        const res = await app.get('containers/index');
        app.dBug('Containers.records', res);

        const records = res?.records ?? res?.data ?? (Array.isArray(res) ? res : []);
        const target = app.el('containers-list') || app.getDom('typescript') || app.el('typescript');
        if (!target) return;

        target.replaceChildren();
        if (!records.length) {
            return this.renderEmpty(target);
        }
        this.renderRecords(target, records);
    }
});

