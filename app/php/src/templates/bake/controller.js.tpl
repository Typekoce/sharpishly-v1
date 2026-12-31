// Base CRUD controller for the "__SLUG__" module (list, save, delete).
const __NAME__Base = createCrudController('__SLUG__', __FIELDS_JS__);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves __NAME__Controller.
const __NAME__Controller = Object.assign(Object.create(__NAME__Base), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        __NAME__Base.index?.call(this);
    }
});
