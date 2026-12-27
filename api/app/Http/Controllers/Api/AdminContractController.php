<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Contract;
use App\Models\HousingCommunity;
use App\Models\Vendor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminContractController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = Contract::query()
            ->with(['vendor:id,name', 'housingCommunity:id,name'])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('title', 'like', "%{$search}%")
                        ->orWhereHas('vendor', function ($vendorQuery) use ($search) {
                            $vendorQuery->where('name', 'like', "%{$search}%");
                        })
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        $items = $paginated->getCollection()->map(fn (Contract $contract) => $this->serializeContract($contract));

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

        $contract = Contract::create($validated);
        $contract->load(['vendor:id,name', 'housingCommunity:id,name']);

        return response()->json([
            'message' => 'Ugovor je uspesno kreiran.',
            'data' => $this->serializeContract($contract),
        ], 201);
    }

    public function show(Request $request, Contract $contract): JsonResponse
    {
        $this->authorizeAdmin($request);
        $contract->load(['vendor:id,name', 'housingCommunity:id,name']);

        return response()->json([
            'data' => $this->serializeContract($contract),
        ]);
    }

    public function update(Request $request, Contract $contract): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $contract->update($validated);
        $contract->load(['vendor:id,name', 'housingCommunity:id,name']);

        return response()->json([
            'message' => 'Ugovor je uspesno azuriran.',
            'data' => $this->serializeContract($contract),
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $communities = HousingCommunity::query()->select(['id', 'name'])->orderBy('name')->get();
        $vendors = Vendor::query()->select(['id', 'name'])->orderBy('name')->get();

        return response()->json([
            'data' => [
                'communities' => $communities,
                'vendors' => $vendors,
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
            'housing_community_id' => ['required', 'exists:housing_communities,id'],
            'vendor_id' => ['required', 'exists:vendors,id'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'amount' => ['nullable', 'numeric', 'min:0'],
            'payment_interval' => ['nullable', Rule::in(['monthly', 'quarterly', 'yearly', 'one_time'])],
            'status' => ['required', Rule::in(['draft', 'active', 'expired', 'cancelled'])],
        ]);
    }

    private function serializeContract(Contract $contract): array
    {
        return [
            'id' => $contract->id,
            'housing_community_id' => $contract->housing_community_id,
            'vendor_id' => $contract->vendor_id,
            'title' => $contract->title,
            'description' => $contract->description,
            'start_date' => optional($contract->start_date)->toDateString(),
            'end_date' => optional($contract->end_date)->toDateString(),
            'amount' => $contract->amount !== null ? (float) $contract->amount : null,
            'payment_interval' => $contract->payment_interval,
            'status' => $contract->status,
            'vendor_name' => optional($contract->vendor)->name,
            'housing_community_name' => optional($contract->housingCommunity)->name,
            'updated_at' => optional($contract->updated_at)->toISOString(),
        ];
    }
}
