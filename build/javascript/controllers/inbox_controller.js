const InboxController = {

    data: {
        emails: [],
        selectedEmail: null,
        unreadCount: 0
    },

    // =========================================================
    // PARSE TERMINAL TABLE
    // =========================================================

    parse(output) {

        if (!output) return [];

        const lines = String(output)
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.startsWith('│'));

        if (lines.length < 2) return [];

        const emails = [];

        lines.forEach(line => {

            const columns = line
                .split('│')
                .map(value => value.trim())
                .filter(Boolean);

            // Skip table headers.
            if (
                columns.length < 6 ||
                columns[0] === 'ID' ||
                !/^\d+$/.test(columns[0])
            ) {
                return;
            }

            const [id, flags, subject, from, date, size] = columns;

            emails.push({

                id: Number(id),

                flags,

                unread: flags.includes('*'),

                subject: this.decodeHTML(subject),

                from: this.decodeHTML(from),

                date,

                size,

                raw: line

            });

        });

        this.data.emails = emails;

        this.data.unreadCount = emails.filter(
            email => email.unread
        ).length;

        return emails;
    },


    // =========================================================
    // DECODE HTML ENTITIES
    // =========================================================

    decodeHTML(value) {

        const element = document.createElement('textarea');

        element.innerHTML = value;

        return element.value;
    },


    // =========================================================
    // CREATE INBOX
    // =========================================================

    render(output, container = app.el('inbox')) {

        if (!container) {
            console.warn('InboxController: Inbox container not found.');
            return;
        }

        container.innerHTML = '';

        const emails = this.parse(output);

        if (!emails.length) {
            this.renderEmpty(container);
            return;
        }

        // Inbox header
        const header = app.item('div', 'inbox-header');

        header.appendChild(
            app.item('h3', 'inbox-title', 'Inbox')
        );

        header.appendChild(
            app.item(
                'span',
                'inbox-count',
                `${emails.length} messages · ${this.data.unreadCount} unread`
            )
        );

        container.appendChild(header);

        // Email list
        const list = app.item('div', 'inbox-list');

        emails.forEach(email => {

            const row = this.createEmailRow(email);

            list.appendChild(row);

        });

        container.appendChild(list);

        return container;
    },


    // =========================================================
    // CREATE INDIVIDUAL EMAIL ELEMENT
    // =========================================================

    createEmailRow(email) {

        const row = app.item('div', 'inbox-email');

        row.dataset.id = email.id;

        if (email.unread) {
            row.classList.add('unread');
        }

        // Email ID
        const id = app.item(
            'span',
            'email-id',
            `#${email.id}`
        );

        // Unread indicator
        const indicator = app.item(
            'span',
            'email-indicator',
            email.unread ? '●' : ''
        );

        // Sender
        const sender = app.item(
            'span',
            'email-from',
            email.from
        );

        // Subject
        const subject = app.item(
            'span',
            'email-subject',
            email.subject
        );

        // Date
        const date = app.item(
            'span',
            'email-date',
            email.date
        );

        // Size
        const size = app.item(
            'span',
            'email-size',
            email.size
        );

        // Flags
        const flags = app.item(
            'span',
            'email-flags',
            email.flags
        );

        // Assemble row
        row.appendChild(indicator);
        row.appendChild(id);
        row.appendChild(sender);
        row.appendChild(subject);
        row.appendChild(date);
        row.appendChild(size);
        row.appendChild(flags);

        // Accessibility
        row.setAttribute('role', 'button');
        row.setAttribute('tabindex', '0');
        row.setAttribute(
            'aria-label',
            `Open email ${email.id}: ${email.subject}`
        );

        // Click to open
        row.addEventListener('click', () => {
            this.open(email);
        });

        // Keyboard navigation
        row.addEventListener('keydown', event => {

            if (
                event.key === 'Enter' ||
                event.key === ' '
            ) {
                event.preventDefault();
                this.open(email);
            }

        });

        return row;
    },


    // =========================================================
    // OPEN EMAIL
    // =========================================================

    open(email) {

        this.data.selectedEmail = email;

        console.log(
            'InboxController: Opening email',
            email
        );

        // Delegate to existing email/chat controller.
        if (
            typeof ChatController !== 'undefined' &&
            typeof ChatController.handlePromptSubmit === 'function'
        ) {

            const input = app.el('chat-input');

            if (input) {

                input.value = `read ${email.id}`;

                ChatController.handlePromptSubmit(input);

                return;
            }

        }

        // Fallback event for other controllers.
        document.dispatchEvent(
            new CustomEvent('inbox:open', {
                detail: email
            })
        );
    },


    // =========================================================
    // EMPTY INBOX
    // =========================================================

    renderEmpty(container) {

        const empty = app.item(
            'div',
            'inbox-empty'
        );

        empty.appendChild(
            app.item('h3', '', 'Your inbox is empty')
        );

        empty.appendChild(
            app.item('p', '', 'No messages were returned.')
        );

        container.appendChild(empty);
    },


    // =========================================================
    // FILTER EMAILS
    // =========================================================

    filter(query = '') {

        const search = query.toLowerCase();

        return this.data.emails.filter(email => {

            return (
                String(email.id).includes(search) ||
                email.subject.toLowerCase().includes(search) ||
                email.from.toLowerCase().includes(search)
            );

        });
    },


    // =========================================================
    // GET EMAIL BY ID
    // =========================================================

    getEmail(id) {

        return this.data.emails.find(
            email => email.id === Number(id)
        ) || null;
    },


    // =========================================================
    // REFRESH INBOX
    // =========================================================

    refresh(output) {

        return this.render(
            output,
            app.el('inbox')
        );
    }

};