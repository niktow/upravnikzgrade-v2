<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\Expense;
use App\Models\Unit;
use App\Models\UnitBillingStatement;
use App\Models\UnitLedger;
use App\Services\UnitAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class TenantPortalController extends Controller
{
    public function statements(Request $request): JsonResponse
    {
        $units = $this->getUserUnits($request);
        $unitIds = $units->pluck('id');

        $entries = UnitAccount::entries()
            ->whereIn('unit_id', $unitIds)
            ->with('unit:id,identifier')
            ->orderBy('date')
            ->orderBy('source')
            ->orderBy('id')
            ->paginate(20);

        $entryCollection = $entries->getCollection();
        $statementPeriods = $entryCollection
            ->pluck('period')
            ->filter(fn ($period) => !empty($period))
            ->unique()
            ->values();
        $statementUnitIds = $entryCollection
            ->pluck('unit_id')
            ->filter(fn ($unitId) => !empty($unitId))
            ->unique()
            ->values();

        $availablePdfLookup = UnitBillingStatement::query()
            ->whereIn('unit_id', $statementUnitIds)
            ->whereIn('period', $statementPeriods)
            ->whereNotNull('pdf_path')
            ->get(['unit_id', 'period', 'pdf_path'])
            ->filter(fn (UnitBillingStatement $statement) => $this->resolveStatementPdfPath((string) $statement->pdf_path) !== null)
            ->mapWithKeys(fn (UnitBillingStatement $statement) => [
                $statement->unit_id . '|' . $statement->period => true,
            ]);

        $entries->setCollection($entryCollection->map(fn (UnitLedger $entry) => [
                'id' => $entry->id,
                'source' => $entry->source,
                'balance' => (float) $entry->balance,
                'unit_id' => $entry->unit_id,
                'unit_identifier' => optional($entry->unit)->identifier,
                'date' => optional($entry->date)->toDateString(),
                'type' => $entry->type,
                'description' => $entry->description,
                'amount' => (float) $entry->amount,
                'period' => $entry->period,
                'pdf_available' => $entry->source === 'invoice' && (bool) $availablePdfLookup->get($entry->unit_id . '|' . $entry->period, false),
            ]));

        return response()->json([
            'data' => $entries->items(),
            'meta' => [
                'current_page' => $entries->currentPage(),
                'last_page' => $entries->lastPage(),
                'per_page' => $entries->perPage(),
                'total' => $entries->total(),
            ],
        ]);
    }

    public function downloadStatementPdf(Request $request): BinaryFileResponse
    {
        $validated = $request->validate([
            'unit_id' => ['required', 'integer'],
            'period' => ['required', 'regex:/^\\d{4}-\\d{2}$/'],
        ]);

        $units = $this->getUserUnits($request);
        $unit = $units->firstWhere('id', (int) $validated['unit_id']);

        if (!$unit) {
            abort(403, 'Nemate pristup trazenom racunu.');
        }

        $statement = UnitBillingStatement::query()
            ->where('unit_id', $unit->id)
            ->where('period', $validated['period'])
            ->first();

        if (!$statement || empty($statement->pdf_path)) {
            abort(404, 'PDF racun nije pronadjen.');
        }

        $fullPath = $this->resolveStatementPdfPath((string) $statement->pdf_path);
        if ($fullPath === null) {
            abort(404, 'PDF fajl ne postoji na serveru.');
        }

        $downloadName = sprintf('racun_%s_%s.pdf', (string) $unit->identifier, $validated['period']);

        return response()->download($fullPath, $downloadName, [
            'Content-Type' => 'application/pdf',
        ]);
    }

    private function resolveStatementPdfPath(string $pdfPath): ?string
    {
        $trimmed = trim($pdfPath);
        if ($trimmed === '') {
            return null;
        }

        // Old records can contain an absolute Windows path.
        if (is_file($trimmed)) {
            return $trimmed;
        }

        $relative = ltrim(str_replace('\\', '/', $trimmed), '/');
        $candidate = storage_path('app/' . $relative);

        if (is_file($candidate)) {
            return $candidate;
        }

        return null;
    }

    public function announcements(Request $request): JsonResponse
    {
        $communityIds = $this->getUserUnits($request)->pluck('housing_community_id')->unique();

        $announcements = Announcement::query()
            ->whereIn('housing_community_id', $communityIds)
            ->active()
            ->pinnedFirst()
            ->paginate(10)
            ->through(fn (Announcement $announcement) => [
                'id' => $announcement->id,
                'title' => $announcement->title,
                'content' => $announcement->content,
                'priority' => $announcement->priority,
                'type' => $announcement->type,
                'is_pinned' => (bool) $announcement->is_pinned,
                'created_at' => optional($announcement->created_at)->toISOString(),
            ]);

        return response()->json([
            'data' => $announcements->items(),
            'meta' => [
                'current_page' => $announcements->currentPage(),
                'last_page' => $announcements->lastPage(),
                'per_page' => $announcements->perPage(),
                'total' => $announcements->total(),
            ],
        ]);
    }

    public function balance(Request $request): JsonResponse
    {
        $units = $this->getUserUnits($request);

        $data = $units->map(function (Unit $unit) {
            $balanceDetails = UnitLedger::getBalanceDetails($unit->id);

            return [
                'unit_id' => $unit->id,
                'unit_identifier' => $unit->identifier,
                'housing_community' => optional($unit->housingCommunity)->name,
                'total_charges' => (float) $balanceDetails['total_charges'],
                'total_payments' => (float) $balanceDetails['total_payments'],
                'current_balance' => (float) $balanceDetails['current_balance'],
                'recent_entries' => UnitAccount::entries()
                    ->where('unit_id', $unit->id)
                    ->orderByDesc('date')
                    ->orderByDesc('id')
                    ->limit(10)
                    ->get()
                    ->map(fn (UnitLedger $entry) => [
                        'id' => $entry->id,
                        'date' => optional($entry->date)->toDateString(),
                        'type' => $entry->type,
                        'description' => $entry->description,
                        'amount' => (float) $entry->amount,
                    ]),
            ];
        });

        return response()->json([
            'data' => $data,
        ]);
    }

    public function expenses(Request $request): JsonResponse
    {
        $units = $this->getUserUnits($request);
        $communityIds = $units->pluck('housing_community_id')->unique();
        $unitIds = $units->pluck('id');

        $expenses = Expense::query()
            ->whereIn('housing_community_id', $communityIds)
            ->where(function ($query) use ($unitIds) {
                $query->whereNull('unit_id')
                    ->orWhereIn('unit_id', $unitIds);
            })
            ->with(['category:id,name', 'unit:id,identifier'])
            ->orderByDesc('incurred_on')
            ->paginate(20)
            ->through(fn (Expense $expense) => [
                'id' => $expense->id,
                'description' => $expense->description,
                'amount' => (float) $expense->amount,
                'status' => $expense->status,
                'type' => $expense->type,
                'incurred_on' => optional($expense->incurred_on)->toDateString(),
                'due_date' => optional($expense->due_date)->toDateString(),
                'category_name' => optional($expense->category)->name,
                'unit_identifier' => optional($expense->unit)->identifier,
            ]);

        return response()->json([
            'data' => $expenses->items(),
            'meta' => [
                'current_page' => $expenses->currentPage(),
                'last_page' => $expenses->lastPage(),
                'per_page' => $expenses->perPage(),
                'total' => $expenses->total(),
            ],
        ]);
    }

    private function getUserUnits(Request $request)
    {
        $user = $request->user();
        if (!$user || !$user->isTenant()) {
            abort(403, 'Nemate pristup tenant endpoint-u.');
        }

        if (!$user->owner_id) {
            return collect();
        }

        return Unit::query()
            ->whereHas('owners', function ($query) use ($user) {
                $query->where('owners.id', $user->owner_id);
            })
            ->with('housingCommunity:id,name')
            ->where('is_active', true)
            ->get();
    }
}
