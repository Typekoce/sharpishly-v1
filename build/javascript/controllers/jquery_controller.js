// Base CRUD controller for the "jquery" module (list, save, delete).
const JqueryBase = createCrudController('jquery', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves JqueryController.
const JqueryController = Object.assign(Object.create(JqueryBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        JqueryBase.index?.call(this);
    }
});
