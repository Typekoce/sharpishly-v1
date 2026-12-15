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

        btn.disabled = false;

        form.onsubmit = async (e) => {
            e.preventDefault();               // stop page reload

            const text = input.value.trim();
            if (!text) return;

            btn.disabled = true;              // prevent double-send

            try {
                const prompt = { 
                    title: text, 
                    description: 'test',
                    pref: 'demo',
                    status: 'pending'
                };
                const result = await app.post('grok/ask', prompt);
                app.dBug('result', result);
                input.value = '';
            } finally {
                btn.disabled = false;         // re-enable afterwards
            }
        };
    },

    // =====================================================================
    // RECORDS
    // =====================================================================
    async records() {
        const result = await app.post('grok/read', {});
        const records = result?.records || result?.data || [];

        records.forEach(record => {
            app.dBug('record', record);
            this.chat(record);
        });
    },

    chat(record) {
    const stream = document.querySelector('#grok .ai-chat-stream');
    if (!stream) {
        app.dBug('GrokController', 'chat stream not found');
        return;
    }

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