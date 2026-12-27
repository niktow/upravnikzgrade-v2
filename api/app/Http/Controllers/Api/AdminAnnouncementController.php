<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\HousingCommunity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminAnnouncementController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => [
                'communities' => HousingCommunity::query()->orderBy('name')->get(['id', 'name']),
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = Announcement::query()
            ->with(['housingCommunity:id,name'])
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('title', 'like', "%{$search}%")
                        ->orWhere('content', 'like', "%{$search}%")
                        ->orWhereHas('housingCommunity', function ($communityQuery) use ($search) {
                            $communityQuery->where('name', 'like', "%{$search}%");
                        });
                });
            })
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (Announcement $announcement) => $this->serializeAnnouncement($announcement)),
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
        $validated['created_by'] = $request->user()->id;

        $announcement = Announcement::create($validated);
        $announcement->load(['housingCommunity:id,name']);

        return response()->json([
            'message' => 'Oglas je uspesno kreiran.',
            'data' => $this->serializeAnnouncement($announcement),
        ], 201);
    }

    public function show(Request $request, Announcement $announcement): JsonResponse
    {
        $this->authorizeAdmin($request);

        $announcement->load(['housingCommunity:id,name']);

        return response()->json([
            'data' => $this->serializeAnnouncement($announcement),
        ]);
    }

    public function update(Request $request, Announcement $announcement): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request);

        $announcement->update($validated);
        $announcement->load(['housingCommunity:id,name']);

        return response()->json([
            'message' => 'Oglas je uspesno azuriran.',
            'data' => $this->serializeAnnouncement($announcement),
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
            'title' => ['required', 'string', 'max:255'],
            'content' => ['required', 'string'],
            'priority' => ['required', Rule::in(['low', 'normal', 'high', 'urgent'])],
            'type' => ['required', Rule::in(['info', 'warning', 'maintenance', 'meeting', 'financial'])],
            'is_pinned' => ['required', 'boolean'],
            'is_active' => ['required', 'boolean'],
        ]);
    }

    private function serializeAnnouncement(Announcement $announcement): array
    {
        return [
            'id' => $announcement->id,
            'housing_community_id' => $announcement->housing_community_id,
            'created_by' => $announcement->created_by,
            'title' => $announcement->title,
            'content' => $announcement->content,
            'priority' => $announcement->priority,
            'type' => $announcement->type,
            'is_pinned' => (bool) $announcement->is_pinned,
            'is_active' => (bool) $announcement->is_active,
            'housing_community_name' => optional($announcement->housingCommunity)->name,
            'created_at' => optional($announcement->created_at)->toISOString(),
            'updated_at' => optional($announcement->updated_at)->toISOString(),
        ];
    }
}
