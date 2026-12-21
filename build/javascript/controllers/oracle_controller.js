const OracleController = Object.assign(Object.create(RenderController), {
    presets: {
        'valid-assignment': JSON.stringify({
            eventType: 'ASSIGNMENT_TRANSFER',
            workerId: 'WRK-1001',
            departmentId: 'DEPT-ENG',
            effectiveDate: '2027-01-01'
        }, null, 2),
        'bad-comp': JSON.stringify({
            eventType: 'COMPENSATION_CHANGE',
            workerId: 'WRK-1002',
            departmentId: 'DEPT-PAY',
            effectiveDate: '2026-12-10',
            deltaAmount: -450,
            currency: ''
        }, null, 2),
        'csv-absence': 'workerId,departmentId,absenceType,days,effectiveDate\nWRK-1001,DEPT-ENG,Annual Leave,3,2026-12-18\nWRK-1002,DEPT-PAY,Annual Leave,19,2026-12-22'
    },

    index() {
        return this.init();
    },

    async init() {
        if (!app.el('oracle')) return;

        app.data.oracle = app.data.oracle || {
            overview: null,
            requirements: [],
            diagnostics: [],
            releases: []
        };

        this.bindEvents();
        await this.loadAll();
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
        const root = app.el('oracle');
        if (!root || root.dataset.bound === '1') return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-oracle-tab]');
            if (tab) this.switchTab(root, tab.dataset.oracleTab);

            const sample = e.target.closest('[data-oracle-sample]');
            if (sample) this.fillSamplePrompt(sample.dataset.oracleSample);
        });

        const preset = app.el('oracle-sync-preset');
        const payload = app.el('oracle-sync-payload');
        if (preset && payload) {
            payload.value = this.presets[preset.value] || '';
            preset.addEventListener('change', () => {
                payload.value = this.presets[preset.value] || '';
            });
        }

        app.el('oracle-worker-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.lookupWorker();
        });

        app.el('oracle-triage-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitTriage();
        });

        app.el('oracle-automate-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitAutomation();
        });

        app.el('oracle-sync-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitSync();
        });

        app.el('oracle-report-btn')?.addEventListener('click', () => {
            void this.loadReport();
        });

        app.el('oracle-req-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitRequirement();
        });

        app.el('oracle-cfg-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitConfig();
        });

        app.el('oracle-diag-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitDiagnostic();
        });

        app.el('oracle-rel-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitRelease();
        });
    },

    switchTab(root, target) {
        root.querySelectorAll('[data-oracle-tab]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.oracleTab === target);
        });
        root.querySelectorAll('[data-oracle-panel]').forEach((panel) => {
            panel.classList.toggle('is-active', panel.dataset.oraclePanel === target);
        });
    },

    fillSamplePrompt(kind) {
        const samples = {
            leave: 'Can I carry over 5 annual leave days into Q1 before cutoff?',
            pay: 'There is a salary dispute and unexpected deduction on my payslip.',
            transfer: 'I need a cost-center and line-manager transfer effective next pay cycle.'
        };
        const input = app.el('oracle-triage-prompt');
        if (input) input.value = samples[kind] || '';
    },

    async loadAll() {
        await this._withSpinner('oracle-status', 'Loading Oracle HCM platform...', async () => {
            const [overviewRes, reqRes, diagRes, relRes] = await Promise.all([
                app.get('oracle/index'),
                app.get('oracle/requirements'),
                app.get('oracle/diagnostics'),
                app.get('oracle/releases')
            ]);

            if (overviewRes?.success) {
                app.data.oracle.overview = overviewRes.data;
                const roleLabel = app.el('oracle-role-label');
                if (roleLabel && overviewRes.role) roleLabel.textContent = overviewRes.role;
            }
            if (reqRes?.success) app.data.oracle.requirements = reqRes.records || [];
            if (diagRes?.success) app.data.oracle.diagnostics = diagRes.incidents || [];
            if (relRes?.success) app.data.oracle.releases = relRes.records || [];

            this.renderOverview();
            this.renderRequirements();
            this.renderDiagnostics();
            this.renderReleases();
        });
    },

    renderOverview() {
        const data = app.data.oracle.overview;
        if (!data) return;

        const kpiWrap = app.el('oracle-kpis');
        if (kpiWrap && data.kpis) {
            const items = [
                ['Workflows', data.kpis.workflows ?? 0],
                ['Requirements', data.kpis.requirements ?? 0],
                ['Releases', data.kpis.releases ?? 0],
                ['Audit Errors', data.kpis.audit_errors ?? 0]
            ];
            kpiWrap.replaceChildren(...items.map(([label, val]) => {
                const card = app.item('div', 'oracle-kpi');
                card.append(
                    app.item('span', 'oracle-kpi__lbl', label),
                    app.item('span', 'oracle-kpi__val', String(val))
                );
                return card;
            }));
        }

        const modWrap = app.el('oracle-modules-list');
        if (modWrap && Array.isArray(data.modules)) {
            modWrap.replaceChildren(...data.modules.map((m) => app.item('span', 'oracle-badge', m)));
        }

        const reminder = app.el('oracle-auth-reminder');
        if (reminder) reminder.textContent = data.auth_reminder || '';

        this.renderMiniList('oracle-recent-workflows', data.recent_workflows || [], (w) =>
            `#${w.id ?? '?'} [${w.status ?? 'unknown'}] ${w.title ?? w.source_system ?? 'Workflow'}`
        );

        this.renderMiniList('oracle-recent-jobs', data.recent_jobs || [], (j) =>
            `#${j.id ?? '?'} [${j.status ?? 'pending'}] ${j.current_step ?? j.pref ?? 'Job'}`
        );
    },

    renderMiniList(containerId, items, formatter) {
        const el = app.el(containerId);
        if (!el) return;
        if (!items.length) {
            el.replaceChildren(app.item('p', 'text-muted', 'No records found.'));
            return;
        }
        el.replaceChildren(...items.map((item) => app.item('div', 'oracle-list-row', formatter(item))));
    },

    async lookupWorker() {
        const workerId = app.el('oracle-worker-id')?.value.trim();
        if (!workerId) return;

        const res = await this._withSpinner('oracle-worker-result', 'Searching worker records...', () =>
            app.get(`oracle/user/${encodeURIComponent(workerId)}`)
        );

        const box = app.el('oracle-worker-result');
        if (!box) return;

        if (!res?.success || !res.worker) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || `Worker '${workerId}' not found.`));
            return;
        }

        box.replaceChildren(
            app.item('span', 'oracle-badge oracle-badge--ok', `${res.worker.worker_id} · ${res.worker.status}`),
            app.item('pre', 'oracle-code', JSON.stringify(res.worker, null, 2))
        );
    },

    async submitTriage() {
        const prompt = app.el('oracle-triage-prompt')?.value.trim();
        const workerId = app.el('oracle-triage-worker')?.value.trim() || '';
        if (!prompt) return;

        const res = await this._withSpinner('oracle-triage-result', 'Triaging colleague request...', () =>
            app.post('oracle/triage', { workerId, prompt })
        );

        const box = app.el('oracle-triage-result');
        if (!box) return;

        if (!res?.success || !res.triage) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Triage failed.'));
            return;
        }

        const t = res.triage;
        const aiStatus = t.ai_service?.reachable ? 'AI Service Reachable' : 'AI Fallback Mode';
        box.replaceChildren(
            app.item('span', 'oracle-badge', `${t.category} · ${t.cited_policy} · ${aiStatus}`),
            app.item('p', '', `Routing: ${t.escalation}`),
            app.item('pre', 'oracle-code', JSON.stringify(t.draft_payload, null, 2))
        );
    },

    async submitAutomation() {
        const workflow = app.el('oracle-automate-workflow')?.value.trim();
        const rawCtx = app.el('oracle-automate-context')?.value.trim() || '{}';
        if (!workflow) return;

        let context = {};
        try {
            const parsed = JSON.parse(rawCtx);
            context = parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            const box = app.el('oracle-automate-result');
            box?.replaceChildren(app.item('p', 'oracle-error', 'Context must be valid JSON.'));
            return;
        }

        const res = await this._withSpinner('oracle-automate-result', 'Queueing automation...', () =>
            app.post('oracle/automate', { workflow, context })
        );

        const box = app.el('oracle-automate-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Unable to queue workflow.'));
            return;
        }

        box.replaceChildren(app.item('pre', 'oracle-code', JSON.stringify(res.execution, null, 2)));
        await this.loadAll();
    },

    async submitSync() {
        const source = app.el('oracle-sync-source')?.value.trim() || 'HCM-Sync';
        const payload = app.el('oracle-sync-payload')?.value || '';
        if (!payload.trim()) return;

        const res = await this._withSpinner('oracle-sync-result', 'Validating payload...', () =>
            app.post('oracle/sync', { source, payload })
        );

        const box = app.el('oracle-sync-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Sync request failed.'));
            return;
        }

        const msgs = res.errors?.length ? res.errors : [res.message];
        box.replaceChildren(
            app.item('span', `oracle-badge ${res.valid ? 'oracle-badge--ok' : 'oracle-badge--err'}`, res.valid ? 'Validated & Staged' : 'Validation Failed'),
            ...msgs.map((m) => app.item('p', '', `• ${m}`))
        );
        await this.loadAll();
    },

    async loadReport() {
        const domain = app.el('oracle-report-domain')?.value || 'workforce';
        const res = await this._withSpinner('oracle-report-result', 'Building report...', () =>
            app.get(`oracle/reports?domain=${encodeURIComponent(domain)}`)
        );

        const box = app.el('oracle-report-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Report generation failed.'));
            return;
        }

        box.replaceChildren(app.item('pre', 'oracle-code', JSON.stringify(res.report, null, 2)));
    },

    async submitRequirement() {
        const payload = {
            team: app.el('oracle-req-team')?.value.trim() || 'HR',
            hcm_module: app.el('oracle-req-module')?.value || 'Core HR',
            title: app.el('oracle-req-title')?.value.trim() || '',
            problem_statement: app.el('oracle-req-problem')?.value.trim() || '',
            proposed_solution: app.el('oracle-req-solution')?.value.trim() || '',
            automation_candidate: Boolean(app.el('oracle-req-auto')?.checked)
        };

        if (!payload.title || !payload.problem_statement) return;

        const res = await app.post('oracle/requirements', payload);
        if (!res?.success) {
            alert(res?.error || 'Failed to save requirement.');
            return;
        }

        app.el('oracle-req-title').value = '';
        app.el('oracle-req-problem').value = '';
        app.el('oracle-req-solution').value = '';
        await this.loadAll();
    },

    renderRequirements() {
        const list = app.el('oracle-req-list');
        if (!list) return;
        const records = app.data.oracle.requirements || [];

        if (!records.length) {
            list.replaceChildren(app.item('p', 'text-muted', 'No requirements captured yet.'));
            return;
        }

        list.replaceChildren(...records.map((r) => {
            const card = app.item('article', 'oracle-list-row');
            card.append(
                app.item('strong', '', `${r.title} (${r.hcm_module} · ${r.team})`),
                app.item('p', '', r.problem_statement),
                app.item('small', 'text-muted', `Solution: ${r.proposed_solution}`)
            );
            return card;
        }));
    },

    async submitConfig() {
        const module = app.el('oracle-cfg-module')?.value || 'Core HR';
        const config_key = app.el('oracle-cfg-key')?.value.trim() || '';
        const config_value = app.el('oracle-cfg-value')?.value.trim() || '';
        if (!config_key) return;

        const res = await this._withSpinner('oracle-cfg-result', 'Applying configuration...', () =>
            app.post('oracle/configure', { module, config_key, config_value })
        );

        const box = app.el('oracle-cfg-result');
        if (!box) return;

        if (!res?.success) {
            box.replaceChildren(app.item('p', 'oracle-error', res?.error || 'Configuration failed.'));
            return;
        }

        box.replaceChildren(app.item('pre', 'oracle-code', JSON.stringify(res.config, null, 2)));
    },

    async submitDiagnostic() {
        const incident_code = app.el('oracle-diag-code')?.value.trim() || '';
        const symptom = app.el('oracle-diag-symptom')?.value.trim() || '';
        if (!symptom) return;

        const res = await app.post('oracle/diagnostics', { incident_code, symptom });
        if (!res?.success) {
            alert(res?.error || 'Diagnostic analysis failed.');
            return;
        }

        app.el('oracle-diag-code').value = '';
        app.el('oracle-diag-symptom').value = '';
        await this.loadAll();
    },

    renderDiagnostics() {
        const list = app.el('oracle-diag-list');
        if (!list) return;
        const records = app.data.oracle.diagnostics || [];

        if (!records.length) {
            list.replaceChildren(app.item('p', 'text-muted', 'No incidents analysed yet.'));
            return;
        }

        list.replaceChildren(...records.map((d) => {
            const card = app.item('article', 'oracle-list-row');
            card.append(
                app.item('strong', '', `${d.incident_code}: ${d.symptom}`),
                app.item('p', '', `Root Cause: ${d.root_cause}`),
                app.item('small', 'text-muted', `Action: ${d.recommended}`)
            );
            return card;
        }));
    },

    async submitRelease() {
        const payload = {
            release_cycle: app.el('oracle-rel-cycle')?.value.trim() || '26D',
            title: app.el('oracle-rel-title')?.value.trim() || '',
            hcm_module: app.el('oracle-rel-module')?.value.trim() || 'Core HR',
            impact_level: app.el('oracle-rel-impact')?.value || 'Medium',
            regression_suite: app.el('oracle-rel-suite')?.value.trim() || 'REG-CORE-01',
            adopt_ai_feature: Boolean(app.el('oracle-rel-ai')?.checked)
        };

        if (!payload.title) return;

        const res = await app.post('oracle/releases', payload);
        if (!res?.success) {
            alert(res?.error || 'Failed to record release assessment.');
            return;
        }

        app.el('oracle-rel-title').value = '';
        await this.loadAll();
    },

    renderReleases() {
        const list = app.el('oracle-rel-list');
        if (!list) return;
        const records = app.data.oracle.releases || [];

        if (!records.length) {
            list.replaceChildren(app.item('p', 'text-muted', 'No quarterly release assessments yet.'));
            return;
        }

        list.replaceChildren(...records.map((r) => {
            const card = app.item('article', 'oracle-list-row');
            card.append(
                app.item('strong', '', `[${r.release_cycle}] ${r.title}`),
                app.item('small', 'text-muted', `${r.hcm_module} · Impact: ${r.impact_level} · Suite: ${r.regression_suite} · AI: ${r.adopt_ai_feature ? 'Yes' : 'No'}`)
            );
            return card;
        }));
    }
});
