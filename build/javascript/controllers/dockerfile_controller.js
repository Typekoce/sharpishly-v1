const DockerfileController = createCrudController('dockerfile', [
    {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": false
    }
]);
