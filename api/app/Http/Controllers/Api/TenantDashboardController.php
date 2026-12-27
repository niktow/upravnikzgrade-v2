<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Unit;
use App\Models\UnitLedger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TenantDashboardController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->isTenant()) {
            abort(403, 'Nemate pristup tenant dashboard endpoint-u.');
        }

        if (!$user->owner_id) {
            return response()->json([
                'message' => 'Tenant korisnik nema dodeljen owner_id.',
                'stats' => [
                    'units_count' => 0,
                    'total_balance' => 0,
                ],
                'units' => [],
            ], 200);
        }

        $units = Unit::query()
            ->whereHas('owners', function ($query) use ($user) {
                $query->where('owners.id', $user->owner_id);
            })
            ->with(['housingCommunity:id,name', 'owners:id,full_name'])
            ->withAccountTotals()
            ->orderByDesc('id')
            ->get();

        $mappedUnits = $units->map(function (Unit $unit) {
            $charges = (float) ($unit->total_charges ?? 0);
            $payments = (float) ($unit->total_payments ?? 0);

            return [
                'id' => $unit->id,
                'identifier' => $unit->identifier,
                'type' => $unit->type,
                'housing_community' => optional($unit->housingCommunity)->name,
                'owner_names' => $unit->owners->pluck('full_name')->values(),
                'current_balance' => $charges - $payments,
            ];
        });

        $totalBalance = (float) $mappedUnits->sum('current_balance');

        return response()->json([
            'stats' => [
                'units_count' => $units->count(),
                'total_balance' => $totalBalance,
            ],
            'units' => $mappedUnits,
        ]);
    }
}
