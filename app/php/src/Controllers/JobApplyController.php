<?php

namespace App\Controllers;

use App\Models\JobApplyModel;
use Throwable;

class JobApplyController extends BaseController
{
    public string $tbl = 'job_applications';
    private string $ollamaUrl = 'http://127.0.0.1:11434/api/generate';
    private string $defaultModel = 'qwen2.5:0.5b';

    private function model(): JobApplyModel
    {
        return new JobApplyModel();
    }

    private function callQwenTailor(string $jobText, string $cvSummary, string $modelName): array
    {
        // Keep payload focused on a single posting so compact local models retain instructions
        $trimmedJob = mb_substr(trim($jobText), 0, 2500);
        $trimmedCv = mb_substr(trim($cvSummary), 0, 1800);

        $prompt = "You are a human-in-the-loop job application assistant. Do NOT invent experience.\n"
            . "Return ONLY valid JSON with keys: fit_score (0-100 int), missing_keywords (array of strings), "
            . "cv_bullets (array of strings), cover_letter (string), screening_qa (array of {question, answer}).\n\n"
            . "CANDIDATE_CV:\n{$trimmedCv}\n\n"
            . "JOB_POSTING:\n{$trimmedJob}";

        $ch = curl_init($this->ollamaUrl);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 60,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode([
                'model'  => $modelName ?: $this->defaultModel,
                'prompt' => $prompt,
                'stream' => false,
                'format' => 'json',
            ]),
        ]);

        $raw = curl_exec($ch);
        $err = curl_error($ch);
        curl_close($ch);

        if ($raw === false || $err !== '') {
            throw new \RuntimeException('Ollama request failed: ' . $err);
        }

        $outer = json_decode($raw, true);
        $innerText = (string) ($outer['response'] ?? '');
        $parsed = json_decode($innerText, true);

        if (!is_array($parsed)) {
            return [
                'fit_score'        => 50,
                'missing_keywords' => [],
                'cv_bullets'       => [],
                'cover_letter'     => $innerText,
                'screening_qa'     => [],
            ];
        }

        return $parsed;
    }

    public function index(): void
    {
        $this->json([
            'success' => true,
            'records' => $this->model()->listJobs(50),
        ]);
    }

    public function prepare(): void
    {
        $data = $this->getPost();
        $title = trim((string) ($data['title'] ?? ''));
        $jobDesc = trim((string) ($data['job_description'] ?? ''));
        $cvSummary = trim((string) ($data['cv_summary'] ?? ''));
        $modelName = trim((string) ($data['model'] ?? $this->defaultModel));

        if ($title === '' || $jobDesc === '') {
            $this->json([
                'success' => false,
                'error'   => 'Title and job_description are required.',
            ], 422);
            return;
        }

        try {
            $tailored = $this->callQwenTailor($jobDesc, $cvSummary, $modelName);
            $missingKw = implode(', ', (array) ($tailored['missing_keywords'] ?? []));
            $bullets = implode("\n- ", array_filter((array) ($tailored['cv_bullets'] ?? [])));
            if ($bullets !== '') {
                $bullets = '- ' . $bullets;
            }

            $qaItems = [];
            foreach ((array) ($tailored['screening_qa'] ?? []) as $item) {
                if (is_array($item)) {
                    $q = trim((string) ($item['question'] ?? ''));
                    $a = trim((string) ($item['answer'] ?? ''));
                    if ($q !== '' || $a !== '') {
                        $qaItems[] = "Q: {$q}\nA: {$a}";
                    }
                }
            }

            $record = [
                'title'            => $title,
                'company'          => trim((string) ($data['company'] ?? 'Indeed Listing')),
                'location'         => trim((string) ($data['location'] ?? '')),
                'apply_url'        => trim((string) ($data['apply_url'] ?? '')),
                'job_description'  => $jobDesc,
                'fit_score'        => (int) ($tailored['fit_score'] ?? 0),
                'missing_keywords' => $missingKw,
                'cv_bullets'       => $bullets,
                'cover_letter'     => (string) ($tailored['cover_letter'] ?? ''),
                'screening_qa'     => implode("\n\n", $qaItems),
                'status'           => 'ready_for_review',
            ];

            $id = $this->model()->createJob($record);
            if ($id === false) {
                throw new \RuntimeException('Failed to save tailored job record.');
            }

            $record['id'] = $id;
            $this->json([
                'success' => true,
                'id'      => $id,
                'record'  => $record,
            ]);
        } catch (Throwable $e) {
            $this->logger->error($e->getMessage());
            $this->json([
                'success' => false,
                'error'   => $e->getMessage(),
            ], 500);
        }
    }

    public function status(): void
    {
        $data = $this->getPost();
        $id = (int) ($data['id'] ?? 0);
        $status = trim((string) ($data['status'] ?? 'applied_manually'));

        if ($id <= 0) {
            $this->json(['success' => false, 'error' => 'Valid id required.'], 422);
            return;
        }

        $res = $this->model()->updateTailoring($id, ['status' => $status]);
        $this->json([
            'success' => $res !== false,
            'id'      => $id,
            'status'  => $status,
        ]);
    }
}