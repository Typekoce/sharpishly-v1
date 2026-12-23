<?php

declare(strict_types=1);

namespace App\Models;

use App\Exceptions\HmrcException;
use InvalidArgumentException;
use RuntimeException;

class HmrcModel extends BaseModel
{
    public const SERVICE_ACTIONS = [
        'vat' => [
            'GetObligations',
            'SubmitReturn',
            'GetReturn',
            'ListReturns',
            'GetLiabilities',
            'GetPayments',
        ],
        'self_assessment' => [
            'ListBusinesses',
            'GetObligations',
            'SubmitQuarterlyUpdate',
            'ListUpdates',
            'FinaliseTaxYear',
            'GetCalculation',
        ],
        'paye' => [
            'SubmitFps',
            'SubmitEps',
            'ListSubmissions',
            'GetEmployeeState',
        ],
        'corporation_tax' => [
            'CreateReturn',
            'GetReturn',
            'ListReturns',
            'RecordPayment',
        ],
        'mtd' => [
            'CheckEligibility',
            'ListAuthorisations',
            'CreateTestUser',
            'ListTestUsers',
        ],
        'ni' => [
            'GetNationalInsuranceRecord',
            'CheckClass2Status',
        ],
    ];

    private const MAX_ITEMS_PER_BUCKET = 500;
    private const MAX_BODY_BYTES = 262144;

    private string $storageDir;
    private string $stateFile;
    private string $lockFile;

    public function __construct()
    {
        parent::__construct();

        $dir = method_exists($this, 'storage')
            ? (string) $this->storage('hmrc')
            : dirname(__DIR__, 2) . '/storage/hmrc';

        $this->ensureDir($dir);
        $this->storageDir = rtrim($dir, '/');
        $this->stateFile  = $this->storageDir . '/state.json';
        $this->lockFile   = $this->stateFile . '.lock';
    }

    public function hasService(string $service): bool
    {
        return isset(self::SERVICE_ACTIONS[$service]);
    }

    public function supportedActions(string $service): array
    {
        return self::SERVICE_ACTIONS[$service] ?? [];
    }

    public function isReadOnly(string $action): bool
    {
        return (bool) preg_match('/^(Get|List|Check)/', $action);
    }

    public function dispatch(string $service, string $action, array $params): array
    {
        if (!$this->hasService($service)) {
            throw new HmrcException('INVALID_SERVICE', "Unknown HMRC service '{$service}'.", 400);
        }
        if (!in_array($action, self::SERVICE_ACTIONS[$service], true)) {
            throw new HmrcException('INVALID_ACTION', "Unsupported action '{$action}' for '{$service}'.", 400);
        }

        $lock = fopen($this->lockFile, 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            throw new RuntimeException('Could not acquire HMRC state lock.');
        }

        try {
            $state = $this->loadState();
            $dirty = false;

            $payload = match ($service) {
                'vat'             => $this->simulateVat($action, $params, $state, $dirty),
                'self_assessment' => $this->simulateSelfAssessment($action, $params, $state, $dirty),
                'paye'            => $this->simulatePaye($action, $params, $state, $dirty),
                'corporation_tax' => $this->simulateCorporationTax($action, $params, $state, $dirty),
                'mtd'             => $this->simulateMtd($action, $params, $state, $dirty),
                'ni'              => $this->simulateNi($action, $params, $state, $dirty),
            };

            if ($dirty || !$this->isReadOnly($action)) {
                $this->saveState($state);
            }

            return $payload;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    // -------------------------------------------------------------------------
    // VAT (MTD VAT API)
    // -------------------------------------------------------------------------
    private function simulateVat(string $action, array $params, array &$state, bool &$dirty): array
    {
        $vrn = $this->validateVrn($this->requireScalar($params, ['vrn'], 'vrn'));
        $vatState = &$state['vat'][$vrn];
        if (!is_array($vatState)) {
            $vatState = [
                'obligations' => [
                    ['periodKey' => '#001', 'start' => '2026-01-01', 'end' => '2026-03-31', 'due' => '2026-05-07', 'status' => 'O'],
                    ['periodKey' => '#002', 'start' => '2026-04-01', 'end' => '2026-06-30', 'due' => '2026-08-07', 'status' => 'O'],
                ],
                'returns'     => [],
                'payments'    => [],
            ];
            $dirty = true;
        }

        return match ($action) {
            'GetObligations' => ['vrn' => $vrn, 'obligations' => $vatState['obligations']],
            'ListReturns'    => ['vrn' => $vrn, 'returns' => array_values($vatState['returns'])],
            'GetReturn' => (function () use ($params, $vatState, $vrn): array {
                $periodKey = $this->requireScalar($params, ['periodKey', 'period_key'], 'periodKey');
                if (!isset($vatState['returns'][$periodKey])) {
                    throw new HmrcException('NOT_FOUND', "VAT return '{$periodKey}' not found for VRN {$vrn}.", 404);
                }
                return $vatState['returns'][$periodKey];
            })(),
            'SubmitReturn' => (function () use ($params, &$vatState, $vrn): array {
                $periodKey = $this->requireScalar($params, ['periodKey', 'period_key'], 'periodKey');
                if (isset($vatState['returns'][$periodKey])) {
                    throw new HmrcException('DUPLICATE_SUBMISSION', "VAT return '{$periodKey}' already submitted.", 409);
                }
                $vatDueSales    = $this->money($params, 'vatDueSales');
                $vatDueAcq      = $this->money($params, 'vatDueAcquisitions');
                $totalVatDue    = round($vatDueSales + $vatDueAcq, 2);
                $vatReclaimed   = $this->money($params, 'vatReclaimedCurrPeriod');
                $netVatDue      = round(abs($totalVatDue - $vatReclaimed), 2);
                $boxDirection   = ($totalVatDue >= $vatReclaimed) ? 'payable' : 'reclaimable';

                $receipt = [
                    'vrn'                    => $vrn,
                    'periodKey'              => $periodKey,
                    'vatDueSales'            => $vatDueSales,
                    'vatDueAcquisitions'     => $vatDueAcq,
                    'totalVatDue'            => $totalVatDue,
                    'vatReclaimedCurrPeriod' => $vatReclaimed,
                    'netVatDue'              => $netVatDue,
                    'direction'              => $boxDirection,
                    'formBundleNumber'       => (string) random_int(100000000000, 999999999999),
                    'processingDate'         => gmdate('c'),
                ];

                $vatState['returns'][$periodKey] = $receipt;
                $this->capAssoc($vatState['returns']);

                foreach ($vatState['obligations'] as &$ob) {
                    if (($ob['periodKey'] ?? '') === $periodKey) {
                        $ob['status'] = 'F';
                        $ob['received'] = gmdate('Y-m-d');
                    }
                }
                unset($ob);

                if ($boxDirection === 'payable' && $netVatDue > 0) {
                    $vatState['payments'][] = [
                        'amount' => $netVatDue,
                        'periodKey' => $periodKey,
                        'status' => 'pending',
                        'recordedAt' => gmdate('c'),
                    ];
                }

                return $receipt;
            })(),
            'GetLiabilities' => [
                'vrn'         => $vrn,
                'liabilities' => array_values(array_filter(
                    $vatState['payments'],
                    static fn(array $p): bool => ($p['status'] ?? '') === 'pending'
                )),
            ],
            'GetPayments' => ['vrn' => $vrn, 'payments' => $vatState['payments']],
        };
    }

    // -------------------------------------------------------------------------
    // Self Assessment (MTD ITSA)
    // -------------------------------------------------------------------------
    private function simulateSelfAssessment(string $action, array $params, array &$state, bool &$dirty): array
    {
        $nino = $this->validateNino($this->requireScalar($params, ['nino'], 'nino'));
        $sa = &$state['self_assessment'][$nino];
        if (!is_array($sa)) {
            $sa = [
                'businesses' => [
                    'XAIS12345678901' => [
                        'businessId'   => 'XAIS12345678901',
                        'typeOfBusiness' => 'self-employment',
                        'tradingName'  => 'Sharpishly Consulting',
                    ],
                ],
                'updates'    => [],
                'finalised'  => [],
            ];
            $dirty = true;
        }

        return match ($action) {
            'ListBusinesses' => ['nino' => $nino, 'businesses' => array_values($sa['businesses'])],
            'GetObligations' => [
                'nino' => $nino,
                'obligations' => [
                    ['periodId' => 'Q1', 'start' => '2026-04-06', 'end' => '2026-07-05', 'due' => '2026-08-05', 'status' => 'Open'],
                    ['periodId' => 'Q2', 'start' => '2026-07-06', 'end' => '2026-10-05', 'due' => '2026-11-05', 'status' => 'Open'],
                ],
            ],
            'SubmitQuarterlyUpdate' => (function () use ($params, &$sa, $nino): array {
                $businessId = $this->requireScalar($params, ['businessId', 'business_id'], 'businessId');
                if (!isset($sa['businesses'][$businessId])) {
                    throw new HmrcException('NOT_FOUND', "Business '{$businessId}' not found.", 404);
                }
                $periodId = $this->requireScalar($params, ['periodId', 'period_id'], 'periodId');
                $income   = $this->money($params, 'turnover');
                $expenses = $this->money($params, 'allowableExpenses');
                $entry = [
                    'id'              => 'upd_' . bin2hex(random_bytes(5)),
                    'nino'            => $nino,
                    'businessId'      => $businessId,
                    'periodId'        => $periodId,
                    'turnover'        => $income,
                    'allowableExpenses' => $expenses,
                    'netProfit'       => round($income - $expenses, 2),
                    'submittedAt'     => gmdate('c'),
                ];
                $sa['updates'][] = $entry;
                $this->capList($sa['updates']);
                return $entry;
            })(),
            'ListUpdates' => ['nino' => $nino, 'updates' => $sa['updates']],
            'FinaliseTaxYear' => (function () use ($params, &$sa, $nino): array {
                $taxYear = $this->requireScalar($params, ['taxYear', 'tax_year'], 'taxYear');
                $calcId  = 'calc_' . bin2hex(random_bytes(6));
                $record  = [
                    'nino'          => $nino,
                    'taxYear'       => $taxYear,
                    'calculationId' => $calcId,
                    'status'        => 'crystallised',
                    'finalisedAt'   => gmdate('c'),
                ];
                $sa['finalised'][$taxYear] = $record;
                return $record;
            })(),
            'GetCalculation' => (function () use ($params, $sa, $nino): array {
                $taxYear = $this->requireScalar($params, ['taxYear', 'tax_year'], 'taxYear');
                if (!isset($sa['finalised'][$taxYear])) {
                    throw new HmrcException('NOT_FOUND', "No calculation for tax year '{$taxYear}'.", 404);
                }
                return $sa['finalised'][$taxYear];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // PAYE (RTI FPS / EPS)
    // -------------------------------------------------------------------------
    private function simulatePaye(string $action, array $params, array &$state, bool &$dirty): array
    {
        $empRef = $this->requireScalar($params, ['empRef', 'employerRef'], 'empRef');
        $paye = &$state['paye'][$empRef];
        if (!is_array($paye)) {
            $paye = ['submissions' => [], 'employees' => []];
            $dirty = true;
        }

        return match ($action) {
            'SubmitFps', 'SubmitEps' => (function () use ($action, $params, &$paye, $empRef): array {
                $taxMonth = (int) ($params['taxMonth'] ?? 1);
                $grossPay = $this->money($params, 'grossPay');
                $taxDue   = $this->money($params, 'incomeTax');
                $niDue    = $this->money($params, 'nationalInsurance');
                $sub = [
                    'id'              => 'rti_' . bin2hex(random_bytes(6)),
                    'type'            => $action === 'SubmitFps' ? 'FPS' : 'EPS',
                    'empRef'          => $empRef,
                    'taxMonth'        => max(1, min(12, $taxMonth)),
                    'grossPay'        => $grossPay,
                    'incomeTax'       => $taxDue,
                    'nationalInsurance' => $niDue,
                    'submittedAt'     => gmdate('c'),
                ];
                $paye['submissions'][] = $sub;
                $this->capList($paye['submissions']);

                if ($action === 'SubmitFps' && isset($params['nino']) && is_scalar($params['nino'])) {
                    $nino = $this->validateNino((string) $params['nino']);
                    $paye['employees'][$nino] = [
                        'nino'           => $nino,
                        'lastGrossPay'   => $grossPay,
                        'lastTaxMonth'   => $sub['taxMonth'],
                        'updatedAt'      => gmdate('c'),
                    ];
                }
                return $sub;
            })(),
            'ListSubmissions' => ['empRef' => $empRef, 'submissions' => $paye['submissions']],
            'GetEmployeeState' => (function () use ($params, $paye, $empRef): array {
                $nino = $this->validateNino($this->requireScalar($params, ['nino'], 'nino'));
                if (!isset($paye['employees'][$nino])) {
                    throw new HmrcException('NOT_FOUND', "Employee '{$nino}' not found under {$empRef}.", 404);
                }
                return $paye['employees'][$nino];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Corporation Tax (CT600)
    // -------------------------------------------------------------------------
    private function simulateCorporationTax(string $action, array $params, array &$state, bool &$dirty): array
    {
        $crn = $this->requireScalar($params, ['crn', 'companyNumber'], 'crn');
        $ct = &$state['corporation_tax'][$crn];
        if (!is_array($ct)) {
            $ct = ['returns' => [], 'payments' => []];
            $dirty = true;
        }

        return match ($action) {
            'CreateReturn' => (function () use ($params, &$ct, $crn): array {
                $periodEnd = $this->requireScalar($params, ['periodEnd'], 'periodEnd');
                $profit    = $this->money($params, 'taxableProfit');
                $rate      = $profit <= 50000 ? 0.19 : ($profit >= 250000 ? 0.25 : 0.25);
                $taxDue    = round($profit * $rate, 2);
                $ref       = 'ct600_' . substr(sha1($crn . ':' . $periodEnd), 0, 10);
                $ret = [
                    'reference'     => $ref,
                    'crn'           => $crn,
                    'periodEnd'     => $periodEnd,
                    'taxableProfit' => $profit,
                    'corporationTax'=> $taxDue,
                    'status'        => 'submitted',
                    'submittedAt'   => gmdate('c'),
                ];
                $ct['returns'][$ref] = $ret;
                $this->capAssoc($ct['returns']);
                return $ret;
            })(),
            'GetReturn' => (function () use ($params, $ct, $crn): array {
                $ref = $this->requireScalar($params, ['reference'], 'reference');
                if (!isset($ct['returns'][$ref])) {
                    throw new HmrcException('NOT_FOUND', "CT600 '{$ref}' not found for {$crn}.", 404);
                }
                return $ct['returns'][$ref];
            })(),
            'ListReturns' => ['crn' => $crn, 'returns' => array_values($ct['returns'])],
            'RecordPayment' => (function () use ($params, &$ct, $crn): array {
                $amount = $this->money($params, 'amount');
                $pmt = [
                    'id'         => 'ctpmt_' . bin2hex(random_bytes(5)),
                    'crn'        => $crn,
                    'amount'     => $amount,
                    'currency'   => 'GBP',
                    'recordedAt' => gmdate('c'),
                ];
                $ct['payments'][] = $pmt;
                $this->capList($ct['payments']);
                return $pmt;
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // MTD / Developer Hub
    // -------------------------------------------------------------------------
    private function simulateMtd(string $action, array $params, array &$state, bool &$dirty): array
    {
        $mtd = &$state['mtd'];
        if (!is_array($mtd['test_users'] ?? null)) {
            $mtd['test_users'] = [];
        }

        return match ($action) {
            'CheckEligibility' => [
                'eligible' => true,
                'regime'   => $this->scalarParam($params, ['regime'], 'MTD-VAT'),
                'checkedAt'=> gmdate('c'),
            ],
            'ListAuthorisations' => [
                'scopes' => ['read:vat', 'write:vat', 'read:self-assessment', 'write:self-assessment'],
            ],
            'CreateTestUser' => (function () use ($params, &$mtd): array {
                $label = $this->scalarParam($params, ['label'], 'sandbox-user');
                $vrn   = (string) random_int(100000000, 999999999);
                $user  = [
                    'userId'    => 'user_' . bin2hex(random_bytes(5)),
                    'label'     => $this->boundedText($label),
                    'vrn'       => $vrn,
                    'nino'      => 'QQ123456C',
                    'createdAt' => gmdate('c'),
                ];
                $mtd['test_users'][] = $user;
                $this->capList($mtd['test_users']);
                return $user;
            })(),
            'ListTestUsers' => ['users' => $mtd['test_users']],
        };
    }

    // -------------------------------------------------------------------------
    // National Insurance
    // -------------------------------------------------------------------------
    private function simulateNi(string $action, array $params, array &$state, bool &$dirty): array
    {
        $nino = $this->validateNino($this->requireScalar($params, ['nino'], 'nino'));

        return match ($action) {
            'GetNationalInsuranceRecord' => [
                'nino'               => $nino,
                'qualifyingYears'    => 31,
                'yearsToFullPension' => 4,
                'class2Exempt'       => false,
            ],
            'CheckClass2Status' => [
                'nino'         => $nino,
                'weeklyRateGbp'=> 3.45,
                'status'       => 'simulated-eligible',
            ],
        };
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------
    private function validateVrn(string $vrn): string
    {
        $clean = preg_replace('/\s+/', '', strtoupper($vrn)) ?? '';
        if (preg_match('/^[0-9]{9}$/', $clean) !== 1) {
            throw new HmrcException('VRN_INVALID', 'VRN must be a 9-digit number.', 400);
        }
        return $clean;
    }

    private function validateNino(string $nino): string
    {
        $clean = preg_replace('/\s+/', '', strtoupper($nino)) ?? '';
        if (preg_match('/^[A-CEGHJ-PR-TW-Z]{2}[0-9]{6}[A-D]$/', $clean) !== 1) {
            throw new HmrcException('NINO_INVALID', 'Invalid UK National Insurance number format.', 400);
        }
        return $clean;
    }

    private function money(array $params, string $key): float
    {
        if (!array_key_exists($key, $params) || !is_scalar($params[$key]) || !is_numeric((string) $params[$key])) {
            throw new HmrcException('INVALID_AMOUNT', "Parameter '{$key}' must be numeric.", 400);
        }
        return round((float) $params[$key], 2);
    }

    private function boundedText(string $text): string
    {
        if (strlen($text) > self::MAX_BODY_BYTES) {
            throw new HmrcException('PAYLOAD_TOO_LARGE', 'Text exceeds maximum size.', 413);
        }
        return $text;
    }

    private function requireScalar(array $params, array $keys, string $label): string
    {
        $val = $this->scalarParam($params, $keys, '');
        if ($val === '') {
            throw new HmrcException('MISSING_PARAMETER', "{$label} is required.", 400);
        }
        return $val;
    }

    private function scalarParam(array $params, array $keys, string $default): string
    {
        foreach ($keys as $key) {
            if (!array_key_exists($key, $params) || $params[$key] === null) {
                continue;
            }
            if (!is_scalar($params[$key])) {
                throw new InvalidArgumentException("Parameter '{$key}' must be a scalar.");
            }
            $val = trim((string) $params[$key]);
            if ($val !== '') {
                return $val;
            }
        }
        return $default;
    }

    private function capAssoc(array &$items): void
    {
        if (count($items) > self::MAX_ITEMS_PER_BUCKET) {
            $items = array_slice($items, -self::MAX_ITEMS_PER_BUCKET, null, true);
        }
    }

    private function capList(array &$items): void
    {
        if (count($items) > self::MAX_ITEMS_PER_BUCKET) {
            $items = array_slice($items, -self::MAX_ITEMS_PER_BUCKET);
        }
    }

    private function loadState(): array
    {
        $default = [
            'vat'             => [],
            'self_assessment' => [],
            'paye'            => [],
            'corporation_tax' => [],
            'mtd'             => ['test_users' => []],
        ];
        if (!is_file($this->stateFile)) {
            return $default;
        }
        $decoded = json_decode((string) file_get_contents($this->stateFile), true);
        return is_array($decoded) ? array_replace_recursive($default, $decoded) : $default;
    }

    private function saveState(array $state): void
    {
        $tmp  = $this->stateFile . '.tmp.' . bin2hex(random_bytes(4));
        $json = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $fh   = fopen($tmp, 'wb');
        if ($fh === false) {
            throw new RuntimeException('Failed to open temp HMRC state file.');
        }
        try {
            if (fwrite($fh, $json . PHP_EOL) === false) {
                throw new RuntimeException('Failed to write HMRC state.');
            }
            fflush($fh);
            if (function_exists('fsync')) {
                @fsync($fh);
            }
        } finally {
            fclose($fh);
        }
        if (!rename($tmp, $this->stateFile)) {
            @unlink($tmp);
            throw new RuntimeException('Failed to persist HMRC state.');
        }
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Cannot create storage dir: {$dir}");
        }
    }
}
