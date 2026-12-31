// Base CRUD controller for the "nurelic" module (list, save, delete).
const NurelicBase = createCrudController('nurelic', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves NurelicController.
const NurelicController = Object.assign(Object.create(NurelicBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        NurelicBase.index?.call(this);
    }
});
