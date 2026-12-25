const AzureController = {
    armed: false,
    vmMeta: new Map(),

    index() {
        const root = app.el('azure');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        const form = app.el('azure-form');
        form.addEventListener('change', (e) => {
            this.disarm();
            if (e.target.id === 'azure-subscription') {
                void this.loadVms();
            }
        });
        form.addEventListener('input', (e) => {
            this.disarm();
            if (e.target.id === 'azure-rg') {
                clearTimeout(this._rgTimer);
                this._rgTimer = setTimeout(() => void this.loadVms(), 300);
            }
        });
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.execute();
        });

        app.el('azure-refresh').addEventListener('click', () => {
            this.disarm();
            void this.loadVms();
        });

        void this.loadSubscriptions();
    },

    async call(path, body) {
        try {
            const res = await fetch(app.url(`azure/${path}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async loadSubscriptions() {
        const res = await this.call('subscriptions');
        if (!res.ok) return this.setStatus(`Could not load subscriptions. ${res.error}`, true);

        const select = app.el('azure-subscription');
        select.replaceChildren(...res.data.map(({ id, name, state }) => {
            const option = app.item('option', '', `${name || id}${state ? ` (${state})` : ''}`);
            option.value = id;
            return option;
        }));

        if (select.value) {
            void this.loadVms();
        }
    },

    async loadVms() {
        const subscriptionId = app.el('azure-subscription').value;
        if (!subscriptionId) return;

        const rg = app.el('azure-rg').value.trim();
        const qs = new URLSearchParams({ subscriptionId });
        if (rg) qs.set('resourceGroup', rg);

        const res = await this.call(`vms?${qs.toString()}`);
        if (!res.ok) return this.setStatus(`Could not load virtual machines. ${res.error}`, true);

        this.vmMeta.clear();
        const select = app.el('azure-vm');
        select.replaceChildren(...res.data.map((vm) => {
            this.vmMeta.set(vm.name, vm);
            const label = vm.resourceGroup ? `${vm.name} (${vm.resourceGroup})` : vm.name;
            const option = app.item('option', '', label);
            option.value = vm.name;
            return option;
        }));
    },

    async execute() {
        const subscriptionId = app.el('azure-subscription').value;
        const vmName = app.el('azure-vm').value;
        const action = app.el('azure-action').value;
        const rgInput = app.el('azure-rg').value.trim();
        const resourceGroup = rgInput || this.vmMeta.get(vmName)?.resourceGroup || '';

        if (!subscriptionId || !resourceGroup || !vmName) {
            return this.setStatus('Choose a subscription, resource group, and virtual machine.', true);
        }

        const button = app.el('azure-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = `Confirm ${action}`;
            return;
        }

        this.disarm();
        this.setBusy(true);
        this.setStatus(`Requesting ${action} on ${vmName}…`);

        const res = await this.call('execute', { subscriptionId, resourceGroup, vmName, action });
        this.setBusy(false);

        this.setStatus(res.ok ? `Action "${action}" accepted.` : res.error, !res.ok);
        app.el('azure-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        const action = app.el('azure-action')?.value || 'action';
        const button = app.el('azure-run');
        if (button) button.textContent = `Run ${action}`;
    },

    setBusy(busy) {
        for (const id of ['azure-run', 'azure-refresh']) {
            const el = app.el(id);
            if (el) el.disabled = busy;
        }
    },

    setStatus(text, isError = false) {
        const status = app.el('azure-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};
