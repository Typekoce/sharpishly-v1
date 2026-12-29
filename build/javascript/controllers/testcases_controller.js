const TestcasesController = createCrudController('testcases', [
    {
        "name": "title",
        "label": "Test name",
        "type": "text",
        "required": true
    },
    {
        "name": "feature",
        "label": "Feature or class",
        "type": "text",
        "required": true
    },
    {
        "name": "scenario",
        "label": "Given \/ when",
        "type": "textarea",
        "required": true
    },
    {
        "name": "expected",
        "label": "Then (expected result)",
        "type": "textarea",
        "required": true
    },
    {
        "name": "test_file",
        "label": "Test file path",
        "type": "text",
        "required": false
    },
    {
        "name": "passing",
        "label": "Passing",
        "type": "checkbox",
        "required": false
    },
    {
        "name": "refactored",
        "label": "Refactored",
        "type": "checkbox",
        "required": false
    },
    {
        "name": "notes",
        "label": "Notes",
        "type": "text",
        "required": false
    }
]);
