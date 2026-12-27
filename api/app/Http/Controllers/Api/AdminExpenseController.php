<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminExpenseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = Expense::query()
            ->with([
                'housingCommunity:id,name',
                'category:id,name',
                'contract:id,title',
                'unit:id,identifier',
            ])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('description', 'like', "%{$search}%")
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        })
                        ->orWhereHas('category', function ($categoryQuery) use ($search) {
                            $categoryQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        $items = $paginated->getCollection()->map(fn (Expense $expense) => $this->serializeExpense($expense));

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

        $expense = Expense::create($validated);
        $expense->load(['housingCommunity:id,name', 'category:id,name', 'contract:id,title', 'unit:id,identifier']);

        return response()->json([
            'message' => 'Trosak je uspesno kreiran.',
            'data' => $this->serializeExpense($expense),
        ], 201);
    }

    public function show(Request $request, Expense $expense): JsonResponse
    {
        $this->authorizeAdmin($request);
        $expense->load(['housingCommunity:id,name', 'category:id,name', 'contract:id,title', 'unit:id,identifier']);

        return response()->json([
            'data' => $this->serializeExpense($expense),
        ]);
    }

    public function update(Request $request, Expense $expense): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $expense->update($validated);
        $expense->load(['housingCommunity:id,name', 'category:id,name', 'contract:id,title', 'unit:id,identifier']);

        return response()->json([
            'message' => 'Trosak je uspesno azuriran.',
            'data' => $this->serializeExpense($expense),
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
            'expense_category_id' => ['required', 'exists:expense_categories,id'],
            'contract_id' => ['nullable', 'exists:contracts,id'],
            'unit_id' => ['nullable', 'exists:units,id'],
            'type' => ['required', Rule::in(['one_time', 'recurring'])],
            'status' => ['required', Rule::in(['pending', 'approved', 'paid', 'cancelled'])],
            'amount' => ['required', 'numeric', 'min:0'],
            'incurred_on' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'description' => ['nullable', 'string'],
        ]);
    }

    private function serializeExpense(Expense $expense): array
    {
        return [
            'id' => $expense->id,
            'housing_community_id' => $expense->housing_community_id,
            'expense_category_id' => $expense->expense_category_id,
            'contract_id' => $expense->contract_id,
            'unit_id' => $expense->unit_id,
            'type' => $expense->type,
            'status' => $expense->status,
            'amount' => (float) $expense->amount,
            'incurred_on' => optional($expense->incurred_on)->toDateString(),
            'due_date' => optional($expense->due_date)->toDateString(),
            'description' => $expense->description,
            'housing_community_name' => optional($expense->housingCommunity)->name,
            'category_name' => optional($expense->category)->name,
            'contract_title' => optional($expense->contract)->title,
            'unit_identifier' => optional($expense->unit)->identifier,
            'updated_at' => optional($expense->updated_at)->toISOString(),
        ];
    }
}
