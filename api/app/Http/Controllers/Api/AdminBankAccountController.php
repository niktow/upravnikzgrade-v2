<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BankAccount;
use App\Models\HousingCommunity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminBankAccountController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = BankAccount::query()
            ->with(['housingCommunity:id,name'])
            ->withCount('transactions')
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('bank_name', 'like', "%{$search}%")
                        ->orWhere('account_number', 'like', "%{$search}%")
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        $items = $paginated->getCollection()->map(fn (BankAccount $account) => $this->serializeAccount($account));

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
        $account = BankAccount::create($validated);
        $account->load(['housingCommunity:id,name'])->loadCount('transactions');

        return response()->json([
            'message' => 'Bankovni racun je uspesno kreiran.',
            'data' => $this->serializeAccount($account),
        ], 201);
    }

    public function show(Request $request, BankAccount $bankAccount): JsonResponse
    {
        $this->authorizeAdmin($request);
        $bankAccount->load(['housingCommunity:id,name'])->loadCount('transactions');

        return response()->json([
            'data' => $this->serializeAccount($bankAccount),
        ]);
    }

    public function update(Request $request, BankAccount $bankAccount): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);
        $bankAccount->update($validated);
        $bankAccount->load(['housingCommunity:id,name'])->loadCount('transactions');

        return response()->json([
            'message' => 'Bankovni racun je uspesno azuriran.',
            'data' => $this->serializeAccount($bankAccount),
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $communities = HousingCommunity::query()->select(['id', 'name'])->orderBy('name')->get();

        return response()->json([
            'data' => [
                'communities' => $communities,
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
            'bank_name' => ['required', 'string', 'max:255'],
            'account_number' => ['required', 'string', 'max:255'],
            'currency' => ['required', Rule::in(['RSD', 'EUR', 'USD'])],
            'opening_balance' => ['required', 'numeric'],
            'current_balance' => ['required', 'numeric'],
            'metadata' => ['nullable', 'array'],
        ]);
    }

    private function serializeAccount(BankAccount $account): array
    {
        return [
            'id' => $account->id,
            'housing_community_id' => $account->housing_community_id,
            'bank_name' => $account->bank_name,
            'account_number' => $account->account_number,
            'currency' => $account->currency,
            'opening_balance' => (float) $account->opening_balance,
            'current_balance' => (float) $account->current_balance,
            'metadata' => $account->metadata,
            'housing_community_name' => optional($account->housingCommunity)->name,
            'transactions_count' => $account->transactions_count,
            'updated_at' => optional($account->updated_at)->toISOString(),
        ];
    }
}
