const PhdController = Object.assign(Object.create(HomeController), {
    defaultTool: 'qwen',
    lastMessageId: null,
    index() {
        this.records();
    },
    records() {
        RenderController.index('phd', 'phd/index');
    },
});