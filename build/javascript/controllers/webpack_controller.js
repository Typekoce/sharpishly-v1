// Base CRUD controller for the "webpack" module (list, save, delete).
const WebpackBase = createCrudController('webpack', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves WebpackController.
const WebpackController = Object.assign(Object.create(WebpackBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        WebpackBase.index?.call(this);
    }
});
