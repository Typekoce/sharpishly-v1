const ModulesController = {
    allLinks: null,

    init() {
        const root = app.el('modules') || app.getDom('modules') || document.getElementById('modules');
        if (!root) return;

        const grid = root.querySelector('.modules-grid');
        if (!grid) return;

        this.allLinks = this.allLinks || this.links();
        this.ensureFilterInput(root, grid);

        const input = root.querySelector('#modules-filter');
        this.filterModules(input ? input.value : '', root, grid);
        void this.addBaked(root, grid, input);
    },

    async addBaked(root, grid, input) {
        const extra = await BakedModules.missing(this.allLinks);
        if (!extra.length || !grid.isConnected) return;
        // Check again, in case an earlier call added them while this one waited.
        const known = new Set(this.allLinks.map((link) => link.datapage));
        this.allLinks.push(...extra.filter((link) => !known.has(link.datapage)));
        this.filterModules(input ? input.value : '', root, grid);
    },

    ensureFilterInput(root, grid) {
        let input = root.querySelector('#modules-filter');
        if (!input) {
            const bar = app.item('div', 'modules-toolbar');
            input = app.item('input', 'modules-filter-input');
            input.id = 'modules-filter';
            input.type = 'search';
            input.placeholder = 'Filter modules by name, tag, or route…';
            input.setAttribute('aria-label', 'Filter modules');

            bar.appendChild(input);
            grid.before(bar);
        }

        if (input.dataset.bound) return;
        input.dataset.bound = '1';

        input.addEventListener('input', () => {
            this.filterModules(input.value, root, grid);
        });
    },

    filterModules(query = '', root = app.el('modules'), grid = root?.querySelector('.modules-grid')) {
        if (!root || !grid) return;

        const items = this.allLinks || this.links();
        const needle = String(query).trim().toLowerCase();

        const filtered = needle
            ? items.filter((item) =>
                [item.title, item.tag, item.route, item.datapage]
                    .filter(Boolean)
                    .some((val) => String(val).toLowerCase().includes(needle))
            )
            : items;

        this.renderLinks(grid, filtered);
        this.updateCount(root, filtered.length, items.length);
    },

    links() {
        return [
            { datapage: 'webpack', tag: "webpack", title: "Webpack", route: 'webpack' },
            { datapage: 'jquery', tag: "jquery", title: "jQuery", route: 'jquery' },
            { datapage: 'sass', tag: "sass", title: "Sass", route: 'sass' },
            { datapage: 'nurelic', tag: "nurelic", title: "Nurelic", route: 'nurelic' },
            { datapage: 'prometheus', tag: "prometheus", title: "Prometheus", route: 'prometheus' },
            { datapage: 'grafana', tag: "grafana", title: "Grafana", route: 'grafana' },
            { datapage: 'unity', tag: "unit", title: "Unity", route: 'unity' },
            { datapage: 'twilio', tag: "twilio", title: "Twilio", route: 'twilio' },
            { datapage: 'zoho', tag: "zoho", title: "Zoho", route: 'zoho' },
            { datapage: 'ajbell', tag: "ajbell", title: "AJ Bell", route: 'ajbell' },
            { datapage: 'sendgrid', tag: "sendgrid", title: "Send Grid", route: 'sendgrid' },
            { datapage: 'nodejs', tag: "nodejs", title: "NodeJs", route: 'nodejs' },
            { datapage: 'users', tag: "users", title: "Users", route: 'users' },
            { datapage: 'testcases', tag: "Testing", title: "TDD", route: 'testcases' },
            { datapage: 'dockerfile', tag: "docker", title: "Dockerfile", route: 'dockerfile' },
            { datapage: 'bake', tag: 'Tools', title: 'Bake', route: 'bake' },
            {
                datapage: 'oracle',
                tag: 'API',
                title: 'Oracle HCM & AI Operations',
                route: 'oracle'
            },
            {
                datapage: 'aws',
                tag: 'API',
                title: 'Amazon Web Services',
                route: 'aws'
            },
            {
                datapage: 'grok',
                tag: 'API',
                title: 'Grok',
                route: 'grok'
            },
            {
                datapage: 'gcp',
                tag: 'API',
                title: 'Google Cloud Platform',
                route: 'gcp'
            },
            {
                datapage: 'todo',
                tag: 'API',
                title: 'Todo',
                route: 'todo'
            },
            {
                datapage: 'ai',
                tag: 'LLM',
                title: 'Qwen',
                route: 'qwen'
            },
            {
                datapage: 'chat',
                tag: 'LLM',
                title: 'Chat',
                route: 'chat'
            },
            {
                datapage: 'phd',
                tag: 'API',
                title: 'PhD',
                route: 'phd'
            },
            {
                datapage: 'jobs',
                tag: 'API',
                title: 'jobs',
                route: 'jobs'
            },
            {
                datapage: 'audio',
                tag: 'PhD',
                title: 'Audio Journals',
                route: 'audio'
            },
            {
                datapage: 'hcm',
                tag: 'API',
                title: 'HCM Assistant',
                route: 'todo'
            },
            {
                datapage: 'grok',
                tag: 'Agentic',
                title: 'Grok',
                route: 'grok'
            },
            {
                datapage: 'syncapply',
                tag: 'Agentic',
                title: 'Sync Apply',
                route: 'syncapply'
            },
            {
                datapage: 'typescript',
                tag: 'Programming',
                title: 'Typescript',
                route: 'typescript'
            },
            {
                datapage: 'go',
                tag: 'Programming',
                title: 'Go',
                route: 'go'
            },
            {
                datapage: 'rust',
                tag: 'Programming',
                title: 'rust',
                route: 'rust'
            },
            {
                datapage: 'kubernetes',
                tag: 'Programming',
                title: 'Kubernetes',
                route: 'kubernetes'
            },
            {
                datapage: 'boomi',
                tag: 'Programming',
                title: 'Boomi',
                route: 'boomi'
            },
            {
                datapage: 'docker',
                tag: 'Containers',
                title: 'docker',
                route: 'docker'
            },
            {
                datapage: 'java',
                tag: 'Programming',
                title: 'java',
                route: 'java'
            },
            {
                datapage: 'kotlin',
                tag: 'Programming',
                title: 'kotlin',
                route: 'kotlin'
            },
            {
                datapage: 'react',
                tag: 'Programming',
                title: 'react',
                route: 'react'
            },
            {
                datapage: 'azure',
                tag: 'Programming',
                title: 'azure',
                route: 'azure'
            },
            {
                datapage: 'python',
                tag: 'Programming',
                title: 'python',
                route: 'python'
            },
            {
                datapage: 'login',
                tag: 'Programming',
                title: 'login',
                route: 'login'
            },
            {
                datapage: 'agentic',
                tag: 'Programming',
                title: 'agentic',
                route: 'agentic'
            },
            {
                datapage: 'kafka',
                tag: 'Programming',
                title: 'kafka',
                route: 'kafka'
            }
        ];
    },

    renderLinks(grid, items = this.links()) {
        const list = Array.isArray(items) ? items : [];
        if (!list.length) {
            grid.replaceChildren(app.item('p', 'modules-empty', 'No matching modules.'));
            return;
        }

        const cards = list.map((item) => {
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

    updateCount(root, visibleCount, totalCount = visibleCount) {
        const counter = root.querySelector('.modules-count');
        if (!counter) return;

        counter.textContent = visibleCount === totalCount
            ? `${visibleCount} ${visibleCount === 1 ? 'Module' : 'Modules'}`
            : `${visibleCount} of ${totalCount} Modules`;
        counter.setAttribute('aria-label', `Showing ${visibleCount} of ${totalCount} modules`);
    }
};