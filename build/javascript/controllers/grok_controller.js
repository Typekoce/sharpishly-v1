const GrokConfig = {
    baseUrl: 'http://sharpishly2.test/py',
    defaultModel: 'qwen2.5:0.5b',
    defaultTool: 'qwen'
};

const GrokController = Object.assign(Object.create(RenderController), {
    defaultTool: GrokConfig.defaultTool,
    model: GrokConfig.defaultModel,
    lastMessageId: null,
    _bootedPage: null,

    endpoint(path) {
        return `${GrokConfig.baseUrl.replace(/\/+$/, '')}/${String(path).replace(/^\/+/, '')}`;
    },

    init() {
        const currentPage = typeof app !== 'undefined' ? (app.currentPage ?? 'grok') : 'grok';
        if (this._bootedPage === currentPage) {
            return;
        }
        this._bootedPage = currentPage;

        app.dBug?.('GrokController', 'init()');
        this.renderModelBadge();
        this.records();
        this.submit();
    },

    renderModelBadge() {
        const badge = app.el?.('grok-model-badge') || app.el?.('model-badge');
        if (badge) badge.textContent = this.model;
    },

    async askQwen(prompt, model = this.model) {
        const res = await fetch(this.endpoint('mcp/execute'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tool: 'qwen',
                args: { prompt, model }
            })
        });

        let data = null;
        try {
            data = await res.json();
        } catch (_) {
            data = null;
        }

        if (!res.ok || data?.status === 'error') {
            throw new Error(data?.error?.message || data?.message || `Request failed (${res.status})`);
        }

        return this.extractText(data.output ?? data);
    },

    extractText(output) {
        if (output == null) return '';
        if (typeof output === 'string') return output;

        const msg = output?.response?.message?.content ?? output?.message?.content ?? output?.answer;
        if (typeof msg === 'string') return msg;
        if (typeof output.raw_output === 'string') return output.raw_output;
        if (typeof output?.output?.raw_output === 'string') return output.output.raw_output;
        if (typeof output?.output === 'string') return output.output;
        if (typeof output?.output?.text === 'string') return output.output.text;
        if (typeof output?.output?.response === 'string') return output.output.response;

        return JSON.stringify(output, null, 2);
    },

    formatMessageContent(text) {
        const str = String(text ?? '');
        const isBoxTable = /[┌┐└┘│┆╞═╪]/.test(str);

        if (!isBoxTable) {
            return document.createTextNode(str);
        }

        const pre = document.createElement('pre');
        pre.className = 'grok-table-output';
        pre.style.margin = '0';
        pre.style.whiteSpace = 'pre';
        pre.style.overflowX = 'auto';
        pre.style.fontFamily = 'monospace';
        pre.style.fontSize = '0.85em';
        pre.style.lineHeight = '1.35';
        pre.textContent = str;
        return pre;
    },

    async saveChat(question, answer) {
        if (typeof app.post !== 'function') {
            throw new Error('Persistence client (app.post) is unavailable.');
        }

        const res = await app.post('grok/ask', {
            title: question,
            description: question,
            pref: answer,
            status: 'completed'
        });

        if (!res || res.success === false) {
            throw new Error(res?.error || 'Failed to save chat record.');
        }

        this.lastMessageId = res?.record?.id ?? this.lastMessageId;
        return res;
    },

    submit() {
        const form = app.el('grok-prompt-form') || app.el('ai-prompt-form');
        const input = app.el('grok-prompt-input') || app.el('ai-prompt-input');
        const btn = app.el('grok-send-btn') || app.el('ai-send-btn');

        app.dBug?.('GrokController submit() elements', {
            hasForm: Boolean(form),
            hasInput: Boolean(input),
            hasBtn: Boolean(btn)
        });

        if (!form || !input) return;

        form.onsubmit = async (e) => {
            e.preventDefault();

            const question = input.value.trim();
            app.dBug?.('GrokController onsubmit triggered', { question });
            if (!question) return;

            const stream = document.querySelector('#grok .ai-chat-stream') || app.el?.('grok-chat-stream');
            app.dBug?.('GrokController submit stream lookup', {
                foundStream: Boolean(stream),
                streamId: stream?.id || null
            });

            stream?.querySelectorAll('.grok-transient-error').forEach((el) => el.remove());

            if (btn) btn.disabled = true;
            input.value = '';

            const userMsg = this.appendMessage('user', question);
            const loading = this.appendLoadingMessage();
            let saved = false;
            let liveReply = null;

            try {
                app.dBug?.('GrokController calling askQwen', {
                    question,
                    model: this.model
                });
                const answer = String(await this.askQwen(question)).trim();
                app.dBug?.('GrokController askQwen response', { answer });

                if (!answer) {
                    throw new Error('Qwen returned an empty response.');
                }

                liveReply = this.appendMessage('assistant', answer);
                loading?.remove();

                try {
                    app.dBug?.('GrokController calling saveChat', {
                        question,
                        answerLength: answer.length
                    });
                    const saveRes = await this.saveChat(question, answer);
                    app.dBug?.('GrokController saveChat response', saveRes);
                    saved = true;
                    liveReply?.remove();
                } catch (saveErr) {
                    app.dBug?.('GrokController save failed', { message: saveErr?.message });
                    liveReply?.classList.add('grok-unsaved');
                }
            } catch (err) {
                app.dBug?.('GrokController submit error', {
                    message: err?.message,
                    err
                });
                userMsg?.remove();
                input.value = question;
                const errNode = app.item('p', 'chat-error', `[Error]: ${err.message}`);
                const errRow = this.appendMessage('assistant', errNode);
                errRow?.classList.add('grok-transient-error');
            } finally {
                loading?.remove();
                if (btn) btn.disabled = false;
                app.dBug?.('GrokController submit finally -> records()', { saved });
                await this.records({ preserveOptimisticUserMsg: saved ? null : userMsg });
            }
        };
    },

    appendLoadingMessage() {
        const node = typeof app.loadingSpinner === 'function'
            ? app.loadingSpinner('Thinking…')
            : 'Thinking…';
        return this.appendMessage('assistant', node);
    },

    appendMessage(role, childOrText) {
        const stream = document.querySelector('#grok .ai-chat-stream') || app.el?.('grok-chat-stream');
        if (!stream) return null;

        const childNode = typeof childOrText === 'string'
            ? this.formatMessageContent(childOrText)
            : childOrText;

        const message = app.item('div', `chat-message ${role}-message`);
        const content = app.item('div', 'message-content');
        content.appendChild(childNode);

        message.append(
            app.item('div', 'avatar', role === 'user' ? 'U' : 'AI'),
            content
        );

        stream.appendChild(message);
        this.scrollToBottom();
        return message;
    },

    scrollToBottom() {
        const stream = document.querySelector('#grok .ai-chat-stream') || app.el?.('grok-chat-stream');
        stream?.scrollTo({ top: stream.scrollHeight });
    },

    async records(options = {}) {
        if (typeof app.post !== 'function') return;

        try {
            const result = await app.post('grok/read', {});
            const list = result?.records || result?.data || [];

            const stream = document.querySelector('#grok .ai-chat-stream');
            stream?.querySelectorAll('.chat-row').forEach((r) => r.remove());

            if (options.preserveOptimisticUserMsg) {
                stream?.querySelectorAll('.chat-message.user-message').forEach((el) => {
                    if (el !== options.preserveOptimisticUserMsg) el.remove();
                });
            } else {
                stream?.querySelectorAll('.chat-message.user-message').forEach((el) => el.remove());
            }

            list.forEach((record) => this.chat(record));
            stream?.scrollTo({ top: stream.scrollHeight });
        } catch (err) {
            app.dBug?.('GrokController records error', err);
        }
    },

    chat(record) {
        const stream = document.querySelector('#grok .ai-chat-stream');
        if (!stream) return;

        const question = String(record.description || record.title || '').trim();
        const answer = String(record.pref ?? '').trim();

        const row = app.item('div', 'chat-row');
        row.dataset.id = record.id;
        row.appendChild(this.bubble('user-message', 'U', question));

        if (answer) {
            row.appendChild(this.bubble('assistant-message', 'AI', answer));
        }

        stream.appendChild(row);
        this.lastMessageId = record.id;
    },

    bubble(roleClass, avatarText, text) {
        const message = app.item('div', 'chat-message ' + roleClass);
        const content = app.item('div', 'message-content');
        content.appendChild(this.formatMessageContent(text));

        message.append(
            app.item('div', 'avatar', avatarText),
            content
        );
        return message;
    }
});

if (typeof app !== 'undefined' && typeof app.navigation === 'function' && !app._grokNavWrapped) {
    app._grokNavWrapped = true;
    const _prevNav = app.navigation.bind(app);
    app.navigation = function () {
        _prevNav();
        if (this.currentPage === 'grok' && typeof GrokController?.init === 'function') {
            GrokController.init();
        }
    };
}