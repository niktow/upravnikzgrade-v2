<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\AdminBillingStatementController;
use App\Http\Controllers\Api\AdminReportingController;
use App\Http\Controllers\Api\AdminUnitLedgerController;
use App\Http\Controllers\Api\TenantDashboardController;
use App\Http\Controllers\Api\TenantPortalController;
use App\Models\BankAccount;
use App\Models\BankTransaction;
use App\Models\HousingCommunity;
use App\Models\Owner;
use App\Models\Unit;
use App\Models\UnitBillingStatement;
use App\Models\UnitLedger;
use App\Models\User;
use App\Services\BillingStatementGenerator;
use App\Services\IpsQrGenerator;
use App\Services\UnitAccount;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Mockery;
use Tests\TestCase;

class UnitAccountTest extends TestCase
{
    use DatabaseTransactions;

    private function unit(): Unit
    {
        $community = HousingCommunity::create([
            'name' => 'Account test', 'address_line' => 'Test', 'city' => 'Test',
        ]);

        return Unit::create(['housing_community_id' => $community->id, 'identifier' => 'Test']);
    }

    private function invoice(Unit $unit, string $period = '2026-01'): UnitBillingStatement
    {
        return UnitBillingStatement::create([
            'unit_id' => $unit->id, 'housing_community_id' => $unit->housing_community_id,
            'period' => $period, 'charges' => 2000, 'generated_at' => '2026-02-01',
        ]);
    }

    private function payment(Unit $unit): BankTransaction
    {
        $account = BankAccount::create([
            'housing_community_id' => $unit->housing_community_id,
            'bank_name' => 'Test', 'account_number' => 'test',
        ]);

        return BankTransaction::create([
            'bank_account_id' => $account->id, 'unit_id' => $unit->id,
            'direction' => 'credit', 'amount' => 2000,
            'transaction_date' => '2026-01-15',
        ]);
    }

    private function request(array $query = [], ?User $user = null): Request
    {
        $request = Request::create('/', 'GET', $query);
        $request->setUserResolver(fn () => $user ?? new User(['role' => 'admin']));

        return $request;
    }

    public function test_card_reads_sources_once_preserves_manual_entries_and_running_balance_when_filtered(): void
    {
        $unit = $this->unit();
        $invoice = $this->invoice($unit);
        $payment = $this->payment($unit);
        UnitLedger::createPayment($unit->id, '2026-01-15', 9999, 'Stale copy', 'bank_transaction', $payment->id);
        UnitLedger::createCharge($unit->id, '2026-01-31', 9999, 'Stale bill', 'billing_statement', $invoice->id);
        UnitLedger::createCharge($unit->id, '2026-02-01', 100.03, 'Manual charge');
        UnitLedger::createPayment($unit->id, '2026-02-02', 50.01, 'Manual payment');

        $entries = UnitAccount::entries()->where('unit_id', $unit->id)
            ->orderBy('date')->orderBy('source')->orderBy('id')->get();
        $this->assertSame(['bank', 'invoice', 'manual', 'manual'], $entries->pluck('source')->all());
        $this->assertEquals([-2000, 0, 100.03, 50.02], $entries->pluck('balance')->map(fn ($value) => (float) $value)->all());
        $this->assertEquals(2100.03, UnitAccount::details($unit->id)['total_charges']);
        $this->assertEquals(2050.01, UnitAccount::details($unit->id)['total_payments']);

        $card = app(AdminUnitLedgerController::class)->index($this->request([
            'unit_id' => $unit->id, 'search' => 'Manual', 'per_page' => 1,
        ]))->getData(true);
        $this->assertSame(2, $card['meta']['total']);
        $this->assertEquals(100.03, $card['data'][0]['balance']);
        $this->assertSame('manual', $card['data'][0]['source']);

        $summary = app(AdminBillingStatementController::class)->summary($this->request([
            'housing_community_id' => $unit->housing_community_id,
        ]))->getData(true);
        $this->assertEquals(50.02, $summary['data'][0]['closing_balance']);
    }

    public function test_source_updates_moves_direction_changes_and_deletes_are_reflected_without_ledger_writes(): void
    {
        $unit = $this->unit();
        $other = $this->unit();
        $invoice = $this->invoice($unit);
        $payment = $this->payment($unit);
        $this->assertFalse(UnitLedger::where('unit_id', $unit->id)->exists());
        $this->assertEquals(0, UnitAccount::details($unit->id)['current_balance']);
        $payment->update(['amount' => 1500.03, 'transaction_date' => '2026-02-04']);
        $this->assertEquals(499.97, UnitAccount::details($unit->id)['current_balance']);
        $payment->update(['unit_id' => $other->id]);
        $this->assertEquals(2000, UnitAccount::details($unit->id)['current_balance']);
        $this->assertEquals(-1500.03, UnitAccount::details($other->id)['current_balance']);
        $payment->update(['direction' => 'debit']);
        $this->assertEquals(0, UnitAccount::details($other->id)['current_balance']);
        $payment->update(['direction' => 'credit', 'unit_id' => null]);
        $this->assertEquals(0, UnitAccount::details($other->id)['current_balance']);
        $payment->delete();
        $invoice->update(['charges' => 2500]);
        $this->assertEquals(2500, UnitAccount::details($unit->id)['current_balance']);
        $invoice->delete();
        $this->assertEquals(0, UnitAccount::details($unit->id)['current_balance']);
        $this->assertFalse(UnitLedger::whereIn('unit_id', [$unit->id, $other->id])->exists());
    }

    public function test_tenant_and_reporting_views_use_the_same_direct_sources(): void
    {
        $unit = $this->unit();
        $other = $this->unit();
        $this->invoice($unit);
        $this->payment($unit);
        $this->payment($other);
        UnitLedger::createPayment($unit->id, '2026-01-10', 10000, 'Obsolete', 'bank_transaction', 1);
        $owner = Owner::create(['full_name' => 'Test owner']);
        $unit->owners()->attach($owner->id);
        $user = new User(['role' => 'tenant', 'owner_id' => $owner->id]);
        $request = $this->request([], $user);

        $dashboard = app(TenantDashboardController::class)($request)->getData(true);
        $this->assertEquals(0, $dashboard['stats']['total_balance']);
        $this->assertCount(1, $dashboard['units']);
        $card = app(TenantPortalController::class)->statements($request)->getData(true);
        $this->assertSame(['bank', 'invoice'], array_column($card['data'], 'source'));
        $this->assertEquals([-2000, 0], array_column($card['data'], 'balance'));
        $balance = app(TenantPortalController::class)->balance($request)->getData(true);
        $this->assertEquals(2000, $balance['data'][0]['total_payments']);
        $overview = app(AdminReportingController::class)->unitOverview($this->request(['unit_id' => $unit->id]))->getData(true);
        $this->assertEquals(0, $overview['data']['summary']['current_balance']);
        $this->assertCount(1, $overview['data']['payments']);
        $months = app(AdminReportingController::class)->paymentsByMonth($this->request([
            'housing_community_id' => $unit->housing_community_id, 'year' => 2026,
        ]))->getData(true);
        $this->assertEquals(2000, $months['data']['rows'][0]['monthly']['01']);
    }

    public function test_issuing_and_reissuing_a_bill_does_not_create_ledger_copies(): void
    {
        $unit = $this->unit();
        $generator = Mockery::mock(BillingStatementGenerator::class, [app(IpsQrGenerator::class)])
            ->makePartial()->shouldAllowMockingProtectedMethods();
        $generator->shouldReceive('prepareUnitData')->twice()->andReturn(['totalAmount' => 2000]);
        $generator->shouldReceive('saveStatement')->twice()->andReturn(storage_path('app/test.pdf'));
        $pdf = Mockery::mock(\Barryvdh\DomPDF\PDF::class);
        $pdf->shouldReceive('setPaper')->twice()->with('a4')->andReturnSelf();
        $pdf->shouldReceive('setOption')->twice()->with('defaultFont', 'DejaVu Sans')->andReturnSelf();
        Pdf::shouldReceive('loadView')->twice()->andReturn($pdf);
        $generator->issueForUnit($unit, '2026-01');
        $generator->issueForUnit($unit, '2026-01');
        $this->assertSame(1, UnitBillingStatement::where('unit_id', $unit->id)->count());
        $this->assertFalse(UnitLedger::where('unit_id', $unit->id)->exists());
        $this->assertEquals(2000, UnitAccount::details($unit->id)['current_balance']);
    }
}
