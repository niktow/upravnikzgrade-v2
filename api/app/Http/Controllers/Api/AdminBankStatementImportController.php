<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BankAccount;
use App\Models\BankTransaction;
use App\Services\BankStatementParser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminBankStatementImportController extends Controller
{
    private BankStatementParser $parser;

    public function __construct(BankStatementParser $parser)
    {
        $this->parser = $parser;
    }

    /**
     * Parse a PDF bank statement and return structured transactions for preview.
     * No data is written to the database.
     *
     * POST /admin/bank-statements/preview
     * Form-data: file (PDF), bank_account_id (integer)
     */
    public function preview(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $request->validate([
            'file'            => ['required', 'file', 'mimes:pdf', 'max:10240'],
            'bank_account_id' => ['required', 'exists:bank_accounts,id'],
        ]);

        $bankAccountId = (int) $request->input('bank_account_id');
        $bankAccount   = BankAccount::findOrFail($bankAccountId);

        $tmpPath = $request->file('file')->store('izvodi-tmp', 'local');
        $fullPath = storage_path('app/' . $tmpPath);

        try {
            $parsed = $this->parser->parseFile($fullPath, $bankAccountId);
        } finally {
            @unlink($fullPath);
        }

        // Flag duplicates: check for existing transactions with same bank_account + date + amount + reference
        $transactions = $parsed['transactions'];
        foreach ($transactions as &$txn) {
            $txn['is_duplicate'] = $this->isDuplicate($bankAccountId, $txn);
        }
        unset($txn);

        return response()->json([
            'data' => [
                'statement_number' => $parsed['statement_number'],
                'statement_date'   => $parsed['statement_date'],
                'account_number'   => $parsed['account_number'],
                'bank_name'        => $parsed['bank_name'],
                'bank_account_id'  => $bankAccountId,
                'bank_account_name' => sprintf('%s - %s', $bankAccount->bank_name, $bankAccount->account_number),
                'previous_balance' => $parsed['previous_balance'],
                'new_balance'      => $parsed['new_balance'],
                'transactions'     => $transactions,
            ],
        ]);
    }

    /**
     * Import confirmed transactions from the admin's review.
     *
     * POST /admin/bank-statements/import
     * JSON body:
     *   bank_account_id: int
     *   transactions: array of {
     *     direction, amount, transaction_date, reference_number, purpose_code,
     *     counterparty_name, counterparty_account, purpose,
     *     unit_id (nullable — admin override or auto-matched),
     *     skip: bool (admin flagged to skip)
     *   }
     */
    public function import(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $request->validate([
            'bank_account_id'              => ['required', 'exists:bank_accounts,id'],
            'statement_number'             => ['nullable', 'integer'],
            'statement_date'               => ['nullable', 'date'],
            'previous_balance'             => ['nullable', 'numeric'],
            'new_balance'                  => ['nullable', 'numeric'],
            'transactions'                 => ['required', 'array', 'min:1'],
            'transactions.*.direction'     => ['required', 'in:credit,debit'],
            'transactions.*.amount'        => ['required', 'numeric', 'min:0'],
            'transactions.*.transaction_date' => ['required', 'date'],
            'transactions.*.owner_id'      => ['nullable', 'exists:owners,id'],
            'transactions.*.unit_id'       => ['nullable', 'exists:units,id'],
            'transactions.*.counterparty_name' => ['nullable', 'string', 'max:255'],
            'transactions.*.skip'          => ['sometimes', 'boolean'],
        ]);

        $bankAccountId = (int) $request->input('bank_account_id');
        $statementNumber = $request->input('statement_number');
        $statementDate = $request->input('statement_date');
        $previousBalance = $request->input('previous_balance');
        $newBalance = $request->input('new_balance');
        $incoming      = $request->input('transactions', []);
        $importBatchKey = uniqid('pdf-import-', true);
        $ownerByUnitCache = [];

        $imported   = 0;
        $skipped    = 0;
        $duplicates = 0;

        foreach ($incoming as $txn) {
            // Admin explicitly skipped
            if (!empty($txn['skip'])) {
                $skipped++;
                continue;
            }

            // Re-check duplicate in case state changed between preview and import
            if ($this->isDuplicate($bankAccountId, $txn)) {
                $duplicates++;
                continue;
            }

            $rawPayload = [
                'purpose'              => $txn['purpose'] ?? null,
                'counterparty_account' => $txn['counterparty_account'] ?? null,
                'source'               => 'pdf_import',
                'statement_number'     => $statementNumber,
                'statement_date'       => $statementDate,
                'previous_balance'     => $previousBalance,
                'new_balance'          => $newBalance,
                'import_batch_key'     => $importBatchKey,
            ];

            $resolvedUnitId = isset($txn['unit_id']) && $txn['unit_id'] ? (int) $txn['unit_id'] : null;
            $resolvedOwnerId = isset($txn['owner_id']) && $txn['owner_id'] ? (int) $txn['owner_id'] : null;
            $resolvedCounterpartyName = isset($txn['counterparty_name']) ? trim((string) $txn['counterparty_name']) : '';

            if ($resolvedCounterpartyName === '') {
                $autoCounterparty = $this->resolveAutoCounterpartyName($txn);
                if ($autoCounterparty !== null) {
                    $resolvedCounterpartyName = $autoCounterparty;
                }
            }

            if ($resolvedOwnerId === null && $resolvedUnitId !== null) {
                $cacheKey = sprintf('%d|%s', $resolvedUnitId, (string) ($txn['transaction_date'] ?? ''));
                if (!array_key_exists($cacheKey, $ownerByUnitCache)) {
                    $ownerByUnitCache[$cacheKey] = $this->resolveOwnerIdForUnit(
                        $resolvedUnitId,
                        isset($txn['transaction_date']) ? (string) $txn['transaction_date'] : null
                    );
                }

                $resolvedOwnerId = $ownerByUnitCache[$cacheKey];
            }

            BankTransaction::create([
                'bank_account_id'  => $bankAccountId,
                'owner_id'         => $resolvedOwnerId,
                'unit_id'          => $resolvedUnitId,
                'direction'        => $txn['direction'],
                'amount'           => $txn['amount'],
                'transaction_date' => $txn['transaction_date'],
                'reference_number' => $txn['reference_number'] ?? null,
                'purpose_code'     => $txn['purpose_code'] ?? null,
                'counterparty_name' => $resolvedCounterpartyName !== '' ? $resolvedCounterpartyName : null,
                'status'           => 'recorded',
                'raw_payload'      => $rawPayload,
            ]);

            $imported++;
        }

        return response()->json([
            'message' => sprintf(
                'Uvoz završen: %d uvezeno, %d preskočeno, %d duplikata.',
                $imported,
                $skipped,
                $duplicates
            ),
            'data' => [
                'imported'   => $imported,
                'skipped'    => $skipped,
                'duplicates' => $duplicates,
            ],
        ]);
    }

    public function manual(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'bank_account_id' => ['required', 'exists:bank_accounts,id'],
            'statement_number' => ['nullable', 'integer', 'min:0'],
            'statement_date' => ['required', 'date'],
            'previous_balance' => ['nullable', 'numeric'],
            'new_balance' => ['nullable', 'numeric'],
            'transactions' => ['required', 'array', 'min:1'],
            'transactions.*.direction' => ['required', 'in:credit,debit'],
            'transactions.*.amount' => ['required', 'numeric', 'min:0.01'],
            'transactions.*.transaction_date' => ['required', 'date'],
            'transactions.*.value_date' => ['nullable', 'date'],
            'transactions.*.owner_id' => ['nullable', 'exists:owners,id'],
            'transactions.*.unit_id' => ['nullable', 'exists:units,id'],
            'transactions.*.reference_number' => ['nullable', 'string', 'max:255'],
            'transactions.*.purpose_code' => ['nullable', 'string', 'max:255'],
            'transactions.*.counterparty_name' => ['nullable', 'string', 'max:255'],
        ]);

        $batchKey = uniqid('manual-entry-', true);
        $transactions = DB::transaction(function () use ($validated, $batchKey): int {
            foreach ($validated['transactions'] as $transaction) {
                BankTransaction::create([
                    'bank_account_id' => $validated['bank_account_id'],
                    'owner_id' => $transaction['owner_id'] ?? null,
                    'unit_id' => $transaction['unit_id'] ?? null,
                    'direction' => $transaction['direction'],
                    'amount' => $transaction['amount'],
                    'transaction_date' => $transaction['transaction_date'],
                    'value_date' => $transaction['value_date'] ?? null,
                    'reference_number' => $transaction['reference_number'] ?? null,
                    'purpose_code' => $transaction['purpose_code'] ?? null,
                    'counterparty_name' => $transaction['counterparty_name'] ?? null,
                    'status' => 'recorded',
                    'raw_payload' => [
                        'source' => 'manual_entry',
                        'statement_number' => $validated['statement_number'] ?? null,
                        'statement_date' => $validated['statement_date'],
                        'previous_balance' => $validated['previous_balance'] ?? null,
                        'new_balance' => $validated['new_balance'] ?? null,
                        'import_batch_key' => $batchKey,
                    ],
                ]);
            }

            return count($validated['transactions']);
        });

        return response()->json([
            'message' => 'Izvod je uspešno sačuvan.',
            'data' => ['imported' => $transactions],
        ], 201);
    }

    public function showManual(Request $request, string $batchKey): JsonResponse
    {
        $this->authorizeAdmin($request);

        $transaction = $this->manualStatementQuery($batchKey)
            ->with('bankAccount:id,bank_name,account_number')
            ->firstOrFail();
        $payload = is_array($transaction->raw_payload) ? $transaction->raw_payload : [];

        return response()->json([
            'data' => [
                'bank_account_id' => $transaction->bank_account_id,
                'bank_account_name' => $transaction->bankAccount
                    ? sprintf('%s - %s', $transaction->bankAccount->bank_name, $transaction->bankAccount->account_number)
                    : null,
                'statement_number' => $payload['statement_number'] ?? null,
                'statement_date' => $payload['statement_date'] ?? null,
                'previous_balance' => $payload['previous_balance'] ?? null,
                'new_balance' => $payload['new_balance'] ?? null,
            ],
        ]);
    }

    public function appendManualTransaction(Request $request, string $batchKey): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'direction' => ['required', 'in:credit,debit'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'transaction_date' => ['required', 'date'],
            'value_date' => ['nullable', 'date'],
            'owner_id' => ['nullable', 'exists:owners,id'],
            'unit_id' => ['nullable', 'exists:units,id'],
            'reference_number' => ['nullable', 'string', 'max:255'],
            'purpose_code' => ['nullable', 'string', 'max:255'],
            'counterparty_name' => ['nullable', 'string', 'max:255'],
        ]);

        $transaction = DB::transaction(function () use ($batchKey, $validated): BankTransaction {
            $statement = $this->manualStatementQuery($batchKey)->lockForUpdate()->firstOrFail();
            $payload = is_array($statement->raw_payload) ? $statement->raw_payload : [];

            return BankTransaction::create([
                'bank_account_id' => $statement->bank_account_id,
                'owner_id' => $validated['owner_id'] ?? null,
                'unit_id' => $validated['unit_id'] ?? null,
                'direction' => $validated['direction'],
                'amount' => $validated['amount'],
                'transaction_date' => $validated['transaction_date'],
                'value_date' => $validated['value_date'] ?? null,
                'reference_number' => $validated['reference_number'] ?? null,
                'purpose_code' => $validated['purpose_code'] ?? null,
                'counterparty_name' => $validated['counterparty_name'] ?? null,
                'status' => 'recorded',
                'raw_payload' => $payload,
            ]);
        });

        return response()->json([
            'message' => 'Stavka je dodata u izvod.',
            'data' => ['id' => $transaction->id],
        ], 201);
    }

    private function manualStatementQuery(string $batchKey): Builder
    {
        return BankTransaction::query()
            ->where('raw_payload->source', 'manual_entry')
            ->where('raw_payload->import_batch_key', $batchKey);
    }

    // -----------------------------------------------------------------------

    private function isDuplicate(int $bankAccountId, array $txn): bool
    {
        $query = BankTransaction::where('bank_account_id', $bankAccountId)
            ->where('direction', $txn['direction'])
            ->where('amount', $txn['amount'])
            ->where('transaction_date', $txn['transaction_date']);

        if (!empty($txn['reference_number'])) {
            $query->where('reference_number', $txn['reference_number']);
        }

        return $query->exists();
    }

    private function resolveOwnerIdForUnit(int $unitId, ?string $transactionDate): ?int
    {
        $query = DB::table('owner_unit')
            ->where('unit_id', $unitId);

        if (!empty($transactionDate)) {
            $query
                ->where(function ($dateQuery) use ($transactionDate) {
                    $dateQuery->whereNull('starts_at')
                        ->orWhereDate('starts_at', '<=', $transactionDate);
                })
                ->where(function ($dateQuery) use ($transactionDate) {
                    $dateQuery->whereNull('ends_at')
                        ->orWhereDate('ends_at', '>=', $transactionDate);
                });
        }

        $ownerId = (clone $query)
            ->orderByRaw('CASE WHEN starts_at IS NULL THEN 1 ELSE 0 END')
            ->orderByDesc('starts_at')
            ->orderByDesc('id')
            ->value('owner_id');

        if ($ownerId !== null) {
            return (int) $ownerId;
        }

        $fallbackOwnerId = DB::table('owner_unit')
            ->where('unit_id', $unitId)
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->value('owner_id');

        return $fallbackOwnerId !== null ? (int) $fallbackOwnerId : null;
    }

    private function resolveAutoCounterpartyName(array $txn): ?string
    {
        $direction = isset($txn['direction']) ? (string) $txn['direction'] : '';
        if ($direction !== 'debit') {
            return null;
        }

        $amount = isset($txn['amount']) ? (float) $txn['amount'] : 0.0;
        if (abs($amount - 120.0) < 0.01 || abs($amount - 240.0) < 0.01) {
            return 'Provizija';
        }

        if (abs($amount - 490.0) < 0.01) {
            return 'Naknada za korišcenje paketa';
        }

        return null;
    }

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup ovom endpoint-u.');
        }
    }
}
