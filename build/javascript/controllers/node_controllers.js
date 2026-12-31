const NodeController = {
    index(){
        this.app();
    },
    async app(){
        // build app
        const url = this.app.url('node/index');
        this.request(url,{});
    },
        // Reads text first so empty/HTML error bodies (e.g. 500s) stay readable.
        async request(url, options) {
            try {
                const res = await fetch(url, options);
                const text = await res.text();
                app.dBug('tool.request', { url, status: res.status, body: text.slice(0, 300) });
                let data;
                try {
                    data = text ? JSON.parse(text) : {};
                } catch {
                    data = { error: `HTTP ${res.status}: ${text.slice(0, 200) || 'empty response'}` };
                }
                return { ...data, ok: res.ok && data.ok !== false };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        },
};