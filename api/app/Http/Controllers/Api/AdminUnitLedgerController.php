<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Unit;
use App\Models\UnitLedger;
use App\Services\UnitAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminUnitLedgerController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $units = Unit::query()
            ->with('housingCommunity:id,name')
            ->orderBy('identifier')
            ->get(['id', 'identifier', 'housing_community_id'])
            ->map(fn (Unit $unit) => [
                'id' => $unit->id,
                'name' => sprintf('%s - %s', (string) $unit->identifier, (string) optional($unit->housingCommunity)->name),
            ]);

        return response()->json([
            'data' => [
                'units' => $units,
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $request->validate([
            'unit_id' => ['nullable', 'integer', 'exists:units,id'],
        ]);
        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = UnitAccount::entries()
            ->with(['unit:id,identifier,housing_community_id', 'unit.housingCommunity:id,name'])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('description', 'like', "%{$search}%")
                        ->orWhere('period', 'like', "%{$search}%")
                        ->orWhereHas('unit', function ($unitQuery) use ($search) {
                            $unitQuery->where('identifier', 'like', "%{$search}%")
                                ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                                    $communityQuery->where('name', 'like', "%{$search}%");
                                });
                        });
                });
            })
            ->when($request->filled('unit_id'), fn ($query) => $query->where('unit_id', $request->integer('unit_id')))
            ->orderBy('date')
            ->orderBy('source')
            ->orderBy('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (UnitLedger $entry) => $this->serializeEntry($entry)),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $entry = UnitLedger::create($validated);
        $entry->load(['unit:id,identifier,housing_community_id', 'unit.housingCommunity:id,name']);

        return response()->json([
            'message' => 'Stavka kartice je uspesno kreirana.',
            'data' => $this->serializeEntry($entry),
        ], 201);
    }

    public function show(Request $request, UnitLedger $unitLedger): JsonResponse
    {
        $this->authorizeAdmin($request);
        abort_if(in_array($unitLedger->reference_type, ['bank_transaction', 'billing_statement']), 422, 'Automatske kopije se vise ne koriste. Izmenite izvorni racun ili transakciju.');

        $unitLedger->load(['unit:id,identifier,housing_community_id', 'unit.housingCommunity:id,name']);

        return response()->json([
            'data' => $this->serializeEntry($unitLedger),
        ]);
    }

    public function update(Request $request, UnitLedger $unitLedger): JsonResponse
    {
        $this->authorizeAdmin($request);
        abort_if(in_array($unitLedger->reference_type, ['bank_transaction', 'billing_statement']), 422, 'Automatske kopije se vise ne koriste. Izmenite izvorni racun ili transakciju.');

        $validated = $this->validatePayload($request);

        $unitLedger->update($validated);
        $unitLedger->load(['unit:id,identifier,housing_community_id', 'unit.housingCommunity:id,name']);

        return response()->json([
            'message' => 'Stavka kartice je uspesno azurirana.',
            'data' => $this->serializeEntry($unitLedger),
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
            'unit_id' => ['required', 'exists:units,id'],
            'date' => ['required', 'date'],
            'type' => ['required', Rule::in(['charge', 'payment'])],
            'description' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:0'],
            'period' => ['nullable', 'regex:/^\\d{4}-\\d{2}$/'],
            'reference_type' => ['nullable', 'string', 'max:100', Rule::notIn(['bank_transaction', 'billing_statement'])],
            'reference_id' => ['nullable', 'integer'],
        ]);
    }

    private function serializeEntry(UnitLedger $entry): array
    {
        return [
            'id' => $entry->id,
            'source' => $entry->source ?? 'manual',
            'balance' => isset($entry->balance) ? (float) $entry->balance : null,
            'unit_id' => $entry->unit_id,
            'date' => optional($entry->date)->toDateString(),
            'type' => $entry->type,
            'description' => $entry->description,
            'amount' => (float) $entry->amount,
            'period' => $entry->period,
            'reference_type' => $entry->reference_type,
            'reference_id' => $entry->reference_id,
            'unit_identifier' => optional($entry->unit)->identifier,
            'housing_community_name' => optional(optional($entry->unit)->housingCommunity)->name,
            'updated_at' => optional($entry->updated_at)->toISOString(),
        ];
    }
}
