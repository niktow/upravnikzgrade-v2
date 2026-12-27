<?php

namespace App\Services;

use App\Models\UnitLedger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class UnitAccount
{
    public static function entries(): Builder
    {
        $invoices = DB::table('unit_billing_statements')
            ->selectRaw("id, unit_id, LAST_DAY(CONCAT(period, '-01')) as date, 'charge' as type,
                CONCAT('Racun za ', period) as description, charges as amount, period,
                'billing_statement' as reference_type, id as reference_id, 'invoice' as source");

        $payments = DB::table('bank_transactions')
            ->whereNotNull('unit_id')
            ->where('direction', 'credit')
            ->selectRaw("id, unit_id, transaction_date as date, 'payment' as type,
                CONCAT('Uplata - ', COALESCE(counterparty_name, '')) as description, amount, NULL as period,
                'bank_transaction' as reference_type, id as reference_id, 'bank' as source");

        $manual = DB::table('unit_ledger')
            ->where(function ($query) {
                $query->whereNull('reference_type')
                    ->orWhereNotIn('reference_type', ['bank_transaction', 'billing_statement']);
            })
            ->selectRaw("id, unit_id, date, type, description, amount, period, reference_type, reference_id, 'manual' as source");

        $entries = $invoices->unionAll($payments)->unionAll($manual);
        $balances = DB::query()->fromSub($entries, 'entries')
            ->select('entries.*')
            ->selectRaw("SUM(CASE WHEN type = 'charge' THEN amount ELSE -amount END) OVER (
                PARTITION BY unit_id ORDER BY date, source, id
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
            ) as balance");

        return UnitLedger::query()->fromSub($balances, 'unit_ledger');
    }

    public static function details(int $unitId): array
    {
        $totals = self::entries()->where('unit_id', $unitId)
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'charge' THEN amount ELSE 0 END), 0) as charges,
                COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0) as payments")
            ->first();

        return [
            'total_charges' => (float) $totals->charges,
            'total_payments' => (float) $totals->payments,
            'current_balance' => round((float) $totals->charges - (float) $totals->payments, 2),
            'last_entry' => self::entries()->where('unit_id', $unitId)
                ->orderByDesc('date')->orderByDesc('source')->orderByDesc('id')->first(),
        ];
    }
}
