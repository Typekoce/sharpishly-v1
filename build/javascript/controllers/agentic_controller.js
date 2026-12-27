class AgenticController {
    constructor() {
        this.selectedAgentId = null;
        this.initElements();
        this.bindEvents();
        this.loadAgents();
    }

    // Called by app.navigation each time the page is loaded.
    static index() {
        window.agenticController = new AgenticController();
    }

    initElements() {
        this.btnRefresh = document.getElementById('btnRefreshAgents');
        this.btnCreate = document.getElementById('btnCreateAgent');
        this.btnRunTask = document.getElementById('btnRunTask');
        this.inputName = document.getElementById('agentName');
        this.inputRole = document.getElementById('agentRole');
        this.selectModel = document.getElementById('agentModel');
        this.inputTask = document.getElementById('taskPrompt');
        this.statusEl = document.getElementById('agenticStatus');
        this.tableBody = document.getElementById('agentsTableBody');
        this.logsEl = document.getElementById('agenticLogs');
    }

    bindEvents() {
        if (this.btnRefresh) {
            this.btnRefresh.addEventListener('click', () => this.loadAgents());
        }
        if (this.btnCreate) {
            this.btnCreate.addEventListener('click', () => this.createAgent());
        }
        if (this.btnRunTask) {
            this.btnRunTask.addEventListener('click', () => this.runTask());
        }
    }

    setStatus(message) {
        if (this.statusEl) {
            this.statusEl.textContent = message;
        }
    }

    setLogs(text) {
        if (this.logsEl) {
            this.logsEl.textContent = text;
        }
    }

    async request(action, payload = {}, method = 'POST') {
        const url = app.url(`agentic/${action}`);
        const options = {
            method,
            headers: { 'Content-Type': 'application/json' }
        };
        if (method !== 'GET') {
            options.body = JSON.stringify(payload);
        }
        const response = await fetch(url, options);
        return response.json();
    }

    async loadAgents() {
        this.setStatus('Loading agents...');
        try {
            const data = await this.request('list', {}, 'GET');
            if (data.success) {
                this.renderAgents(data.agents || []);
                this.setStatus(`Loaded ${(data.agents || []).length} agent(s).`);
            } else {
                this.setStatus(`Error: ${data.error || 'Failed to load agents.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    renderAgents(agents) {
        if (!this.tableBody) return;
        this.tableBody.innerHTML = '';

        if (agents.length === 0) {
            this.tableBody.innerHTML = '<tr><td colspan="6" class="empty-row">No agents found.</td></tr>';
            return;
        }

        agents.forEach(agent => {
            const tr = document.createElement('tr');
            if (agent.id === this.selectedAgentId) {
                tr.classList.add('selected');
            }

            tr.addEventListener('click', (e) => {
                if (e.target.tagName.toLowerCase() === 'button') return;
                this.selectedAgentId = agent.id;
                document.querySelectorAll('#agentsTableBody tr').forEach(r => r.classList.remove('selected'));
                tr.classList.add('selected');
                this.setStatus(`Selected agent: ${agent.name} (${agent.id})`);
            });

            const statusClass = agent.status === 'running'
                ? 'status-running'
                : agent.status === 'stopped' ? 'status-stopped' : 'status-idle';

            tr.innerHTML = `
                <td>${this.escapeHtml(agent.id)}</td>
                <td>${this.escapeHtml(agent.name)}</td>
                <td>${this.escapeHtml(agent.role)}</td>
                <td>${this.escapeHtml(agent.model)}</td>
                <td><span class="status-badge ${statusClass}">${this.escapeHtml(agent.status)}</span></td>
                <td>
                    <div class="action-buttons">
                        <button class="btn-success" data-action="start">Start</button>
                        <button class="btn-warning" data-action="stop">Stop</button>
                        <button class="btn-primary" data-action="logs">Logs</button>
                        <button class="btn-danger" data-action="delete">Delete</button>
                    </div>
                </td>
            `;

            tr.querySelector('[data-action="start"]').addEventListener('click', () => this.controlAgent(agent.id, 'start'));
            tr.querySelector('[data-action="stop"]').addEventListener('click', () => this.controlAgent(agent.id, 'stop'));
            tr.querySelector('[data-action="logs"]').addEventListener('click', () => this.fetchLogs(agent.id));
            tr.querySelector('[data-action="delete"]').addEventListener('click', () => this.deleteAgent(agent.id));

            this.tableBody.appendChild(tr);
        });
    }

    async createAgent() {
        const name = (this.inputName?.value || '').trim();
        const role = (this.inputRole?.value || '').trim();
        const model = this.selectModel?.value || 'default';

        if (!name) {
            this.setStatus('Please enter an agent name.');
            return;
        }

        this.setStatus('Creating agent...');
        try {
            const data = await this.request('create', { name, role, model });
            if (data.success) {
                this.inputName.value = '';
                this.inputRole.value = '';
                this.setStatus(`Created agent "${name}".`);
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Could not create agent.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async controlAgent(id, action) {
        this.setStatus(`Sending "${action}" to agent ${id}...`);
        try {
            const data = await this.request(action, { id });
            if (data.success) {
                this.setStatus(data.message || `Action "${action}" succeeded.`);
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Action failed.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async deleteAgent(id) {
        if (!confirm(`Delete agent ${id}?`)) return;
        this.setStatus(`Deleting agent ${id}...`);
        try {
            const data = await this.request('delete', { id });
            if (data.success) {
                if (this.selectedAgentId === id) this.selectedAgentId = null;
                this.setStatus(`Deleted agent ${id}.`);
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Delete failed.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async runTask() {
        const prompt = (this.inputTask?.value || '').trim();
        if (!this.selectedAgentId) {
            this.setStatus('Please select an agent row first.');
            return;
        }
        if (!prompt) {
            this.setStatus('Please enter a task prompt.');
            return;
        }

        this.setStatus(`Running task on ${this.selectedAgentId}...`);
        try {
            const data = await this.request('run_task', {
                id: this.selectedAgentId,
                prompt
            });
            if (data.success) {
                this.inputTask.value = '';
                this.setStatus(`Task completed by ${this.selectedAgentId}.`);
                this.setLogs(data.output || 'Task completed.');
                await this.loadAgents();
            } else {
                this.setStatus(`Error: ${data.error || 'Task execution failed.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    async fetchLogs(id) {
        this.setStatus(`Fetching logs for ${id}...`);
        try {
            const data = await this.request('logs', { id });
            if (data.success) {
                this.setLogs((data.logs || []).join('\n') || 'No logs recorded.');
                this.setStatus(`Loaded logs for ${id}.`);
            } else {
                this.setStatus(`Error: ${data.error || 'Could not load logs.'}`);
            }
        } catch (err) {
            this.setStatus(`Request failed: ${err.message}`);
        }
    }

    escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
}
