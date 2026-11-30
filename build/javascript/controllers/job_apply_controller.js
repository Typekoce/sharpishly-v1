const JobApplyController = {
    async index(page = 'jobs', url = 'jobapply/index') {
        app.dBug('JobApplyController', 'index()', { page, url });
        const container = app.getDom(page);
        if (!container) return;

        container.innerHTML = '';
        const wrapper = app.item('div', 'job-apply-wrapper');
        container.appendChild(wrapper);

        this.renderInputForm(wrapper);

        const listEl = app.item('div', 'job-apply-list');
        wrapper.appendChild(listEl);

        const res = await app.get(url);
        const records = res?.records || res?.data || [];
        app.dBug('JobApplyController records', { count: records.length });

        this.renderJobs(listEl, records);
    },

    renderInputForm(container) {
        const form = app.item('div', 'job-apply-form');

        const fields = [
            { tag: 'input', type: 'text', name: 'title', placeholder: 'Role title (e.g. Senior Backend Engineer)' },
            { tag: 'input', type: 'text', name: 'company', placeholder: 'Company name' },
            { tag: 'input', type: 'text', name: 'location', placeholder: 'Location / Hybrid / Remote' },
            { tag: 'input', type: 'url', name: 'apply_url', placeholder: 'https://uk.indeed.com/...' },
            { tag: 'textarea', name: 'cv_summary', rows: 4, placeholder: 'Paste base CV / key skills...' },
            { tag: 'textarea', name: 'job_description', rows: 6, placeholder: 'Paste single Indeed job description...' }
        ];

        fields.forEach((f) => {
            const el = app.item(f.tag, 'job-apply-input');
            el.name = f.name;
            el.placeholder = f.placeholder;
            if (f.type) el.type = f.type;
            if (f.rows) el.rows = f.rows;
            form.appendChild(el);
        });

        const btn = app.item('button', 'job-apply-submit', 'Score & Tailor with Qwen');
        btn.type = 'button';
        btn.onclick = () => this.prepare(form, btn);
        form.appendChild(btn);

        container.appendChild(form);
    },

    formatTrackerRow(job) {
        const date = (job.created_at || new Date().toISOString().slice(0, 10)).slice(0, 10);
        const title = String(job.title || '').replace(/\|/g, '/');
        const company = String(job.company || '').replace(/\|/g, '/');
        const score = job.fit_score ?? 'N/A';
        const url = job.apply_url || '';
        const status = job.status || 'ready_for_review';
        return `| ${date} | ${company} | ${title} | ${score} | ${url} | ${status} |`;
    },

    createApplyLink(applyUrl) {
        const clean = String(applyUrl || '').trim();
        if (/^https?:\/\/\S+$/i.test(clean)) {
            const link = app.item('a', 'job-apply-link', 'Open Indeed Listing (Manual Apply)');
            link.href = clean;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            return link;
        }
        return app.item('span', 'text-muted', 'No valid apply URL');
    },

    renderJobs(container, records) {
        container.replaceChildren();
        if (!records.length) {
            container.appendChild(app.item('p', 'text-muted', 'No tailored job records yet.'));
            return;
        }

        records.forEach((job) => {
            const card = app.item('div', 'job-apply-card');

            const header = app.item('p', 'job-apply-header',
                `${job.title} — ${job.company || 'Company'} (Fit: ${job.fit_score ?? '?'}/100 | ${job.status || 'reviewed'})`
            );
            card.appendChild(header);

            if (job.missing_keywords) {
                card.appendChild(app.item('p', 'job-apply-keywords', `Missing Keywords: ${job.missing_keywords}`));
            }
            if (job.cv_bullets) {
                card.appendChild(app.item('pre', 'job-apply-bullets', job.cv_bullets));
            }
            if (job.cover_letter) {
                card.appendChild(app.item('pre', 'job-apply-letter', job.cover_letter));
            }
            if (job.screening_qa) {
                card.appendChild(app.item('pre', 'job-apply-qa', job.screening_qa));
            }

            card.appendChild(this.createApplyLink(job.apply_url));

            const markAppliedBtn = app.item('button', 'job-apply-mark-btn', 'Mark Manually Applied');
            markAppliedBtn.type = 'button';
            markAppliedBtn.onclick = () => this.markApplied(job.id);
            card.appendChild(markAppliedBtn);

            card.appendChild(app.item('code', 'job-apply-tracker-row', this.formatTrackerRow(job)));

            container.appendChild(card);
        });
    },

    async prepare(form, btn) {
        app.dBug('JobApplyController', 'prepare()');
        const val = (name) => form.querySelector(`[name="${name}"]`)?.value.trim() || '';

        const payload = {
            title: val('title'),
            company: val('company'),
            location: val('location'),
            apply_url: val('apply_url'),
            cv_summary: val('cv_summary'),
            job_description: val('job_description')
        };

        if (!payload.title || !payload.job_description) {
            alert('Please provide a role title and job description.');
            return;
        }

        if (btn) btn.disabled = true;
        try {
            const res = await app.post('jobapply/prepare', payload);
            app.dBug('JobApplyController prepare result', res);
            if (res?.success) {
                await this.index();
            } else {
                alert(res?.error || 'Could not tailor job posting.');
            }
        } catch (err) {
            app.dBug('JobApplyController prepare ERROR', err.message);
            alert('Error preparing job application.');
        } finally {
            if (btn) btn.disabled = false;
        }
    },

    async markApplied(id) {
        app.dBug('JobApplyController', 'markApplied()', { id });
        const res = await app.post('jobapply/status', { id, status: 'applied_manually' });
        if (res?.success) {
            await this.index();
        }
    }
};