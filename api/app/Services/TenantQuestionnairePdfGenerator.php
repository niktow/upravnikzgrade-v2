<?php

namespace App\Services;

use App\Models\UnitBillingStatement;
use Barryvdh\DomPDF\Facade\Pdf;

class TenantQuestionnairePdfGenerator
{
    public function generate(UnitBillingStatement $statement): \Barryvdh\DomPDF\PDF
    {
        $statement->load(['unit.owners', 'unit.housingCommunity']);
        $year = now()->year;
        $start = sprintf('%04d-01-01', $year);
        $end = sprintf('%04d-12-31', $year);

        $invoices = UnitBillingStatement::query()
            ->where('unit_id', $statement->unit_id)
            ->whereBetween('period', [sprintf('%04d-01', $year), sprintf('%04d-12', $year)])
            ->orderBy('period')
            ->get();
        $payments = UnitAccount::entries()
            ->where('unit_id', $statement->unit_id)
            ->where('type', 'payment')
            ->whereBetween('date', [$start, $end])
            ->orderBy('date')
            ->orderBy('source')
            ->orderBy('id')
            ->get();

        return Pdf::loadView('billing.questionnaire', [
            'unit' => $statement->unit,
            'community' => $statement->unit->housingCommunity,
            'owners' => $statement->unit->owners,
            'year' => $year,
            'invoices' => $invoices,
            'payments' => $payments,
        ])->setPaper('a4')->setOption('defaultFont', 'DejaVu Sans');
    }
}
