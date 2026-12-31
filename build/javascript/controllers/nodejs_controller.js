// Base CRUD controller for the "nodejs" module (list, save, delete).
const base = createCrudController('nodejs', [
    { name: 'name', label: 'Name', type: 'text', required: false }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves NodejsController.
const NodejsController = Object.assign(Object.create(base), {
    // Preserve CRUD lifecycle setup, bind UI actions once, and fetch the generator payload.
    index() {
        base.index?.call(this);
        this._bindGeneratorUi();
        this.loadGenerator().catch((err) => console.error('nodejs/app failed:', err));
    },

    // Retrieve TypeScript generator source from nodejs/app and store it in state.
    async loadGenerator() {
        const payload = this._unwrapPayload(await app.get('nodejs/app'));
        if (!payload?.file) return null;

        this.generator = {
            filename: payload.filename || 'generate-mvc.ts',
            file: payload.file
        };
        return this.generator;
    },

    // Trigger a browser download using the cached or newly fetched generator.
    async downloadGenerator() {
        const gen = this.generator || await this.loadGenerator();
        if (!gen?.file) return null;

        this._triggerDownload(gen.filename, gen.file);
        return gen.filename;
    },

    // =====================================================================
    // GENERAL HELPERS
    // =====================================================================

    _unwrapPayload(res) {
        return res?.data ?? res ?? null;
    },

    _triggerDownload(filename, content) {
        const blob = new Blob([content], { type: 'text/typescript;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    _bindGeneratorUi() {
        const root = app.el('nodejs');
        if (!root || root.dataset.uiBound === '1') return;
        root.dataset.uiBound = '1';

        const status = app.el('nodejs-gen-status') || app.el('nodejs-status');
        const downloadBtn = app.el('nodejs-download-btn');
        const previewBtn = app.el('nodejs-preview-btn');
        const previewWrap = app.el('nodejs-preview-wrap');
        const previewCode = app.el('nodejs-preview-code');

        const setStatus = (msg, isError = false) => {
            if (!status) return;
            status.textContent = msg;
            status.classList.toggle('is-error', isError);
        };

        downloadBtn?.addEventListener('click', async () => {
            downloadBtn.disabled = true;
            setStatus('Fetching generator...');
            try {
                const filename = await this.downloadGenerator();
                setStatus(
                    filename ? `Downloaded ${filename}.` : 'Could not download generator from nodejs/app.',
                    !filename
                );
            } finally {
                downloadBtn.disabled = false;
            }
        });

        previewBtn?.addEventListener('click', async () => {
            if (!previewWrap || !previewCode) return;
            if (!previewWrap.hidden) {
                previewWrap.hidden = true;
                return;
            }
            const gen = this.generator || await this.loadGenerator();
            if (!gen?.file) {
                setStatus('Generator source unavailable.', true);
                return;
            }
            previewCode.textContent = gen.file;
            previewWrap.hidden = false;
            setStatus(`Loaded ${gen.filename} preview.`);
        });
    }
});
