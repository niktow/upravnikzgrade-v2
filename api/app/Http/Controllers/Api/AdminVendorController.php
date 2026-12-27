<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Vendor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminVendorController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = Vendor::query()
            ->withCount('contracts')
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('tax_number', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->orderBy('name');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (Vendor $vendor) => $this->serializeVendor($vendor)),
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

        $vendor = Vendor::create($validated);
        $vendor->loadCount('contracts');

        return response()->json([
            'message' => 'Dobavljac je uspesno kreiran.',
            'data' => $this->serializeVendor($vendor),
        ], 201);
    }

    public function show(Request $request, Vendor $vendor): JsonResponse
    {
        $this->authorizeAdmin($request);

        $vendor->loadCount('contracts');

        return response()->json([
            'data' => $this->serializeVendor($vendor),
        ]);
    }

    public function update(Request $request, Vendor $vendor): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $vendor->update($validated);
        $vendor->loadCount('contracts');

        return response()->json([
            'message' => 'Dobavljac je uspesno azuriran.',
            'data' => $this->serializeVendor($vendor),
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
            'type' => ['required', Rule::in(['company', 'individual'])],
            'tax_number' => ['nullable', 'string', 'max:255'],
            'registration_number' => ['nullable', 'string', 'max:255'],
            'contact_name' => ['nullable', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:255'],
            'bank_account' => ['nullable', 'string', 'max:255'],
            'bank_name' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string'],
            'status' => ['required', Rule::in(['active', 'inactive'])],
        ]);
    }

    private function serializeVendor(Vendor $vendor): array
    {
        return [
            'id' => $vendor->id,
            'name' => $vendor->name,
            'type' => $vendor->type,
            'tax_number' => $vendor->tax_number,
            'registration_number' => $vendor->registration_number,
            'contact_name' => $vendor->contact_name,
            'email' => $vendor->email,
            'phone' => $vendor->phone,
            'address' => $vendor->address,
            'bank_account' => $vendor->bank_account,
            'bank_name' => $vendor->bank_name,
            'notes' => $vendor->notes,
            'status' => $vendor->status,
            'contracts_count' => (int) ($vendor->contracts_count ?? 0),
            'updated_at' => optional($vendor->updated_at)->toISOString(),
        ];
    }
}
