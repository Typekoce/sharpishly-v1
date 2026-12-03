const HimalayaController = Object.assign(Object.create(RenderController), {
    endpoint: 'himalaya',

    state: {
        account: null,
        folder: 'INBOX',
        page: 1,
        pageSize: 20,
        query: '',
        envelopes: [],
        activeMessage: null,
        folders: [],
        accounts: []
    },

    // =========================================================================
    // Lifecycle & Navigation
    // =========================================================================

    init(options = {}) {
        this.configure(options);
        this.index('himalaya', `${this.endpoint}/envelopes`, this._buildQueryParams());
    },

    configure(options = {}) {
        if (options.account !== undefined) this.state.account = options.account;
        if (options.folder) this.state.folder = options.folder;
        if (options.page) this.state.page = Number(options.page) || 1;
        if (options.pageSize) this.state.pageSize = Number(options.pageSize) || 20;
        if (options.query !== undefined) this.state.query = options.query;
        app.data.himalaya = this.state;
        return this.state;
    },

    _buildQueryParams(extra = {}) {
        const params = new URLSearchParams({
            folder: this.state.folder,
            page: String(this.state.page),
            page_size: String(this.state.pageSize),
            ...extra
        });
        if (this.state.account) params.set('account', this.state.account);
        if (this.state.query) params.set('q', this.state.query);
        return `${this.endpoint}/envelopes?${params.toString()}`;
    },

    _withContext(payload = {}) {
        return {
            account: this.state.account,
            folder: this.state.folder,
            ...payload
        };
    },

    // =========================================================================
    // Accounts & Folders (Mailboxes)
    // =========================================================================

    async listAccounts() {
        const res = await app.get(`${this.endpoint}/accounts`);
        this.state.accounts = res?.accounts || res?.data || [];
        app.dBug('HimalayaController', 'listAccounts()', this.state.accounts);
        return this.state.accounts;
    },

    switchAccount(accountName) {
        this.state.account = accountName || null;
        this.state.page = 1;
        return this.listEnvelopes();
    },

    async listFolders() {
        const params = this.state.account ? `?account=${encodeURIComponent(this.state.account)}` : '';
        const res = await app.get(`${this.endpoint}/folders${params}`);
        this.state.folders = res?.folders || res?.data || [];
        app.dBug('HimalayaController', 'listFolders()', this.state.folders);
        return this.state.folders;
    },

    async createFolder(folderName) {
        if (!folderName) return null;
        return app.post(`${this.endpoint}/folders/create`, this._withContext({ folder: folderName }));
    },

    async deleteFolder(folderName) {
        if (!folderName) return null;
        return app.post(`${this.endpoint}/folders/delete`, this._withContext({ folder: folderName }));
    },

    async expungeFolder(folderName = null) {
        return app.post(`${this.endpoint}/folders/expunge`, {
            account: this.state.account,
            folder: folderName || this.state.folder
        });
    },

    switchFolder(folderName) {
        this.state.folder = folderName || 'INBOX';
        this.state.page = 1;
        return this.listEnvelopes();
    },

    // =========================================================================
    // CRUD: Envelopes & Messages (Create / Read / Update / Delete)
    // =========================================================================

    // READ (List / Search / Paginate envelopes)
    async listEnvelopes(overrides = {}) {
        this.configure(overrides);
        const res = await app.get(this._buildQueryParams());
        this.state.envelopes = res?.records || res?.envelopes || res?.data || [];
        app.dBug('HimalayaController', 'listEnvelopes()', { count: this.state.envelopes.length });
        return this.state.envelopes;
    },

    async search(query, overrides = {}) {
        return this.listEnvelopes({ ...overrides, query, page: 1 });
    },

    nextPage() {
        return this.listEnvelopes({ page: this.state.page + 1 });
    },

    prevPage() {
        return this.listEnvelopes({ page: Math.max(1, this.state.page - 1) });
    },

    // READ (Single message body / raw MIME / attachment list)
    async readMessage(id, options = {}) {
        if (!id) return null;
        const params = new URLSearchParams({
            folder: options.folder || this.state.folder,
            raw: options.raw ? '1' : '0',
            headers: options.headers ? '1' : '0'
        });
        if (this.state.account) params.set('account', this.state.account);

        const res = await app.get(`${this.endpoint}/message/${encodeURIComponent(id)}?${params.toString()}`);
        this.state.activeMessage = res?.message || res?.record || res || null;
        app.dBug('HimalayaController', 'readMessage()', { id, activeMessage: this.state.activeMessage });
        return this.state.activeMessage;
    },

    async exportMessage(id, format = 'eml') {
        if (!id) return null;
        return app.post(`${this.endpoint}/message/export`, this._withContext({ id, format }));
    },

    // CREATE (Compose & send, save draft, reply, forward)
    async createMessage({ to, subject, body, cc = '', bcc = '', attachments = [], template = '' }) {
        if (!to && !template) {
            return { success: false, error: 'Recipient (to) or template is required.' };
        }
        return app.post(`${this.endpoint}/message/create`, this._withContext({
            to,
            cc,
            bcc,
            subject,
            body,
            attachments,
            template
        }));
    },

    async saveDraft(messageData = {}) {
        return app.post(`${this.endpoint}/message/draft`, this._withContext({
            ...messageData,
            folder: messageData.folder || 'Drafts'
        }));
    },

    async replyMessage(id, { body, all = false, attachments = [] }) {
        if (!id) return { success: false, error: 'Message ID is required.' };
        return app.post(`${this.endpoint}/message/reply`, this._withContext({
            id,
            body,
            all,
            attachments
        }));
    },

    async forwardMessage(id, { to, body = '', attachments = [] }) {
        if (!id || !to) return { success: false, error: 'Message ID and recipient (to) are required.' };
        return app.post(`${this.endpoint}/message/forward`, this._withContext({
            id,
            to,
            body,
            attachments
        }));
    },

    // UPDATE (Update draft/message content, move/copy folder, add/remove flags)
    async updateMessage(id, updates = {}) {
        if (!id) return { success: false, error: 'Message ID is required.' };
        return app.post(`${this.endpoint}/message/update`, this._withContext({
            id,
            ...updates
        }));
    },

    async moveMessage(id, targetFolder, sourceFolder = null) {
        if (!id || !targetFolder) return { success: false, error: 'Message ID and target folder are required.' };
        return app.post(`${this.endpoint}/message/move`, {
            account: this.state.account,
            id,
            from_folder: sourceFolder || this.state.folder,
            to_folder: targetFolder
        });
    },

    async copyMessage(id, targetFolder, sourceFolder = null) {
        if (!id || !targetFolder) return { success: false, error: 'Message ID and target folder are required.' };
        return app.post(`${this.endpoint}/message/copy`, {
            account: this.state.account,
            id,
            from_folder: sourceFolder || this.state.folder,
            to_folder: targetFolder
        });
    },

    async setFlags(ids, flags = [], action = 'add') {
        const idList = Array.isArray(ids) ? ids : [ids];
        const flagList = Array.isArray(flags) ? flags : [flags];
        if (!idList.length || !flagList.length) {
            return { success: false, error: 'IDs and flags are required.' };
        }
        return app.post(`${this.endpoint}/message/flags`, this._withContext({
            ids: idList,
            flags: flagList,
            action // 'add' | 'remove' | 'set'
        }));
    },

    markSeen(ids, seen = true) {
        return this.setFlags(ids, ['seen'], seen ? 'add' : 'remove');
    },

    markFlagged(ids, flagged = true) {
        return this.setFlags(ids, ['flagged'], flagged ? 'add' : 'remove');
    },

    // DELETE (Delete single or multiple messages)
    async deleteMessage(ids, permanent = false) {
        const idList = Array.isArray(ids) ? ids : [ids];
        if (!idList.length) return { success: false, error: 'Message ID(s) required.' };
        return app.post(`${this.endpoint}/message/delete`, this._withContext({
            ids: idList,
            permanent
        }));
    },

    // =========================================================================
    // Attachments
    // =========================================================================

    async listAttachments(messageId) {
        if (!messageId) return [];
        const params = new URLSearchParams({ folder: this.state.folder });
        if (this.state.account) params.set('account', this.state.account);
        const res = await app.get(`${this.endpoint}/attachments/${encodeURIComponent(messageId)}?${params.toString()}`);
        return res?.attachments || res?.data || [];
    },

    async downloadAttachment(messageId, attachmentId = null, destDir = null) {
        if (!messageId) return null;
        return app.post(`${this.endpoint}/attachments/download`, this._withContext({
            message_id: messageId,
            attachment_id: attachmentId,
            dest_dir: destDir
        }));
    },

    // =========================================================================
    // Advanced Project Utilities (Triage, Extraction, CLI Command Builder)
    // =========================================================================

    async batchTriage(ids = [], operation = {}) {
        if (!Array.isArray(ids) || !ids.length) return [];
        const results = [];
        for (const id of ids) {
            if (operation.moveTo) {
                results.push(await this.moveMessage(id, operation.moveTo));
            } else if (operation.addFlags) {
                results.push(await this.setFlags(id, operation.addFlags, 'add'));
            } else if (operation.delete) {
                results.push(await this.deleteMessage(id, Boolean(operation.permanent)));
            }
        }
        return results;
    },

    extractSenders(envelopes = this.state.envelopes) {
        const seen = new Map();
        for (const env of envelopes) {
            const addr = env?.from?.addr || env?.from?.address || env?.sender || env?.from;
            const name = env?.from?.name || '';
            if (addr && !seen.has(addr)) {
                seen.set(addr, { name, address: addr });
            }
        }
        return Array.from(seen.values());
    },

    filterEnvelopes(predicate) {
        if (typeof predicate !== 'function') return this.state.envelopes;
        return this.state.envelopes.filter(predicate);
    },

    // Generates canonical CLI command args for backend workers, MCP tools, or logs
    buildCliCommand(subcommandArgs = [], { json = true } = {}) {
        const base = ['himalaya'];
        if (this.state.account) base.push('--account', this.state.account);
        base.push(...subcommandArgs);
        if (json) base.push('--json');
        return base;
    },

    async runRawCommand(args = []) {
        return app.post(`${this.endpoint}/exec`, this._withContext({
            args,
            command: this.buildCliCommand(args)
        }));
    }
});