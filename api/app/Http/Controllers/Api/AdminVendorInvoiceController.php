<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\HousingCommunity;
use App\Models\Vendor;
use App\Models\VendorInvoice;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminVendorInvoiceController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => [
                'vendors' => Vendor::query()->orderBy('name')->get(['id', 'name']),
                'communities' => HousingCommunity::query()->orderBy('name')->get(['id', 'name']),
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

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = VendorInvoice::query()
            ->with([
                'vendor:id,name',
                'housingCommunity:id,name',
                'expense:id,description',
            ])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('invoice_number', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%")
                        ->orWhereHas('vendor', function ($vendorQuery) use ($search) {
                            $vendorQuery->where('name', 'like', "%{$search}%");
                        })
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('invoice_date')
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (VendorInvoice $invoice) => $this->serializeInvoice($invoice)),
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

        $invoice = VendorInvoice::create($validated);
        $invoice->load(['vendor:id,name', 'housingCommunity:id,name', 'expense:id,description']);

        return response()->json([
            'message' => 'Pristigli racun je uspesno kreiran.',
            'data' => $this->serializeInvoice($invoice),
        ], 201);
    }

    public function show(Request $request, VendorInvoice $vendorInvoice): JsonResponse
    {
        $this->authorizeAdmin($request);

        $vendorInvoice->load(['vendor:id,name', 'housingCommunity:id,name', 'expense:id,description']);

        return response()->json([
            'data' => $this->serializeInvoice($vendorInvoice),
        ]);
    }

    public function update(Request $request, VendorInvoice $vendorInvoice): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $vendorInvoice->update($validated);
        $vendorInvoice->load(['vendor:id,name', 'housingCommunity:id,name', 'expense:id,description']);

        return response()->json([
            'message' => 'Pristigli racun je uspesno azuriran.',
            'data' => $this->serializeInvoice($vendorInvoice),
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
            'vendor_id' => ['required', 'exists:vendors,id'],
            'housing_community_id' => ['required', 'exists:housing_communities,id'],
            'invoice_number' => ['required', 'string', 'max:255'],
            'invoice_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'amount' => ['required', 'numeric', 'min:0'],
            'description' => ['nullable', 'string', 'max:255'],
            'status' => ['required', Rule::in(['pending', 'approved', 'paid', 'cancelled'])],
            'paid_date' => ['nullable', 'date'],
            'expense_id' => ['nullable', 'exists:expenses,id'],
            'notes' => ['nullable', 'string'],
            'document_path' => ['nullable', 'string', 'max:255'],
        ]);
    }

    private function serializeInvoice(VendorInvoice $invoice): array
    {
        return [
            'id' => $invoice->id,
            'vendor_id' => $invoice->vendor_id,
            'housing_community_id' => $invoice->housing_community_id,
            'invoice_number' => $invoice->invoice_number,
            'invoice_date' => optional($invoice->invoice_date)->toDateString(),
            'due_date' => optional($invoice->due_date)->toDateString(),
            'amount' => (float) $invoice->amount,
            'description' => $invoice->description,
            'status' => $invoice->status,
            'paid_date' => optional($invoice->paid_date)->toDateString(),
            'expense_id' => $invoice->expense_id,
            'notes' => $invoice->notes,
            'document_path' => $invoice->document_path,
            'is_overdue' => $invoice->isOverdue(),
            'vendor_name' => optional($invoice->vendor)->name,
            'housing_community_name' => optional($invoice->housingCommunity)->name,
            'expense_description' => optional($invoice->expense)->description,
            'updated_at' => optional($invoice->updated_at)->toISOString(),
        ];
    }
}
