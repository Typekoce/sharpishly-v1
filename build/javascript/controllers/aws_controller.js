const AwsController = {
    // Action -> input fields, per service. Mirrors AwsModel::SERVICE_ACTIONS.
    actions: {
        ec2: {
            DescribeInstances: [], RunInstances: ['InstanceType', 'ImageId', 'MaxCount'],
            StartInstances: ['InstanceIds'], StopInstances: ['InstanceIds'],
            TerminateInstances: ['InstanceIds'], DescribeRegions: []
        },
        buckets: {
            ListBuckets: [], CreateBucket: ['Bucket'], DeleteBucket: ['Bucket'], HeadBucket: ['Bucket'],
            PutObject: ['Bucket', 'Key', 'Body'], GetObject: ['Bucket', 'Key'],
            ListObjectsV2: ['Bucket'], DeleteObject: ['Bucket', 'Key']
        },
        lambda: {
            ListFunctions: [], CreateFunction: ['FunctionName', 'Runtime', 'Handler'],
            GetFunction: ['FunctionName'], Invoke: ['FunctionName', 'Payload'],
            DeleteFunction: ['FunctionName'], ListEventSourceMappings: []
        },
        sqs: {
            ListQueues: [], CreateQueue: ['QueueName'], SendMessage: ['QueueUrl', 'MessageBody'],
            ReceiveMessage: ['QueueUrl', 'MaxNumberOfMessages', 'VisibilityTimeout'],
            DeleteMessage: ['QueueUrl', 'ReceiptHandle']
        },
        sms: {
            ListTopics: [], CreateTopic: ['Name'], Subscribe: ['TopicArn', 'Protocol', 'Endpoint'],
            Publish: ['PhoneNumber', 'TopicArn', 'Message'], GetSMSAttributes: []
        },
        iam: { ListUsers: [], CreateUser: ['UserName'], ListRoles: [], GetCallerIdentity: [] }
    },

    listActions: {
        ec2: 'DescribeInstances', buckets: 'ListBuckets', lambda: 'ListFunctions',
        sqs: 'ListQueues', sms: 'ListTopics', iam: 'ListUsers'
    },

    service: 'ec2',
    values: {},
    armed: false,

    index() {
        const root = app.el('aws');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-aws-service]');
            if (tab) void this.selectService(tab.dataset.awsService);
        });
        app.el('aws-action').addEventListener('change', () => this.renderFields());
        app.el('aws-fields').addEventListener('input', (e) => {
            this.values[e.target.name] = e.target.value;
            this.disarm();
        });
        app.el('aws-form').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.run();
        });

        void this.selectService(this.service);
    },

    async selectService(service) {
        this.service = service;
        this.values = {};

        app.el('aws').querySelectorAll('[data-aws-service]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.awsService === service));
        });
        app.el('aws-action').replaceChildren(...Object.keys(this.actions[service]).map((name) => {
            const option = app.item('option', '', name);
            option.value = name;
            return option;
        }));

        this.renderFields();
        app.el('aws-resources').replaceChildren();
        app.el('aws-results').replaceChildren();
        app.el('aws-output').textContent = 'Run an action to see the response.';
        this.setStatus('');
        await this.refresh();
    },

    renderFields() {
        const action = app.el('aws-action').value;

        app.el('aws-fields').replaceChildren(...this.actions[this.service][action].map((name) => {
            const label = app.item('label', '', name);
            const long = ['Body', 'Payload', 'Message', 'MessageBody'].includes(name);
            const input = app.item(long ? 'textarea' : 'input');
            input.name = name;
            input.value = this.values[name] ?? '';
            if (name === 'InstanceIds') input.placeholder = 'Comma-separated';
            label.appendChild(input);
            return label;
        }));
        this.disarm();
    },

    // app.post() drops the server's error body on 4xx/5xx, so fetch directly.
    async call(service, action, params = {}) {
        try {
            const res = await fetch(app.url('aws/request'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ service, action, params })
            });
            return await res.json();
        } catch (error) {
            return { success: false, code: 'RequestFailed', error: error.message };
        }
    },

    collectParams() {
        const params = {};
        app.el('aws-fields').querySelectorAll('input, textarea').forEach((input) => {
            if (input.value === '') return; // let the model apply its default
            params[input.name] = input.value;
            if (input.name === 'Payload') {
                try { params.Payload = JSON.parse(input.value); } catch { /* send as text */ }
            }
        });
        return params;
    },

    async run() {
        const service = this.service;
        const action = app.el('aws-action').value;
        const button = app.el('aws-run');

        if (/^(Delete|Terminate)/.test(action) && !this.armed) {
            this.armed = true;
            button.textContent = `Confirm ${action}`;
            return;
        }
        this.disarm();
        button.disabled = true;
        this.setStatus(`Running ${action}…`);

        const res = await this.call(service, action, this.collectParams());
        button.disabled = false;
        if (service !== this.service) return; // tab changed while waiting

        this.setStatus(res.success ? `${action} succeeded.` : `${res.code}: ${res.error}`, !res.success);
        app.el('aws-output').textContent = JSON.stringify(res.success ? res.data : res, null, 2);

        const isMainList = action === this.listActions[service];
        this.renderRows('aws-results', res.success && !isMainList ? this.toRows(res.data) : []);
        if (res.success) await this.refresh();
    },

    async refresh() {
        const service = this.service;
        const res = await this.call(service, this.listActions[service]);
        if (service !== this.service) return;

        if (!res.success) {
            this.setStatus(`Could not load resources. ${res.code}: ${res.error}`, true);
            return;
        }
        this.renderRows('aws-resources', this.toRows(res.data), 'Nothing here yet. Create one with the form.');
    },

    // Turns any list response into clickable rows that prefill the form.
    toRows(data) {
        const source = Array.isArray(data) ? data[0] : data;
        const key = ['Instances', 'Buckets', 'Contents', 'Functions', 'QueueUrls', 'Messages', 'Topics', 'Users', 'Roles']
            .find((k) => Array.isArray(source?.[k]));
        if (!key) return [];

        return source[key].map((item) => {
            switch (key) {
                case 'Instances': return { text: `${item.InstanceId} (${item.InstanceType}, ${item.State.Name})`, fill: { InstanceIds: item.InstanceId } };
                case 'Buckets': return { text: item.Name, fill: { Bucket: item.Name } };
                case 'Contents': return { text: `${item.Key} (${item.Size} bytes)`, fill: { Key: item.Key } };
                case 'Functions': return { text: item.FunctionName, fill: { FunctionName: item.FunctionName } };
                case 'QueueUrls': return { text: item, fill: { QueueUrl: item } };
                case 'Messages': return { text: item.Body, fill: { ReceiptHandle: item.ReceiptHandle } };
                case 'Topics': return { text: item.TopicArn, fill: { TopicArn: item.TopicArn } };
                case 'Users': return { text: item.UserName, fill: { UserName: item.UserName } };
                default: return { text: item.RoleName, fill: {} };
            }
        });
    },

    renderRows(targetId, rows, emptyText = '') {
        const nodes = rows.map(({ text, fill }) => {
            const li = app.item('li');
            const button = app.item('button', '', text || '(empty)');
            button.type = 'button';
            button.onclick = () => {
                Object.assign(this.values, fill);
                this.renderFields();
            };
            li.appendChild(button);
            return li;
        });
        if (!nodes.length && emptyText) nodes.push(app.item('li', '', emptyText));
        app.el(targetId).replaceChildren(...nodes);
    },

    disarm() {
        this.armed = false;
        const button = app.el('aws-run');
        if (button) button.textContent = 'Run action';
    },

    setStatus(text, isError = false) {
        const status = app.el('aws-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};