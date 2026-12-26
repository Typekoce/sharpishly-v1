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
