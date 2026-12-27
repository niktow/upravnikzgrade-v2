<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AssemblyMeeting;
use App\Models\Document;
use App\Models\HousingCommunity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminAssemblyMeetingController extends Controller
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

        $query = AssemblyMeeting::query()
            ->with(['housingCommunity:id,name', 'document:id,title'])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('location', 'like', "%{$search}%")
                        ->orWhere('called_by', 'like', "%{$search}%")
                        ->orWhere('agenda', 'like', "%{$search}%")
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('scheduled_for')
            ->orderByDesc('id');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (AssemblyMeeting $meeting) => $this->serializeMeeting($meeting)),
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

        $meeting = AssemblyMeeting::create($validated);
        $meeting->load(['housingCommunity:id,name', 'document:id,title']);

        return response()->json([
            'message' => 'Skupstina je uspesno kreirana.',
            'data' => $this->serializeMeeting($meeting),
        ], 201);
    }

    public function show(Request $request, AssemblyMeeting $assemblyMeeting): JsonResponse
    {
        $this->authorizeAdmin($request);

        $assemblyMeeting->load(['housingCommunity:id,name', 'document:id,title']);

        return response()->json([
            'data' => $this->serializeMeeting($assemblyMeeting),
        ]);
    }

    public function update(Request $request, AssemblyMeeting $assemblyMeeting): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $assemblyMeeting->update($validated);
        $assemblyMeeting->load(['housingCommunity:id,name', 'document:id,title']);

        return response()->json([
            'message' => 'Skupstina je uspesno azurirana.',
            'data' => $this->serializeMeeting($assemblyMeeting),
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
            'scheduled_for' => ['required', 'date'],
            'location' => ['nullable', 'string', 'max:255'],
            'agenda' => ['nullable', 'string'],
            'status' => ['required', Rule::in(['scheduled', 'in_progress', 'completed', 'cancelled', 'postponed'])],
            'called_by' => ['nullable', 'string', 'max:255'],
        ]);
    }

    private function serializeMeeting(AssemblyMeeting $meeting): array
    {
        return [
            'id' => $meeting->id,
            'housing_community_id' => $meeting->housing_community_id,
            'document_id' => $meeting->document_id,
            'scheduled_for' => optional($meeting->scheduled_for)->toISOString(),
            'location' => $meeting->location,
            'agenda' => $meeting->agenda,
            'status' => $meeting->status,
            'called_by' => $meeting->called_by,
            'housing_community_name' => optional($meeting->housingCommunity)->name,
            'document_title' => optional($meeting->document)->title,
            'updated_at' => optional($meeting->updated_at)->toISOString(),
        ];
    }
}
