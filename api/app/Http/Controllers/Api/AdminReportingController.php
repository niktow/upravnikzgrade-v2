<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BankTransaction;
use App\Models\Unit;
use App\Models\UnitBillingStatement;
use App\Models\UnitLedger;
use App\Services\UnitAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class AdminReportingController extends Controller
{
    private const FIRST_STATEMENT_TO_CHECK = 14;

    private const MONTH_LABELS = [
        'Januar',
        'Februar',
        'Mart',
        'April',
        'Maj',
        'Jun',
        'Jul',
        'Avgust',
        'Septembar',
        'Oktobar',
        'Novembar',
        'Decembar',
    ];

    public function importedStatements(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'all' => ['sometimes', 'boolean'],
        ]);

        $page = (int) ($validated['page'] ?? 1);
        $perPage = (int) ($validated['per_page'] ?? 20);
        $year = isset($validated['year']) ? (int) $validated['year'] : null;
        $loadAll = (bool) ($validated['all'] ?? false);

        $transactions = BankTransaction::query()
            ->with('bankAccount:id,bank_name,account_number')
            ->whereIn('raw_payload->source', ['pdf_import', 'manual_entry'])
            ->when($year !== null, fn ($query) => $query->whereYear('created_at', $year))
            ->orderByDesc('created_at')
            ->get();

        $grouped = $transactions->groupBy(function (BankTransaction $transaction): string {
            $payload = is_array($transaction->raw_payload) ? $transaction->raw_payload : [];

            $batchKey = (string) ($payload['import_batch_key'] ?? '');
            if ($batchKey !== '') {
                return 'batch:' . $batchKey;
            }

            $statementNumber = $payload['statement_number'] ?? null;
            $statementDate = $payload['statement_date'] ?? null;

            if ($statementNumber !== null || $statementDate !== null) {
                return sprintf(
                    'statement:%d:%s:%s',
                    (int) $transaction->bank_account_id,
                    (string) $statementNumber,
                    (string) $statementDate
                );
            }

            return sprintf(
                'legacy:%d:%s',
                (int) $transaction->bank_account_id,
                optional($transaction->created_at)->format('Y-m-d H:i')
            );
        });

        $items = $grouped
            ->map(function (Collection $group): array {
                /** @var BankTransaction $first */
                $first = $group->first();
                $latest = $group->sortByDesc('created_at')->first();

                $extractValue = function (string $key) use ($group) {
                    foreach ($group as $transaction) {
                        $payload = is_array($transaction->raw_payload) ? $transaction->raw_payload : [];
                        if (array_key_exists($key, $payload) && $payload[$key] !== null && $payload[$key] !== '') {
                            return $payload[$key];
                        }
                    }

                    return null;
                };

                $statementNumberRaw = $extractValue('statement_number');
                $statementDateRaw = $extractValue('statement_date');
                $previousBalanceRaw = $extractValue('previous_balance');
                $newBalanceRaw = $extractValue('new_balance');

                $credits = $group->where('direction', 'credit');
                $debits = $group->where('direction', 'debit');

                return [
                    'import_batch_key' => $extractValue('import_batch_key'),
                    'source' => $extractValue('source'),
                    'statement_number' => is_numeric((string) $statementNumberRaw) ? (int) $statementNumberRaw : null,
                    'statement_date' => is_string($statementDateRaw) ? $statementDateRaw : null,
                    'bank_account_id' => $first->bank_account_id,
                    'bank_account_name' => $first->bankAccount
                        ? sprintf('%s - %s', (string) $first->bankAccount->bank_name, (string) $first->bankAccount->account_number)
                        : null,
                    'transactions_count' => $group->count(),
                    'credits_count' => $credits->count(),
                    'debits_count' => $debits->count(),
                    'total_credits' => (float) $credits->sum('amount'),
                    'total_debits' => (float) $debits->sum('amount'),
                    'previous_balance' => is_numeric((string) $previousBalanceRaw) ? (float) $previousBalanceRaw : null,
                    'new_balance' => is_numeric((string) $newBalanceRaw) ? (float) $newBalanceRaw : null,
                    'imported_at' => optional(optional($latest)->created_at)->toISOString(),
                ];
            })
            ->sortByDesc('imported_at')
            ->values();

        $total = $items->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $currentPage = min($page, $lastPage);
        $paged = $loadAll ? $items : $items->forPage($currentPage, $perPage)->values();

        return response()->json([
            'data' => $paged,
            'meta' => [
                'current_page' => $loadAll ? 1 : $currentPage,
                'last_page' => $loadAll ? 1 : $lastPage,
                'per_page' => $loadAll ? $total : $perPage,
                'total' => $total,
            ],
        ]);
    }

    public function missingBankStatements(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'bank_account_id' => ['required', 'integer', 'exists:bank_accounts,id'],
        ]);

        $statementNumbers = BankTransaction::query()
            ->where('bank_account_id', $validated['bank_account_id'])
            ->whereIn('raw_payload->source', ['pdf_import', 'manual_entry'])
            ->get(['raw_payload'])
            ->map(function (BankTransaction $transaction): ?int {
                $payload = is_array($transaction->raw_payload) ? $transaction->raw_payload : [];
                $number = $payload['statement_number'] ?? null;

                return is_numeric($number) ? (int) $number : null;
            })
            ->filter(fn (?int $number): bool => $number !== null && $number >= self::FIRST_STATEMENT_TO_CHECK)
            ->unique()
            ->sort()
            ->values();

        $lastStatementNumber = $statementNumbers->max();
        $missingNumbers = [];

        if ($lastStatementNumber !== null) {
            $existingNumbers = array_fill_keys($statementNumbers->all(), true);
            for ($number = self::FIRST_STATEMENT_TO_CHECK; $number <= $lastStatementNumber; $number++) {
                if (!isset($existingNumbers[$number])) {
                    $missingNumbers[] = $number;
                }
            }
        }

        return response()->json([
            'data' => [
                'first_statement_number' => self::FIRST_STATEMENT_TO_CHECK,
                'last_statement_number' => $lastStatementNumber,
                'missing_numbers' => $missingNumbers,
            ],
        ]);
    }

    public function paymentsByMonth(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'housing_community_id' => ['nullable', 'exists:housing_communities,id'],
        ]);

        $year = (int) ($validated['year'] ?? now()->year);
        $communityId = $validated['housing_community_id'] ?? null;

        $units = Unit::query()
            ->with('housingCommunity:id,name')
            ->where('is_active', true)
            ->when($communityId, fn ($query) => $query->where('housing_community_id', $communityId))
            ->orderBy('identifier')
            ->get(['id', 'identifier', 'housing_community_id']);

        $paymentSums = UnitAccount::entries()
            ->selectRaw('unit_id, MONTH(date) as month_number, SUM(amount) as total_amount')
            ->where('type', 'payment')
            ->whereYear('date', $year)
            ->when($communityId, function ($query) use ($communityId) {
                $query->whereHas('unit', function ($unitQuery) use ($communityId) {
                    $unitQuery->where('housing_community_id', $communityId);
                });
            })
            ->groupBy('unit_id')
            ->groupByRaw('MONTH(date)')
            ->get();

        $paymentsByUnitAndMonth = [];
        foreach ($paymentSums as $row) {
            $monthKey = sprintf('%02d', (int) $row->month_number);
            $paymentsByUnitAndMonth[(int) $row->unit_id][$monthKey] = (float) $row->total_amount;
        }

        $monthMap = $this->emptyMonthMap();
        $rows = [];

        foreach ($units as $unit) {
            $monthly = $this->emptyMonthMap();
            $total = 0.0;

            foreach ($monthly as $monthKey => $value) {
                $amount = (float) ($paymentsByUnitAndMonth[(int) $unit->id][$monthKey] ?? 0.0);
                $monthly[$monthKey] = $amount;
                $monthMap[$monthKey] += $amount;
                $total += $amount;
            }

            $rows[] = [
                'unit_id' => $unit->id,
                'unit_identifier' => $unit->identifier,
                'community_name' => optional($unit->housingCommunity)->name,
                'monthly' => $monthly,
                'total' => $total,
            ];
        }

        $months = collect(self::MONTH_LABELS)->map(function (string $label, int $index) {
            return [
                'key' => sprintf('%02d', $index + 1),
                'label' => $label,
            ];
        })->values();

        return response()->json([
            'data' => [
                'year' => $year,
                'months' => $months,
                'rows' => $rows,
                'totals' => [
                    'monthly' => $monthMap,
                    'total' => array_sum($monthMap),
                ],
            ],
        ]);
    }

    public function debitsByMonth(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
        ]);
        $year = (int) ($validated['year'] ?? now()->year);

        $transactions = BankTransaction::query()
            ->with('bankAccount:id,bank_name,account_number')
            ->where('direction', 'debit')
            ->whereYear('transaction_date', $year)
            ->orderBy('transaction_date')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => [
                'year' => $year,
                'transactions' => $transactions->map(function (BankTransaction $transaction): array {
                    $payload = is_array($transaction->raw_payload) ? $transaction->raw_payload : [];
                    $purpose = $payload['purpose'] ?? null;

                    return [
                        'id' => $transaction->id,
                        'month_number' => (int) optional($transaction->transaction_date)->format('n'),
                        'transaction_date' => optional($transaction->transaction_date)->toDateString(),
                        'bank_account_name' => $transaction->bankAccount
                            ? sprintf('%s - %s', (string) $transaction->bankAccount->bank_name, (string) $transaction->bankAccount->account_number)
                            : null,
                        'counterparty_name' => $transaction->counterparty_name,
                        'description' => is_string($purpose) && $purpose !== '' ? $purpose : $transaction->purpose_code,
                        'reference_number' => $transaction->reference_number,
                        'amount' => (float) $transaction->amount,
                    ];
                })->values(),
            ],
        ]);
    }

    public function unitOverview(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'unit_id' => ['required', 'exists:units,id'],
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
        ]);

        $unitId = (int) $validated['unit_id'];
        $year = isset($validated['year']) ? (int) $validated['year'] : null;

        $unit = Unit::query()
            ->with('housingCommunity:id,name')
            ->findOrFail($unitId, ['id', 'identifier', 'housing_community_id']);

        $summary = UnitLedger::getBalanceDetails($unitId);

        $statements = UnitBillingStatement::query()
            ->where('unit_id', $unitId)
            ->when($year !== null, fn ($query) => $query->where('period', 'like', sprintf('%04d-%%', $year)))
            ->orderByDesc('period')
            ->get();

        $payments = UnitAccount::entries()
            ->where('unit_id', $unitId)
            ->where('type', 'payment')
            ->when($year !== null, fn ($query) => $query->whereYear('date', $year))
            ->orderByDesc('date')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'data' => [
                'unit' => [
                    'id' => $unit->id,
                    'identifier' => $unit->identifier,
                    'community_name' => optional($unit->housingCommunity)->name,
                ],
                'year' => $year,
                'summary' => [
                    'total_charges' => (float) ($summary['total_charges'] ?? 0),
                    'total_payments' => (float) ($summary['total_payments'] ?? 0),
                    'current_balance' => (float) ($summary['current_balance'] ?? 0),
                ],
                'issued_statements' => $statements->map(fn (UnitBillingStatement $statement) => [
                    'id' => $statement->id,
                    'period' => $statement->period,
                    'period_label' => $statement->period_label,
                    'opening_balance' => (float) $statement->opening_balance,
                    'charges' => (float) $statement->charges,
                    'payments' => (float) $statement->payments,
                    'closing_balance' => (float) $statement->closing_balance,
                    'generated_at' => optional($statement->generated_at)->toDateString(),
                ])->values(),
                'payments' => $payments->map(fn (UnitLedger $entry) => [
                    'id' => $entry->id,
                    'date' => optional($entry->date)->toDateString(),
                    'description' => $entry->description,
                    'amount' => (float) $entry->amount,
                    'reference_type' => $entry->reference_type,
                    'reference_id' => $entry->reference_id,
                ])->values(),
            ],
        ]);
    }

    private function emptyMonthMap(): array
    {
        return [
            '01' => 0.0,
            '02' => 0.0,
            '03' => 0.0,
            '04' => 0.0,
            '05' => 0.0,
            '06' => 0.0,
            '07' => 0.0,
            '08' => 0.0,
            '09' => 0.0,
            '10' => 0.0,
            '11' => 0.0,
            '12' => 0.0,
        ];
    }

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup ovom endpoint-u.');
        }
    }
}
