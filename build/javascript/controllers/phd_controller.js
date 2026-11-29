const PhdController = Object.assign(Object.create(RenderController), {
    defaultTool: 'qwen',
    lastMessageId: null,
    currentRecordId: null,
    phdRecords: [],

    init() {
        this.records();
    },

    async records() {
        await this.index('phd', 'phd/index');
    },

    renderRecords(container, records) {
        this.phdRecords = Array.isArray(records) ? records : [];

        RenderController.renderRecords.call(this, container, this.phdRecords);

        const target =
            container.querySelector('[data-phd-link-target]') ||
            container.querySelector('.render-menu-bar') ||
            container;

        target.querySelectorAll('.phd-external-link').forEach((el) => el.remove());

        this.phdRecords.forEach((record) => {
            const linkEl = this.createLink(record);

            if (linkEl) {
                target.appendChild(linkEl);
            }
        });
    },

    getActiveRecord() {
        if (this.currentRecordId !== null && this.currentRecordId !== undefined) {
            return this.phdRecords.find((item) => item?.id === this.currentRecordId) || null;
        }

        return this.phdRecords.find((item) => item?.link) || null;
    },

    createLink(record = null) {
        const source = record || this.getActiveRecord();
        const rawLink = typeof source?.link === 'string' ? source.link.trim() : '';

        if (!rawLink) {
            app.dBug('PhdController', 'createLink() no link present', {
                recordId: source?.id ?? null
            });

            return null;
        }

        let href = null;

        try {
            const parsed = new URL(rawLink);

            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                href = parsed.href;
            }
        } catch {
            href = null;
        }

        if (!href) {
            app.dBug('PhdController', 'createLink() invalid URL format', { rawLink });

            return null;
        }

        const label =
            typeof source?.title === 'string' && source.title.trim()
                ? source.title.trim()
                : href;

        const link =
            typeof app.item === 'function'
                ? app.item('a', 'phd-external-link', label)
                : app.el('a');

        if (!link.textContent) {
            link.textContent = label;
        }

        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        app.dBug('PhdController', 'createLink() created anchor', {
            href,
            label
        });

        return link;
    }
});