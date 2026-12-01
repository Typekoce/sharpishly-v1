// const HomeController = {
//     async index() {
//         RenderController.index('home','todo/read');
//     },
// };

const HomeController = Object.assign(Object.create(RenderController), {
    init() {
        this.records();
    },

    async records() {
        await this.index('home', 'todo/read');
    },

});