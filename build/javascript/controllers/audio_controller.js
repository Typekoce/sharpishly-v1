const AudioController = {
    pollTimer: null,

    async index(page = 'audio') {
        app.dBug('AudioController', 'index()', { page });
        const container = app.getDom(page);
        if (!container) return;

        let root = container.querySelector('.audio-module');
        if (!root) {
            root = app.item('div', 'audio-module');
            container.appendChild(root);
            this.renderForm(root);
            root.appendChild(app.item('div', 'audio-jobs'));
        }

        await this.refreshJobs();
        this.startPolling();
    },

    renderForm(container) {
        const form = app.item('div', 'audio-form');

        const urlInput = app.item('input', 'audio-input');
        urlInput.type = 'url';
        urlInput.name = 'doc_url';
        urlInput.placeholder = 'https://example.com/document.pdf or article URL...';

        const modeSelect = app.item('select', 'audio-select');
        modeSelect.name = 'mode';
        [
            ['full', 'Full Extracted Text (Piper TTS)'],
            ['summary', 'Summarize with qwen2.5:0.5b then Speak (Piper TTS)']
        ].forEach(([val, label]) => {
            const opt = app.item('option', '', label);
            opt.value = val;
            modeSelect.appendChild(opt);
        });

        const btn = app.item('button', 'audio-btn', 'Queue Audio Conversion');
        btn.type = 'button';
        btn.onclick = () => this.enqueue(urlInput, modeSelect, btn);

        form.appendChild(urlInput);
        form.appendChild(modeSelect);
        form.appendChild(btn);
        container.appendChild(form);
    },

    async enqueue(urlInput, modeSelect, btn) {
        const docUrl = urlInput.value.trim();
        const mode = modeSelect.value || 'full';

        if (!/^https?:\/\/\S+$/i.test(docUrl)) {
            alert('Please enter a valid http:// or https:// document URL.');
            return;
        }

        btn.disabled = true;
        try {
            const res = await app.post('audio/enqueue', { doc_url: docUrl, mode });
            app.dBug('AudioController enqueue', res);
            if (res?.success) {
                urlInput.value = '';
                await this.refreshJobs();
            } else {
                alert(res?.error || 'Failed to queue audio job.');
            }
        } catch (err) {
            app.dBug('AudioController enqueue error', err.message);
            alert('Error queueing audio job.');
        } finally {
            btn.disabled = false;
        }
    },

stopPolling() {
    if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
    }
},

async refreshJobs() {
    const listEl = document.querySelector('#audio .audio-jobs');

    if (!listEl) {
        this.stopPolling();
        return;
    }

    try {
        const res = await app.get('audio/status');
        const jobs = res?.jobs || [];

        listEl.replaceChildren();

        if (!jobs.length) {
            listEl.appendChild(
                app.item('p', 'text-muted', 'No audio jobs yet.')
            );
            return;
        }

        jobs.forEach((job) => {
            const card = app.item('div', 'audio-job-card');
            const info = app.item(
                'span',
                '',
                `[${job.status}] ${job.doc_url} (${job.job_id})`
            );

            card.appendChild(info);

            if (job.status === 'completed' && job.download_url) {
                const link = app.item(
                    'a',
                    'audio-download-link',
                    'Download Audio'
                );

                link.href = job.download_url;
                link.setAttribute('download', `${job.job_id}.wav`);
                card.appendChild(link);
            }

            listEl.appendChild(card);
        });
    } catch (error) {
        app.dBug(
            'AudioController refreshJobs error',
            error.message
        );

        this.stopPolling();
    }
},

startPolling() {
    if (this.pollTimer) {
        return;
    }

    this.pollTimer = setInterval(() => this.refreshJobs(), 4000);
},
};