<?php

use App\Http\Controllers\Api\AuthController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AdminDashboardController;
use App\Http\Controllers\Api\AdminBankAccountController;
use App\Http\Controllers\Api\AdminAssemblyMeetingController;
use App\Http\Controllers\Api\AdminAnnouncementController;
use App\Http\Controllers\Api\AdminBillingStatementController;
use App\Http\Controllers\Api\AdminBankTransactionController;
use App\Http\Controllers\Api\AdminBankStatementImportController;
use App\Http\Controllers\Api\AdminContractController;
use App\Http\Controllers\Api\AdminLetterheadDocumentController;
use App\Http\Controllers\Api\AdminDocumentController;
use App\Http\Controllers\Api\AdminExpenseController;
use App\Http\Controllers\Api\AdminExpenseOptionsController;
use App\Http\Controllers\Api\AdminHousingCommunityController;
use App\Http\Controllers\Api\AdminInspectionController;
use App\Http\Controllers\Api\AdminOwnerController;
use App\Http\Controllers\Api\AdminReportingController;
use App\Http\Controllers\Api\AdminUnitLedgerController;
use App\Http\Controllers\Api\AdminUnitTypePricingController;
use App\Http\Controllers\Api\AdminUnitController;
use App\Http\Controllers\Api\AdminVendorController;
use App\Http\Controllers\Api\AdminVendorInvoiceController;
use App\Http\Controllers\Api\TenantDashboardController;
use App\Http\Controllers\Api\TenantPortalController;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

Route::prefix('v1')->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/admin/dashboard', AdminDashboardController::class);
        Route::get('/admin/housing-communities', [AdminHousingCommunityController::class, 'index']);
        Route::post('/admin/housing-communities', [AdminHousingCommunityController::class, 'store']);
        Route::get('/admin/housing-communities/{housingCommunity}', [AdminHousingCommunityController::class, 'show']);
        Route::put('/admin/housing-communities/{housingCommunity}', [AdminHousingCommunityController::class, 'update']);

        Route::get('/admin/owners', [AdminOwnerController::class, 'index']);
        Route::post('/admin/owners', [AdminOwnerController::class, 'store']);
        Route::get('/admin/owners/{owner}', [AdminOwnerController::class, 'show']);
        Route::put('/admin/owners/{owner}', [AdminOwnerController::class, 'update']);

        Route::get('/admin/announcements/options', [AdminAnnouncementController::class, 'options']);
        Route::get('/admin/announcements', [AdminAnnouncementController::class, 'index']);
        Route::post('/admin/announcements', [AdminAnnouncementController::class, 'store']);
        Route::get('/admin/announcements/{announcement}', [AdminAnnouncementController::class, 'show']);
        Route::put('/admin/announcements/{announcement}', [AdminAnnouncementController::class, 'update']);

        Route::get('/admin/inspections/options', [AdminInspectionController::class, 'options']);
        Route::get('/admin/inspections', [AdminInspectionController::class, 'index']);
        Route::post('/admin/inspections', [AdminInspectionController::class, 'store']);
        Route::get('/admin/inspections/{inspection}', [AdminInspectionController::class, 'show']);
        Route::put('/admin/inspections/{inspection}', [AdminInspectionController::class, 'update']);

        Route::get('/admin/assembly-meetings/options', [AdminAssemblyMeetingController::class, 'options']);
        Route::get('/admin/assembly-meetings', [AdminAssemblyMeetingController::class, 'index']);
        Route::post('/admin/assembly-meetings', [AdminAssemblyMeetingController::class, 'store']);
        Route::get('/admin/assembly-meetings/{assemblyMeeting}', [AdminAssemblyMeetingController::class, 'show']);
        Route::put('/admin/assembly-meetings/{assemblyMeeting}', [AdminAssemblyMeetingController::class, 'update']);

        Route::get('/admin/documents/options', [AdminDocumentController::class, 'options']);
        Route::get('/admin/documents', [AdminDocumentController::class, 'index']);
        Route::post('/admin/documents', [AdminDocumentController::class, 'store']);
        Route::get('/admin/documents/{document}', [AdminDocumentController::class, 'show']);
        Route::put('/admin/documents/{document}', [AdminDocumentController::class, 'update']);

        Route::get('/admin/billing-statements/options', [AdminBillingStatementController::class, 'options']);
        Route::get('/admin/billing-statements/summary', [AdminBillingStatementController::class, 'summary']);
        Route::post('/admin/billing-statements/generate', [AdminBillingStatementController::class, 'generate']);
        Route::get('/admin/billing-statements/download', [AdminBillingStatementController::class, 'download']);
        Route::get('/admin/billing-statements/download-all', [AdminBillingStatementController::class, 'downloadAll']);
        Route::get('/admin/billing-statements/questionnaire/download', [AdminBillingStatementController::class, 'downloadQuestionnaire']);
        Route::get('/admin/billing-statements/questionnaires/download-all', [AdminBillingStatementController::class, 'downloadAllQuestionnaires']);
        Route::post('/admin/billing-statements/send-emails', [AdminBillingStatementController::class, 'sendEmails']);
        Route::get('/admin/billing-statements', [AdminBillingStatementController::class, 'index']);

        Route::get('/admin/expenses/options', AdminExpenseOptionsController::class);
        Route::get('/admin/expenses', [AdminExpenseController::class, 'index']);
        Route::post('/admin/expenses', [AdminExpenseController::class, 'store']);
        Route::get('/admin/expenses/{expense}', [AdminExpenseController::class, 'show']);
        Route::put('/admin/expenses/{expense}', [AdminExpenseController::class, 'update']);

        Route::get('/admin/unit-ledgers/options', [AdminUnitLedgerController::class, 'options']);
        Route::get('/admin/unit-ledgers', [AdminUnitLedgerController::class, 'index']);
        Route::post('/admin/unit-ledgers', [AdminUnitLedgerController::class, 'store']);
        Route::get('/admin/unit-ledgers/{unitLedger}', [AdminUnitLedgerController::class, 'show']);
        Route::put('/admin/unit-ledgers/{unitLedger}', [AdminUnitLedgerController::class, 'update']);

        Route::get('/admin/contracts/options', [AdminContractController::class, 'options']);
        Route::get('/admin/contracts', [AdminContractController::class, 'index']);
        Route::post('/admin/contracts', [AdminContractController::class, 'store']);
        Route::get('/admin/contracts/{contract}', [AdminContractController::class, 'show']);
        Route::put('/admin/contracts/{contract}', [AdminContractController::class, 'update']);

        Route::get('/admin/bank-accounts/options', [AdminBankAccountController::class, 'options']);
        Route::get('/admin/bank-accounts', [AdminBankAccountController::class, 'index']);
        Route::post('/admin/bank-accounts', [AdminBankAccountController::class, 'store']);
        Route::get('/admin/bank-accounts/{bankAccount}', [AdminBankAccountController::class, 'show']);
        Route::put('/admin/bank-accounts/{bankAccount}', [AdminBankAccountController::class, 'update']);

        Route::get('/admin/bank-transactions/options', [AdminBankTransactionController::class, 'options']);
        Route::get('/admin/bank-transactions', [AdminBankTransactionController::class, 'index']);
        Route::post('/admin/bank-transactions', [AdminBankTransactionController::class, 'store']);
        Route::get('/admin/bank-transactions/{bankTransaction}', [AdminBankTransactionController::class, 'show']);
        Route::put('/admin/bank-transactions/{bankTransaction}', [AdminBankTransactionController::class, 'update']);

        Route::get('/admin/reports/imported-statements', [AdminReportingController::class, 'importedStatements']);
        Route::get('/admin/reports/missing-bank-statements', [AdminReportingController::class, 'missingBankStatements']);
        Route::get('/admin/reports/payments-by-month', [AdminReportingController::class, 'paymentsByMonth']);
        Route::get('/admin/reports/debits-by-month', [AdminReportingController::class, 'debitsByMonth']);
        Route::get('/admin/reports/unit-overview', [AdminReportingController::class, 'unitOverview']);

        Route::post('/admin/bank-statements/preview', [AdminBankStatementImportController::class, 'preview']);
        Route::post('/admin/bank-statements/import', [AdminBankStatementImportController::class, 'import']);
        Route::post('/admin/bank-statements/manual', [AdminBankStatementImportController::class, 'manual']);
        Route::get('/admin/bank-statements/manual/{batchKey}', [AdminBankStatementImportController::class, 'showManual']);
        Route::post('/admin/bank-statements/manual/{batchKey}/transactions', [AdminBankStatementImportController::class, 'appendManualTransaction']);

        Route::post('/admin/letterhead-documents/generate', [AdminLetterheadDocumentController::class, 'generate']);

        Route::get('/admin/vendor-invoices/options', [AdminVendorInvoiceController::class, 'options']);
        Route::get('/admin/vendor-invoices', [AdminVendorInvoiceController::class, 'index']);
        Route::post('/admin/vendor-invoices', [AdminVendorInvoiceController::class, 'store']);
        Route::get('/admin/vendor-invoices/{vendorInvoice}', [AdminVendorInvoiceController::class, 'show']);
        Route::put('/admin/vendor-invoices/{vendorInvoice}', [AdminVendorInvoiceController::class, 'update']);

        Route::get('/admin/vendors', [AdminVendorController::class, 'index']);
        Route::post('/admin/vendors', [AdminVendorController::class, 'store']);
        Route::get('/admin/vendors/{vendor}', [AdminVendorController::class, 'show']);
        Route::put('/admin/vendors/{vendor}', [AdminVendorController::class, 'update']);

        Route::get('/admin/unit-type-pricings/options', [AdminUnitTypePricingController::class, 'options']);
        Route::get('/admin/unit-type-pricings', [AdminUnitTypePricingController::class, 'index']);
        Route::post('/admin/unit-type-pricings', [AdminUnitTypePricingController::class, 'store']);
        Route::get('/admin/unit-type-pricings/{unitTypePricing}', [AdminUnitTypePricingController::class, 'show']);
        Route::put('/admin/unit-type-pricings/{unitTypePricing}', [AdminUnitTypePricingController::class, 'update']);

        Route::get('/tenant/dashboard', TenantDashboardController::class);
        Route::get('/tenant/statements', [TenantPortalController::class, 'statements']);
        Route::get('/tenant/statements/download', [TenantPortalController::class, 'downloadStatementPdf']);
        Route::get('/tenant/announcements', [TenantPortalController::class, 'announcements']);
        Route::get('/tenant/balance', [TenantPortalController::class, 'balance']);
        Route::get('/tenant/expenses', [TenantPortalController::class, 'expenses']);

        Route::get('/admin/units/options', [AdminUnitController::class, 'options']);
        Route::get('/admin/units', [AdminUnitController::class, 'index']);
        Route::post('/admin/units', [AdminUnitController::class, 'store']);
        Route::get('/admin/units/{unit}', [AdminUnitController::class, 'show']);
        Route::put('/admin/units/{unit}', [AdminUnitController::class, 'update']);
    });

    Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
        return $request->user();
    });
});
