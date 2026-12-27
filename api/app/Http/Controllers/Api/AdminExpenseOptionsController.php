<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Contract;
use App\Models\ExpenseCategory;
use App\Models\HousingCommunity;
use App\Models\Unit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminExpenseOptionsController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup ovom endpoint-u.');
        }

        $communities = HousingCommunity::query()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get();

        $categories = ExpenseCategory::query()
            ->where('is_active', true)
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get();

        $contracts = Contract::query()
            ->select(['id', 'title'])
            ->orderByDesc('id')
            ->limit(300)
            ->get();

        $units = Unit::query()
            ->select(['id', 'identifier'])
            ->orderBy('identifier')
            ->limit(500)
            ->get();

        return response()->json([
            'data' => [
                'communities' => $communities,
                'categories' => $categories,
                'contracts' => $contracts,
                'units' => $units,
            ],
        ]);
    }
}
