// Base CRUD controller for the "unity" module (list, save, delete).
const UnityBase = createCrudController('unity', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);

// Extend the CRUD controller via prototype delegation so app_routes.js resolves UnityController.
const UnityController = Object.assign(Object.create(UnityBase), {
    // Preserve CRUD lifecycle setup; add module-specific setup below.
    index() {
        UnityBase.index?.call(this);
        this.alert();
    },
    async alert(){
	alert("Unity 3D");
    }
});
