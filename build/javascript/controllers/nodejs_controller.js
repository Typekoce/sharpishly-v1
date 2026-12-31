// call nodejs/app/ this will return typescript node js code
const NodejsController = createCrudController('nodejs', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);
