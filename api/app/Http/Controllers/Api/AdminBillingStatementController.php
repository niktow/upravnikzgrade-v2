<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BankTransaction;
use App\Mail\BillingStatementMail;
use App\Models\HousingCommunity;
use App\Models\Unit;
use App\Models\UnitBillingStatement;
use App\Models\UnitLedger;
use App\Services\BillingStatementGenerator;
use App\Services\TenantQuestionnairePdfGenerator;
use App\Services\UnitAccount;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminBillingStatementController extends Controller
{
    public function options(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'data' => [
                'communities' => HousingCommunity::query()->orderBy('name')->get(['id', 'name']),
                'units' => Unit::query()
                    ->with('housingCommunity:id,name')
                    ->where('is_active', true)
                    ->orderBy('identifier')
                    ->get(['id', 'identifier', 'housing_community_id'])
                    ->map(fn (Unit $unit) => [
                        'id' => $unit->id,
                        'housing_community_id' => $unit->housing_community_id,
                        'name' => sprintf('%s (%s)', (string) $unit->identifier, (string) optional($unit->housingCommunity)->name),
                    ]),
            ],
        ]);
    }

    public function generate(Request $request, BillingStatementGenerator $generator): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'period' => ['required', 'regex:/^\\d{4}-\\d{2}$/'],
            'housing_community_id' => ['nullable', 'exists:housing_communities,id'],
            'unit_id' => ['nullable', 'exists:units,id'],
        ]);

        $period = $validated['period'];
        $periodDate = Carbon::parse($period . '-01');

        $unitsQuery = Unit::query()->where('is_active', true);

        if (!empty($validated['unit_id'])) {
            $unitsQuery->where('id', $validated['unit_id']);
        } elseif (!empty($validated['housing_community_id'])) {
            $unitsQuery->where('housing_community_id', $validated['housing_community_id']);
        }

        /** @var \Illuminate\Database\Eloquent\Collection<int, Unit> $units */
        $units = $unitsQuery->get();

        $generated = [];

        foreach ($units as $unit) {
            /** @var Unit $unit */

            $statement = $generator->issueForUnit($unit, $period);

            $generated[] = [
                'unit_id' => $unit->id,
                'identifier' => $unit->identifier,
                'pdf_path' => $statement->pdf_path,
                'opening_balance' => (float) $statement->opening_balance,
                'charges' => (float) $statement->charges,
                'payments' => (float) $statement->payments,
                'closing_balance' => (float) $statement->closing_balance,
            ];
        }

        return response()->json([
            'message' => sprintf('Generisano %d racuna za period %s.', count($generated), $period),
            'data' => [
                'period' => $period,
                'generated_count' => count($generated),
                'items' => $generated,
            ],
        ]);
    }

    // -----------------------------------------------------------------------
    // Listing
    // -----------------------------------------------------------------------

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'housing_community_id' => ['nullable', 'integer', 'exists:housing_communities,id'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $units = Unit::query()
            ->select(['id', 'identifier', 'housing_community_id'])
            ->where('is_active', true)
            ->with(['housingCommunity:id,name', 'owners:id,full_name'])
            ->withAccountTotals()
            ->when(
                !empty($validated['housing_community_id']),
                fn ($query) => $query->where('housing_community_id', $validated['housing_community_id'])
            )
            ->orderBy('identifier')
            ->orderBy('id')
            ->paginate($validated['per_page'] ?? 25)
            ->withQueryString();

        $statements = UnitBillingStatement::query()
            ->whereIn('unit_id', $units->getCollection()->pluck('id'))
            ->orderByDesc('period')
            ->get(['id', 'unit_id', 'period', 'pdf_path'])
            ->groupBy('unit_id');

        $bankStatements = BankTransaction::query()
            ->whereIn('unit_id', $units->getCollection()->pluck('id'))
            ->where('direction', 'credit')
            ->orderByDesc('transaction_date')
            ->orderByDesc('id')
            ->get(['unit_id', 'bank_account_id', 'transaction_date', 'raw_payload'])
            ->groupBy('unit_id');

        return response()->json([
            'data' => $units->getCollection()->map(function (Unit $unit) use ($statements, $bankStatements): array {
                $charges = (float) $unit->total_charges;
                $payments = (float) ($unit->total_payments ?? 0);

                return [
                    'unit_id' => $unit->id,
                    'unit_identifier' => $unit->identifier,
                    'community_name' => optional($unit->housingCommunity)->name,
                    'owner_names' => $unit->owners->pluck('full_name')->values(),
                    'opening_balance' => 0,
                    'charges' => $charges,
                    'payments' => $payments,
                    'closing_balance' => round($charges - $payments, 2),
                    'bank_statements' => $bankStatements->get($unit->id, collect())
                        ->map(function (BankTransaction $transaction): array {
                            $payload = $transaction->raw_payload ?? [];

                            return [
                                'bank_account_id' => $transaction->bank_account_id,
                                'statement_number' => $payload['statement_number'] ?? null,
                                'statement_date' => $payload['statement_date']
                                    ?? optional($transaction->transaction_date)->toDateString(),
                            ];
                        })
                        ->unique(fn (array $statement): string => json_encode($statement))
                        ->values(),
                    'statements' => $statements->get($unit->id, collect())
                        ->map(fn (UnitBillingStatement $statement): array => [
                            'id' => $statement->id,
                            'period' => $statement->period,
                            'period_label' => $statement->period_label,
                            'has_pdf' => !empty($statement->pdf_path),
                        ])->values(),
                ];
            }),
            'meta' => [
                'current_page' => $units->currentPage(),
                'last_page' => $units->lastPage(),
                'per_page' => $units->perPage(),
                'total' => $units->total(),
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $period = $request->query('period', '');
        $communityId = $request->query('housing_community_id', '');
        $perPage = max(1, min((int) $request->query('per_page', 25), 100));

        $query = UnitBillingStatement::query()
            ->with(['unit:id,identifier', 'housingCommunity:id,name'])
            ->when($period, fn ($q) => $q->where('period', $period))
            ->when($communityId, fn ($q) => $q->where('housing_community_id', $communityId))
            ->orderByDesc('period')
            ->orderBy('unit_id');

        $paginated = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $paginated->getCollection()->map(fn (UnitBillingStatement $s) => [
                'id'               => $s->id,
                'unit_id'          => $s->unit_id,
                'unit_identifier'  => optional($s->unit)->identifier,
                'community_name'   => optional($s->housingCommunity)->name,
                'period'           => $s->period,
                'period_label'     => $s->period_label,
                'opening_balance'  => (float) $s->opening_balance,
                'charges'          => (float) $s->charges,
                'payments'         => (float) $s->payments,
                'closing_balance'  => (float) $s->closing_balance,
                'has_pdf'          => !empty($s->pdf_path),
                'generated_at'     => optional($s->generated_at)->toDateString(),
            ]),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page'    => $paginated->lastPage(),
                'per_page'     => $paginated->perPage(),
                'total'        => $paginated->total(),
            ],
        ]);
    }

    // -----------------------------------------------------------------------
    // PDF downloads
    // -----------------------------------------------------------------------

    public function download(Request $request): BinaryFileResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'unit_id' => ['required', 'integer'],
            'period'  => ['required', 'regex:/^\\d{4}-\\d{2}$/'],
        ]);

        $statement = UnitBillingStatement::query()
            ->where('unit_id', $validated['unit_id'])
            ->where('period', $validated['period'])
            ->first();

        if (!$statement || empty($statement->pdf_path)) {
            abort(404, 'PDF račun nije pronađen.');
        }

        $fullPath = $this->resolveStatementPdfPath((string) $statement->pdf_path);
        if ($fullPath === null) {
            abort(404, 'PDF fajl ne postoji na serveru.');
        }

        $unit = Unit::find($validated['unit_id']);
        $downloadName = sprintf('racun_%s_%s.pdf', (string) optional($unit)->identifier, $validated['period']);

        return response()->download($fullPath, $downloadName, [
            'Content-Type' => 'application/pdf',
        ]);
    }

    public function downloadAll(Request $request): StreamedResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'period'               => ['required', 'regex:/^\\d{4}-\\d{2}$/'],
            'housing_community_id' => ['nullable', 'exists:housing_communities,id'],
        ]);

        $query = UnitBillingStatement::query()
            ->with('unit:id,identifier')
            ->where('period', $validated['period'])
            ->whereNotNull('pdf_path');

        if (!empty($validated['housing_community_id'])) {
            $query->where('housing_community_id', $validated['housing_community_id']);
        }

        $statements = $query->get();

        if ($statements->isEmpty()) {
            abort(404, 'Nema generisanih računa za dati period.');
        }

        $zipName = sprintf('racuni_%s.zip', $validated['period']);
        $tmpPath = tempnam(sys_get_temp_dir(), 'zip_');

        $zip = new \ZipArchive();
        if ($zip->open($tmpPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            abort(500, 'Greška pri kreiranju ZIP arhive.');
        }

        foreach ($statements as $statement) {
            $fullPath = $this->resolveStatementPdfPath((string) $statement->pdf_path);
            if ($fullPath === null) {
                continue;
            }
            $entryName = sprintf('racun_%s_%s.pdf', (string) optional($statement->unit)->identifier, $validated['period']);
            $zip->addFile($fullPath, $entryName);
        }

        $zip->close();

        return response()->streamDownload(function () use ($tmpPath) {
            readfile($tmpPath);
            @unlink($tmpPath);
        }, $zipName, [
            'Content-Type' => 'application/zip',
        ]);
    }

    public function downloadQuestionnaire(Request $request, TenantQuestionnairePdfGenerator $generator): \Illuminate\Http\Response
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'unit_id' => ['required', 'integer', 'exists:units,id'],
            'period' => ['required', 'regex:/^\\d{4}-\\d{2}$/'],
        ]);

        $statement = UnitBillingStatement::query()
            ->where('unit_id', $validated['unit_id'])
            ->where('period', $validated['period'])
            ->whereHas('unit', fn ($query) => $query->where('is_active', true))
            ->first();

        if (!$statement) {
            abort(404, 'Nema generisanog računa za izabranu jedinicu i period.');
        }

        $pdf = $generator->generate($statement);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('attachment; filename="anketa_jedinica_%d_%s.pdf"', $statement->unit_id, $validated['period']),
        ]);
    }

    public function downloadAllQuestionnaires(Request $request, TenantQuestionnairePdfGenerator $generator): BinaryFileResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'period' => ['required', 'regex:/^\\d{4}-\\d{2}$/'],
            'housing_community_id' => ['nullable', 'exists:housing_communities,id'],
            'unit_id' => ['nullable', 'exists:units,id'],
        ]);

        $statements = UnitBillingStatement::query()
            ->with(['unit:id,identifier,housing_community_id'])
            ->where('period', $validated['period'])
            ->whereHas('unit', function ($query) use ($validated) {
                $query->where('is_active', true)
                    ->when(
                        !empty($validated['housing_community_id']),
                        fn ($units) => $units->where('housing_community_id', $validated['housing_community_id'])
                    )
                    ->when(
                        !empty($validated['unit_id']),
                        fn ($units) => $units->where('id', $validated['unit_id'])
                    );
            })
            ->orderBy('unit_id')
            ->get();

        if ($statements->isEmpty()) {
            abort(404, 'Nema generisanih računa za izabrane jedinice i period.');
        }

        $tmpPath = tempnam(sys_get_temp_dir(), 'questionnaires_');
        if ($tmpPath === false) {
            abort(500, 'Nije moguće pripremiti ZIP arhivu.');
        }

        $zip = new \ZipArchive();
        if ($zip->open($tmpPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            unlink($tmpPath);
            abort(500, 'Greška pri kreiranju ZIP arhive.');
        }

        $zipOpen = true;
        $archiveReady = false;
        try {
            foreach ($statements as $statement) {
                $pdf = $generator->generate($statement);
                $entryName = sprintf('anketa_jedinica_%d_%s.pdf', $statement->unit_id, $validated['period']);
                if (!$zip->addFromString($entryName, $pdf->output())) {
                    abort(500, 'Greška pri dodavanju ankete u ZIP arhivu.');
                }
            }

            if (!$zip->close()) {
                $zipOpen = false;
                abort(500, 'Greška pri završetku ZIP arhive.');
            }

            $zipOpen = false;
            $archiveReady = true;
        } finally {
            if ($zipOpen) {
                $zip->close();
            }
            if (!$archiveReady && is_file($tmpPath)) {
                unlink($tmpPath);
            }
        }

        return response()->download($tmpPath, sprintf('ankete_%s.zip', $validated['period']), [
            'Content-Type' => 'application/zip',
        ])->deleteFileAfterSend(true);
    }

    // -----------------------------------------------------------------------
    // Email sending
    // -----------------------------------------------------------------------

    public function sendEmails(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'period'               => ['required', 'regex:/^\\d{4}-\\d{2}$/'],
            'housing_community_id' => ['nullable', 'exists:housing_communities,id'],
            'unit_id'              => ['nullable', 'exists:units,id'],
        ]);

        $query = UnitBillingStatement::query()
            ->with(['unit.owners', 'housingCommunity:id,name'])
            ->where('period', $validated['period'])
            ->whereNotNull('pdf_path');

        if (!empty($validated['unit_id'])) {
            $query->where('unit_id', $validated['unit_id']);
        } elseif (!empty($validated['housing_community_id'])) {
            $query->where('housing_community_id', $validated['housing_community_id']);
        }

        $statements = $query->get();
        $sent = 0;
        $skipped = 0;

        foreach ($statements as $statement) {
            $fullPath = $this->resolveStatementPdfPath((string) $statement->pdf_path);
            if ($fullPath === null) {
                $skipped++;
                continue;
            }

            $owners = $statement->unit?->owners ?? collect();
            $ownersWithEmail = $owners->filter(fn ($owner) => !empty($owner->email));

            if ($ownersWithEmail->isEmpty()) {
                $skipped++;
                continue;
            }

            foreach ($ownersWithEmail as $owner) {
                Mail::to($owner->email)->send(
                    new BillingStatementMail($statement, $fullPath)
                );
                $sent++;
            }
        }

        return response()->json([
            'message' => sprintf('Poslato %d email-ova, preskočeno %d.', $sent, $skipped),
            'data' => [
                'sent'    => $sent,
                'skipped' => $skipped,
            ],
        ]);
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private function resolveStatementPdfPath(string $pdfPath): ?string
    {
        $trimmed = trim($pdfPath);
        if ($trimmed === '') {
            return null;
        }

        if (is_file($trimmed)) {
            return $trimmed;
        }

        $relative = ltrim(str_replace('\\', '/', $trimmed), '/');
        $candidate = storage_path('app/' . $relative);

        return is_file($candidate) ? $candidate : null;
    }

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup ovom endpoint-u.');
        }
    }
}
