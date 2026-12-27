<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AssemblyMeeting;
use App\Models\Contract;
use App\Models\Document;
use App\Models\Expense;
use App\Models\HousingCommunity;
use App\Models\Inspection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminDocumentController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => [
                'documentable_types' => [
                    ['value' => 'App\\Models\\HousingCommunity', 'label' => 'Stambena zajednica'],
                    ['value' => 'App\\Models\\Inspection', 'label' => 'Inspekcija'],
                    ['value' => 'App\\Models\\AssemblyMeeting', 'label' => 'Skupstina'],
                    ['value' => 'App\\Models\\Contract', 'label' => 'Ugovor'],
                    ['value' => 'App\\Models\\Expense', 'label' => 'Trosak'],
                ],
                'categories' => [
                    'contract',
                    'invoice',
                    'report',
                    'minutes',
                    'certificate',
                    'decision',
                    'notice',
                    'legal',
                    'technical',
                    'financial',
                    'other',
                ],
                'documentables' => [
                    'App\\Models\\HousingCommunity' => HousingCommunity::query()->orderBy('name')->get(['id', 'name'])->map(fn (HousingCommunity $item) => ['id' => $item->id, 'name' => $item->name]),
                    'App\\Models\\Inspection' => Inspection::query()->with('housingCommunity:id,name')->orderByDesc('id')->limit(200)->get()->map(fn (Inspection $item) => ['id' => $item->id, 'name' => sprintf('%s - %s', (string) optional($item->housingCommunity)->name, (string) $item->inspection_type)]),
                    'App\\Models\\AssemblyMeeting' => AssemblyMeeting::query()->with('housingCommunity:id,name')->orderByDesc('id')->limit(200)->get()->map(fn (AssemblyMeeting $item) => ['id' => $item->id, 'name' => sprintf('%s - %s', (string) optional($item->housingCommunity)->name, (string) optional($item->scheduled_for)->format('d.m.Y H:i'))]),
                    'App\\Models\\Contract' => Contract::query()->with('vendor:id,name')->orderByDesc('id')->limit(200)->get()->map(fn (Contract $item) => ['id' => $item->id, 'name' => sprintf('%s - %s', (string) optional($item->vendor)->name, (string) $item->title)]),
                    'App\\Models\\Expense' => Expense::query()->with('housingCommunity:id,name')->orderByDesc('id')->limit(200)->get()->map(fn (Expense $item) => ['id' => $item->id, 'name' => sprintf('%s - %s', (string) optional($item->housingCommunity)->name, (string) ($item->description ?? ('#' . $item->id)))]),
                ],
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $search = trim((string) $request->query('search', ''));
        $perPage = max(1, min((int) $request->query('per_page', 20), 100));

        $query = Document::query()
            ->when($search !== '', function ($builder) use ($search) {
                $builder->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('title', 'like', "%{$search}%")
                        ->orWhere('category', 'like', "%{$search}%")
                        ->orWhere('storage_path', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('created_at');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (Document $document) => $this->serializeDocument($document)),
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

        $validated = $this->validatePayload($request, null);

        $document = Document::create($validated);

        return response()->json([
            'message' => 'Dokument je uspesno kreiran.',
            'data' => $this->serializeDocument($document),
        ], 201);
    }

    public function show(Request $request, Document $document): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => $this->serializeDocument($document),
        ]);
    }

    public function update(Request $request, Document $document): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $this->validatePayload($request, $document);

        $document->update($validated);

        return response()->json([
            'message' => 'Dokument je uspesno azuriran.',
            'data' => $this->serializeDocument($document),
        ]);
    }

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup ovom endpoint-u.');
        }
    }

    private function validatePayload(Request $request, ?Document $existing): array
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'category' => ['nullable', Rule::in(['contract', 'invoice', 'report', 'minutes', 'certificate', 'decision', 'notice', 'legal', 'technical', 'financial', 'other'])],
            'storage_path' => ['nullable', 'string', 'max:255'],
            'file' => ['nullable', 'file', 'max:10240', 'mimes:pdf,doc,docx,xls,xlsx,jpg,jpeg,png,webp'],
            'issued_at' => ['nullable', 'date'],
            'documentable_type' => ['nullable', Rule::in(['App\\Models\\HousingCommunity', 'App\\Models\\Inspection', 'App\\Models\\AssemblyMeeting', 'App\\Models\\Contract', 'App\\Models\\Expense'])],
            'documentable_id' => ['nullable', 'integer'],
            'metadata' => ['nullable'],
        ]);

        if ($request->hasFile('file')) {
            $newPath = $request->file('file')->store('documents');
            if ($existing && $existing->storage_path && Storage::exists($existing->storage_path) && $existing->storage_path !== $newPath) {
                Storage::delete($existing->storage_path);
            }
            $validated['storage_path'] = $newPath;
        }

        if (empty($validated['storage_path'])) {
            if ($existing) {
                $validated['storage_path'] = $existing->storage_path;
            } else {
                throw ValidationException::withMessages([
                    'file' => 'Fajl dokumenta je obavezan.',
                ]);
            }
        }

        $metadata = $validated['metadata'] ?? null;
        if (is_string($metadata) && trim($metadata) !== '') {
            $decoded = json_decode($metadata, true);
            if (!is_array($decoded)) {
                throw ValidationException::withMessages([
                    'metadata' => 'Metadata mora biti validan JSON objekat.',
                ]);
            }
            $validated['metadata'] = $decoded;
        } elseif (is_array($metadata)) {
            $validated['metadata'] = $metadata;
        } else {
            $validated['metadata'] = null;
        }

        unset($validated['file']);

        return $validated;
    }

    private function serializeDocument(Document $document): array
    {
        return [
            'id' => $document->id,
            'title' => $document->title,
            'category' => $document->category,
            'storage_path' => $document->storage_path,
            'issued_at' => optional($document->issued_at)->toDateString(),
            'documentable_type' => $document->documentable_type,
            'documentable_id' => $document->documentable_id,
            'metadata' => $document->metadata,
            'file_extension' => $document->file_extension,
            'created_at' => optional($document->created_at)->toISOString(),
            'updated_at' => optional($document->updated_at)->toISOString(),
        ];
    }
}
