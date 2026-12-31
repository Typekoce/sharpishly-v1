// Base CRUD controller for the "prometheus" module (list, save, delete).
const PrometheusBase = createCrudController('prometheus', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves PrometheusController.
const PrometheusController = Object.assign(Object.create(PrometheusBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        PrometheusBase.index?.call(this);
    }
});
