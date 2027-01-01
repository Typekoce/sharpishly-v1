// Base CRUD controller for the "sass" module (list, save, delete).
const SassBase = createCrudController('sass', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves SassController.
const SassController = Object.assign(Object.create(SassBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        SassBase.index?.call(this);
    }
});
