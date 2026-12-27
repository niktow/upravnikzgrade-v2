<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HousingCommunity;
use App\Models\UnitTypePricing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminUnitTypePricingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = UnitTypePricing::query()
            ->with(['housingCommunity:id,name'])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('unit_type', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%")
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        $items = $paginated->getCollection()->map(fn (UnitTypePricing $pricing) => $this->serializePricing($pricing));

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
        $pricing = UnitTypePricing::create($validated);
        $pricing->load(['housingCommunity:id,name']);

        return response()->json([
            'message' => 'Stavka cenovnika je uspesno kreirana.',
            'data' => $this->serializePricing($pricing),
        ], 201);
    }

    public function show(Request $request, UnitTypePricing $unitTypePricing): JsonResponse
    {
        $this->authorizeAdmin($request);
        $unitTypePricing->load(['housingCommunity:id,name']);

        return response()->json([
            'data' => $this->serializePricing($unitTypePricing),
        ]);
    }

    public function update(Request $request, UnitTypePricing $unitTypePricing): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);
        $unitTypePricing->update($validated);
        $unitTypePricing->load(['housingCommunity:id,name']);

        return response()->json([
            'message' => 'Stavka cenovnika je uspesno azurirana.',
            'data' => $this->serializePricing($unitTypePricing),
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $communities = HousingCommunity::query()->select(['id', 'name'])->orderBy('name')->get();

        return response()->json([
            'data' => [
                'communities' => $communities,
                'unit_types' => UnitTypePricing::getUnitTypes(),
            ],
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
            'housing_community_id' => ['nullable', 'exists:housing_communities,id'],
            'unit_type' => ['required', 'in:stan,lokal,garaza,ostava'],
            'monthly_fee' => ['required', 'numeric', 'min:0'],
            'fee_per_sqm' => ['nullable', 'numeric', 'min:0'],
            'description' => ['nullable', 'string', 'max:255'],
            'is_active' => ['required', 'boolean'],
            'valid_from' => ['nullable', 'date'],
            'valid_until' => ['nullable', 'date'],
        ]);
    }

    private function serializePricing(UnitTypePricing $pricing): array
    {
        return [
            'id' => $pricing->id,
            'housing_community_id' => $pricing->housing_community_id,
            'unit_type' => $pricing->unit_type,
            'monthly_fee' => (float) $pricing->monthly_fee,
            'fee_per_sqm' => $pricing->fee_per_sqm !== null ? (float) $pricing->fee_per_sqm : null,
            'description' => $pricing->description,
            'is_active' => (bool) $pricing->is_active,
            'valid_from' => optional($pricing->valid_from)->toDateString(),
            'valid_until' => optional($pricing->valid_until)->toDateString(),
            'housing_community_name' => optional($pricing->housingCommunity)->name,
            'updated_at' => optional($pricing->updated_at)->toISOString(),
        ];
    }
}
