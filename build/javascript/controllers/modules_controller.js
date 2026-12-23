const ModulesController = {
    init() {
        const root = app.el('modules') || app.getDom('modules') || document.getElementById('modules');
        if (!root) return;

        const grid = root.querySelector('.modules-grid');
        if (!grid) return;

        const items = this.links();
        this.renderLinks(grid, items);
        this.updateCount(root, items.length);
    },

    links() {
        return [
            {
                datapage: 'hcm',
                tag: 'API',
                title: 'Oracle HCM',
                route: 'oracle'
            },
            {
                datapage: 'grok',
                tag: 'API',
                title: 'Grok',
                route: 'grok'
            }
        ];
    },

    renderLinks(grid, items = this.links()) {
        const cards = (Array.isArray(items) ? items : []).map((item) => {
            const card = app.item('a', 'modules-card');
            card.href = '#';
            card.rel = 'noopener noreferrer';

            if (item.datapage) {
                card.dataset.page = item.datapage;
            }

            const tag = app.item('span', 'modules-tag', item.tag || 'API');
            const title = app.item('h2', 'modules-card-title', item.title || 'Module');
            const route = app.item('span', 'modules-route', item.route || '');

            card.append(tag, title, route);
            return card;
        });

        grid.replaceChildren(...cards);
    },

    updateCount(root, count) {
        const counter = root.querySelector('.modules-count');
        if (!counter) return;

        counter.textContent = `${count} ${count === 1 ? 'Module' : 'Modules'}`;
        counter.setAttribute('aria-label', `Total modules: ${count}`);
    }
};