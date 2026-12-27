<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\AdminBillingStatementController;
use App\Models\BankAccount;
use App\Models\BankTransaction;
use App\Models\HousingCommunity;
use App\Models\Owner;
use App\Models\Unit;
use App\Models\UnitBillingStatement;
use App\Models\UnitLedger;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class BillingStatementSummaryTest extends TestCase
{
    use DatabaseTransactions;

    public function test_summary_totals_all_periods_once_per_unit_and_preserves_pdf_links(): void
    {
        $community = HousingCommunity::create([
            'name' => 'Summary test',
            'address_line' => 'Test',
            'city' => 'Test',
        ]);
        $unit = Unit::create(['housing_community_id' => $community->id, 'identifier' => 'A']);
        $prepaid = Unit::create(['housing_community_id' => $community->id, 'identifier' => 'B']);
        $empty = Unit::create(['housing_community_id' => $community->id, 'identifier' => 'C']);
        $owner = Owner::create(['full_name' => 'Test owner']);
        $coOwner = Owner::create(['full_name' => 'Test co-owner']);
        $unit->owners()->attach([$owner->id, $coOwner->id]);
        $inactive = Unit::create([
            'housing_community_id' => $community->id,
            'identifier' => 'Inactive',
            'is_active' => false,
        ]);

        foreach (['2026-01' => '2000.01', '2026-02' => '2000.02'] as $period => $charges) {
            UnitBillingStatement::create([
                'housing_community_id' => $community->id,
                'unit_id' => $unit->id,
                'period' => $period,
                'opening_balance' => 999,
                'charges' => $charges,
                'payments' => 999,
                'closing_balance' => 999,
                'generated_at' => '2026-02-01',
                'pdf_path' => $period === '2026-01' ? 'test.pdf' : null,
            ]);
        }

        foreach (['2026-01-15', '2026-03-15'] as $date) {
            UnitLedger::createPayment($unit->id, $date, 1000.01, 'Test payment');
        }
        UnitLedger::createCharge($unit->id, '2026-02-28', 500, 'Not an issued bill');
        UnitLedger::createPayment($prepaid->id, '2026-01-15', 100, 'Prepayment');

        $request = Request::create('/', 'GET', ['housing_community_id' => $community->id]);
        $request->setUserResolver(fn () => new User(['role' => 'admin']));
        $response = app(AdminBillingStatementController::class)->summary($request)->getData(true);

        $this->assertSame(3, $response['meta']['total']);
        $rows = collect($response['data'])->keyBy('unit_id');
        $this->assertFalse($rows->has($inactive->id));
        $this->assertSame([], $rows[$empty->id]['bank_statements']);
        $this->assertEqualsCanonicalizing(['Test owner', 'Test co-owner'], $rows[$unit->id]['owner_names']);
        $this->assertSame([], $rows[$empty->id]['owner_names']);
        $this->assertEquals(0, $rows[$unit->id]['opening_balance']);
        $this->assertEquals(4500.03, $rows[$unit->id]['charges']);
        $this->assertEquals(2000.02, $rows[$unit->id]['payments']);
        $this->assertEquals(2500.01, $rows[$unit->id]['closing_balance']);
        $this->assertCount(2, $rows[$unit->id]['statements']);
        $this->assertSame('2026-02', $rows[$unit->id]['statements'][0]['period']);
        $this->assertFalse($rows[$unit->id]['statements'][0]['has_pdf']);
        $this->assertTrue($rows[$unit->id]['statements'][1]['has_pdf']);
        $this->assertEquals(-100, $rows[$prepaid->id]['closing_balance']);
        $this->assertEquals(0, $rows[$empty->id]['charges']);
        $this->assertEquals(0, $rows[$empty->id]['payments']);
        $this->assertEquals(0, $rows[$empty->id]['closing_balance']);

        $request->query->set('per_page', 1);
        $paged = app(AdminBillingStatementController::class)->summary($request)->getData(true);
        $this->assertCount(1, $paged['data']);
        $this->assertSame(3, $paged['meta']['last_page']);
        $this->assertEquals(4500.03, $paged['data'][0]['charges']);
    }

    public function test_summary_rejects_tenants(): void
    {
        $request = Request::create('/', 'GET');
        $request->setUserResolver(fn () => new User(['role' => 'tenant']));

        $this->expectException(HttpException::class);

        try {
            app(AdminBillingStatementController::class)->summary($request);
        } catch (HttpException $exception) {
            $this->assertSame(403, $exception->getStatusCode());
            throw $exception;
        }
    }

    public function test_summary_lists_distinct_credit_statements_for_each_unit(): void
    {
        $community = HousingCommunity::create([
            'name' => 'Statement test',
            'address_line' => 'Test',
            'city' => 'Test',
        ]);
        $unit = Unit::create(['housing_community_id' => $community->id, 'identifier' => 'A']);
        $other = Unit::create(['housing_community_id' => $community->id, 'identifier' => 'B']);
        $account = BankAccount::create([
            'housing_community_id' => $community->id,
            'bank_name' => 'Test',
            'account_number' => 'test',
        ]);
        foreach ([
            [$unit->id, 'credit', 14],
            [$unit->id, 'credit', 14],
            [$unit->id, 'credit', 15],
            [$unit->id, 'credit', null],
            [$unit->id, 'debit', 16],
            [$other->id, 'credit', 17],
        ] as [$unitId, $direction, $number]) {
            BankTransaction::create([
                'bank_account_id' => $account->id,
                'unit_id' => $unitId,
                'direction' => $direction,
                'amount' => 100,
                'transaction_date' => '2026-03-01',
                'raw_payload' => [
                    'statement_number' => $number,
                    'statement_date' => '2026-03-01',
                ],
            ]);
        }

        $request = Request::create('/', 'GET', ['housing_community_id' => $community->id]);
        $request->setUserResolver(fn () => new User(['role' => 'admin']));
        $response = app(AdminBillingStatementController::class)->summary($request)->getData(true);
        $rows = collect($response['data'])->keyBy('unit_id');
        $this->assertSame([null, 15, 14], array_column($rows[$unit->id]['bank_statements'], 'statement_number'));
        $this->assertSame([17], array_column($rows[$other->id]['bank_statements'], 'statement_number'));
        $this->assertSame('2026-03-01', $rows[$unit->id]['bank_statements'][0]['statement_date']);
        $this->assertEquals(400, $rows[$unit->id]['payments']);
    }
}
