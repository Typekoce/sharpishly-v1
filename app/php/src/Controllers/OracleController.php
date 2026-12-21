<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\OracleModel;

/**
 * OracleController
 *
 * Simplified, single-controller REST API layer aligned to:
 * Co-op Role: Application Engineer – Oracle HCM and AI (Job ID: 1074381)
 *
 * Architectural Rules (CONTEXT.md):
 * - Extends BaseController and uses $this->json() / $this->getPost()
 * - Zero third-party dependencies (Native PHP 8.2+)
 * - Thin controller: zero raw SQL or direct Db calls; all persistence and
 *   Oracle/AI transport is delegated to OracleModel.
 *
 * URL Routing Convention (index.php):
 * /php/oracle/{method}/{optional_param}
 */
class OracleController extends BaseController
{
    private OracleModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new OracleModel();
    }

    /**
     * GET /php/oracle/index
     *
     * Maps to: Overview of Oracle HCM platform health, active modules,
     * workforce KPIs, and audit summary (replaces legacy hcm/index).
     */
    public function index(): void
    {
        try {
            $overview = $this->model->getPlatformOverview();

            $this->json([
                'success' => true,
                'role'    => 'Application Engineer – Oracle HCM and AI (1074381)',
                'data'    => $overview,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to load Oracle HCM overview.');
        }
    }

    /**
     * GET /php/oracle/user/{id}
     *
     * Maps to: Functional knowledge across Oracle HCM modules (Core HR,
     * Assignments, Payroll context) and worker record inspection.
     */
    public function user(string $id = ''): void
    {
        $workerId = trim($id);

        if ($workerId === '') {
            $this->json([
                'success' => false,
                'error'   => 'Worker or Person ID is required.',
            ], 422);
        }

        try {
            $worker = $this->model->findWorker($workerId);

            if (!$worker) {
                $this->json([
                    'success' => false,
                    'error'   => "Worker '{$workerId}' not found.",
                ], 404);
            }

            $this->json([
                'success' => true,
                'id'      => $workerId,
                'worker'  => $worker,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to retrieve Oracle HCM worker record.');
        }
    }

    /**
     * GET|POST /php/oracle/requirements
     *
     * Maps to:
     * - "Work with stakeholders across HR, Payroll and Technology teams to
     *    understand requirements and identify opportunities to improve processes"
     * - "Analyse business requirements and translate them into scalable Oracle
     *    HCM solutions, enhancements and automation opportunities"
     */
    public function requirements(): void
    {
        try {
            if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
                $data = $this->getPost();

                $stakeholderTeam = trim((string) ($data['team'] ?? ''));
                $title           = trim((string) ($data['title'] ?? ''));
                $problem         = trim((string) ($data['problem_statement'] ?? ''));
                $module          = trim((string) ($data['hcm_module'] ?? 'Core HR'));

                if ($title === '' || $problem === '') {
                    $this->json([
                        'success' => false,
                        'error'   => 'Both title and problem_statement are required.',
                    ], 422);
                }

                $record = $this->model->saveRequirement([
                    'team'              => $stakeholderTeam !== '' ? $stakeholderTeam : 'HR',
                    'hcm_module'        => $module,
                    'title'             => $title,
                    'problem_statement' => $problem,
                    'proposed_solution' => trim((string) ($data['proposed_solution'] ?? '')),
                    'automation_candidate' => !empty($data['automation_candidate']),
                ]);

                $this->json([
                    'success'     => true,
                    'requirement' => $record,
                ], 201);
            }

            $records = $this->model->listRequirements();

            $this->json([
                'success' => true,
                'records' => $records,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to process business requirements.');
        }
    }

    /**
     * POST /php/oracle/configure
     *
     * Maps to:
     * - "Configure, test and support Oracle HCM modules, ensuring solutions
     *    meet business needs and operate effectively"
     */
    public function configure(): void
    {
        $data = $this->getPost();

        $module = trim((string) ($data['module'] ?? ''));
        $key    = trim((string) ($data['config_key'] ?? ''));
        $value  = $data['config_value'] ?? null;

        if ($module === '' || $key === '') {
            $this->json([
                'success' => false,
                'error'   => 'module and config_key are required.',
            ], 422);
        }

        try {
            $result = $this->model->applyModuleConfig($module, $key, $value);

            $this->json([
                'success' => true,
                'config'  => $result,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to apply Oracle HCM module configuration.');
        }
    }

    /**
     * POST /php/oracle/triage
     *
     * Maps to:
     * - "Evaluate and support the adoption of Oracle AI capabilities, including
     *    intelligent automation, digital assistants and AI-driven features"
     * - Replaces legacy hcm/triage with policy-cited colleague request triage.
     */
    public function triage(): void
    {
        $data = $this->getPost();

        $workerId = trim((string) ($data['workerId'] ?? $data['worker_id'] ?? ''));
        $prompt   = trim((string) ($data['prompt'] ?? ''));

        if ($prompt === '') {
            $this->json([
                'success' => false,
                'error'   => 'A colleague prompt or HR query is required.',
            ], 422);
        }

        try {
            $triage = $this->model->triageColleagueRequest($workerId, $prompt);

            $this->json([
                'success' => true,
                'triage'  => $triage,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to triage request via AI assistant.');
        }
    }

    /**
     * POST /php/oracle/automate
     *
     * Maps to:
     * - "Drive continuous improvement through smarter use of technology,
     *    automation and AI across the Oracle HCM platform"
     */
    public function automate(): void
    {
        $data = $this->getPost();

        $workflow = trim((string) ($data['workflow'] ?? ''));
        $context  = is_array($data['context'] ?? null) ? $data['context'] : [];

        if ($workflow === '') {
            $this->json([
                'success' => false,
                'error'   => 'workflow identifier is required.',
            ], 422);
        }

        try {
            $execution = $this->model->triggerAutomation($workflow, $context);

            $this->json([
                'success'   => true,
                'execution' => $execution,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to execute HCM automation workflow.');
        }
    }

    /**
     * GET /php/oracle/reports
     *
     * Maps to:
     * - "Build and enhance reports, dashboards and integrations that improve
     *    workforce insights and support better decision-making"
     */
    public function reports(): void
    {
        $domain = trim((string) ($_GET['domain'] ?? 'workforce'));

        try {
            $report = $this->model->buildWorkforceReport($domain);

            $this->json([
                'success' => true,
                'domain'  => $domain,
                'report'  => $report,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to generate workforce insights report.');
        }
    }

    /**
     * POST /php/oracle/sync
     *
     * Maps to:
     * - "A good understanding of Oracle HCM and how enterprise applications work
     *    together, including integrations, data flows, reporting and testing
     *    practices that ensure changes are implemented successfully"
     * - Replaces legacy hcm/sync (validates JSON/CSV integration payloads).
     */
    public function sync(): void
    {
        $data = $this->getPost();

        $source  = trim((string) ($data['source'] ?? 'HCM-Sync'));
        $payload = (string) ($data['payload'] ?? '');

        if (trim($payload) === '') {
            $this->json([
                'success' => false,
                'error'   => 'Integration payload (JSON or CSV) is required.',
            ], 422);
        }

        try {
            $result = $this->model->validateAndStageSync($source, $payload);

            $this->json([
                'success'   => true,
                'valid'     => $result['valid'],
                'errors'    => $result['errors'] ?? [],
                'message'   => $result['message'] ?? '',
                'auditLogs' => $result['auditLogs'] ?? [],
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to process enterprise integration sync.');
        }
    }

    /**
     * GET|POST /php/oracle/diagnostics
     *
     * Maps to:
     * - "Troubleshoot complex issues, identify root causes and work with
     *    technical teams, suppliers and Oracle to deliver effective solutions"
     */
    public function diagnostics(): void
    {
        try {
            if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
                $data = $this->getPost();

                $incidentCode = trim((string) ($data['incident_code'] ?? ''));
                $symptom      = trim((string) ($data['symptom'] ?? ''));

                if ($symptom === '') {
                    $this->json([
                        'success' => false,
                        'error'   => 'symptom description is required for root-cause analysis.',
                    ], 422);
                }

                $analysis = $this->model->analyzeIncident($incidentCode, $symptom, $data);

                $this->json([
                    'success'  => true,
                    'analysis' => $analysis,
                ]);
            }

            $incidents = $this->model->listDiagnostics();

            $this->json([
                'success'   => true,
                'incidents' => $incidents,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to run Oracle HCM diagnostics.');
        }
    }

    /**
     * GET|POST /php/oracle/releases
     *
     * Maps to:
     * - "Contribute to Oracle quarterly release assessments, impact analysis and
     *    future capability planning, identifying opportunities to adopt valuable
     *    new functionality"
     */
    public function releases(): void
    {
        try {
            if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
                $data = $this->getPost();

                $releaseCycle = trim((string) ($data['release_cycle'] ?? '26D'));
                $featureTitle = trim((string) ($data['title'] ?? ''));
                $impactLevel  = trim((string) ($data['impact_level'] ?? 'Medium'));

                if ($featureTitle === '') {
                    $this->json([
                        'success' => false,
                        'error'   => 'Release feature title is required.',
                    ], 422);
                }

                $releaseItem = $this->model->recordReleaseAssessment([
                    'release_cycle'    => $releaseCycle,
                    'title'            => $featureTitle,
                    'hcm_module'       => trim((string) ($data['hcm_module'] ?? 'Core HR')),
                    'impact_level'     => $impactLevel,
                    'regression_suite' => trim((string) ($data['regression_suite'] ?? 'REG-CORE-01')),
                    'adopt_ai_feature' => !empty($data['adopt_ai_feature']),
                ]);

                $this->json([
                    'success' => true,
                    'release' => $releaseItem,
                ], 201);
            }

            $assessments = $this->model->listReleaseAssessments();

            $this->json([
                'success' => true,
                'records' => $assessments,
            ]);
        } catch (\Throwable $e) {
            $this->handleError($e, 'Unable to process Oracle quarterly release assessments.');
        }
    }

    /**
     * Centralized DRY error logging and JSON error response helper.
     */
    private function handleError(\Throwable $e, string $publicMessage, int $status = 500): void
    {
        $this->logger->error($e->getMessage());

        $this->json([
            'success' => false,
            'error'   => $publicMessage,
        ], $status);
    }
}