<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Owner;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminOwnerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = Owner::query()
            ->withCount('units')
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('full_name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('national_id', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        $items = $paginated->getCollection()->map(fn (Owner $owner) => $this->serializeOwner($owner));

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

        $owner = Owner::create($validated);
        $owner->loadCount('units');

        return response()->json([
            'message' => 'Vlasnik je uspesno kreiran.',
            'data' => $this->serializeOwner($owner),
        ], 201);
    }

    public function show(Request $request, Owner $owner): JsonResponse
    {
        $this->authorizeAdmin($request);
        $owner->loadCount('units');

        return response()->json([
            'data' => $this->serializeOwner($owner),
        ]);
    }

    public function update(Request $request, Owner $owner): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $owner->update($validated);
        $owner->loadCount('units');

        return response()->json([
            'message' => 'Vlasnik je uspesno azuriran.',
            'data' => $this->serializeOwner($owner),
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
            'full_name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:255'],
            'national_id' => ['nullable', 'string', 'max:32'],
            'date_of_birth' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);
    }

    private function serializeOwner(Owner $owner): array
    {
        return [
            'id' => $owner->id,
            'full_name' => $owner->full_name,
            'email' => $owner->email,
            'phone' => $owner->phone,
            'address' => $owner->address,
            'national_id' => $owner->national_id,
            'date_of_birth' => optional($owner->date_of_birth)->toDateString(),
            'notes' => $owner->notes,
            'units_count' => $owner->units_count,
            'has_account' => User::where('owner_id', $owner->id)->exists(),
            'updated_at' => optional($owner->updated_at)->toISOString(),
        ];
    }
}
