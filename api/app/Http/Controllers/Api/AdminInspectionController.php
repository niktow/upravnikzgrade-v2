<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Document;
use App\Models\HousingCommunity;
use App\Models\Inspection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminInspectionController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => [
                'communities' => HousingCommunity::query()->orderBy('name')->get(['id', 'name']),
                'documents' => Document::query()->orderByDesc('id')->limit(200)->get(['id', 'title']),
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = Inspection::query()
            ->with(['housingCommunity:id,name', 'document:id,title'])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('conducted_by', 'like', "%{$search}%")
                        ->where('inspection_type', 'like', "%{$search}%")
                        ->orWhere('findings', 'like', "%{$search}%")
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('scheduled_at')
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (Inspection $inspection) => $this->serializeInspection($inspection)),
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

        $inspection = Inspection::create($validated);
        $inspection->load(['housingCommunity:id,name', 'document:id,title']);

        return response()->json([
            'message' => 'Inspekcija je uspesno kreirana.',
            'data' => $this->serializeInspection($inspection),
        ], 201);
    }

    public function show(Request $request, Inspection $inspection): JsonResponse
    {
        $this->authorizeAdmin($request);

        $inspection->load(['housingCommunity:id,name', 'document:id,title']);

        return response()->json([
            'data' => $this->serializeInspection($inspection),
        ]);
    }

    public function update(Request $request, Inspection $inspection): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $inspection->update($validated);
        $inspection->load(['housingCommunity:id,name', 'document:id,title']);

        return response()->json([
            'message' => 'Inspekcija je uspesno azurirana.',
            'data' => $this->serializeInspection($inspection),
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
            'document_id' => ['nullable', 'exists:documents,id'],
            'inspection_type' => ['required', Rule::in(['fire_safety', 'electrical', 'gas', 'elevator', 'lightning', 'chimney', 'building', 'health', 'other'])],
            'conducted_by' => ['required', 'string', 'max:255'],
            'scheduled_at' => ['nullable', 'date'],
            'conducted_at' => ['nullable', 'date'],
            'status' => ['required', Rule::in(['scheduled', 'completed', 'passed', 'failed', 'cancelled'])],
            'findings' => ['nullable', 'string'],
        ]);
    }

    private function serializeInspection(Inspection $inspection): array
    {
        return [
            'id' => $inspection->id,
            'housing_community_id' => $inspection->housing_community_id,
            'document_id' => $inspection->document_id,
            'inspection_type' => $inspection->inspection_type,
            'conducted_by' => $inspection->conducted_by,
            'scheduled_at' => optional($inspection->scheduled_at)->toDateString(),
            'conducted_at' => optional($inspection->conducted_at)->toDateString(),
            'status' => $inspection->status,
            'findings' => $inspection->findings,
            'housing_community_name' => optional($inspection->housingCommunity)->name,
            'document_title' => optional($inspection->document)->title,
            'updated_at' => optional($inspection->updated_at)->toISOString(),
        ];
    }
}
