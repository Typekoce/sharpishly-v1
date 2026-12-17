const GrokConfig = {
    baseUrl: 'http://sharpishly2.test/py',
    defaultModel: 'qwen2.5:0.5b',
    defaultTool: 'qwen'
};

const HIMALAYA_HINTS = [
    { prefix: '/inbox', label: 'Inbox', placeholder: 'e.g. /inbox unread from alice@example.com', hint: 'List or filter INBOX envelopes' },
    { prefix: '/search', label: 'Search', placeholder: 'e.g. /search from:billing@vendor.com subject:invoice', hint: 'Search envelopes using from:, to:, subject:, flag:, or not flag seen' },
    { prefix: '/read', label: 'Read', placeholder: 'e.g. /read 42', hint: 'Read a message by ID' },
    { prefix: '/send', label: 'Send', placeholder: 'e.g. /send to:bob@example.com | subj:Hello | cc:a@b.com | body:Hi there', hint: 'Send mail: /send to:<addr> | subj:<subj> | [cc:<addr>] | body:<text>' },
    { prefix: '/reply', label: 'Reply', placeholder: 'e.g. /reply 42 all:false | Thanks!', hint: 'Reply to message: /reply <id> [all:true|false] | <text>' },
    { prefix: '/move', label: 'Move', placeholder: 'e.g. /move 42 -> Archive', hint: 'Move message to folder: /move <id> -> <folder>' },
    { prefix: '/flag', label: 'Flags', placeholder: 'e.g. /flag 42 add seen', hint: 'Update flags: /flag <id> <add|remove|set> <seen|flagged>' },
    { prefix: '/folders', label: 'Folders', placeholder: 'e.g. /folders list  |  /folders create Receipts', hint: 'List, create, delete, or expunge folders' },
    { prefix: '/exec', label: 'Raw CLI', placeholder: 'e.g. /exec envelope list -p 1 -s 5', hint: 'Run explicit Himalaya CLI arguments' }
];

const GrokController = Object.assign(Object.create(RenderController), {
    defaultTool: GrokConfig.defaultTool,
    model: GrokConfig.defaultModel,
    lastMessageId: null,

    endpoint(path) {
        return `${GrokConfig.baseUrl.replace(/\/+$/, '')}/${String(path).replace(/^\/+/, '')}`;
    },

    init() {
        app.dBug?.('GrokController', 'init()');
        this.renderModelBadge();
        this.records();
        this.submit();
        this.initMailHints();
    },


    initMailHints() {
        const input = app.el?.('grok-prompt-input') || app.el?.('ai-prompt-input');
        const form = app.el?.('grok-prompt-form') || app.el?.('ai-prompt-form');
        if (!input || !form) return;

        const defaultPlaceholder = input.getAttribute('placeholder') || 'Ask Grok or type /send, /search, /read...';
        let bar = document.getElementById('grok-himalaya-hint-bar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'grok-himalaya-hint-bar';
            bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px;font-size:12px;';

            const status = document.createElement('span');
            status.id = 'grok-mail-hint-status';
            status.style.cssText = 'width:100%;opacity:0.8;';

            HIMALAYA_HINTS.forEach((h) => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.textContent = `${h.prefix} (${h.label})`;
                chip.style.cssText = 'padding:2px 8px;border-radius:10px;border:1px solid currentColor;background:transparent;cursor:pointer;font-size:11px;';
                chip.addEventListener('click', () => {
                    input.value = `${h.prefix} `;
                    input.focus();
                    this.updateMailHint(input.value, input, status, defaultPlaceholder);
                });
                bar.appendChild(chip);
            });

            bar.appendChild(status);
            form.parentNode?.insertBefore(bar, form);
        }

        const status = document.getElementById('grok-mail-hint-status');
        const sync = () => this.updateMailHint(input.value, input, status, defaultPlaceholder);
        input.removeEventListener('input', input._grokHintHandler || (() => {}));
        input._grokHintHandler = sync;
        input.addEventListener('input', sync);
        sync();
    },

    updateMailHint(rawVal, input, statusEl, defaultPlaceholder) {
        const trimmed = (rawVal || '').trimStart();
        const match = HIMALAYA_HINTS.find((h) => trimmed.startsWith(h.prefix));
        if (match) {
            input.setAttribute('placeholder', match.placeholder);
            if (statusEl) statusEl.textContent = `${match.label}: ${match.hint}`;
        } else {
            input.setAttribute('placeholder', defaultPlaceholder);
            if (statusEl) statusEl.textContent = 'Tip: Use /send, /search, /read, /reply, /move, /flag, /folders, /exec or natural mail prompts.';
        }
    },

    parseHimalayaInput(text) {
        const trimmed = text.trim();
        if (!trimmed.startsWith('/')) return null;

        if (/^\/exec\b/i.test(trimmed)) {
            const raw = trimmed.replace(/^\/exec\b/i, '').trim();
            const args = (raw.match(/(?:[^\s"]+|"[^"]*")+/g) || []).map((s) => s.replace(/^"|"$/g, ''));
            return { tool: 'himalaya', args: { action: 'exec', allow_exec: true, args } };
        }
        if (/^\/inbox\b/i.test(trimmed)) {
            return { tool: 'himalaya', args: { action: 'list', folder: 'INBOX', query: trimmed.replace(/^\/inbox\b/i, '').trim() } };
        }
        if (/^\/search\b/i.test(trimmed)) {
            return { tool: 'himalaya', args: { action: 'list', query: trimmed.replace(/^\/search\b/i, '').trim() } };
        }
        if (/^\/read\b/i.test(trimmed)) {
            const message_id = trimmed.replace(/^\/read\b/i, '').trim().split(/\s+/)[0] || '';
            return { tool: 'himalaya', args: { action: 'read', message_id } };
        }
        if (/^\/send\b/i.test(trimmed)) {
            const rest = trimmed.replace(/^\/send\b/i, '').trim();
            const parts = rest.split('|').map((p) => p.trim());
            const getPart = (re) => (parts.find((p) => re.test(p)) || '').replace(re, '').trim();
            return {
                tool: 'himalaya',
                args: {
                    action: 'send',
                    recipient: getPart(/^to:\s*/i),
                    subject: getPart(/^subj(?:ect)?:\s*/i),
                    cc: getPart(/^cc:\s*/i),
                    bcc: getPart(/^bcc:\s*/i),
                    body: getPart(/^body:\s*/i) || parts[parts.length - 1] || ''
                }
            };
        }
        if (/^\/reply\b/i.test(trimmed)) {
            const rest = trimmed.replace(/^\/reply\b/i, '').trim();
            const [head, ...tail] = rest.split('|');
            const headTokens = (head || '').trim().split(/\s+/);
            return {
                tool: 'himalaya',
                args: {
                    action: 'reply',
                    message_id: headTokens[0] || '',
                    all: headTokens.some((t) => /^all:(true|1|yes)$/i.test(t)),
                    body: tail.join('|').trim()
                }
            };
        }
        if (/^\/move\b/i.test(trimmed)) {
            const m = trimmed.match(/^\/move\s+(\S+)\s*(?:->|to)\s*(.+)$/i);
            return { tool: 'himalaya', args: { action: 'move', message_id: m?.[1] || '', target_folder: (m?.[2] || '').trim() } };
        }
        if (/^\/flag\b/i.test(trimmed)) {
            const [, message_id = '', mode = 'add', ...flags] = trimmed.split(/\s+/);
            return { tool: 'himalaya', args: { action: 'flags', message_ids: [message_id], mode, flags } };
        }
        if (/^\/folders\b/i.test(trimmed)) {
            const tokens = trimmed.replace(/^\/folders\b/i, '').trim().split(/\s+/).filter(Boolean);
            if (tokens[0] === 'create') return { tool: 'himalaya', args: { action: 'folder_create', folder_name: tokens.slice(1).join(' ') } };
            if (tokens[0] === 'delete') return { tool: 'himalaya', args: { action: 'folder_delete', folder_name: tokens.slice(1).join(' ') } };
            if (tokens[0] === 'expunge') return { tool: 'himalaya', args: { action: 'folder_expunge' } };
            return { tool: 'himalaya', args: { action: 'folders' } };
        }
        return null;
    },

    parseNaturalMail(text) {
        const t = text.trim();
        const email = (t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [])[0] || '';
        const id = (t.match(/\b(?:message|msg|email|id)\s*#?(\d+)\b/i) || t.match(/#(\d+)\b/) || [])[1] || '';
        const ids = [...t.matchAll(/\b\d+\b/g)].map((m) => m[0]);
        const quoted = (t.match(/["“'‘]([^"”'’]+)["”'’]/) || [])[1] || '';
        const folderAfter = (t.match(/\b(?:to|into|in)\s+(?:the\s+)?(?:folder\s+)?([A-Za-z0-9_\/.-]+)\s*(?:folder)?\s*[.?!]?$/i) || [])[1] || '';
        const mail = /\b(e-?mails?|mail|messages?|inbox|folders?|drafts?|attachments?)\b/i.test(t);

        const rules = [
            [/\b(list|show)\b.*\baccounts?\b/i, () => ({ action: 'accounts' })],
            [/\b(list|show)\b.*\bfolders?\b/i, () => ({ action: 'folders' })],
            [/\bcreate\b.*\bfolder\b/i, () => ({ action: 'folder_create', folder_name: quoted || (t.match(/folder (?:named|called)?\s*(\S+)/i) || [])[1] || '' })],
            [/\bdelete\b.*\bfolder\b/i, () => ({ action: 'folder_delete', folder_name: quoted || (t.match(/\b(?:the\s+)?(\S+)\s+folder/i) || [])[1] || '' })],
            [/\b(expunge|permanently remove)\b/i, () => ({ action: 'folder_expunge' })],
            [/\bsend\b.*\b(e-?mail|message)\b|\bemail\s+\S+@/i, () => ({
                action: 'send',
                recipient: email,
                subject: (t.match(/subject\s*[:=]?\s*["“']?([^"”']+?)["”']?(?:\s+(?:and|with)\s+(?:body|saying|message)|$)/i) || [])[1] || '',
                body: (t.match(/(?:body|saying|says|message)\s*[:=]?\s*["“']?(.+?)["”']?$/i) || [])[1] || ''
            })],
            [/\bdraft\b/i, () => ({ action: 'draft', recipient: email, subject: quoted, body: (t.match(/saying\s+["“']?(.+?)["”']?$/i) || [])[1] || '' })],
            [/\breply\b/i, () => ({ action: 'reply', message_id: id || ids[0] || '', all: /\ball\b/i.test(t), body: (t.match(/[:"“']\s*(.+?)["”']?$/) || [])[1] || '' })],
            [/\bforward\b/i, () => ({ action: 'forward', message_id: id || ids[0] || '', recipient: email, body: (t.match(/note\s+["“']?(.+?)["”']?$/i) || [])[1] || '' })],
            [/\bmove\b/i, () => ({ action: 'move', message_id: id || ids[0] || '', target_folder: folderAfter })],
            [/\bcopy\b/i, () => ({ action: 'copy', message_id: id || ids[0] || '', target_folder: folderAfter })],
            [/\b(mark|flag|unflag)\b/i, () => ({
                action: 'flags',
                message_ids: ids,
                mode: /\b(unmark|unflag|remove)\b/i.test(t) ? 'remove' : 'add',
                flags: [
                    (/\bseen|read\b/i.test(t) && 'seen'),
                    (/\bflag(ged)?|star/i.test(t) && 'flagged'),
                    (/\bunread\b/i.test(t) && 'seen')
                ].filter(Boolean)
            })],
            [/\bdelete\b/i, () => ({ action: 'delete', message_ids: ids })],
            [/\battachments?\b.*\bdownload|\bdownload\b.*\battachments?/i, () => ({ action: 'attachments', message_id: id || ids[0] || '' })],
            [/\b(who|top|most)\b.*\b(sent|senders?)\b/i, () => ({ action: 'sender_digest' })],
            [/\bexport\b.*\b(snapshot|json)\b/i, () => ({ action: 'export_snapshot', path: (t.match(/\bto\s+(\S+\.json)/i) || [])[1] || 'output/inbox.json' })],
            [/\b(open|view|display)\b.*\b(e-?mails?|messages?)\b/i, () => ({ action: 'open', query: t.replace(/^(open|view|display)\s+/i, '') })],
            [/\bread\b.*\b(e-?mails?|message)?\s*#?\d+/i, () => ({ action: 'read', message_id: id || ids[0] || '', headers: /header/i.test(t) })],
            [/\b(find|search|show|list|get|check)\b/i, () => ({ action: 'list', query: t, page_size: Number((t.match(/\b(?:latest|last|top)\s+(\d+)/i) || [])[1]) || 10 })]
        ];

        if (!mail && !email) return null;
        for (const [re, build] of rules) {
            if (re.test(t)) return { tool: 'himalaya', args: build(), natural: true };
        }
        return null;
    },

    async executeMailPayload(mailPayload) {
        const destructive = ['delete', 'folder_delete', 'folder_expunge', 'send', 'forward'];
        if (mailPayload.natural && destructive.includes(mailPayload.args.action)) {
            const ok = window.confirm(`Run Himalaya "${mailPayload.args.action}"?\n${JSON.stringify(mailPayload.args, null, 2)}`);
            if (!ok) return null;
        }
        const res = await fetch(this.endpoint('mcp/execute'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tool: mailPayload.tool, args: mailPayload.args })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || data?.status === 'error') {
            throw new Error(data?.error?.message || data?.message || `Request failed (${res.status})`);
        }
        return String(this.extractText(data.output ?? data)).trim();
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
        if (typeof output.output === 'string') return output.output;
        if (typeof output.raw_output === 'string') return output.raw_output;

        return JSON.stringify(output, null, 2);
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

            try {
                app.dBug?.('GrokController calling askQwen', {
                    question,
                    model: this.model
                });
                // const answer = String(await this.askQwen(question)).trim();
                const mailPayload = this.parseHimalayaInput(question) || this.parseNaturalMail(question);
                const answer = mailPayload
                    ? await this.executeMailPayload(mailPayload)
                    : String(await this.askQwen(question)).trim();

                if (answer === null) {
                    userMsg?.remove();
                    input.value = question;
                    return;
                }
                if (!answer) {
                    throw new Error('Empty response from handler.');
                }
                app.dBug?.('GrokController askQwen response', { answer });

                if (!answer) {
                    throw new Error('Qwen returned an empty response.');
                }

                app.dBug?.('GrokController calling saveChat', {
                    question,
                    answerLength: answer.length
                });
                const saveRes = await this.saveChat(question, answer);
                app.dBug?.('GrokController saveChat response', saveRes);
                saved = true;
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
            ? document.createTextNode(childOrText)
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
        message.appendChild(app.item('div', 'avatar', avatarText));
        message.appendChild(app.item('div', 'message-content', text));
        return message;
    }
});

if (typeof app !== 'undefined' && typeof app.navigation === 'function') {
    const _prevNav = app.navigation.bind(app);
    app.navigation = function () {
        _prevNav();
        if (this.currentPage === 'grok' && typeof GrokController?.init === 'function') {
            GrokController.init();
        }
    };
}