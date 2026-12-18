<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\GrokModel;
use App\Services\InboxToJson;


class GrokController extends BaseController
{
    private GrokModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new GrokModel();
    }

    public function inbox()
    {
        $table = <<<'TXT'
                    ┌─────┬───────┬─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┬────────────────────────────────┬────────────────────────┬────────────┐
                    │ ID  ┆ FLAGS ┆ SUBJECT                                                                                                             ┆ FROM                           ┆ DATE                   ┆       SIZE │
                    ╞═════╪═══════╪═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╪════════════════════════════════╪════════════════════════╪════════════╡
                    │ 160 ┆ *     ┆ JobServe Job Application Confirmation JSAPPSUPPORT-TRINIT                                                           ┆ Apply.Online@apps.jobserve.com ┆ 2026-12-18 12:45+00:00 ┆  16.93 KiB │
                    │ 159 ┆ *     ┆ JobServe Job Application Confirmation JS                                                                            ┆ Apply.Online@apps.jobserve.com ┆ 2026-12-18 12:45+00:00 ┆  16.94 KiB │
                    │ 158 ┆ *     ┆ JobServe Job Application Confirmation JSMK504                                                                       ┆ Apply.Online@apps.jobserve.com ┆ 2026-12-18 12:45+00:00 ┆  16.87 KiB │
                    │ 157 ┆ *     ┆ Job Opportunity - from Spectrum IT mysharpishly@gmail.com - Totaljobs - Suitable application for Senior Full Sta..… ┆ noreply@broadbean.net          ┆ 2026-12-18 12:43+00:00 ┆  89.30 KiB │
                    │ 156 ┆       ┆ Re: Ad response to: Ad response to:Senior Full Stack Engineer /IVCH9V                                               ┆ Oliver Wilson                  ┆ 2026-12-18 12:43+00:00 ┆ 806.99 KiB │
                    │ 155 ┆ *     ┆ Job Opportunity - from Spectrum IT Application from 'mysharpishly@gmail.com' for 'PHP Developer' BBBH19399_17973..… ┆ noreply@broadbean.net          ┆ 2026-12-18 12:43+00:00 ┆  89.31 KiB │
                    │ 154 ┆ *     ┆ Re: Ad response to: Ad response to:PHP Developer /BBBH19399                                                         ┆ Adam Davies                    ┆ 2026-12-18 12:43+00:00 ┆ 806.99 KiB │
                    │ 153 ┆ *     ┆ Application confirmation                                                                                            ┆ CV-Library                     ┆ 2026-12-18 12:43+00:00 ┆  52.14 KiB │
                    │ 152 ┆ *     ┆ Application confirmation                                                                                            ┆ CV-Library                     ┆ 2026-12-18 12:43+00:00 ┆  52.33 KiB │
                    │ 151 ┆ *     ┆ Job Opportunity - from Spectrum IT Application from 'mysharpishly@gmail.com' for 'Full Stack Developer - PHP / L..… ┆ noreply@broadbean.net          ┆ 2026-12-18 12:43+00:00 ┆  89.30 KiB │
                    │ 150 ┆ *     ┆ Re: Ad response to: Ad response to:FullStack Developer – PHP / Laravel/BBBH19430                                    ┆ Ruby Calver                    ┆ 2026-12-18 12:43+00:00 ┆ 807.02 KiB │
                    │ 149 ┆ *     ┆ Application confirmation                                                                                            ┆ CV-Library                     ┆ 2026-12-18 12:42+00:00 ┆  76.12 KiB │
                    │ 148 ┆ *     ┆ Job Opportunity - from tankrec Thank you for your application | Tank Recruitment…                                   ┆ noreply@broadbean.net          ┆ 2026-12-18 12:42+00:00 ┆  10.75 KiB │
                    │ 147 ┆ *     ┆ Job Opportunity - from Spectrum IT mysharpishly@gmail.com - Totaljobs - Suitable application for Full Stack Deve..… ┆ noreply@broadbean.net          ┆ 2026-12-18 12:41+00:00 ┆  89.30 KiB │
                    │ 146 ┆ *     ┆ Re: Ad response to: Ad response to:Full Stack Developer AI /BBBH19294                                               ┆ Tom Rayner                     ┆ 2026-12-18 12:41+00:00 ┆ 806.98 KiB │
                    │ 145 ┆ *     ┆ Job Opportunity - from Spectrum IT mysharpishly@gmail.com - Totaljobs - Suitable application for Senior PHP Engi..… ┆ noreply@broadbean.net          ┆ 2026-12-18 12:41+00:00 ┆  89.30 KiB │
                    │ 144 ┆ *     ┆ Re: Ad response to: Ad response to:Senior PHP Engineer /BBBH18605                                                   ┆ Tom Rayner                     ┆ 2026-12-18 12:41+00:00 ┆ 806.98 KiB │
                    │ 143 ┆ *     ┆ Paul, your application for Senior Full Stack Engineer has been sent                                                 ┆ Totaljobs                      ┆ 2026-12-18 12:41+00:00 ┆  93.31 KiB │
                    │ 142 ┆ *     ┆ Paul, your application for Frontend TechLead – React and TypeScript has been sent                                   ┆ Totaljobs                      ┆ 2026-12-18 12:40+00:00 ┆  93.06 KiB │
                    │ 141 ┆ *     ┆ Job Opportunity - from Spectrum IT mysharpishly@gmail.com - Totaljobs - Suitable application for Full Stack Deve..… ┆ noreply@broadbean.net          ┆ 2026-12-18 12:40+00:00 ┆  89.30 KiB │
                    └─────┴───────┴─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┴────────────────────────────────┴────────────────────────┴────────────┘
                    TXT;

        $converter = new \App\Services\InboxToJson();
        $rows = $converter->parseTable($table);

        $this->json([
            'method' => __FUNCTION__,
            'count'  => count($rows),
            'inbox'  => $rows,
        ]);
    }

    public function ask(): void
    {
        $input = $this->postInput();

        if ($input['title'] === '') {
            $input['title'] = $input['description'];
        }
        $input['title'] = mb_substr($input['title'], 0, 255);
        $description = mb_substr($input['description'], 0, 2000);
        $this->requireTitle($input['title']);

        $this->respond(function () use ($input, $description) {
            $pref = $input['pref'] ?? '';
            $rawStatus = strtolower($input['status']);
            $allowedStatuses = ['pending', 'completed', 'error'];

            $status = in_array($rawStatus, $allowedStatuses, true)
                ? $rawStatus
                : ($pref !== '' ? 'completed' : 'pending');

            $record = $this->model->saveRecord([
                'title'       => $input['title'],
                'description' => $description,
                'pref'        => $pref,
                'status'      => $status,
            ]);

            return ['record' => $record];
        }, 'Unable to save record.');
    }

    public function index(): void
    {
        $this->read();
    }

    public function create(): void
    {
        $debug = TRUE;

        if($debug){

    
            $conditions = array(
                    'title'       => 'Test title',
                    'description' => 'Description',
                    'pref'        =>  'Test pref',
                    'status'      => 'pending',
            );

            $rs = $this->model->update('grok',$conditions);

            $this->json(['result' => $rs]);

        } else {

            $input = $this->postInput();
            $this->requireTitle($input['title']);

            $this->respond(function () use ($input) {
                $record = $this->model->saveRecord([
                    'title'       => $input['title'],
                    'description' => $input['description'],
                    'pref'        => $input['pref'],
                    'status'      => $input['status'] !== '' ? $input['status'] : 'pending',
                ]);

                return ['record' => $record];
            }, 'Unable to create record.');

        }
    }

    public function read(): void
    {
        $id = isset($_GET['id']) ? (int) $_GET['id'] : null;

        $this->respond(function () use ($id) {
            return ['records' => $this->model->list($id)];
        }, 'Unable to fetch records.');
    }

    public function update(): void
    {
        $input = $this->postInput();
        $this->requireId($input['id']);
        $this->requireTitle($input['title']);

        $this->respond(function () use ($input) {
            $record = $this->model->saveRecord([
                'id'          => $input['id'],
                'title'       => $input['title'],
                'description' => $input['description'],
                'pref'        => $input['pref'],
            ]);

            return ['record' => $record];
        }, 'Unable to update record.');
    }

    public function delete(): void
    {
        $input = $this->postInput();
        $id = $input['id'] > 0 ? $input['id'] : (int) ($_GET['id'] ?? 0);
        $this->requireId($id);

        $this->respond(function () use ($id) {
            return [
                'deleted' => $this->model->deleteRecord($id),
                'id'      => $id,
            ];
        }, 'Unable to delete record.');
    }

    private function postInput(): array
    {
        $data = $this->getPost();
        $pref = trim((string) ($data['pref'] ?? ''));

        return [
            'id'          => (int) ($data['id'] ?? 0),
            'title'       => trim((string) ($data['title'] ?? '')),
            'description' => trim((string) ($data['description'] ?? '')),
            'pref'        => $pref !== '' ? $pref : null,
            'status'      => trim((string) ($data['status'] ?? '')),
        ];
    }

    private function requireId(int $id): void
    {
        if ($id <= 0) {
            $this->json(['success' => false, 'error' => 'Valid ID is required.'], 422);
        }
    }

    private function requireTitle(string $title): void
    {
        if ($title === '') {
            $this->json(['success' => false, 'error' => 'Title is required.'], 422);
        }
    }

    private function respond(callable $fn, string $errorMsg): void
    {
        try {
            $this->json(array_merge(['success' => true], $fn()));
        } catch (\Throwable $e) {
            $this->logger->error($e->getMessage());
            $this->json(['success' => false, 'error' => $errorMsg], 500);
        }
    }
}