<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BankTransaction;
use App\Models\BankAccount;
use App\Models\Expense;
use App\Models\Owner;
use App\Models\Unit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminBankTransactionController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => [
                'bank_accounts' => BankAccount::query()
                    ->orderBy('bank_name')
                    ->orderBy('account_number')
                    ->get(['id', 'bank_name', 'account_number'])
                    ->map(fn (BankAccount $account) => [
                        'id' => $account->id,
                        'name' => sprintf('%s - %s', $account->bank_name, $account->account_number),
                    ]),
                'owners' => Owner::query()
                    ->whereNotNull('full_name')
                    ->orderBy('full_name')
                    ->get(['id', 'full_name'])
                    ->map(fn (Owner $owner) => [
                        'id' => $owner->id,
                        'name' => $owner->full_name,
                    ]),
                'units' => Unit::query()
                    ->with(['owners' => function ($query) {
                        $query
                            ->orderByRaw('CASE WHEN owner_unit.ends_at IS NULL THEN 0 ELSE 1 END')
                            ->orderByDesc('owner_unit.starts_at')
                            ->orderByDesc('owner_unit.id');
                    }])
                    ->whereNotNull('identifier')
                    ->orderBy('identifier')
                    ->get(['id', 'identifier'])
                    ->map(function (Unit $unit) {
                        $today = now()->toDateString();

                        $activeOwner = $unit->owners->first(function ($owner) use ($today) {
                            $startsAt = $owner->pivot->starts_at;
                            $endsAt = $owner->pivot->ends_at;

                            $startsOk = empty($startsAt) || (string) $startsAt <= $today;
                            $endsOk = empty($endsAt) || (string) $endsAt >= $today;

                            return $startsOk && $endsOk;
                        });

                        if (!$activeOwner) {
                            $activeOwner = $unit->owners->first();
                        }

                        return [
                            'id' => $unit->id,
                            'name' => $unit->identifier,
                            'owner_id' => $activeOwner ? $activeOwner->id : null,
                            'owner_name' => $activeOwner ? $activeOwner->full_name : null,
                        ];
                    }),
                'expenses' => Expense::query()
                    ->whereNotNull('description')
                    ->orderByDesc('id')
                    ->limit(200)
                    ->get(['id', 'description'])
                    ->map(fn (Expense $expense) => [
                        'id' => $expense->id,
                        'name' => sprintf('#%d %s', $expense->id, (string) $expense->description),
                    ]),
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'direction' => ['nullable', Rule::in(['credit', 'debit'])],
            'status' => ['nullable', Rule::in(['recorded', 'reconciled', 'pending'])],
            'bank_account_id' => ['nullable', 'integer', 'exists:bank_accounts,id'],
            'owner_id' => ['nullable', 'integer', 'exists:owners,id'],
            'unit_id' => ['nullable', 'integer', 'exists:units,id'],
            'unit_assignment' => ['nullable', Rule::in(['all', 'assigned', 'unassigned'])],
            'amount_min' => ['nullable', 'numeric', 'min:0'],
            'amount_max' => ['nullable', 'numeric', 'min:0'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'statement_number' => ['nullable', 'integer', 'min:0'],
            'statement_date' => ['nullable', 'date'],
            'source' => ['nullable', 'string', 'max:100'],
        ]);

        $search = trim((string) ($validated['search'] ?? ''));
        $perPage = (int) ($validated['per_page'] ?? 20);
        $direction = (string) ($validated['direction'] ?? '');
        $status = (string) ($validated['status'] ?? '');
        $bankAccountId = isset($validated['bank_account_id']) ? (int) $validated['bank_account_id'] : null;
        $ownerId = isset($validated['owner_id']) ? (int) $validated['owner_id'] : null;
        $unitId = isset($validated['unit_id']) ? (int) $validated['unit_id'] : null;
        $unitAssignment = (string) ($validated['unit_assignment'] ?? 'all');
        $amountMin = isset($validated['amount_min']) ? (float) $validated['amount_min'] : null;
        $amountMax = isset($validated['amount_max']) ? (float) $validated['amount_max'] : null;
        $dateFrom = isset($validated['date_from']) ? (string) $validated['date_from'] : null;
        $dateTo = isset($validated['date_to']) ? (string) $validated['date_to'] : null;
        $statementNumber = isset($validated['statement_number']) ? (int) $validated['statement_number'] : null;
        $statementDate = isset($validated['statement_date']) ? (string) $validated['statement_date'] : null;
        $source = trim((string) ($validated['source'] ?? ''));

        $query = BankTransaction::query()
            ->with([
                'bankAccount:id,account_number,bank_name',
                'owner:id,full_name',
                'unit:id,identifier',
                'expense:id,description',
            ])
            ->when($direction !== '', fn ($builder) => $builder->where('direction', $direction))
            ->when($status !== '', fn ($builder) => $builder->where('status', $status))
            ->when($bankAccountId !== null, fn ($builder) => $builder->where('bank_account_id', $bankAccountId))
            ->when($ownerId !== null, fn ($builder) => $builder->where('owner_id', $ownerId))
            ->when($unitId !== null, fn ($builder) => $builder->where('unit_id', $unitId))
            ->when($unitAssignment === 'assigned', fn ($builder) => $builder->whereNotNull('unit_id'))
            ->when($unitAssignment === 'unassigned', fn ($builder) => $builder->whereNull('unit_id'))
            ->when($amountMin !== null, fn ($builder) => $builder->where('amount', '>=', $amountMin))
            ->when($amountMax !== null, fn ($builder) => $builder->where('amount', '<=', $amountMax))
            ->when($dateFrom !== null, fn ($builder) => $builder->whereDate('transaction_date', '>=', $dateFrom))
            ->when($dateTo !== null, fn ($builder) => $builder->whereDate('transaction_date', '<=', $dateTo))
            ->when($source !== '', fn ($builder) => $builder->where('raw_payload->source', $source))
            ->when($statementNumber !== null, function ($builder) use ($statementNumber) {
                $builder->where(function ($subQuery) use ($statementNumber) {
                    $subQuery
                        ->where('raw_payload->statement_number', $statementNumber)
                        ->orWhere('raw_payload->statement_number', (string) $statementNumber);
                });
            })
            ->when($statementDate !== null, fn ($builder) => $builder->where('raw_payload->statement_date', $statementDate))
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('counterparty_name', 'like', "%{$search}%")
                        ->orWhere('reference_number', 'like', "%{$search}%")
                        ->orWhere('purpose_code', 'like', "%{$search}%")
                        ->orWhereHas('bankAccount', function ($accountQuery) use ($search) {
                            $accountQuery->where('account_number', 'like', "%{$search}%")
                                ->orWhere('bank_name', 'like', "%{$search}%");
                        })
                        ->orWhereHas('owner', function ($ownerQuery) use ($search) {
                            $ownerQuery->where('full_name', 'like', "%{$search}%");
                        })
                        ->orWhereHas('unit', function ($unitQuery) use ($search) {
                            $unitQuery->where('identifier', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('transaction_date')
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (BankTransaction $transaction) => $this->serializeTransaction($transaction)),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
                'search' => $search,
                'filters' => [
                    'direction' => $direction,
                    'status' => $status,
                    'bank_account_id' => $bankAccountId,
                    'owner_id' => $ownerId,
                    'unit_id' => $unitId,
                    'unit_assignment' => $unitAssignment,
                    'amount_min' => $amountMin,
                    'amount_max' => $amountMax,
                    'date_from' => $dateFrom,
                    'date_to' => $dateTo,
                    'statement_number' => $statementNumber,
                    'statement_date' => $statementDate,
                    'source' => $source,
                ],
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $transaction = BankTransaction::create($validated);
        $transaction->load(['bankAccount:id,account_number,bank_name', 'owner:id,full_name', 'unit:id,identifier', 'expense:id,description']);

        return response()->json([
            'message' => 'Transakcija je uspesno kreirana.',
            'data' => $this->serializeTransaction($transaction),
        ], 201);
    }

    public function show(Request $request, BankTransaction $bankTransaction): JsonResponse
    {
        $this->authorizeAdmin($request);

        $bankTransaction->load(['bankAccount:id,account_number,bank_name', 'owner:id,full_name', 'unit:id,identifier', 'expense:id,description']);

        return response()->json([
            'data' => $this->serializeTransaction($bankTransaction),
        ]);
    }

    public function update(Request $request, BankTransaction $bankTransaction): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $bankTransaction->update($validated);
        $bankTransaction->load(['bankAccount:id,account_number,bank_name', 'owner:id,full_name', 'unit:id,identifier', 'expense:id,description']);

        return response()->json([
            'message' => 'Transakcija je uspesno azurirana.',
            'data' => $this->serializeTransaction($bankTransaction),
        ]);
    }

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup ovom endpoint-u.');
        }
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'bank_account_id' => ['required', 'exists:bank_accounts,id'],
            'owner_id' => ['nullable', 'exists:owners,id'],
            'unit_id' => ['nullable', 'exists:units,id'],
            'expense_id' => ['nullable', 'exists:expenses,id'],
            'direction' => ['required', Rule::in(['credit', 'debit'])],
            'amount' => ['required', 'numeric', 'min:0'],
            'transaction_date' => ['required', 'date'],
            'value_date' => ['nullable', 'date'],
            'reference_number' => ['nullable', 'string', 'max:255'],
            'purpose_code' => ['nullable', 'string', 'max:255'],
            'counterparty_name' => ['nullable', 'string', 'max:255'],
            'status' => ['required', Rule::in(['recorded', 'reconciled', 'pending'])],
            'raw_payload' => ['nullable', 'array'],
        ]);
    }

    private function serializeTransaction(BankTransaction $transaction): array
    {
        $rawPayload = is_array($transaction->raw_payload) ? $transaction->raw_payload : [];

        $statementNumberRaw = $rawPayload['statement_number'] ?? null;
        $statementDateRaw = $rawPayload['statement_date'] ?? null;

        return [
            'id' => $transaction->id,
            'bank_account_id' => $transaction->bank_account_id,
            'owner_id' => $transaction->owner_id,
            'unit_id' => $transaction->unit_id,
            'expense_id' => $transaction->expense_id,
            'direction' => $transaction->direction,
            'amount' => (float) $transaction->amount,
            'transaction_date' => optional($transaction->transaction_date)->toDateString(),
            'value_date' => optional($transaction->value_date)->toDateString(),
            'reference_number' => $transaction->reference_number,
            'purpose_code' => $transaction->purpose_code,
            'counterparty_name' => $transaction->counterparty_name,
            'status' => $transaction->status,
            'raw_payload' => $rawPayload,
            'statement_number' => is_numeric((string) $statementNumberRaw) ? (int) $statementNumberRaw : null,
            'statement_date' => is_string($statementDateRaw) ? $statementDateRaw : null,
            'import_batch_key' => isset($rawPayload['import_batch_key']) ? (string) $rawPayload['import_batch_key'] : null,
            'source' => isset($rawPayload['source']) ? (string) $rawPayload['source'] : null,
            'bank_account_name' => $transaction->bankAccount ? sprintf('%s - %s', $transaction->bankAccount->bank_name, $transaction->bankAccount->account_number) : null,
            'owner_name' => optional($transaction->owner)->full_name,
            'unit_identifier' => optional($transaction->unit)->identifier,
            'expense_description' => optional($transaction->expense)->description,
            'updated_at' => optional($transaction->updated_at)->toISOString(),
        ];
    }
}
