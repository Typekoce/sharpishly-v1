const app = {
    currentPage: 'home',
    dom: {},
    data: {},
    baseUrl: 'http://sharpishly2.test/php/',

    url(endpoint) {
        const cleanEndpoint = String(endpoint).replace(/^\/+/, '');
        const fullUrl = `${this.baseUrl}${cleanEndpoint}`;
        this.dBug('URL', fullUrl);
        return fullUrl;
    },

    setDom(key, val) {
        this.dom[key] = val;
    },

    getDom(page) {
        return this.dom[page];
    },

    setPage(page) {
        this.currentPage = page;
        console.log({ currentPage: page });
    },

    init() {
        void this.getPage('home');
        this.gotoPage();
    },

    async getPage(page) {
        this.setPage(page);
        const container = this.el('app');
        if (!container) return;

        try {
            const template = `/views/pages/${encodeURIComponent(page)}.html`;
            this.dBug('Template', template);
            const res = await fetch(template);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            container.innerHTML = await res.text();
            this.setDom(page, this.el(page));
            this.navigation();
        } catch (error) {
            console.error(`Failed to load page: ${page}`, error);
        }
    },

    gotoPage() {
        document.addEventListener('click', (event) => {
            const target = event.target.closest('[data-page]');
            if (!target) return;
            event.preventDefault();
            const page = target.getAttribute('data-page');
            if (page) void this.getPage(page);
        });
    },

    async request(url, options = {}) {
        try {
            const res = await fetch(url, options);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error(`Failed request to URL: ${url}`, error);
            return null;
        }
    },

    el(id) {
        return document.getElementById(id);
    },

    get(endpoint) {
        return this.request(this.url(endpoint));
    },

    async post(endpoint, data) {
        const targetUrl = this.url(endpoint);
        try {
            const res = await fetch(targetUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error(`Failed to post to URL: ${endpoint}`, error);
            return { success: false, error: error.message };
        }
    },

    item(tag, className = '', text = '') {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text) el.textContent = text;
        return el;
    },

    dBug(key, val) {
        console.log({ key, value: val });
    },

    loadingSpinner(label = 'Thinking…') {
        const wrapper = this.item('div', 'loading-spinner-wrapper');
        wrapper.style.display = 'inline-flex';
        wrapper.style.alignItems = 'center';
        wrapper.style.gap = '0.5rem';
        wrapper.style.fontFamily = 'var(--font-mono)';
        wrapper.style.fontSize = '0.85rem';
        wrapper.style.color = 'var(--accent-cyan)';

        const spinnerSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        spinnerSvg.setAttribute('width', '16');
        spinnerSvg.setAttribute('height', '16');
        spinnerSvg.setAttribute('viewBox', '0 0 24 24');
        spinnerSvg.setAttribute('fill', 'none');
        spinnerSvg.setAttribute('stroke', 'currentColor');
        spinnerSvg.setAttribute('stroke-width', '2');
        spinnerSvg.style.animation = 'spin 1s linear infinite';

        spinnerSvg.innerHTML = `
            <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
            <path d="M12 2 a10 10 0 0 1 10 10" stroke="currentColor"></path>
        `;

        const textSpan = this.item('span', 'spinner-label', label);
        wrapper.appendChild(spinnerSvg);
        wrapper.appendChild(textSpan);

        return wrapper;
    }
};
app.routes = function() {
    console.log({'routes': this.currentPage});
};

app.navigation = function() {

const pages = {
        home: () => HomeController.init(),
        ai: () => AiController.index(),
        articles: () => ArticlesController.index(),
        agent: () => AgentController.index(),
        chat: () => ChatController.index(),
        phd: () => PhdController.init(),
        jobs: () =>JobApplyController.index(),
        audio: () =>AudioController.index()
    };

    for (const page in pages) {
        if (this.currentPage === page && typeof pages[page] === 'function') {
            pages[page]();
            break;
        }
    }

};

const RenderController = {
    async index(page, url) {
        app.dBug('RenderController', 'index() start', { page, url });
        const container = app.getDom(page);
        if (!container) {
            app.dBug('RenderController', 'index() container not found', page);
            return;
        }

        const wrapper = app.item('div', page + '-records');
        container.appendChild(wrapper);

        // Show loading spinner while fetching records
        const spinner = app.loadingSpinner('Loading records...');
        wrapper.appendChild(spinner);

        const result = await app.get(url);
        wrapper.innerHTML = ''; // Clear spinner

        const records = result?.records || result?.data || [];
        app.dBug('RenderController', 'index() records fetched', { count: records.length, url });

        if (records.length === 0) {
            this.renderEmpty(wrapper);
        } else {
            this.renderRecords(wrapper, records);
        }
    },

    renderEmpty(container) {
        app.dBug('RenderController', 'renderEmpty()');
        this.menu(container);
        container.appendChild(app.item('p', 'text-muted', 'No records found.'));
    },

    createValueElement(record) {
        const text = String(record.description || JSON.stringify(record)).trim();
        const label = String(record.link || JSON.stringify(record)).trim();
        const isUrl = /^https?:\/\/\S+$/i.test(text);

        app.dBug('RenderController', 'createValueElement()', {
            id: record?.id,
            description: record?.description,
            text,
            isUrl
        });

        if (isUrl) {
            const link = app.item('a', 'metric-value', label);
            link.href = text;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';

            link.addEventListener('click', (event) => {
                app.dBug('RenderController', 'link clicked', {
                    href: link.href,
                    attrHref: link.getAttribute('href'),
                    defaultPrevented: event.defaultPrevented,
                    target: event.target?.tagName
                });
            });

            app.dBug('RenderController', 'created anchor element', {
                tagName: link.tagName,
                href: link.href,
                attrHref: link.getAttribute('href')
            });

            return link;
        }

        const span = app.item('span', 'metric-value', text);
        span.addEventListener('click', () => {
            app.dBug('RenderController', 'span clicked (not treated as URL)', { text });
        });

        return span;
    },

    renderRecords(container, records) {
        app.dBug('RenderController', 'renderRecords()', { count: records.length });
        this.createForm(container);
        this.menu(container);

        records.forEach((record, index) => {
            const metricItem = app.item('div', 'metric-item');

            const labelSpan = app.item('span', 'metric-label', 'Edit');

            labelSpan.setAttribute('style','cursor:pointer');

            labelSpan.onclick = function() {
                app.dBug('RenderController', 'labelSpan clicked', { index, id: record?.id });
                // TODO: Display details page
            };

            const valueEl = this.createValueElement(record);

            metricItem.appendChild(labelSpan);
            metricItem.appendChild(valueEl);

            container.appendChild(metricItem);

            app.dBug('RenderController', 'appended metricItem', {
                index,
                childCount: metricItem.children.length,
                valueTag: valueEl.tagName,
                valueHref: valueEl.href || null
            });
        });
    },

    createForm(container) {
        const form = app.item('div', 'render-form');

        const fields = [
            { 
                label: 'Title', 
                type: 'input', 
                inputType: 'text',
                name: 'title',
                placeholder: 'Enter todo title...' 
            },
            { 
                label: 'Description', 
                type: 'textarea', 
                name: 'description',
                placeholder: 'Enter todo details...' 
            }
        ];

        fields.forEach(field => {
            const group = app.item('div', 'render-form-group');
            
            const label = app.item('label', 'render-form-label', field.label);
            group.appendChild(label);

            let input;
            if (field.type === 'textarea') {
                input = app.item('textarea', 'render-form-input render-textarea');
                input.rows = 3;
            } else {
                input = app.item('input', 'render-form-input');
                input.type = field.inputType || 'text';
            }

            input.name = field.name;
            input.placeholder = field.placeholder;
            group.appendChild(input);

            form.appendChild(group);
        });

        const submitBtn = app.item('button', 'render-submit-btn', 'Save Record');
        submitBtn.type = 'button';
        submitBtn.onclick = () => this.create();
        form.appendChild(submitBtn);

        container.appendChild(form);
        return container;
    },

    menu(container) {
        const menuBar = app.item('div', 'render-menu-bar');

        const menuItems = [
            { title: 'Update', action: () => this.update() },
            { title: 'Delete', action: () => this.delete() },
            { title: 'Previous', action: () => this.previous() },
            { title: 'Next', action: () => this.next() }
        ];

        menuItems.forEach(item => {
            const btn = app.item('button', 'render-menu-btn', item.title);
            btn.type = 'button';
            btn.onclick = item.action;
            menuBar.appendChild(btn);
        });

        container.appendChild(menuBar);
        return container;
    },

    async create() { 
        app.dBug('RenderController', 'create()'); 

        const form = document.querySelector('.render-form');
        if (!form) {
            app.dBug('RenderController', 'Form not found');
            return;
        }

        const submitBtn = form.querySelector('.render-submit-btn');

        const payload = {
            title: form.querySelector('[name="title"]')?.value.trim() || '',
            description: form.querySelector('[name="description"]')?.value.trim() || ''
        };

        if (!payload.title) {
            alert('Please enter a title.');
            return;
        }

        if (submitBtn) submitBtn.disabled = true;

        // Append loading spinner next to submit button
        const spinner = app.loadingSpinner('Saving...');
        form.appendChild(spinner);

        try {
            const result = await app.post('todo/create', payload);

            app.dBug('create Todo', result?.success);

            if (result?.success) {
                form.querySelector('[name="title"]').value = '';
                form.querySelector('[name="description"]').value = '';
                await this.read();
            } else {
                alert(result?.error || 'Unable to save record.');
            }
        } catch (error) {
            console.error(error);
            alert('Unable to save record.');
        } finally {
            spinner.remove();
            if (submitBtn) submitBtn.disabled = false;
        }
    },

    async read() {
        app.dBug('RenderController', 'read()');

        const container = app.getDom('home');
        if (container) {
            container.innerHTML = '';
            await this.index('home', 'todo/read');
        }
    },

    async update() { app.dBug('RenderController', 'update()'); },
    async delete() { app.dBug('RenderController', 'delete()'); },
    async previous() { app.dBug('RenderController', 'previous()'); },
    async next() { app.dBug('RenderController', 'next()'); }
};
const HomeController = Object.assign(Object.create(RenderController), {
    init() {
        this.records();
    },

    async records() {
        this._clearEditState();
        await this.index('home', 'todo/read');
    },

    renderRecords(container, records) {
        RenderController.renderRecords.call(this, container, records);

        const labels = container.querySelectorAll('.metric-item .metric-label');
        records.forEach((record, index) => {
            const labelSpan = labels[index];
            if (!labelSpan) return;

            labelSpan.onclick = () => {
                app.dBug('HomeController', 'labelSpan clicked', { index, id: record?.id });
                this.editRecords(record);
            };
        });
    },

    editRecords(record) {
        if (!record?.id) return;

        const form = this._ensureForm();
        if (!form) return;

        app.data.editingId = record.id;
        this._populateForm(form, record);
        this._setSubmitAction(form, 'Update Record', () => this._submitUpdate(form));
        this._ensureCancelButton(form);
    },

    async _submitUpdate(form) {
        const payload = this._readFormPayload(form, { id: app.data.editingId });
        if (!payload.id || !payload.title) {
            alert('Title is required.');
            return;
        }

        const res = await app.post('todo/update', payload);
        app.dBug('todo/update',{res:res});
        if (res?.success) {
            await this.records();
        } else {
            alert(res?.error || 'Unable to update record.');
        }
    },

    _ensureForm() {
        const container = app.getDom('home');
        if (!container) return null;
        return container.querySelector('.render-form') || this.createForm(container).querySelector('.render-form');
    },

    _populateForm(form, record) {
        const title = form.querySelector('[name="title"]');
        const description = form.querySelector('[name="description"]');
        if (title) title.value = record.title ?? '';
        if (description) description.value = record.description ?? '';
        title?.focus();
    },

    _readFormPayload(form, extra = {}) {
        return {
            ...extra,
            title: form.querySelector('[name="title"]')?.value.trim() || '',
            description: form.querySelector('[name="description"]')?.value.trim() || ''
        };
    },

    _setSubmitAction(form, label, handler) {
        const btn = form.querySelector('.render-submit-btn');
        if (!btn) return;
        btn.textContent = label;
        btn.onclick = handler;
    },

    _ensureCancelButton(form) {
        let cancel = form.querySelector('.render-cancel-btn');
        if (!cancel) {
            cancel = app.item('button', 'render-cancel-btn', 'Cancel');
            cancel.type = 'button';
            form.querySelector('.render-submit-btn')?.after(cancel);
        }
        cancel.onclick = () => this.records();
    },

    _clearEditState() {
        app.data.editingId = null;
    }
});
const AiConfig = {
  apiBaseUrl: "http://sharpishly2.test/py"
};

const AiController = {
  toolsEndpoint: `${AiConfig.apiBaseUrl}/mcp/tools`,
  executeEndpoint: `${AiConfig.apiBaseUrl}/mcp/execute`,

  index() {
    app.dBug('toolsEndpoint', this.toolsEndpoint);
    app.dBug('executeEndpoint', this.executeEndpoint);
    const form = app.el('ai-prompt-form');
    const input = app.el('ai-prompt-input');
    if (!form || form.dataset.initialized) return;

    form.dataset.initialized = 'true';
    this.bindEvents(form, input);
    this.getModel();
    this.loadToolsDropdown();
    
    // Load historical messages on startup
    this.loadChatHistory();
  },

  async loadChatHistory(realityId = 1) {
    try {
      const data = await app.get(`chat/history?reality_id=${realityId}`);
      if (data && data.success && Array.isArray(data.records)) {
        const stream = app.el('ai-chat-stream');
        if (stream) stream.innerHTML = ''; // Clear stream before rendering history

        data.records.forEach((record) => {
          const role = record.role === 'user' ? 'user' : 'assistant';
          this.appendMessage(role, app.item('p', '', record.content));
        });

        this.scrollToBottom();
      }
    } catch (error) {
      console.error('Failed to load chat history:', error);
    }
  },

  bindEvents(form, input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handlePromptSubmit(input);
    });

    if (!input) return;

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
    });
  },

  async loadToolsDropdown() {
    const select = app.el('tool-select');
    if (!select) return;

    try {
      const response = await fetch(this.toolsEndpoint);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data.tools) || data.tools.length === 0) {
        throw new Error('No MCP tools available.');
      }

      select.innerHTML = '';

      data.tools.forEach((tool) => {
        const option = app.item('option', '', `${tool.name} — ${tool.description}`);
        option.value = tool.name;
        select.appendChild(option);
      });
    } catch (error) {
      console.error('Failed to load MCP tools:', error);

      select.innerHTML = '';
      const fallback = app.item('option', '', 'MCP tools unavailable');
      fallback.value = '';
      fallback.disabled = true;
      fallback.selected = true;
      select.appendChild(fallback);
    }
  },

  async handlePromptSubmit(input) {
    const prompt = input.value.trim();
    const toolSelect = app.el('tool-select');
    const tool = toolSelect?.value;

    if (!tool) {
      throw new Error('No MCP tool is available.');
    }

    if (!prompt) return;

    // Save the user prompt using ContextController
    if (typeof ContextController !== 'undefined' && ContextController.saveUserPrompt) {
      ContextController.saveUserPrompt(prompt);
    }

    this.appendUserMessage(prompt);
    input.value = '';
    input.style.height = 'auto';

    this.setBusyState(true);
    const loadingMessage = this.appendLoadingMessage();

    if (!loadingMessage) {
      this.setBusyState(false);
      return;
    }

    try {
      const result = await this.executeTool(tool, prompt);
      this.renderAssistantResponse(loadingMessage, tool, prompt, result);
    } catch (error) {
      this.renderError(loadingMessage, error.message);
    } finally {
      this.setBusyState(false);
      this.scrollToBottom();
    }
  },

  // async executeTool(tool, prompt) {
  //   let args = {};

  //   if (tool === 'gmail') {
  //     let cleanPrompt = prompt.trim();
  //     if (cleanPrompt.startsWith('{') && cleanPrompt.endsWith('}')) {
  //       try {
  //         const parsed = JSON.parse(cleanPrompt);
  //         args = parsed.args || parsed;
  //       } catch (e) {
  //         args = { action: 'list', query: cleanPrompt };
  //       }
  //     } else if (cleanPrompt.toLowerCase().startsWith('read ')) {
  //       args = { action: 'read', query: cleanPrompt.substring(5).trim() };
  //     } else if (cleanPrompt.toLowerCase() === 'list' || cleanPrompt === '') {
  //       args = { action: 'list', query: '' };
  //     } else {
  //       args = { action: 'search', query: cleanPrompt };
  //     }
  //   } else if (tool === 'calculator') {
  //     args = { expression: prompt };
  //   } else if (tool === 'stock_quote') {
  //     args = { ticker: prompt.toUpperCase() };
  //   } else {
  //     args = { query: prompt };
  //   }

  //   const response = await fetch(this.executeEndpoint, {
  //     method: 'POST',
  //     headers: { 'Content-Type': 'application/json' },
  //     body: JSON.stringify({ tool, args })
  //   });

  //   const result = await response.json();
  //   if (!response.ok || result.status !== 'success') {
  //     throw new Error(result.message ?? 'Tool execution failed.');
  //   }

  //   return result.output;
  // },

async executeTool(tool, prompt) {
    let args = {};
    const cleanPrompt = prompt.trim();

    if (tool === 'himalaya') {
      if (cleanPrompt.startsWith('{') && cleanPrompt.endsWith('}')) {
        try {
          const parsed = JSON.parse(cleanPrompt);
          args = parsed.args || parsed;
        } catch (e) {
          args = { action: 'list', query: cleanPrompt };
        }
      } else if (/^list(\s+inbox)?$/i.test(cleanPrompt) || cleanPrompt === '') {
        args = { action: 'list', folder: 'INBOX', json: true };
      } else if (/^read\s+/i.test(cleanPrompt)) {
        args = { action: 'read', message_id: cleanPrompt.replace(/^read\s+/i, '').trim() };
      } else if (/^folders?$/i.test(cleanPrompt)) {
        args = { action: 'folders' };
      } else if (/^accounts?$/i.test(cleanPrompt)) {
        args = { action: 'accounts' };
      } else {
        args = { action: 'search', query: cleanPrompt, json: true };
      }
    } else if (tool === 'gmail') {
      if (cleanPrompt.startsWith('{') && cleanPrompt.endsWith('}')) {
        try {
          const parsed = JSON.parse(cleanPrompt);
          args = parsed.args || parsed;
        } catch (e) {
          args = { action: 'list', query: cleanPrompt };
        }
      } else if (cleanPrompt.toLowerCase().startsWith('read ')) {
        args = { action: 'read', query: cleanPrompt.substring(5).trim() };
      } else if (cleanPrompt.toLowerCase() === 'list' || cleanPrompt === '') {
        args = { action: 'list', query: '' };
      } else {
        args = { action: 'search', query: cleanPrompt };
      }
    } else if (tool === 'calculator') {
      args = { expression: prompt };
    } else if (tool === 'stock_quote') {
      args = { ticker: prompt.toUpperCase() };
    } else {
      args = { query: prompt };
    }

    const response = await fetch(this.executeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, args })
    });

    const result = await response.json();
    if (!response.ok || result.status !== 'success') {
      throw new Error(result.error?.message || result.message || 'Tool execution failed.');
    }

    return result.output;
  },  

  // renderAssistantResponse(messageEl, tool, prompt, output) {
  //   const content = messageEl.querySelector('.message-content');
  //   if (!content) return;
  //   content.innerHTML = '';

  //   const formattedOutput = this.formatToolOutput(tool, output);
    
  //   if (tool === 'gmail' && output.output) {
  //     content.appendChild(app.item('pre', 'himalaya-output', output.output));
  //   } else {
  //     content.appendChild(app.item('div', 'tool-call-badge', `⚡ Executed [${tool}]`));
  //     content.appendChild(app.item('p', '', formattedOutput));
  //   }
  // },

renderAssistantResponse(messageEl, tool, prompt, output) {
    const content = messageEl.querySelector('.message-content');
    if (!content) return;
    content.innerHTML = '';

    content.appendChild(app.item('div', 'tool-call-badge', `⚡ Executed [${tool}]`));

    if ((tool === 'gmail' || tool === 'himalaya') && output && typeof output === 'object') {
      const textBlock = output.raw_output ?? output.content ?? output.output;
      if (typeof textBlock === 'string') {
        content.appendChild(app.item('pre', 'himalaya-output', textBlock));
        return;
      }
    }

    content.appendChild(app.item('pre', 'tool-output', this.formatToolOutput(tool, output)));
  },

  renderError(messageEl, errorMessage) {
    const content = messageEl.querySelector('.message-content');
    if (!content) return;
    content.innerHTML = '';
    content.appendChild(app.item('p', 'chat-error', `[Error]: ${errorMessage}`));
  },

  getModel() {
    const badge = app.el('model-badge');
    if (badge) badge.textContent = 'qwen2.5:0.5b';
  },

  appendUserMessage(text) {
    return this.appendMessage('user', app.item('p', '', text));
  },

  appendLoadingMessage() {
    const spinner = app.loadingSpinner('Executing MCP tool…');
    return this.appendMessage('assistant', spinner);
  },

  formatToolOutput(tool, output) {
    if (typeof output !== 'object' || output === null) {
      return String(output);
    }

    if (tool === 'calculator' && output.result !== undefined) {
      return String(output.result);
    }

    if (tool === 'stock_quote' && output.price !== undefined) {
      return `${output.ticker}: ${output.price} ${output.currency ?? ''}`.trim();
    }

    return JSON.stringify(output, null, 2);
  },

  appendMessage(role, childNode) {
    const stream = app.el('ai-chat-stream');
    if (!stream) return null;

    const message = app.item('div', `chat-message ${role}-message`);
    const content = app.item('div', 'message-content');

    content.appendChild(childNode);
    message.append(
      app.item('div', 'avatar', role === 'user' ? 'You' : 'AI'),
      content
    );

    stream.appendChild(message);
    this.scrollToBottom();

    return message;
  },

  setBusyState(isBusy) {
    const sendBtn = app.el('ai-send-btn');
    const input = app.el('ai-prompt-input');

    if (sendBtn) sendBtn.disabled = isBusy;
    if (input) input.disabled = isBusy;
  },

  scrollToBottom() {
    const stream = app.el('ai-chat-stream');
    if (stream) stream.scrollTop = stream.scrollHeight;
  }
};
const ArticlesController = {
    index(){
        app.dBug('Controller','ArticlesController');
        //this.init();
    },
    async init() {
        const container = document.getElementById('articles-records');
        if (!container) return;

        try {
            const res = await fetch(app.get('todo/read'));
            const result = await res.json();
            
            container.textContent = '';
            if (result.status === 'success' && result.records.length > 0) {
                const ul = App.item('ul');
                result.records.forEach(item => {
                    const li = App.item('li');
                    li.textContent = item.title || JSON.stringify(item);
                    ul.appendChild(li);
                });
                container.appendChild(ul);
            } else {
                const p = App.item('p');
                p.textContent = 'No records found.';
                container.appendChild(p);
            }
        } catch (err) {
            console.error('Failed to load articles records:', err);
        }
    }
};

const AgentController = {
    nodes: [],
    running: false,

    index() {
        const root = document.getElementById('agent');
        globalThis.app?.dBug?.('AgentController', 'init()');

        if (!root) {
            return;
        }

        this.bindEvents(root);
    },

    bindEvents(root) {
        const dropzone = root.querySelector('#agent-nodes-dropzone');
        const runButton = root.querySelector('#agent-run-btn');
        const clearButton = root.querySelector('#agent-clear-btn');

        if (!dropzone) {
            return;
        }

        // Re-bind palette items cleanly across SPA view remounts
        root.querySelectorAll('.agent-tool-item').forEach((item) => {
            item.ondragstart = (event) => {
                if (this.running) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.setData(
                    'application/json',
                    JSON.stringify({
                        tool: item.dataset.tool,
                        type: item.dataset.type,
                        title: item.textContent.trim()
                    })
                );
            };

            item.onclick = () => {
                if (this.running) return;
                this.addNode({
                    tool: item.dataset.tool,
                    type: item.dataset.type,
                    title: item.textContent.trim()
                });
            };
        });

        dropzone.ondragover = (event) => {
            if (this.running) return;
            event.preventDefault();
            dropzone.classList.add('drag-over');
        };

        dropzone.ondragleave = () => {
            dropzone.classList.remove('drag-over');
        };

        dropzone.ondrop = (event) => {
            if (this.running) return;
            event.preventDefault();
            dropzone.classList.remove('drag-over');

            const raw = event.dataTransfer.getData('application/json')
                || event.dataTransfer.getData('text/plain');

            try {
                this.addNode(JSON.parse(raw));
            } catch (error) {
                console.error('Invalid workflow node data.', error);
            }
        };

        dropzone.onclick = (event) => {
            if (this.running) return;
            const removeButton = event.target.closest('.node-delete');
            if (removeButton) {
                this.removeNode(removeButton.dataset.nodeId);
            }
        };

        dropzone.oninput = (event) => {
            if (this.running) return;
            const input = event.target.closest('.node-query');
            if (input) {
                this.updateQuery(input.dataset.nodeId, input.value);
            }
        };

        if (runButton) {
            runButton.onclick = () => this.runWorkflow();
        }

        if (clearButton) {
            clearButton.onclick = () => this.clearWorkflow();
        }
    },

    addNode(data) {
        if (this.running || !data?.tool) {
            return;
        }

        const root = document.getElementById('agent');
        const dropzone = root?.querySelector('#agent-nodes-dropzone');
        const emptyState = root?.querySelector('#agent-empty-msg');

        if (!dropzone) {
            return;
        }

        if (emptyState) {
            emptyState.hidden = true;
        }

        const nodeId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const node = {
            id: nodeId,
            tool: data.tool,
            type: data.type ?? 'tool',
            title: data.title ?? data.tool,
            query: ''
        };

        this.nodes.push(node);

        const element = document.createElement('div');
        element.className = 'agent-workflow-node';
        element.id = nodeId;

        const title = document.createElement('span');
        title.className = 'node-title';
        title.textContent = `${node.title} (${node.type})`;

        const removeButton = document.createElement('button');
        removeButton.className = 'node-delete';
        removeButton.type = 'button';
        removeButton.dataset.nodeId = nodeId;
        removeButton.textContent = '×';
        removeButton.setAttribute('aria-label', `Remove ${node.title}`);

        const header = document.createElement('div');
        header.className = 'node-header';
        header.append(title, removeButton);

        const inputId = `query_${nodeId}`;
        const label = document.createElement('label');
        label.htmlFor = inputId;
        label.textContent = 'Service Endpoint / Query';

        const input = document.createElement('input');
        input.id = inputId;
        input.type = 'text';
        input.className = 'node-query';
        input.dataset.nodeId = nodeId;
        input.placeholder = `Enter endpoint for ${node.tool}...`;

        const output = document.createElement('pre');
        output.className = 'node-output-preview';
        output.id = `output_${nodeId}`;
        output.textContent = 'Ready for execution...';

        const body = document.createElement('div');
        body.className = 'node-body';
        body.append(label, input, output);

        element.append(header, body);
        dropzone.appendChild(element);

        this.updateMetrics();
    },

    removeNode(nodeId) {
        if (this.running) return;

        this.nodes = this.nodes.filter((node) => node.id !== nodeId);
        const root = document.getElementById('agent');
        root?.querySelector(`#${nodeId}`)?.remove();

        if (this.nodes.length === 0) {
            const emptyState = root?.querySelector('#agent-empty-msg');
            if (emptyState) {
                emptyState.hidden = false;
            }
        }

        this.updateMetrics();
    },

    updateQuery(nodeId, value) {
        if (this.running) return;
        const node = this.nodes.find((item) => item.id === nodeId);
        if (node) {
            node.query = value;
        }
    },

    clearWorkflow() {
        if (this.running) return;

        this.nodes = [];
        const root = document.getElementById('agent');

        root?.querySelectorAll('.agent-workflow-node').forEach((node) => node.remove());

        const emptyState = root?.querySelector('#agent-empty-msg');
        if (emptyState) {
            emptyState.hidden = false;
        }

        this.updateMetrics();

        const status = root?.querySelector('#agent-status-text');
        const execution = root?.querySelector('#exec-status');

        if (status) status.textContent = 'Ready';
        if (execution) execution.textContent = 'Idle';
    },

    updateMetrics() {
        const root = document.getElementById('agent');
        const count = root?.querySelector('#node-count');
        if (count) {
            count.textContent = String(this.nodes.length);
        }
    },

    async runWorkflow() {
        if (this.running) return;

        if (!this.nodes.length) {
            alert('Add at least one tool node before running the workflow.');
            return;
        }

        const root = document.getElementById('agent');
        const execution = root?.querySelector('#exec-status');
        const status = root?.querySelector('#agent-status-text');
        const runBtn = root?.querySelector('#agent-run-btn');
        const clearBtn = root?.querySelector('#agent-clear-btn');

        this.running = true;
        if (runBtn) runBtn.disabled = true;
        if (clearBtn) clearBtn.disabled = true;

        const nodesSnapshot = this.nodes.map((n) => ({ ...n }));
        let failures = 0;

        if (execution) execution.textContent = 'Running...';
        if (status) status.textContent = `Executing ${nodesSnapshot.length} node(s)...`;

        try {
            for (const node of nodesSnapshot) {
                const output = root?.querySelector(`#output_${node.id}`);

                if (output) {
                    output.textContent = 'Executing...';
                    output.classList.remove('success', 'error');
                }

                try {
                    const endpoint = node.query.trim();
                    if (!endpoint) {
                        throw new Error(`Enter an endpoint for ${node.tool}.`);
                    }

                    const response = await fetch('/php/api/index', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Accept': 'application/json'
                        },
                        body: JSON.stringify({
                            service: node.tool,
                            endpoint,
                            method: 'GET'
                        })
                    });

                    const payload = await response.json();

                    if (!response.ok) {
                        throw new Error(payload?.error ?? `HTTP ${response.status}`);
                    }

                    if (output) {
                        output.textContent = JSON.stringify(payload, null, 2);
                        output.classList.add('success');
                    }
                } catch (error) {
                    failures++;
                    console.error(`Workflow node failed: ${node.tool}`, error);

                    if (output) {
                        output.textContent = `Execution failed: ${error.message}`;
                        output.classList.add('error');
                    }
                }
            }
        } finally {
            this.running = false;
            if (runBtn) runBtn.disabled = false;
            if (clearBtn) clearBtn.disabled = false;

            if (execution) {
                execution.textContent = failures ? 'Completed with errors' : 'Completed';
            }

            if (status) {
                status.textContent = `${nodesSnapshot.length - failures} succeeded; ${failures} failed.`;
            }
        }
    }
};
const ContextController = {
   async saveUserPrompt(prompt, realityId = 1) {
      app.dBug('ContextController: Saving user prompt', prompt);
      
      const response = await app.post('chat/save', { 
          prompt: prompt, 
          reality_id: realityId 
      });
      
      app.dBug('ChatController save response', response);
      return response;
   } 
};
const MultiplePromptsController = Object.assign(Object.create(AiController), {
    defaultTool: 'qwen',

    splitPrompt(prompt) {
        if (!prompt || typeof prompt !== 'string') return [];
        return prompt.split(/\s*(?:&&|;|\r?\n)\s*/).map((s) => s.trim()).filter(Boolean);
    },

    inferTool(segment, fallbackTool = this.defaultTool) {
        const lower = segment.toLowerCase();
        if (/^(?:gmail|email|mail|inbox|read\s+\S+|list)$/i.test(lower) || /@[\w.-]+\.\w+/.test(segment)) return 'gmail';
        if (/^(?:calc|calculator)\b/i.test(lower) || (/^[0-9+\-*/().%\s^]+$/.test(segment.trim()) && /[+\-*/^]/.test(segment))) return 'calculator';
        if (/^(?:stock|quote|ticker)\s+[A-Za-z]{1,5}$/i.test(lower)) return 'stock_quote';
        return fallbackTool;
    },

    async _tools(promptOrInput, fallbackTool = this.defaultTool) {
        const raw = typeof promptOrInput === 'string' ? promptOrInput : (promptOrInput?.value ?? '');
        const segments = this.splitPrompt(raw);
        if (!segments.length) return [];

        return Promise.all(segments.map(async (segment, index) => {
            const tool = this.inferTool(segment, fallbackTool);
            const prompt = segment.replace(/^(?:calc|calculator|stock|quote|ticker)\s*:?\s*/i, '').trim();
            app.dBug('MultiplePromptsController task', { index, tool, prompt });
            try {
                const output = await AiController.executeTool.call(this, tool, prompt);
                return { index, tool, prompt, status: 'fulfilled', output };
            } catch (error) {
                app.dBug('MultiplePromptsController task error', error.message);
                return { index, tool, prompt, status: 'rejected', error: error.message };
            }
        }));
    }
});
const ChatController = Object.assign(Object.create(AiController), {
    defaultTool: 'qwen',
    lastMessageId: null,

    _resolveUrl(path) {
        return typeof app.url === 'function' ? app.url(path) : path;
    },

    _withToolFallback(fn) {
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
            return fn();
        } finally {
            if (tempSelect) tempSelect.remove();
        }
    },

    _bindSubmit(target, input) {
        if (!target) return;
        target.addEventListener('submit', (event) => {
            event.preventDefault();
            const prompt = input.value;
            app.dBug('ChatController submit', prompt);
            Object.create(MultiplePromptsController)._tools(prompt, this.defaultTool);
            this._withToolFallback(() => this.handlePromptSubmit(input));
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

async saveResponsePref(responseText, prompt = '', messageId = this.lastMessageId) {
        app.dBug('ChatController saveResponsePref', { id: messageId, pref: responseText, prompt });
        if (!messageId) return null;

        try {
            const res = await app.post('chat/update', {
                id: messageId,
                pref: responseText
            });
            app.dBug('ChatController chat/update result', res);
            return res;
        } catch (error) {
            app.dBug('ChatController saveResponsePref ERROR', error.message);
            return null;
        }
    },

    renderSuccess(messageEl, text) {
        app.dBug('ChatController renderSuccess', text);
        const content = messageEl?.querySelector('.message-content');
        if (!content) return;
        content.replaceChildren(app.item('p', 'chat-success', text));
    },

    async executeTool(tool, prompt) {
        app.dBug('ChatController executeTool', { tool, prompt });
        try {
            const output = await AiController.executeTool.call(this, tool, prompt);
            const text = this.formatToolOutput(tool, output);
            const targetId = this.lastMessageId || 1;
            await this.saveResponsePref(text, prompt, targetId);
            await this.reply(targetId);
            return output;
        } catch (error) {
            app.dBug('ChatController executeTool fallback', error.message);
            const label = prompt ? `Message saved: "${prompt}"` : 'Message saved successfully.';
            const targetId = this.lastMessageId || 1;
            await this.saveResponsePref(label, prompt, targetId);

            const lastMessage = app.el('ai-chat-stream')?.lastElementChild;
            if (lastMessage) {
                this.renderSuccess(lastMessage, label);
                return null;
            }
            throw error;
        }
    },

    renderAssistantResponse(messageEl, tool, prompt, output) {
        if (output === null || output === undefined) {
            const label = prompt ? `Message saved: "${prompt}"` : 'Message saved successfully.';
            this.renderSuccess(messageEl, label);
            return;
        }
        AiController.renderAssistantResponse.call(this, messageEl, tool, prompt, output);
    },

    renderHistory(records) {
        if (!Array.isArray(records) || !records.length) return;
        const stream = app.el('ai-chat-stream');
        if (stream) stream.replaceChildren();

        records.forEach((record) => {
            const role = record.role === 'user' ? 'user' : 'assistant';
            const text = role === 'assistant'
                ? (record.pref ?? record.content ?? '')
                : (record.content ?? record.pref ?? '');
            this.appendMessage(role, app.item('p', '', text));
        });

        this.scrollToBottom();
    },

    extractSavedResponse(data) {
        app.dBug('ChatController extractSavedResponse data', data);
        if (!data) return '';
        const records = Array.isArray(data.records) ? data.records : (data.record ? [data.record] : []);
        if (records.length > 0) {
            const first = records[0];
            app.dBug('ChatController first record', first);
            const val = first.pref ?? first.content ?? first.response ?? first.message ?? '';
            if (String(val).trim() !== '') return String(val);
        }
        return data.pref ?? data.message ?? '';
    },

    async reply(id = this.lastMessageId || 1) {
        app.dBug('ChatController.reply()', { id });
        const loadingEl = this.appendLoadingMessage();
        const url = this._resolveUrl(`ai/reply/${id}`);
        app.dBug('ChatController.reply() url', url);

        try {
            const raw = await app.request(url);
            const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
            app.dBug('ChatController.reply() data', data);

            const savedText = this.extractSavedResponse(data) || 'No saved AI response found.';
            app.dBug('ChatController.reply() savedText', savedText);

            const target = loadingEl?.querySelector('.message-content');
            app.dBug('ChatController.reply() target', {
                hasLoadingEl: Boolean(loadingEl),
                hasTarget: Boolean(target),
                stream: app.el('ai-chat-stream')
            });

            if (target) {
if (target) {
                target.replaceChildren(app.item('p', '', savedText));
                app.dBug('ChatController.reply() rendered in target', {
                    childCount: app.el('ai-chat-stream')?.children.length ?? 0,
                    text: target.textContent
                });
            } else {
                this.appendMessage('assistant', app.item('p', '', savedText));
            }            } else {
                this.appendMessage('assistant', app.item('p', '', savedText));
            }
            this.scrollToBottom();
            return savedText;
        } catch (error) {
            app.dBug('ChatController.reply() ERROR', error.message);
            if (loadingEl) {
                this.renderError(loadingEl, error.message);
            } else {
                this.appendMessage('assistant', app.item('p', 'chat-error', `[Error]: ${error.message}`));
            }
            this.scrollToBottom();
            return null;
        }
    },

    index() {
        app.dBug('ChatController', 'index()');
        const container = app.el('ai');
        const form = app.el('ai-prompt-form');
        const input = app.el('ai-prompt-input');
        const button = app.el('ai-send-btn');

        if (!container || !button || !input) return;

        if (form) {
            this._bindSubmit(form, input);
        } else {
            button.addEventListener('click', (event) => {
                event.preventDefault();
                form ? form.requestSubmit() : this._withToolFallback(() => this.handlePromptSubmit(input));
            });
        }

        this.getModel();
        this.loadChatHistory();
    }
});
const PhdController = Object.assign(Object.create(RenderController), {
    defaultTool: 'qwen',
    lastMessageId: null,
    currentRecordId: null,
    phdRecords: [],

    init() {
        this.records();
    },

    async records() {
        await this.index('phd', 'phd/index');
    },

    renderRecords(container, records) {
        this.phdRecords = Array.isArray(records) ? records : [];

        RenderController.renderRecords.call(this, container, this.phdRecords);

        const target =
            container.querySelector('[data-phd-link-target]') ||
            container.querySelector('.render-menu-bar') ||
            container;

        target.querySelectorAll('.phd-external-link').forEach((el) => el.remove());

        this.phdRecords.forEach((record) => {
            const linkEl = this.createLink(record);

            if (linkEl) {
                target.appendChild(linkEl);
            }
        });
    },

    getActiveRecord() {
        if (this.currentRecordId !== null && this.currentRecordId !== undefined) {
            return this.phdRecords.find((item) => item?.id === this.currentRecordId) || null;
        }

        return this.phdRecords.find((item) => item?.link) || null;
    },

    createLink(record = null) {
        const source = record || this.getActiveRecord();
        const rawLink = typeof source?.link === 'string' ? source.link.trim() : '';

        if (!rawLink) {
            app.dBug('PhdController', 'createLink() no link present', {
                recordId: source?.id ?? null
            });

            return null;
        }

        let href = null;

        try {
            const parsed = new URL(rawLink);

            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                href = parsed.href;
            }
        } catch {
            href = null;
        }

        if (!href) {
            app.dBug('PhdController', 'createLink() invalid URL format', { rawLink });

            return null;
        }

        const label =
            typeof source?.title === 'string' && source.title.trim()
                ? source.title.trim()
                : href;

        const link =
            typeof app.item === 'function'
                ? app.item('a', 'phd-external-link', label)
                : app.el('a');

        if (!link.textContent) {
            link.textContent = label;
        }

        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        app.dBug('PhdController', 'createLink() created anchor', {
            href,
            label
        });

        return link;
    }
});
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
document.addEventListener('DOMContentLoaded', () => {

    app.init();

    const toggleBtn = document.getElementById('menu-toggle');
    const menu = document.getElementById('nav-menu');

    const setMenuState = (open) => {
        menu?.classList.toggle('show', open);
        toggleBtn?.setAttribute('aria-expanded', String(open));
    };

    toggleBtn?.addEventListener('click', () => {
        setMenuState(!menu.classList.contains('show'));
    });

    // Close menu on nav item selection (SPA navigation friendly)
    menu?.addEventListener('click', (event) => {
        const link = event.target.closest('.nav-link');
        if (link) {
            setMenuState(false);
        }
    });

    // Close menu on Escape key press
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            setMenuState(false);
        }
    });
});
