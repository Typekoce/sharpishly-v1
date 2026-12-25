const DomainController = {
    override: null,

    // Get: host() returns the host and port, like $_SERVER['HTTP_HOST'].
    // Set: host('example.test:8080') overrides it, host(null) resets it.
    host(value) {
        if (value !== undefined) this.override = value;
        return this.override ?? window.location.host;
    },

    // Full URL on the current host, using the page's protocol (http or https).
    url(path = '') {
        return `${window.location.protocol}//${this.host()}/${String(path).replace(/^\/+/, '')}`;
    }
};