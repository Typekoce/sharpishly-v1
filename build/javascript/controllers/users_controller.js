const UsersController = createCrudController('users', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
    }
]);
