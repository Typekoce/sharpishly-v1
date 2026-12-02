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