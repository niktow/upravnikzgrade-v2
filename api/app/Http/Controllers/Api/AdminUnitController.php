<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HousingCommunity;
use App\Models\Unit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminUnitController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => [
                'communities' => HousingCommunity::query()->orderBy('name')->get(['id', 'name']),
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = (int) $request->query('per_page', 20);
        if ($perPage <= 0) {
            $perPage = 20;
        }

        $query = Unit::query()
            ->with(['housingCommunity:id,name', 'owners:id,full_name'])
            ->withAccountTotals()
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('identifier', 'like', "%{$search}%")
                        ->orWhere('type', 'like', "%{$search}%")
                        ->orWhereHas('owners', function ($ownerQuery) use ($search) {
                            $ownerQuery->where('full_name', 'like', "%{$search}%");
                        })
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        $items = $paginated->getCollection()->map(fn (Unit $unit) => $this->serializeUnit($unit));

        return response()->json([
            'data' => $items,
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

        $unit = Unit::create($validated);
        $unit->load(['housingCommunity:id,name', 'owners:id,full_name']);

        return response()->json([
            'message' => 'Jedinica je uspesno kreirana.',
            'data' => $this->serializeUnit($unit),
        ], 201);
    }

    public function show(Request $request, Unit $unit): JsonResponse
    {
        $this->authorizeAdmin($request);

        $unit->load(['housingCommunity:id,name', 'owners:id,full_name']);

        return response()->json([
            'data' => $this->serializeUnit($unit),
        ]);
    }

    public function update(Request $request, Unit $unit): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $unit->update($validated);
        $unit->load(['housingCommunity:id,name', 'owners:id,full_name']);

        return response()->json([
            'message' => 'Jedinica je uspesno azurirana.',
            'data' => $this->serializeUnit($unit),
        ]);
    }

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup admin units endpoint-u.');
        }
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'housing_community_id' => ['required', 'exists:housing_communities,id'],
            'identifier' => ['required', 'string', 'max:255'],
            'type' => ['required', Rule::in(['stan', 'lokal', 'garaza', 'ostava'])],
            'floor' => ['nullable', 'string', 'max:255'],
            'area' => ['nullable', 'numeric', 'min:0'],
            'occupant_count' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['required', 'boolean'],
            'notes' => ['nullable', 'string'],
        ]);
    }

    private function serializeUnit(Unit $unit): array
    {
        $charges = (float) ($unit->total_charges ?? 0);
        $payments = (float) ($unit->total_payments ?? 0);

        return [
            'id' => $unit->id,
            'housing_community_id' => $unit->housing_community_id,
            'identifier' => $unit->identifier,
            'type' => $unit->type,
            'floor' => $unit->floor,
            'is_active' => (bool) $unit->is_active,
            'area' => $unit->area !== null ? (float) $unit->area : null,
            'occupant_count' => $unit->occupant_count,
            'notes' => $unit->notes,
            'housing_community' => optional($unit->housingCommunity)->name,
            'owner_names' => $unit->relationLoaded('owners') ? $unit->owners->pluck('full_name')->values() : [],
            'current_balance' => $charges - $payments,
        ];
    }
}
