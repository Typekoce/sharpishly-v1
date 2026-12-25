// =========================================================================
// Comment: GrokController (frontend)
// Chat UI for the Grok page. Sends prompts to the Qwen/MCP backend, saves each
// Q&A pair via grok/ask, and replays saved records via grok/read.
// Himalaya inbox tables are converted to JSON before saving, and the saved JSON
// is rendered as div rows (renderInbox) both live and after reload.
// =========================================================================
const GrokConfig = {
    get baseUrl() { return DomainController.url('py'); },
    defaultModel: 'qwen2.5:0.5b',
    defaultTool: 'qwen',
    // =========================================================================
    // Comment: chatOrder
    // 'desc' = newest first, 'asc' = oldest first. records() sorts client-side
    // because the backend ORDER BY was not reflected in the display.
    // =========================================================================
    chatOrder: 'desc',
    // =========================================================================
    // Comment: prefMaxLength
    // Size of the grok.pref column (live table is VARCHAR(255)). After running
    //   ALTER TABLE grok MODIFY pref LONGTEXT NULL;
    // set this to null to disable the inbox-size guard in saveChat().
    // =========================================================================
    prefMaxLength: null
};

const GrokController = Object.assign(Object.create(RenderController), {
    defaultTool: GrokConfig.defaultTool,
    model: GrokConfig.defaultModel,
    lastMessageId: null,
    _bootedPage: null,

    // =========================================================================
    // Comment: endpoint()
    // Builds a full URL from GrokConfig.baseUrl, tolerating extra slashes.
    // =========================================================================
    endpoint(path) {
        return `${GrokConfig.baseUrl.replace(/\/+$/, '')}/${String(path).replace(/^\/+/, '')}`;
    },

    // =========================================================================
    // Comment: init()
    // Guarded so navigating back to the page does not bind handlers twice
    // (see _bootedPage and the app.navigation wrapper at the bottom of the file).
    // =========================================================================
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

    // =========================================================================
    // Comment: askQwen()
    // POSTs the prompt to mcp/execute (tool 'qwen'). The backend's /inbox shortcut
    // is handled server-side in _run_qwen. Returns display text via extractText().
    // =========================================================================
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

    // =========================================================================
    // Comment: extractText()
    // Normalises the many response shapes (Ollama message, answer, raw_output,
    // nested output) into a plain string. Falls back to pretty JSON.
    // =========================================================================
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

    // =========================================================================
    // Comment: formatMessageContent()
    // Single entry point for turning message text into a DOM node, used for both
    // live replies and records reloaded by records()/bubble().
    // Order matters: 1) saved inbox JSON -> div rows, 2) legacy box-drawing table
    // -> <pre>, 3) anything else -> plain text node.
    // =========================================================================
    formatMessageContent(text) {
        const str = String(text ?? '');

        // Saved inbox JSON -> render as elements (live and after reload)
        const inbox = this.parseInboxJson(str);
        if (inbox) return this.renderInbox(inbox);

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

    // =========================================================================
    // Comment: saveChat()
    // Persists one Q&A pair via grok/ask (answer goes in the 'pref' column).
    // Guard: inbox JSON is much larger than a normal reply, so if pref is too small
    // we fail early with a clear reason instead of a silent truncation that would
    // corrupt the JSON. Throws on failure; submit() catches and marks the message.
    // =========================================================================
    async saveChat(question, answer) {
        if (typeof app.post !== 'function') {
            throw new Error('Persistence client (app.post) is unavailable.');
        }

        const limit = GrokConfig.prefMaxLength;
        if (limit && this.parseInboxJson(answer)) {
            const length = Array.from(String(answer)).length;
            if (length > limit) {
                throw new Error(
                    `Inbox JSON is ${length} characters but grok.pref holds ${limit}. ` +
                    `Run: ALTER TABLE grok MODIFY pref LONGTEXT NULL;`
                );
            }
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

    // =========================================================================
    // Comment: markUnsaved()
    // Flags a live message whose save failed (CSS class grok-unsaved) and shows
    // the reason inline, so the real error is visible and not only in app.dBug.
    // =========================================================================
    markUnsaved(messageEl, reason) {
        if (!messageEl) return;
        messageEl.classList.add('grok-unsaved');
        messageEl.querySelector('.message-content')
            ?.appendChild(app.item('div', 'grok-unsaved-note', `Not saved: ${reason || 'unknown error'}`));
    },

    // =========================================================================
    // Comment: detectInbox()
    // If the answer contains a Himalaya box-drawing table, convert it to JSON via
    // the PHP endpoint grok/inbox and return the JSON string (which then replaces
    // 'answer' and is what gets saved).
    // Safe by design: on no table, or any failure, the original answer is returned
    // unchanged so a conversion problem never loses the reply.
    // =========================================================================
    async detectInbox(answer) {
        const text = String(answer ?? '');

        // From the top border (┌) to the bottom border (┘); ignores code fences/chatter around it.
        const match = text.match(/┌[\s\S]*?┘/);
        if (!match || !match[0].includes('┆')) return text;

        // Strip pasted Markdown links: [a@b.com](mailto:a@b.com) -> a@b.com
        const table = match[0].replace(/\[([^\]]*)\]\((?:mailto:)?[^)]*\)/g, '$1');

        try {
            const res = await app.post('grok/inbox', { table });

            if (!res || !Array.isArray(res.inbox)) {
                throw new Error(res?.error || 'Inbox conversion failed.');
            }

            app.dBug?.('GrokController detectInbox converted', { count: res.count });

            return JSON.stringify({ count: res.count, inbox: res.inbox }, null, 2);
        } catch (err) {
            app.dBug?.('GrokController detectInbox error', { message: err?.message });
            return text; // fall back to the raw answer
        }
    },

    // =========================================================================
    // Comment: parseInboxJson()
    // Returns the parsed {count, inbox: [...]} object if the string is saved inbox
    // JSON, otherwise null. Cheap pre-checks avoid JSON.parse on normal chat text.
    // =========================================================================
    parseInboxJson(str) {
        const s = String(str ?? '').trim();
        if (!s.startsWith('{') || !s.includes('"inbox"')) return null;
        try {
            const data = JSON.parse(s);
            return Array.isArray(data?.inbox) ? data : null;
        } catch (_) {
            return null;
        }
    },

    // =========================================================================
    // Comment: renderInbox()
    // Builds the inbox as div rows with app.item('div', ...): wrapper, count header,
    // then one row per message (id, subject, from, date, size).
    // SECURITY: values come from email, so app.item() must set textContent, never
    // innerHTML. Style hooks: .grok-inbox, .grok-inbox-row, .is-unread, cell classes.
    // =========================================================================
    renderInbox(data) {
        const wrap = app.item('div', 'grok-inbox');
        wrap.appendChild(app.item('div', 'grok-inbox-count', `Inbox (${data.count ?? data.inbox.length})`));

        data.inbox.forEach((m) => {
            // In Himalaya's table, "*" in FLAGS means unseen
            const row = app.item('div', 'grok-inbox-row' + (m.flags ? ' is-unread' : ''));
            row.dataset.id = m.id;

            row.append(
                app.item('div', 'grok-inbox-id', `#${m.id}`),
                app.item('div', 'grok-inbox-subject', m.subject),
                app.item('div', 'grok-inbox-from', m.from),
                app.item('div', 'grok-inbox-date', m.date),
                app.item('div', 'grok-inbox-size', m.size)
            );

            wrap.appendChild(row);
        });

        return wrap;
    },

    // =========================================================================
    // Comment: submit()
    // Binds the prompt form. Flow per submit:
    //  1. show optimistic user message + loading bubble
    //  2. askQwen() -> detectInbox() (table -> JSON) -> show live reply
    //  3. saveChat(); on success remove the live reply (records() re-renders it),
    //     on failure keep it and mark it unsaved
    //  4. finally: always refresh via records(), preserving the optimistic user
    //     message if nothing was saved
    // Errors before the reply restore the question text into the input.
    // =========================================================================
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
                let answer = String(await this.askQwen(question)).trim();
                app.dBug?.('GrokController askQwen response', { answer });

                // If the answer is a Himalaya inbox table, convert it to JSON (saved as the answer)
                answer = await this.detectInbox(answer);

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
                    this.markUnsaved(liveReply, saveErr?.message);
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

    // =========================================================================
    // Comment: appendMessage()
    // Adds a live bubble to the stream. Strings go through formatMessageContent()
    // (so inbox JSON renders as rows); DOM nodes are appended as-is.
    // =========================================================================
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

    // =========================================================================
    // Comment: records()
    // Reloads saved chats via grok/read and re-renders them. Removes old .chat-row
    // elements first; stray user bubbles are removed too except the optimistic one
    // when the latest save failed. Sorted client-side by id (see GrokConfig.chatOrder)
    // and scrolled to the top for 'desc', bottom for 'asc'.
    // =========================================================================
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

            // Sort here so the display order doesn't depend on the backend honouring ORDER BY
            const desc = GrokConfig.chatOrder !== 'asc';
            const ordered = [...list].sort((a, b) =>
                desc ? Number(b.id) - Number(a.id) : Number(a.id) - Number(b.id)
            );

            ordered.forEach((record) => this.chat(record));
            stream?.scrollTo({ top: desc ? 0 : stream.scrollHeight });
        } catch (err) {
            app.dBug?.('GrokController records error', err);
        }
    },

    // =========================================================================
    // Comment: chat()
    // Renders one saved record as a row: question (description/title) plus the
    // answer (pref). Tracks the highest record id seen in lastMessageId.
    // =========================================================================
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
        this.lastMessageId = Math.max(Number(this.lastMessageId) || 0, Number(record.id) || 0);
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

// =========================================================================
// Comment: navigation hook
// Wraps app.navigation once (_grokNavWrapped) so GrokController.init() runs
// whenever the 'grok' page is shown.
// =========================================================================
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