const GrokController = Object.assign(Object.create(RenderController), {
    defaultTool: 'qwen',
    lastMessageId: null,

    // =====================================================================
    // ENTRY POINT
    // =====================================================================

    init(){
        this.records();
        this.submit();   // wire up the form
    },

submit(){
    const form  = app.el('ai-prompt-form');
    const input = app.el('ai-prompt-input');
    const btn   = app.el('ai-send-btn');

    form.onsubmit = async (e) => {
        e.preventDefault();

        const text = input.value.trim();
        if (!text) return;

        btn.disabled = true;
        input.value = '';

        const userMsg = this.appendMessage('user', document.createTextNode(text));
        const loading = this.appendLoadingMessage();

        try {
            const result = await app.post('grok/ask', {
                title: text,
                description: text,
                pref: '',
                status: 'pending'
            });
            app.dBug('result', result);
        } catch (err) {
            app.dBug('ask failed', err);
            input.value = text;               // restore the prompt on failure
        } finally {
            loading?.remove();
            userMsg?.remove();                // records() re-renders it from the DB
            btn.disabled = false;
            await this.records();
        }
    };
},

appendLoadingMessage() {
    const node = typeof app.loadingSpinner === 'function'
        ? app.loadingSpinner('Thinking…')
        : document.createTextNode('Thinking…');
    return this.appendMessage('assistant', node);
},

appendMessage(role, childNode) {
    const stream = document.querySelector('#grok .ai-chat-stream');
    if (!stream) return null;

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
    const stream = document.querySelector('#grok .ai-chat-stream');
    stream?.scrollTo({ top: stream.scrollHeight });
},



    async records() {
        const result = await app.post('grok/read', {});
        const records = result?.records || result?.data || [];

        const stream = document.querySelector('#grok .ai-chat-stream');
        stream?.querySelectorAll('.chat-row').forEach(r => r.remove());

        records.forEach(record => this.chat(record));
        stream?.scrollTo({ top: stream.scrollHeight });
    },

    chat(record) {
    const stream = document.querySelector('#grok .ai-chat-stream');
    if (!stream) {
        app.dBug('GrokController', 'chat stream not found');
        return;
    }
    app.dBug('record',record);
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