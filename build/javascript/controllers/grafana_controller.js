// Base CRUD controller for the "grafana" module (list, save, delete).
const GrafanaBase = createCrudController('grafana', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves GrafanaController.
const GrafanaController = Object.assign(Object.create(GrafanaBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        GrafanaBase.index?.call(this);
    }
});
