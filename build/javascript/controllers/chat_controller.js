const ChatController = Object.assign(Object.create(AiController), {
    defaultTool: 'qwen',
    lastMessageId: null,

    // =====================================================================
    // GENERAL HELPERS
    // =====================================================================

    _resolveUrl(path) {
        return typeof app.url === 'function' ? app.url(path) : path;
    },

    async _withToolFallback(fn) {
        const existing = app.el('tool-select');
        let tempSelect = null;

        if (!existing && this.defaultTool) {
            tempSelect = document.createElement('select');
            tempSelect.id = 'tool-select';
            tempSelect.style.display = 'none';

            const opt = document.createElement('option');
            opt.value = this.defaultTool;
            opt.selected = true;

            tempSelect.appendChild(opt);
            document.body.appendChild(tempSelect);
        }

        try {
            return await fn();
        } finally {
            if (tempSelect) tempSelect.remove();
        }
    },

    _bindSubmit(target, input) {
        if (!target) return;

        target.addEventListener('submit', async (event) => {
            event.preventDefault();

            const prompt = input.value;

            app.dBug('ChatController submit', prompt);

            Object.create(MultiplePromptsController)._tools(
                prompt,
                this.defaultTool
            );

            try {
                await this._withToolFallback(
                    () => this.handlePromptSubmit(input)
                );
            } catch (error) {
                app.dBug('ChatController submit ERROR', error.message);

                this.appendMessage(
                    'assistant',
                    app.item('p', 'chat-error', error.message)
                );
            }
        });
    },

    setSavedMessageId(res) {
        const id = res?.message_id ?? res?.id ?? null;

        if (id) {
            this.lastMessageId = id;
        }

        app.dBug('ChatController lastMessageId', this.lastMessageId);

        return this.lastMessageId;
    },

    async saveResponsePref(
        responseText,
        prompt = '',
        messageId = this.lastMessageId
    ) {
        app.dBug('ChatController saveResponsePref', {
            id: messageId,
            pref: responseText,
            prompt
        });

        if (!messageId) return null;

        try {
            const res = await app.post('chat/update', {
                id: messageId,
                pref: responseText
            });

            app.dBug('ChatController chat/update result', res);

            return res;
        } catch (error) {
            app.dBug(
                'ChatController saveResponsePref ERROR',
                error.message
            );

            return null;
        }
    },

    renderSuccess(messageEl, text) {
        app.dBug('ChatController renderSuccess', text);

        const content = messageEl?.querySelector('.message-content');

        if (!content) return;

        content.replaceChildren(
            app.item('p', 'chat-success', text)
        );
    },

    // =====================================================================
    // ORIGINAL SINGLE-TOOL EXECUTION
    // =====================================================================

    async _executeSingleTool(tool, prompt) {
        app.dBug('ChatController executeTool', {
            tool,
            prompt
        });

        try {
            const output = await AiController.executeTool.call(
                this,
                tool,
                prompt
            );

            const text = this.formatToolOutput(tool, output);
            const targetId = this.lastMessageId || 1;

            await this.saveResponsePref(text, prompt, targetId);
            await this.reply(targetId);

            return output;

        } catch (error) {
            app.dBug(
                'ChatController executeTool fallback',
                error.message
            );

            const label = prompt
                ? `Message saved: "${prompt}"`
                : 'Message saved successfully.';

            const targetId = this.lastMessageId || 1;

            await this.saveResponsePref(
                label,
                prompt,
                targetId
            );

            const lastMessage =
                app.el('ai-chat-stream')?.lastElementChild;

            if (lastMessage) {
                this.renderSuccess(lastMessage, label);
                return null;
            }

            throw error;
        }
    },

    // =====================================================================
    // TOOL CHAIN CONFIGURATION
    // =====================================================================

    chainConfig: {
        listPageSize: 20,

        skipSenders: /no-?reply|do-?not-?reply|mailer-daemon/i,

        requireSendConfirmation: true
    },

    // =====================================================================
    // MCP TRANSPORT ADAPTER
    // =====================================================================

    async _callTool(tool, args) {
        app.dBug('ChatController MCP request', {
            tool,
            args
        });

        const raw = await this._withToolFallback(
            () => AiController.executeTool.call(
                this,
                tool,
                JSON.stringify(args)
            )
        );

        const result = this._unwrap(raw);

        app.dBug('ChatController MCP response', result);

        return result;
    },

    _unwrap(value) {
        let current = value;

        for (let i = 0; i < 4; i++) {

            if (typeof current === 'string') {
                try {
                    current = JSON.parse(current);
                } catch (e) {
                    return current;
                }
            }

            if (
                current &&
                typeof current === 'object' &&
                !Array.isArray(current)
            ) {

                if (
                    current.status === 'error' &&
                    current.error
                ) {
                    throw new Error(
                        current.error.message || 'Tool error'
                    );
                }

                if (
                    'output' in current &&
                    (
                        'status' in current ||
                        'tool' in current
                    )
                ) {
                    current = current.output;
                    continue;
                }

                if (
                    Object.keys(current).length === 1 &&
                    'result' in current
                ) {
                    current = current.result;
                    continue;
                }
            }

            break;
        }

        return current;
    },

    // =====================================================================
    // CHAIN PLANNER
    // =====================================================================

    chainRules: [

        // -------------------------------------------------------------
        // 1. SHOW EMAILS
        // -------------------------------------------------------------

        {
            name: 'show-emails',

            match(p) {
                return /\b(show|list|display|get|check|view)\b/i.test(p)
                    && /\b(my\s+)?(emails?|inbox|mail)\b/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'My emails',

                    steps: [
                        {
                            label: 'Retrieve emails',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepListEmails(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 2. READ EMAIL FROM REED AND REPLY
        // -------------------------------------------------------------

        {
            name: 'read-reed-and-reply',

            match(p) {
                return /\b(read|open|check|find)\b/i.test(p)
                    && /\bfrom\s+Reed\b/i.test(p)
                    && /\b(reply|respond|answer)\b/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'Read Reed’s email and reply',

                    steps: [
                        {
                            label: 'Find Reed’s email',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepFindSender(ctx, 'Reed')
                        },

                        {
                            label: 'Read email',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepReadEmail(ctx)
                        },

                        {
                            label: 'Prepare courteous reply',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepReplyCourteously(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 3. GENERAL EMAIL THANK-YOU
        // -------------------------------------------------------------

        {
            name: 'email-thank-you',

            match(p) {
                return /\b(open|check|read|look at|go through)\b[^.]*\b(e-?mails?|inbox|mail)\b/i.test(p)
                    && /\b(reply|respond|answer)\b[^.]*\bthank/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'Email workflow',

                    steps: [
                        {
                            label: 'Open inbox',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepOpenInbox(ctx)
                        },

                        {
                            label: 'Send thank-you',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepSendThankYou(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 4. SECURITY CHECKS
        // -------------------------------------------------------------

        {
            name: 'security-checks',

            match(p) {
                const hasCheckVerb =
                    /\b(check|test|analy[sz]e|audit|scan|assess)\b/i.test(p);

                const hasPassword =
                    /\bpassword\b/i.test(p);

                const hasUrlWord =
                    /\b(url|link|website|site)\b/i.test(p);

                return hasCheckVerb && (
                    Boolean(ChatController._extractUrl(p)) ||
                    Boolean(ChatController._extractPassword(p)) ||
                    (hasPassword && hasUrlWord)
                );
            },

            plan(p, self) {
                const wantsPassword =
                    /\bpassword\b/i.test(p);

                const password = wantsPassword
                    ? self._extractPassword(p)
                    : null;

                const url = self._extractUrl(p);

                const steps = [];

                if (password) {
                    steps.push({
                        label: 'Password check',

                        run: () =>
                            self._stepPasswordCheck(password)
                    });
                }

                if (url) {
                    steps.push({
                        label: 'URL check',

                        run: () =>
                            self._stepUrlCheck(url)
                    });
                }

                const missing = [];

                if (wantsPassword && !password) {
                    missing.push(
                        'the password (e.g. password: MyPass123)'
                    );
                }

                if (
                    /\b(url|link|website|site)\b/i.test(p) &&
                    !url
                ) {
                    missing.push(
                        'the URL (e.g. https://example.com)'
                    );
                }

                if (!steps.length) {
                    return {
                        title: 'Security checks',
                        steps: [],

                        message:
                            `Please include ${missing.join(' and ')}.`
                    };
                }

                return {
                    title: 'Security checks',
                    steps,

                    note: missing.length
                        ? `Skipped: please also include ${missing.join(' and ')}.`
                        : ''
                };
            }
        }
    ],

    // =====================================================================
    // PLAN MATCHING
    // =====================================================================

    planChain(prompt) {
        const text = String(prompt || '');

        for (const rule of this.chainRules) {

            if (rule.match(text)) {
                app.dBug(
                    'ChatController chain matched',
                    rule.name
                );

                return rule.plan(text, this);
            }
        }

        return null;
    },

    // =====================================================================
    // VALUE EXTRACTION
    // =====================================================================

    _extractUrl(text) {
        const direct = String(text).match(
            /\bhttps?:\/\/[^\s"'<>]+|\bwww\.[^\s"'<>]+/i
        );

        const labelled = String(text).match(
            /\b(?:url|link|website|site)\b\s*(?:is\s*|:\s*|=\s*)?(?:this\s+)?(\S+\.\S+)/i
        );

        const found = direct
            ? direct[0]
            : (labelled ? labelled[1] : null);

        return found
            ? found.replace(/[),.;!?]+$/, '')
            : null;
    },

    _extractPassword(text) {
        const m = String(text).match(
            /\bpassword\b\s*(?:strength\s*)?(?:is\s*|:\s*|=\s*)?(?:this\s+|my\s+|the\s+)?("[^"]+"|'[^']+'|\S+)/i
        );

        if (!m) return null;

        const token = m[1].replace(/^["']|["']$/g, '');

        const stop =
            /^(and|or|then|also|check|strength|url|link|this|that|is|for|please|too|as|well|with|again|\?|\.)$/i;

        return stop.test(token) ? null : token;
    },

    // =====================================================================
    // SECURITY TOOL STEPS
    // =====================================================================

    async _stepPasswordCheck(password) {
        const r = await this._callTool('cyber_security', {
            action: 'password_strength',
            value: password
        });

        const findings = Array.isArray(r?.findings)
            ? r.findings.slice(0, 3).join(' ')
            : '';

        return (
            `rated ${r?.rating ?? 'unknown'} ` +
            `(~${r?.estimated_entropy_bits ?? '?'} bits). ${findings}`
        ).trim();
    },

    async _stepUrlCheck(url) {
        const r = await this._callTool('cyber_security', {
            action: 'url_risk',
            value: url
        });

        const reasons = Array.isArray(r?.reasons)
            ? r.reasons.join(' ')
            : '';

        return (
            `${r?.host ?? url} is ` +
            `${r?.risk_level ?? 'unknown'} risk ` +
            `(score ${r?.risk_score ?? '?'}). ${reasons}`
        ).trim();
    },

    // =====================================================================
    // EMAIL TOOL STEPS
    // =====================================================================

    // -------------------------------------------------------------
    // LIST EMAILS
    // -------------------------------------------------------------

    async _stepListEmails(ctx) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        if (!envelopes.length) {
            return 'No emails were returned.';
        }

        ctx.emails = envelopes.map((e) => ({
            raw: e,
            ...this._describeEnvelope(e)
        }));

        return ctx.emails.map((email) => {
            return [
                `ID: ${email.id}`,
                `From: ${email.name || email.address}`,
                `Subject: ${email.subject}`
            ].join(' | ');
        }).join('\n');
    },

    // -------------------------------------------------------------
    // OPEN INBOX
    // -------------------------------------------------------------

    async _stepOpenInbox(ctx) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        const candidate = envelopes
            .map((e) => ({
                raw: e,
                ...this._describeEnvelope(e)
            }))
            .find((e) =>
                e.id &&
                e.address &&
                !this.chainConfig.skipSenders.test(e.address)
            );

        if (!candidate) {
            throw new Error(
                'No replyable email found in the latest messages.'
            );
        }

        ctx.email = candidate;

        return (
            `Latest email is from ` +
            `${candidate.name || candidate.address} - ` +
            `"${candidate.subject}"`
        );
    },

    // -------------------------------------------------------------
    // FIND EMAIL FROM A SPECIFIC SENDER
    // -------------------------------------------------------------

    async _stepFindSender(ctx, senderName) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        const matches = envelopes
            .map((e) => ({
                raw: e,
                ...this._describeEnvelope(e)
            }))
            .filter((e) => {
                if (
                    !e.id ||
                    !e.address ||
                    this.chainConfig.skipSenders.test(e.address)
                ) {
                    return false;
                }

                return (
                    e.name.toLowerCase().includes(senderName.toLowerCase()) ||
                    e.address.toLowerCase().includes(senderName.toLowerCase())
                );
            });

        if (!matches.length) {
            throw new Error(
                `No email from ${senderName} found in the messages returned.`
            );
        }

        if (matches.length > 1) {
            ctx.emailMatches = matches;

            throw new Error(
                `Found ${matches.length} emails from ${senderName}. ` +
                `Please identify the email by its subject or ID before replying.`
            );
        }

        ctx.email = matches[0];

        return (
            `Found "${ctx.email.subject}" from ` +
            `${ctx.email.name || ctx.email.address} ` +
            `(ID ${ctx.email.id})`
        );
    },

    // -------------------------------------------------------------
    // READ INDIVIDUAL EMAIL
    // -------------------------------------------------------------

    async _stepReadEmail(ctx) {
        if (!ctx.email?.id) {
            throw new Error('No email selected to read.');
        }

        const out = await this._callTool('himalaya', {
            action: 'read',
            message_id: String(ctx.email.id),
            folder: 'INBOX'
        });

        ctx.emailBody = typeof out === 'string'
            ? out
            : JSON.stringify(out);

        if (!ctx.emailBody) {
            throw new Error(
                `Email ${ctx.email.id} returned no readable content.`
            );
        }

        return `Successfully read email ID ${ctx.email.id}.`;
    },

    // -------------------------------------------------------------
    // COURTEOUS REPLY TO REED
    // -------------------------------------------------------------

    async _stepReplyCourteously(ctx) {
        const email = ctx.email;

        if (!email) {
            throw new Error('No email selected.');
        }

        const subject = /^re:/i.test(email.subject)
            ? email.subject
            : `Re: ${email.subject}`;

        const greeting = email.name
            ? `Hi ${email.name.trim().split(/\s+/)[0]},`
            : 'Hello,';

        const body =
            `${greeting}\n\n` +
            `Thank you for your email. I appreciate you getting in touch. ` +
            `I will review the details and get back to you if anything further is needed.\n\n` +
            `Kind regards`;

        if (this.chainConfig.requireSendConfirmation) {
            const ok = await this.confirmAction(
                `Send this reply?\n\n` +
                `To: ${email.address}\n` +
                `Subject: ${subject}\n\n` +
                `${body}`
            );

            if (!ok) {
                return 'Reply not sent. You cancelled the operation.';
            }
        }

        await this._callTool('himalaya', {
            action: 'send',
            recipient: email.address,
            subject,
            body,
            message: body
        });

        return (
            `Reply sent to ${email.address} ` +
            `("${subject}")`
        );
    },

    // -------------------------------------------------------------
    // GENERAL THANK-YOU REPLY
    // -------------------------------------------------------------

    async _stepSendThankYou(ctx) {
        const email = ctx.email;

        if (!email) {
            throw new Error('No email selected.');
        }

        const subject = /^re:/i.test(email.subject)
            ? email.subject
            : `Re: ${email.subject}`;

        const greeting = email.name
            ? `Hi ${email.name.split(' ')[0]},`
            : 'Hello,';

        const body =
            `${greeting}\n\n` +
            `Thank you for your email. I really appreciate you getting in touch ` +
            `and will follow up if anything further is needed.\n\n` +
            `Kind regards`;

        if (this.chainConfig.requireSendConfirmation) {
            const ok = await this.confirmAction(
                `Send this reply?\n\n` +
                `To: ${email.address}\n` +
                `Subject: ${subject}\n\n` +
                `${body}`
            );

            if (!ok) {
                return (
                    `Reply not sent. Draft prepared for ` +
                    `${email.address}.`
                );
            }
        }

        await this._callTool('himalaya', {
            action: 'send',
            recipient: email.address,
            subject,
            body,
            message: body
        });

        return `Reply sent to ${email.address}.`;
    },

    // =====================================================================
    // EMAIL CONFIRMATION
    // =====================================================================

    confirmAction(message) {
        return Promise.resolve(
            window.confirm(message)
        );
    },

    // =====================================================================
    // EMAIL RESULT HELPERS
    // =====================================================================

    _findEnvelopes(value) {
        const v = this._unwrap(value);

        if (Array.isArray(v)) {
            return v;
        }

        if (v && typeof v === 'object') {
            for (const key of Object.keys(v)) {
                const found = this._findEnvelopes(v[key]);

                if (found.length) {
                    return found;
                }
            }
        }

        return [];
    },

    _describeEnvelope(e) {
        const from = e?.from;

        let name = '';
        let address = '';

        if (from && typeof from === 'object') {
            name = from.name || '';
            address = from.addr || from.address || '';

        } else if (typeof from === 'string') {
            const m = from.match(
                /^(.*?)\s*<([^>]+)>$/
            );

            name = m
                ? m[1].replace(/^"|"$/g, '')
                : '';

            address = m
                ? m[2]
                : from;
        }

        return {
            id: e?.id ?? e?.uid ?? null,
            subject: e?.subject || '(no subject)',
            name,
            address
        };
    },

    // =====================================================================
    // CHAIN RUNNER
    // =====================================================================

    async runChain(plan, prompt) {
        const targetId = this.lastMessageId || 1;

        const lines = [];
        const ctx = { prompt };

        if (plan.message) {
            lines.push(plan.message);
        }

        for (const step of plan.steps) {
            try {
                const result = await step.run(ctx);

                lines.push(
                    `OK  ${step.label}: ${result}`
                );

            } catch (error) {
                app.dBug(
                    'ChatController chain step ERROR',
                    {
                        step: step.label,
                        error: error.message
                    }
                );

                lines.push(
                    `FAILED  ${step.label}: ${error.message}`
                );

                if (step.stopOnError) {
                    lines.push(
                        'Stopped: later steps depend on this one.'
                    );

                    break;
                }
            }
        }

        if (plan.note) {
            lines.push(plan.note);
        }

        const text = [
            plan.title,
            ...lines
        ].join('\n');

        await this.saveResponsePref(
            text,
            prompt,
            targetId
        );

        await this.reply(targetId);

        return text;
    },

    // =====================================================================
    // MAIN TOOL ROUTER
    // =====================================================================

    async executeTool(tool, prompt) {
        app.dBug('ChatController executeTool router', {
            tool,
            prompt
        });

        const plan = tool === 'qwen'
            ? this.planChain(prompt)
            : null;

        if (plan) {
            app.dBug(
                'ChatController executing chain',
                plan.title
            );

            return this.runChain(plan, prompt);
        }

        return this._executeSingleTool(tool, prompt);
    },

    // =====================================================================
    // ASSISTANT RESPONSE RENDERING
    // =====================================================================

    renderAssistantResponse(
        messageEl,
        tool,
        prompt,
        output
    ) {
        if (
            output === null ||
            output === undefined
        ) {
            const label = prompt
                ? `Message saved: "${prompt}"`
                : 'Message saved successfully.';

            this.renderSuccess(messageEl, label);
            return;
        }

        AiController.renderAssistantResponse.call(
            this,
            messageEl,
            tool,
            prompt,
            output
        );
    },

    // =====================================================================
    // CHAT HISTORY
    // =====================================================================

    renderHistory(records) {
        if (
            !Array.isArray(records) ||
            !records.length
        ) {
            return;
        }

        const stream = app.el('ai-chat-stream');

        if (stream) {
            stream.replaceChildren();
        }

        records.forEach((record) => {
            const role = record.role === 'user'
                ? 'user'
                : 'assistant';

            const text = role === 'assistant'
                ? (record.pref ?? record.content ?? '')
                : (record.content ?? record.pref ?? '');

            this.appendMessage(
                role,
                app.item('p', '', text)
            );
        });

        this.scrollToBottom();
    },

    extractSavedResponse(data) {
        app.dBug(
            'ChatController extractSavedResponse data',
            data
        );

        if (!data) return '';

        const records = Array.isArray(data.records)
            ? data.records
            : (data.record ? [data.record] : []);

        if (records.length > 0) {
            const first = records[0];

            app.dBug(
                'ChatController first record',
                first
            );

            const val =
                first.pref ??
                first.content ??
                first.response ??
                first.message ??
                '';

            if (String(val).trim() !== '') {
                return String(val);
            }
        }

        return data.pref ?? data.message ?? '';
    },

    // =====================================================================
    // RELOAD SAVED CHAT RESPONSE
    // =====================================================================

    async reply(id = this.lastMessageId || 1) {
        app.dBug('ChatController.reply()', { id });

        const loadingEl = this.appendLoadingMessage();

        const url = this._resolveUrl(
            `ai/reply/${id}`
        );

        app.dBug(
            'ChatController.reply() url',
            url
        );

        try {
            const raw = await app.request(url);

            const data = typeof raw === 'string'
                ? JSON.parse(raw)
                : raw;

            app.dBug(
                'ChatController.reply() data',
                data
            );

            const savedText =
                this.extractSavedResponse(data) ||
                'No saved AI response found.';

            app.dBug(
                'ChatController.reply() savedText',
                savedText
            );

            const target =
                loadingEl?.querySelector('.message-content');

            if (target) {
                target.replaceChildren(
                    app.item('p', '', savedText)
                );
            } else {
                this.appendMessage(
                    'assistant',
                    app.item('p', '', savedText)
                );
            }

            this.scrollToBottom();

            return savedText;

        } catch (error) {
            app.dBug(
                'ChatController.reply() ERROR',
                error.message
            );

            if (loadingEl) {
                this.renderError(
                    loadingEl,
                    error.message
                );
            } else {
                this.appendMessage(
                    'assistant',
                    app.item(
                        'p',
                        'chat-error',
                        `[Error]: ${error.message}`
                    )
                );
            }

            this.scrollToBottom();

            return null;
        }
    },

    // =====================================================================
    // INITIALIZATION
    // =====================================================================

    index() {
        app.dBug(
            'ChatController',
            'index()'
        );

        const container = app.el('ai');
        const form = app.el('ai-prompt-form');
        const input = app.el('ai-prompt-input');
        const button = app.el('ai-send-btn');

        if (
            !container ||
            !button ||
            !input
        ) {
            return;
        }

        if (form) {
            this._bindSubmit(form, input);

        } else {
            button.addEventListener(
                'click',
                async (event) => {
                    event.preventDefault();

                    try {
                        await this._withToolFallback(
                            () => this.handlePromptSubmit(input)
                        );
                    } catch (error) {
                        app.dBug(
                            'ChatController button ERROR',
                            error.message
                        );

                        this.appendMessage(
                            'assistant',
                            app.item(
                                'p',
                                'chat-error',
                                error.message
                            )
                        );
                    }
                }
            );
        }

        this.getModel();
        this.loadChatHistory();
    }
});