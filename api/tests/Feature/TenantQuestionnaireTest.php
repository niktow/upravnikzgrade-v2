<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\AdminBillingStatementController;
use App\Http\Controllers\Api\AdminHousingCommunityController;
use App\Models\BankAccount;
use App\Models\BankTransaction;
use App\Models\HousingCommunity;
use App\Models\Owner;
use App\Models\Unit;
use App\Models\UnitBillingStatement;
use App\Models\UnitLedger;
use App\Models\User;
use App\Services\TenantQuestionnairePdfGenerator;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Mockery;
use Tests\TestCase;

class TenantQuestionnaireTest extends TestCase
{
    use DatabaseTransactions;

    public function test_community_update_saves_manager_details_and_proposal_order(): void
    {
        $community = HousingCommunity::create([
            'name' => 'Upitnik test',
            'address_line' => 'Test 1',
            'city' => 'Test',
        ]);
        $request = Request::create('/admin/housing-communities/' . $community->id, 'PUT', [
            'name' => 'Upitnik test',
            'address_line' => 'Test 1',
            'city' => 'Test',
            'status' => 'active',
            'manager_name' => 'Ime Upravnika',
            'manager_phone' => '+381 60 123 4567',
            'manager_email' => 'upravnik@example.rs',
            'proposals' => ['Popravka lifta', 'Krečenje ulaza'],
        ]);
        $request->setUserResolver(fn () => new User(['role' => 'admin']));

        $response = app(AdminHousingCommunityController::class)
            ->update($request, $community)
            ->getData(true);

        $this->assertSame('Ime Upravnika', $response['data']['manager_name']);
        $this->assertSame('+381 60 123 4567', $response['data']['manager_phone']);
        $this->assertSame('upravnik@example.rs', $response['data']['manager_email']);
        $this->assertSame(['Popravka lifta', 'Krečenje ulaza'], $response['data']['proposals']);
        $this->assertSame(
            ['Popravka lifta', 'Krečenje ulaza'],
            $community->proposals()->pluck('title')->all()
        );
    }

    public function test_questionnaire_download_renders_a_pdf_for_its_unit(): void
    {
        $community = HousingCommunity::create([
            'name' => 'Upitnik test',
            'address_line' => 'Test 1',
            'city' => 'Test',
            'manager_name' => 'Ime Upravnika',
            'manager_phone' => '+381 60 123 4567',
            'manager_email' => 'upravnik@example.rs',
        ]);
        $community->proposals()->create(['title' => 'Popravka lifta', 'position' => 0]);
        $unit = Unit::create([
            'housing_community_id' => $community->id,
            'identifier' => 'Lokal 1',
        ]);
        UnitBillingStatement::create([
            'housing_community_id' => $community->id,
            'unit_id' => $unit->id,
            'period' => '2026-10',
            'opening_balance' => 100,
            'charges' => 2000,
            'payments' => 500,
            'closing_balance' => 1600,
            'generated_at' => '2026-11-01',
        ]);
        $request = Request::create('/admin/billing-statements/questionnaire/download', 'GET', [
            'unit_id' => $unit->id,
            'period' => '2026-10',
        ]);
        $request->setUserResolver(fn () => new User(['role' => 'admin']));

        $response = app(AdminBillingStatementController::class)->downloadQuestionnaire(
            $request,
            app(TenantQuestionnairePdfGenerator::class)
        );

        $this->assertSame('application/pdf', $response->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF-', $response->getContent());
    }

    public function test_questionnaire_reports_current_year_invoices_and_payments_for_the_unit(): void
    {
        $this->travelTo(Carbon::parse('2026-11-24'));
        $community = HousingCommunity::create([
            'name' => 'Zajednica', 'address_line' => 'Test 1', 'city' => 'Test',
            'manager_name' => 'Ime Upravnika', 'manager_phone' => '060123456',
            'manager_email' => 'upravnik@example.rs',
        ]);
        $unit = Unit::create([
            'housing_community_id' => $community->id, 'identifier' => 'Stan 1',
            'type' => 'stan', 'occupant_count' => 3,
        ]);
        $owner = Owner::create(['full_name' => 'Ime Vlasnika']);
        $unit->owners()->attach($owner);
        $community->proposals()->create(['title' => 'Popravka lifta', 'position' => 0]);

        foreach (['2025-12' => 111, '2026-01' => 222, '2026-10' => 333, '2027-01' => 444] as $period => $amount) {
            $statement = UnitBillingStatement::create([
                'housing_community_id' => $community->id, 'unit_id' => $unit->id,
                'period' => $period, 'charges' => $amount, 'generated_at' => '2026-11-01',
            ]);
        }
        $account = BankAccount::create([
            'housing_community_id' => $community->id, 'bank_name' => 'Test', 'account_number' => 'test',
        ]);
        foreach ([
            ['2025-12-31', 'credit', 555],
            ['2026-02-01', 'credit', 666],
            ['2026-03-01', 'debit', 777],
            ['2027-01-01', 'credit', 888],
        ] as [$date, $direction, $amount]) {
            $payment = BankTransaction::create([
                'bank_account_id' => $account->id, 'unit_id' => $unit->id,
                'transaction_date' => $date, 'direction' => $direction, 'amount' => $amount,
            ]);
            if ($amount === 666) {
                UnitLedger::createPayment($unit->id, $date, 999, 'Stara kopija', 'bank_transaction', $payment->id);
            }
        }
        UnitLedger::createPayment($unit->id, '2026-04-01', 123, 'Ručna uplata');
        $other = Unit::create(['housing_community_id' => $community->id, 'identifier' => 'Stan 2']);
        UnitBillingStatement::create([
            'housing_community_id' => $community->id, 'unit_id' => $other->id,
            'period' => '2026-01', 'charges' => 9999, 'generated_at' => '2026-01-01',
        ]);
        BankTransaction::create([
            'bank_account_id' => $account->id, 'unit_id' => $other->id,
            'transaction_date' => '2026-02-01', 'direction' => 'credit', 'amount' => 9999,
        ]);

        $pdf = Mockery::mock(\Barryvdh\DomPDF\PDF::class);
        $pdf->shouldReceive('setPaper')->once()->with('a4')->andReturnSelf();
        $pdf->shouldReceive('setOption')->once()->with('defaultFont', 'DejaVu Sans')->andReturnSelf();
        Pdf::shouldReceive('loadView')->once()->withArgs(function ($name, $data) {
            $this->assertSame('billing.questionnaire', $name);
            $this->assertSame(2026, $data['year']);
            $this->assertSame(['2026-01', '2026-10'], $data['invoices']->pluck('period')->all());
            $this->assertEquals([666, 123], $data['payments']->pluck('amount')->map(fn ($amount) => (float) $amount)->all());
            $html = view($name, $data)->render();
            foreach (['IZVEŠTAJ 2026', 'Stan 1', 'Ime Vlasnika', 'Izdati računi',
                'Evidentirane uplate', '01.02.2026.', '01.04.2026.',
                'Predlog za realizaciju:', 'class="proposal-box"',
                'Svi predlozi za realizaciju biće popisani i razmotreni na narednoj skupštini stanara.',
                'dostavite direktno upravniku ili ubacite u sanduče stana 13',
                'Upravnik stambene zajednice', 'Nikola Tomić', 'Tel: 065 220768',
                'E-mail: szcaradusana14a@gmail.com'] as $text) {
                $this->assertStringContainsString($text, $html);
            }
            $this->assertStringNotContainsString('Kontakt upravnika:', $html);
            $this->assertStringNotContainsString('Upitnik za stanare', $html);
            $this->assertStringNotContainsString('060123456', $html);
            $this->assertStringNotContainsString('Popravka lifta', $html);
            $this->assertStringNotContainsString('prioritet', $html);
            $this->assertStringContainsString('Trenutno stanje za 2026. godinu:', $html);
            $this->assertStringContainsString('Svi računi izmireni + pretplata 234,00 RSD', $html);
            $this->assertStringNotContainsString('-234,00 RSD', $html);
            $this->assertGreaterThan(strpos($html, 'Predlog za realizaciju:'), strpos($html, 'Nikola Tomić'));
            $questionnaire = substr($html, strpos($html, '<section class="questionnaire">'));
            $header = substr($html, 0, strpos($html, '<section class="questionnaire">'));
            $this->assertStringNotContainsString('Članova domaćinstva:', $header);
            $this->assertStringContainsString('Broj članova domaćinstva:<span class="field-line"></span>', $questionnaire);
            $invoiceHeader = view('billing.partials.unit-header', [
                'community' => $data['community'],
                'unit' => $data['unit'],
                'owners' => $data['owners'],
                'badge' => 'OBRAČUN',
            ])->render();
            $this->assertStringContainsString('Članova domaćinstva:', $invoiceHeader);
            $this->assertStringContainsString('&#9986;', $questionnaire);
            $this->assertStringContainsString('Jedinica: <strong>Stan 1</strong>', $questionnaire);
            $this->assertStringContainsString('Vlasnik: <strong>Ime Vlasnika</strong>', $questionnaire);
            $this->assertLessThan(strpos($questionnaire, 'Broj telefona:'), strpos($questionnaire, 'Ime Vlasnika'));

            return true;
        })->andReturn($pdf);

        $statement = UnitBillingStatement::query()->with('unit:id,identifier,housing_community_id')->findOrFail($statement->id);
        app(TenantQuestionnairePdfGenerator::class)->generate($statement);
    }

    public function test_annual_balance_displays_debt_and_zero_without_prepayment(): void
    {
        $data = [
            'unit' => new Unit(['identifier' => 'Stan 1']),
            'community' => new HousingCommunity(['name' => 'Zajednica', 'address_line' => 'Test', 'city' => 'Test']),
            'owners' => collect(),
            'year' => 2026,
            'invoices' => collect([
                new UnitBillingStatement(['period' => '2026-01', 'charges' => 0.30]),
            ]),
            'payments' => collect([
                new UnitLedger(['date' => '2026-01-01', 'amount' => 0.10]),
                new UnitLedger(['date' => '2026-01-02', 'amount' => 0.20]),
            ]),
        ];

        $html = view('billing.questionnaire', $data)->render();
        $this->assertStringContainsString('Svi računi izmireni', $html);
        $this->assertStringNotContainsString('pretplata', $html);

        $data['invoices'] = collect([new UnitBillingStatement(['period' => '2026-01', 'charges' => 2000])]);
        $data['payments'] = collect();
        $html = view('billing.questionnaire', $data)->render();
        $this->assertStringContainsString('dug 2.000,00 RSD', $html);
        $this->assertStringNotContainsString('pretplata', $html);
        $this->assertStringNotContainsString('Svi računi izmireni', $html);

        $data['payments'] = collect([new UnitLedger(['date' => '2026-01-02', 'amount' => 6000])]);
        $html = view('billing.questionnaire', $data)->render();
        $this->assertStringContainsString('Svi računi izmireni + pretplata 4.000,00 RSD', $html);
        $this->assertStringNotContainsString('-4.000,00', $html);
    }
}
