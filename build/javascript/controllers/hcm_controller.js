const HcmController = Object.assign(Object.create(RenderController), {
    presets: {
        'valid-assignment': JSON.stringify({ eventType: 'ASSIGNMENT_TRANSFER', workerId: 'WRK-1001', departmentId: 'DEPT-ENG', effectiveDate: '2027-01-01' }, null, 2),
        'bad-comp': JSON.stringify({ eventType: 'COMPENSATION_CHANGE', workerId: 'WRK-1002', departmentId: 'DEPT-PAY', effectiveDate: '2026-12-10', deltaAmount: -450, currency: '' }, null, 2),
        'csv-absence': 'workerId,departmentId,absenceType,days,effectiveDate\nWRK-1001,DEPT-ENG,Annual Leave,3,2026-12-18\nWRK-1002,DEPT-PAY,Annual Leave,19,2026-12-22'
    },

    rcaScenarios: {
        'inc-comp-01': 'ROOT CAUSE: CMP-502 negative delta (-450) missing ISO-4217 currency.\nFIX: Enforce 3-letter currency & route to POL-COMP-02.',
        'inc-abs-02': 'ROOT CAUSE: Year-end leave spike before POL-LEAVE-04 cutoff.\nFIX: Trigger carryover reminders 30 days early.',
        'inc-idm-03': 'ROOT CAUSE: Mid-cycle transfer effectiveDate misaligned with pay period.\nFIX: Enforce 1st-of-month effectiveDate.'
    },

    index() {
        return this.init();
    },

    async init() {
        if (!app.el('hcm')) return;
        app.data.hcm = app.data.hcm || { records: [], auditLogs: [], departments: {}, lastTriage: null };
        this.bindEvents();
        await this.load();
    },

    async load() {
        const res = await this._withSpinner('hcm-status', 'Loading HCM data...', () => app.get('hcm/index'));
        if (!res?.success) return;
        Object.assign(app.data.hcm, {
            records: res.records || [],
            auditLogs: res.auditLogs || [],
            departments: res.departments || {}
        });
        this.renderAll();
    },

    async _withSpinner(targetId, label, fn) {
        const host = app.el(targetId);
        const spinner = app.loadingSpinner(label);
        if (host) host.replaceChildren(spinner);
        try {
            return await fn();
        } finally {
            if (spinner.isConnected) spinner.remove();
        }
    },

    bindEvents() {
        const root = app.el('hcm');
        if (!root || root.dataset.bound === '1') return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-hcm-tab]');
            if (tab) this.switchTab(root, tab.dataset.hcmTab);

            const sample = e.target.closest('[data-hcm-sample]');
            if (sample) this.fillSamplePrompt(sample.dataset.hcmSample);

            const bm = e.target.closest('[data-hcm-bookmark]');
            if (bm) void this.toggleBookmark(bm.dataset.hcmBookmark);
        });

        const preset = app.el('hcm-sync-preset');
        const payload = app.el('hcm-sync-payload');
        if (preset && payload) {
            payload.value = this.presets[preset.value];
            preset.addEventListener('change', () => { payload.value = this.presets[preset.value] || ''; });
        }

        app.el('hcm-sync-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitSync();
        });

        app.el('hcm-triage-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitTriage();
        });

        app.el('hcm-save-ticket')?.addEventListener('click', () => void this.saveTriagedTicket());
        app.el('hcm-add-release')?.addEventListener('click', () => void this.createReleaseItem());
        app.el('hcm-cat-search')?.addEventListener('input', () => this.renderCatalog());
        app.el('hcm-cat-domain')?.addEventListener('change', () => this.renderCatalog());
        app.el('hcm-rca-select')?.addEventListener('change', () => this.renderRca());
    },

    switchTab(root, target) {
        root.querySelectorAll('[data-hcm-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.hcmTab === target));
        root.querySelectorAll('[data-hcm-panel]').forEach((p) => p.classList.toggle('is-active', p.dataset.hcmPanel === target));
        if (target === 'diagnostics') this.renderChart();
    },

    fillSamplePrompt(kind) {
        const prompts = {
            carryover: 'Can I carry over 5 annual leave days into Q1 before cutoff?',
            transfer: 'I need a cost-center and line-manager transfer effective next pay cycle.',
            sensitive: 'There is a confidential pay dispute and disputed salary deduction.'
        };
        const input = app.el('hcm-triage-prompt');
        if (input) input.value = prompts[kind] || '';
    },

    async submitSync() {
        const res = await this._withSpinner('hcm-sync-result', 'Validating payload...', () =>
            app.post('hcm/sync', {
                source: app.el('hcm-sync-system')?.value || 'HCM-Sync',
                payload: app.el('hcm-sync-payload')?.value || ''
            })
        );
        if (!res?.success) return;
        app.data.hcm.auditLogs = res.auditLogs || [];
        this.renderAudit();
        this.renderKpis();

        const box = app.el('hcm-sync-result');
        if (!box) return;
        box.replaceChildren(
            app.item('span', `hcm-badge ${res.valid ? 'hcm-badge--ok' : 'hcm-badge--err'}`, res.valid ? 'Validated & Staged' : 'Validation Failed'),
            ...(res.errors?.length ? res.errors : [res.message]).map((m) => app.item('p', '', `• ${m}`))
        );
    },

    async submitTriage() {
        const prompt = app.el('hcm-triage-prompt')?.value.trim();
        if (!prompt) return;

        const res = await this._withSpinner('hcm-triage-result', 'Triaging request...', () =>
            app.post('hcm/triage', {
                workerId: app.el('hcm-triage-worker')?.value || 'WRK-1001',
                prompt
            })
        );
        if (!res?.success || !res.triage) return;
        app.data.hcm.lastTriage = res.triage;

        const box = app.el('hcm-triage-result');
        box?.replaceChildren(
            app.item('span', 'hcm-badge hcm-badge--info', `${res.triage.category} · ${res.triage.citedPolicy}`),
            app.item('p', '', `Routing: ${res.triage.escalation}`),
            app.item('pre', 'hcm-code', JSON.stringify(res.triage.draftPayload, null, 2))
        );
    },

    async saveTriagedTicket() {
        const t = app.data.hcm.lastTriage;
        if (!t) return;
        const res = await app.post('hcm/create', {
            record_code: t.draftPayload.requestId,
            domain: 'absence',
            title: `Triage · ${t.category} (${t.draftPayload.requesterName})`,
            department_id: t.draftPayload.departmentId,
            status: t.escalation.includes('Human') ? 'Escalated' : 'Pending Approval',
            risk_score: t.escalation.includes('Human') ? 4 : 2,
            meta: t.draftPayload
        });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    async createReleaseItem() {
        const title = window.prompt('Quarterly Release Change Title:');
        if (!title?.trim()) return;
        const res = await app.post('hcm/create', {
            record_code: `REL-${Date.now().toString().slice(-5)}`,
            domain: 'release',
            title: title.trim(),
            department_id: 'DEPT-OPS',
            status: 'Conditional',
            risk_score: 3,
            meta: { regressionSuite: 'REG-CUSTOM-01', signOff: 'Pending' }
        });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    async toggleBookmark(code) {
        const res = await app.post('hcm/bookmark', { record_code: code });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    renderAll() {
        this.renderKpis();
        this.renderWorkers();
        this.renderAudit();
        this.renderCatalog();
        this.renderRca();
        this.renderChart();
    },

    renderKpis() {
        const wrap = app.el('hcm-kpis');
        if (!wrap) return;
        const { records, auditLogs } = app.data.hcm;
        const items = [
            ['Workers', records.filter((r) => r.domain === 'worker').length],
            ['Release Items', records.filter((r) => r.domain === 'release').length],
            ['Bookmarked', records.filter((r) => Number(r.bookmarked) === 1).length],
            ['Audit Errors', auditLogs.filter((a) => a.status === 'Error').length]
        ];
        wrap.replaceChildren(...items.map(([lbl, val]) => {
            const card = app.item('div', 'hcm-kpi');
            card.append(app.item('span', 'hcm-kpi__lbl', lbl), app.item('span', 'hcm-kpi__val', String(val)));
            return card;
        }));
    },

    renderWorkers() {
        const sel = app.el('hcm-triage-worker');
        if (!sel) return;
        sel.replaceChildren(...app.data.hcm.records
            .filter((r) => r.domain === 'worker')
            .map((w) => Object.assign(app.item('option', '', `${w.record_code} · ${w.title}`), { value: w.record_code }))
        );
    },

    renderAudit() {
        const tbody = app.el('hcm-audit-tbody');
        if (!tbody) return;
        tbody.replaceChildren(...app.data.hcm.auditLogs.map((row) => {
            const tr = document.createElement('tr');
            const badge = app.item('span', `hcm-badge ${row.status === 'Error' ? 'hcm-badge--err' : 'hcm-badge--ok'}`, row.status);
            const tdStatus = document.createElement('td');
            tdStatus.appendChild(badge);
            tr.append(
                app.item('td', '', row.created_at || ''),
                app.item('td', '', row.source),
                app.item('td', '', row.entity),
                tdStatus,
                app.item('td', '', row.message)
            );
            return tr;
        }));
    },

    renderCatalog() {
        const grid = app.el('hcm-catalog-grid');
        if (!grid) return;
        const q = (app.el('hcm-cat-search')?.value || '').toLowerCase();
        const domain = app.el('hcm-cat-domain')?.value || 'all';

        const filtered = app.data.hcm.records.filter((r) =>
            (domain === 'all' || r.domain === domain) &&
            (!q || `${r.record_code} ${r.title} ${r.department_name} ${r.status}`.toLowerCase().includes(q))
        );

        grid.replaceChildren(...filtered.map((rec) => {
            const card = app.item('article', 'hcm-card');
            const btn = app.item('button', 'hcm-btn', Number(rec.bookmarked) ? 'Saved' : 'Bookmark');
            btn.type = 'button';
            btn.dataset.hcmBookmark = rec.record_code;
            card.append(
                app.item('span', 'hcm-badge hcm-badge--info', `${rec.domain.toUpperCase()} · ${rec.record_code}`),
                app.item('h4', '', rec.title),
                app.item('small', '', `${rec.department_name} · ${rec.status} · Risk ${rec.risk_score}/5`),
                btn
            );
            return card;
        }));
    },

    renderRca() {
        const sel = app.el('hcm-rca-select');
        const out = app.el('hcm-rca-detail');
        if (sel && out) out.textContent = this.rcaScenarios[sel.value] || '';
    },

    renderChart() {
        const canvas = app.el('hcm-metrics-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const { departments, records } = app.data.hcm;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        Object.keys(departments).forEach((deptId, idx) => {
            const hc = records.filter((r) => r.domain === 'worker' && r.department_id === deptId).length;
            const days = records
                .filter((r) => r.domain === 'absence' && r.department_id === deptId)
                .reduce((s, r) => s + (Number(r.meta?.days) || 0), 0);

            const x = 40 + idx * 120;
            ctx.fillStyle = '#e5a93c';
            ctx.fillRect(x, 180 - hc * 20, 24, hc * 20);
            ctx.fillStyle = '#58a6ff';
            ctx.fillRect(x + 28, 180 - days * 10, 24, days * 10);
            ctx.fillStyle = '#8b949e';
            ctx.font = '11px monospace';
            ctx.fillText(deptId.replace('DEPT-', ''), x + 4, 200);
        });
    }
});