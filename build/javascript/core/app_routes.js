app.routes = function() {
    console.log({'routes': this.currentPage});
};

app.navigation = function() {

const pages = {
        webpack: () => WebpackController.index(),
        jquery: () => JqueryController.index(),
        sass: () => SassController.index(),
        nurelic: () => NurelicController.index(),
        prometheus: () => PrometheusController.index(),
        grafana: () => GrafanaController.index(),
        unity: () => UnityController.index(),
        twilio: () => TwilioController.index(),
        zoho: () => ZohoController.index(),
        ajbell: () => AjbellController.index(),
        sendgrid: () => SendgridController.index(),
        nodejs: () => NodejsController.index(),
        users: () => UsersController.index(),
        testcases: () => TestcasesController.index(),
        dockerfile: () => DockerfileController.index(),
        bake: () => BakeController.index(),
        profile: () => ProfileController.index(),
        home: () => HomeController.init(),
        ai: () => AiController.index(),
        articles: () => ArticlesController.index(),
        agent: () => AgentController.index(),
        chat: () => ChatController.index(),
        phd: () => PhdController.init(),
        jobs: () =>JobApplyController.index(),
        audio: () =>AudioController.index(),
        hcm: () =>HcmController.index(),
        grok: () =>GrokController.init(),
        oracle: () =>OracleController.init(),
        modules: () => ModulesController.init(),
        aws: () => AwsController.index(),
        gcp: () => GcpController.index(),
        typescript: () => TypescriptController.index(),
        go: () => GoController.index(),
        rust: () => RustController.index(),
        kubernetes: () => KubernetesController.index(),
        boomi: () => BoomiController.index(),
        docker: () => DockerController.index(),
        java: () => JavaController.index(),
        kotlin: () => KotlinController.index(),
        react: () => ReactController.index(),
        azure: () => AzureController.index(),
        python: () => PythonController.index(),
        login: () => LoginController.index(),
        agentic: () => AgenticController.index(),
        kafka: () => KafkaController.index(),

    };

    // A page with no route may be a module baked since the last build.
    if (!pages[this.currentPage]) void BakedModules.open(this.currentPage);

    for (const page in pages) {
        if (this.currentPage === page && typeof pages[page] === 'function') {
            pages[page]();
            break;
        }
    }

};
