<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HousingCommunity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminHousingCommunityController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = HousingCommunity::query()
            ->withCount('units')
            ->with('proposals')
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('city', 'like', "%{$search}%")
                        ->orWhere('address_line', 'like', "%{$search}%")
                        ->orWhere('registry_number', 'like', "%{$search}%")
                        ->orWhere('tax_id', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        $items = $paginated->getCollection()->map(fn (HousingCommunity $community) => $this->serializeCommunity($community));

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
        $proposals = $validated['proposals'] ?? [];
        unset($validated['proposals']);

        $community = DB::transaction(function () use ($validated, $proposals) {
            $community = HousingCommunity::create($validated);
            $this->replaceProposals($community, $proposals);

            return $community;
        });
        $community->loadCount('units');
        $community->load('proposals');

        return response()->json([
            'message' => 'Stambena zajednica je uspesno kreirana.',
            'data' => $this->serializeCommunity($community),
        ], 201);
    }

    public function show(Request $request, HousingCommunity $housingCommunity): JsonResponse
    {
        $this->authorizeAdmin($request);
        $housingCommunity->loadCount('units')->load('proposals');

        return response()->json([
            'data' => $this->serializeCommunity($housingCommunity),
        ]);
    }

    public function update(Request $request, HousingCommunity $housingCommunity): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);
        $hasProposals = array_key_exists('proposals', $validated);
        $proposals = $validated['proposals'] ?? [];
        unset($validated['proposals']);

        DB::transaction(function () use ($housingCommunity, $validated, $hasProposals, $proposals) {
            $housingCommunity->update($validated);
            if ($hasProposals) {
                $this->replaceProposals($housingCommunity, $proposals);
            }
        });
        $housingCommunity->loadCount('units')->load('proposals');

        return response()->json([
            'message' => 'Stambena zajednica je uspesno azurirana.',
            'data' => $this->serializeCommunity($housingCommunity),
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
            'name' => ['required', 'string', 'max:255'],
            'address_line' => ['required', 'string', 'max:255'],
            'city' => ['required', 'string', 'max:255'],
            'postal_code' => ['nullable', 'string', 'max:12'],
            'registry_number' => ['nullable', 'string', 'max:255'],
            'tax_id' => ['nullable', 'string', 'max:255'],
            'bank_account_number' => ['nullable', 'string', 'max:255'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:255'],
            'manager_name' => ['nullable', 'string', 'max:255'],
            'manager_phone' => ['nullable', 'string', 'max:255'],
            'manager_email' => ['nullable', 'email', 'max:255'],
            'established_at' => ['nullable', 'date'],
            'status' => ['required', Rule::in(['active', 'draft', 'suspended'])],
            'metadata' => ['nullable', 'array'],
            'proposals' => ['sometimes', 'array', 'max:30'],
            'proposals.*' => ['required', 'string', 'max:255'],
        ]);
    }

    private function replaceProposals(HousingCommunity $community, array $proposals): void
    {
        $community->proposals()->delete();

        foreach (array_values($proposals) as $position => $title) {
            $community->proposals()->create([
                'title' => trim($title),
                'position' => $position,
            ]);
        }
    }

    private function serializeCommunity(HousingCommunity $community): array
    {
        return [
            'id' => $community->id,
            'name' => $community->name,
            'address_line' => $community->address_line,
            'city' => $community->city,
            'postal_code' => $community->postal_code,
            'registry_number' => $community->registry_number,
            'tax_id' => $community->tax_id,
            'bank_account_number' => $community->bank_account_number,
            'contact_email' => $community->contact_email,
            'contact_phone' => $community->contact_phone,
            'manager_name' => $community->manager_name,
            'manager_phone' => $community->manager_phone,
            'manager_email' => $community->manager_email,
            'established_at' => optional($community->established_at)->toDateString(),
            'status' => $community->status,
            'metadata' => $community->metadata,
            'proposals' => $community->proposals->map(fn ($proposal) => $proposal->title)->values(),
            'units_count' => $community->units_count,
            'updated_at' => optional($community->updated_at)->toISOString(),
        ];
    }
}
