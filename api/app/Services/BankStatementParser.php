<?php

namespace App\Services;

use App\Models\BankAccount;
use App\Models\Unit;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Smalot\PdfParser\Parser as PdfParser;

class BankStatementParser
{
    private PdfParser $pdfParser;

    public function __construct()
    {
        $this->pdfParser = new PdfParser();
    }

    /**
     * Parse a bank statement PDF and return structured data.
     */
    public function parseFile(string $filePath, int $bankAccountId): array
    {
        $pdf      = $this->pdfParser->parseFile($filePath);
        $elements = $this->extractElements($pdf);

        $bankAccount        = BankAccount::with('housingCommunity')->find($bankAccountId);
        $housingCommunityId = $bankAccount ? $bankAccount->housing_community_id : null;

        $meta         = $this->extractStatementMeta($elements);
        $transactions = $this->extractTransactions($elements, $meta['statement_date']);

        // Auto-match units via reference number for credit transactions
        foreach ($transactions as &$txn) {
            if ($txn['direction'] === 'credit' && $txn['reference_number'] && $housingCommunityId) {
                $match = $this->decodeReference($txn['reference_number'], $housingCommunityId);
                $txn['matched_unit_id'] = $match['unit_id'];
                $txn['matched_period']  = $match['period'];
                $txn['reference_valid'] = $match['valid'];
            } else {
                $txn['matched_unit_id'] = null;
                $txn['matched_period']  = null;
                $txn['reference_valid'] = false;
            }
        }
        unset($txn);

        return array_merge($meta, ['transactions' => $transactions]);
    }

    // -----------------------------------------------------------------------
    // Element extraction
    // -----------------------------------------------------------------------

    private function extractElements($pdf): array
    {
        $elements = [];
        foreach ($pdf->getPages() as $page) {
            foreach ($page->getTextArray($page) as $item) {
                $trimmed = trim($item);
                if ($trimmed !== '') {
                    $elements[] = $trimmed;
                }
            }
        }
        return $elements;
    }

    // -----------------------------------------------------------------------
    // Statement metadata
    // -----------------------------------------------------------------------

    private function extractStatementMeta(array $elements): array
    {
        $text = implode("\n", $elements);

        // Statement number: "IZVOD BROJ 40", "IZVOD BR. 40", "Izvod br: 40"
        $statementNumber = null;
        if (preg_match('/IZVOD\s+BR(?:OJ|\.)?\s*[:\-]?\s*(\d+)/iu', $text, $m)) {
            $statementNumber = (int) $m[1];
        }

        // Statement date: "Od: 17.04.2026"
        $statementDate = null;
        if (preg_match('/Od:\s*(\d{2}\.\d{2}\.\d{4})/i', $text, $m)) {
            try {
                $statementDate = Carbon::createFromFormat('d.m.Y', $m[1])->format('Y-m-d');
            } catch (\Exception $e) {
                Log::warning('BankStatementParser: Could not parse statement date: ' . $m[1]);
            }
        }

        // Our own account number: "Račun: 105-0409803000018-11"
        $accountNumber = null;
        if (preg_match('/Račun:\s*(\d{3}-\d{13}-\d{2})/i', $text, $m)) {
            $accountNumber = $m[1];
        }

        // Bank name
        $bankName = null;
        foreach (['AikBank', 'Komercijalna banka', 'Raiffeisen', 'UniCredit',
                  'Banca Intesa', 'Erste', 'ProCredit', 'NLB', 'OTP', 'Halkbank'] as $pattern) {
            if (stripos($text, $pattern) !== false) {
                $bankName = $pattern;
                break;
            }
        }

        // Balances: the 4 consecutive amounts that appear right after the last purpose element
        // (in element stream order: total_duguje, total_potrazuje, previous_balance, new_balance)
        [$previousBalance, $newBalance] = $this->findBalances($elements);

        return [
            'statement_number' => $statementNumber,
            'statement_date'   => $statementDate,
            'account_number'   => $accountNumber,
            'bank_name'        => $bankName,
            'previous_balance' => $previousBalance,
            'new_balance'      => $newBalance,
        ];
    }

    /**
     * Find previous and new balance.
     * They appear as the 3rd and 4th consecutive amounts after the last purpose element.
     * (1st=total_duguje, 2nd=total_potrazuje, 3rd=previous_balance, 4th=new_balance)
     */
    private function findBalances(array $elements): array
    {
        $lastPurposeIdx = null;
        foreach ($elements as $i => $el) {
            if ($this->isPurpose($el)) {
                $lastPurposeIdx = $i;
            }
        }

        if ($lastPurposeIdx === null) {
            return [null, null];
        }

        $summaryAmounts = [];
        for ($i = $lastPurposeIdx + 1; $i < count($elements) && count($summaryAmounts) < 4; $i++) {
            if ($this->isAmount($elements[$i])) {
                $summaryAmounts[] = $this->parseAmount($elements[$i]);
            } elseif (count($summaryAmounts) > 0) {
                break; // stop at first non-amount after collecting started
            }
        }

        return [
            $summaryAmounts[2] ?? null, // previous balance (3rd amount)
            $summaryAmounts[3] ?? null, // new balance (4th amount)
        ];
    }

    // -----------------------------------------------------------------------
    // Transaction extraction
    // -----------------------------------------------------------------------

    /**
     * AikBank element stream structure (per-page data zone, before "Komitent:" label):
     *
     *   AMOUNTS BLOCK: all Duguje (debit) amounts first, then all Potražuje (credit) amounts
    *   REFS BLOCK:    refs in visual row order — IPS (97 - X), debit (- X/X), zaduženja (0 - X)
    *                  plus fallback for typo variant "0 - 2826070002" (intended IPS)
     *   COUNTERPARTIES: names/addresses in visual row order (1 or 2 elements per txn)
     *   PURPOSES:      strings ending or starting with "/" in visual row order
     *
     * After purposes (but still before "Komitent:"):
     *   total_duguje, total_potrazuje, previous_balance, new_balance
     */
    private function extractTransactions(array $elements, ?string $statementDate): array
    {
        $dataStart    = $this->findFirstAmountIndex($elements);
        $summaryStart = $this->findLabelIndex($elements, 'Komitent:');

        if ($dataStart === null || $summaryStart === null) {
            return [];
        }

        // ---- Parse data zone into buckets (zone state machine) ----
        $amounts         = [];
        $ipsRefs         = []; // 97 - XXXXXXXX  (credits)
        $debitRefs       = []; // - 116/26 etc   (debits)
        $rawCounterparties = [];
        $purposes        = [];
        $zone            = 'amounts';

        for ($i = $dataStart; $i < $summaryStart; $i++) {
            $el = $elements[$i];

            if ($zone === 'amounts') {
                if ($this->isAmount($el)) {
                    $amounts[] = $this->parseAmount($el);
                } else {
                    $zone = 'refs';
                    // fall through to refs handling below
                }
            }

            if ($zone === 'refs') {
                if ($this->isIpsRef($el) || $this->isMistypedZeroIpsRef($el)) {
                    $ipsRefs[] = $el;
                    continue;
                }
                if ($this->isZaduzenjaRef($el)) {
                    continue; // skip batch zaduženja ref
                }
                if ($this->isDebitRef($el)) {
                    $debitRefs[] = $el;
                    continue;
                }
                // Not a ref → move to counterparties
                $zone = 'counterparties';
                // fall through
            }

            if ($zone === 'counterparties') {
                if ($this->isPurpose($el)) {
                    $zone = 'purposes';
                    // fall through
                } else {
                    $rawCounterparties[] = $el;
                    continue;
                }
            }

            if ($zone === 'purposes' && $this->isPurpose($el)) {
                $purposes[] = trim($el, '/');
            }
        }

        // ---- Split amounts: debits first, credits last ----
        $nCredit     = count($ipsRefs);
        $nDebitRef   = count($debitRefs);
        $nDebitTotal = count($amounts) - $nCredit;

        $creditAmounts = array_slice($amounts, $nDebitTotal);
        $debitAmounts  = array_slice($amounts, 0, $nDebitTotal);

        // ---- Group multi-line counterparties ----
        $nTxnsWithCounterparty = $nCredit + $nDebitRef; // bank fees have no counterparty element
        $counterparties = $this->groupCounterparties($rawCounterparties, $nTxnsWithCounterparty);

        // ---- Extract per-txn data from summary section ----
        $purposeCodes        = $this->extractPurposeCodesFromSummary($elements, $summaryStart);
        $counterpartyAccounts = $this->extractCounterpartyAccountsFromSummary($elements, $summaryStart);

        // ---- Build transactions (visual row order: credits first, then debits) ----
        $transactions = [];
        $txnIdx       = 0;

        // Credit transactions
        foreach ($ipsRefs as $i => $ref) {
            $transactions[] = [
                'direction'            => 'credit',
                'amount'               => $creditAmounts[$i] ?? 0.0,
                'reference_number'     => $this->normalizeIpsRef($ref),
                'purpose_code'         => $purposeCodes[$txnIdx] ?? null,
                'counterparty_name'    => isset($counterparties[$txnIdx])
                    ? $this->extractNameFromContactLine($counterparties[$txnIdx])
                    : null,
                'counterparty_account' => $counterpartyAccounts[$txnIdx] ?? null,
                'transaction_date'     => $statementDate,
                'purpose'              => $purposes[$txnIdx] ?? null,
            ];
            $txnIdx++;
        }

        // Debit transactions (with ref)
        foreach ($debitRefs as $j => $ref) {
            $transactions[] = [
                'direction'            => 'debit',
                'amount'               => $debitAmounts[$j] ?? 0.0,
                'reference_number'     => trim($ref),
                'purpose_code'         => $purposeCodes[$txnIdx] ?? null,
                'counterparty_name'    => isset($counterparties[$txnIdx])
                    ? $this->extractNameFromContactLine($counterparties[$txnIdx])
                    : null,
                'counterparty_account' => $counterpartyAccounts[$txnIdx] ?? null,
                'transaction_date'     => $statementDate,
                'purpose'              => $purposes[$txnIdx] ?? null,
            ];
            $txnIdx++;
        }

        // Remaining debits (bank fees — no ref, no counterparty)
        $debitFeeStart = $nDebitRef;
        for ($k = $debitFeeStart; $k < count($debitAmounts); $k++) {
            $transactions[] = [
                'direction'            => 'debit',
                'amount'               => $debitAmounts[$k],
                'reference_number'     => null,
                'purpose_code'         => null,
                'counterparty_name'    => null,
                'counterparty_account' => null,
                'transaction_date'     => $statementDate,
                'purpose'              => $purposes[$txnIdx] ?? null,
            ];
            $txnIdx++;
        }

        return $transactions;
    }

    // -----------------------------------------------------------------------
    // Counterparty grouping
    // -----------------------------------------------------------------------

    /**
     * Merge multi-line counterparty elements into one string per transaction.
     *
     * A line is a "continuation" (address fragment) when:
     *   - It contains " - " (e.g., "BEOGRAD - PALILULA")
     *   - Its first word contains a digit (e.g., "DUŠANA14 A 2L")
     */
    private function groupCounterparties(array $raw, int $expectedCount): array
    {
        $grouped = [];
        $current = null;

        foreach ($raw as $el) {
            $isContinuation = $current !== null && $this->isAddressContinuation($el);

            if ($isContinuation) {
                // Discard — we only need the first (name) line
            } else {
                if ($current !== null) {
                    $grouped[] = $current;
                }
                $current = $el;
            }
        }

        if ($current !== null) {
            $grouped[] = $current;
        }

        return $grouped;
    }

    /**
     * Determine if an element is an address continuation line rather than a new counterparty name.
     */
    private function isAddressContinuation(string $el): bool
    {
        // Contains " - " with spaces (e.g., "BEOGRAD - PALILULA")
        if (str_contains($el, ' - ')) {
            return true;
        }

        // First word contains a digit (e.g., "DUŠANA14 A 2L", "14A ST")
        $firstWord = explode(' ', $el)[0];
        if (preg_match('/\d/', $firstWord)) {
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // Summary section extractors
    // -----------------------------------------------------------------------

    /**
     * Extract per-transaction purpose codes from the summary section.
     * They appear as 2-4 digit numbers after all "Šifra pl.:" labels.
     */
    private function extractPurposeCodesFromSummary(array $elements, int $summaryStart): array
    {
        $seenSifra = false;
        $codes     = [];

        for ($i = $summaryStart; $i < count($elements); $i++) {
            $el = $elements[$i];

            if (str_contains($el, 'Šifra pl.:')) {
                $seenSifra = true;
                continue;
            }

            if ($seenSifra) {
                if (preg_match('/^\d{2,4}$/', $el)) {
                    $codes[] = $el;
                } elseif (count($codes) > 0) {
                    break; // end of code block
                }
            }
        }

        return $codes;
    }

    /**
     * Extract per-transaction counterparty account numbers from the summary section.
     * They appear as standalone account number elements BEFORE the "Račun:" labels.
     */
    private function extractCounterpartyAccountsFromSummary(array $elements, int $summaryStart): array
    {
        // Find first "Račun:" in summary (not the bank header "Račun: 105-...")
        $firstRacunIdx = null;
        for ($i = $summaryStart; $i < count($elements); $i++) {
            if ($elements[$i] === 'Račun:') { // exactly "Račun:" without account number
                $firstRacunIdx = $i;
                break;
            }
        }

        if ($firstRacunIdx === null) {
            return [];
        }

        // Walk backward from firstRacunIdx collecting account-format strings
        $accounts = [];
        for ($i = $firstRacunIdx - 1; $i >= $summaryStart; $i--) {
            $el = $elements[$i];
            if (preg_match('/^\d{3}-\d{10,16}-\d{2}$/', $el)) {
                array_unshift($accounts, $el);
            } else {
                break;
            }
        }

        return $accounts;
    }

    // -----------------------------------------------------------------------
    // Reference number decoding
    // -----------------------------------------------------------------------

    /**
     * Decode an IPS model-97 reference to find the matching Unit and period.
     *
     * Format (digits only): 97 CC GGMMTTBB
     *   97 = model prefix
     *   CC = 2-digit MOD97 check digit
     *   GG = 2-digit year (e.g. 26 for 2026)
     *   MM = 2-digit month
     *   TT = unit type (00=stan, 01=lokal)
     *   BB = 2-digit unit number (from identifier like STAN-2 → 02)
     */
    public function decodeReference(string $reference, int $housingCommunityId): array
    {
        $result = ['unit_id' => null, 'period' => null, 'valid' => false];

        $digits = preg_replace('/\D/', '', $reference);

        if (strlen($digits) < 12 || substr($digits, 0, 2) !== '97') {
            return $result;
        }

        $callNumber = substr($digits, 4, 8); // GGMMTTBB
        $year       = (int) substr($callNumber, 0, 2);
        $month      = (int) substr($callNumber, 2, 2);
        $typeCode   = substr($callNumber, 4, 2);
        $unitNum    = (int) substr($callNumber, 6, 2);

        $fullYear = 2000 + $year;
        $unitType = $typeCode === '01' ? 'lokal' : 'stan';
        $period   = sprintf('%04d-%02d', $fullYear, $month);

        $units       = Unit::where('housing_community_id', $housingCommunityId)
            ->where('type', $unitType)
            ->get(['id', 'identifier']);
        $matchedUnit = null;

        foreach ($units as $unit) {
            preg_match('/(\d+)/', (string) $unit->identifier, $numMatch);
            if (isset($numMatch[1]) && (int) $numMatch[1] === $unitNum) {
                $matchedUnit = $unit;
                break;
            }
        }

        $result['period']  = $period;
        $result['unit_id'] = $matchedUnit ? $matchedUnit->id : null;
        $result['valid']   = $matchedUnit !== null;

        return $result;
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    /**
     * Normalize IPS-like refs.
     *
     * Examples:
     * - "97 - 3926030002" -> "973926030002"
     * - "0 - 2826070002"  -> "972826070002" (fallback for typo where model 97 is replaced with 0)
     */
    private function normalizeIpsRef(string $ref): string
    {
        $digits = preg_replace('/\D/', '', $ref);

        // Typo fallback: "0 - CCGGMMTTBB" (11 digits with leading 0)
        if (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            return '97' . substr($digits, 1);
        }

        return $digits;
    }

    /** "97 - XXXXXXXX" */
    private function isIpsRef(string $el): bool
    {
        return (bool) preg_match('/^97\s*-\s*\d{8,12}$/', $el);
    }

    /**
     * Common typo for IPS approvals: "0 - CCGGMMTTBB" instead of "97 - CCGGMMTTBB".
     *
     * We intentionally accept exactly 10 digits after dash to avoid catching
     * "Poziv na br.(zaduženja)" values that contain mixed alphanumeric tokens.
     */
    private function isMistypedZeroIpsRef(string $el): bool
    {
        return (bool) preg_match('/^0\s*-\s*\d{10}$/', $el);
    }

    /** "0 - xxx" batch zaduženja reference (bank internal, shared across multiple txns) */
    private function isZaduzenjaRef(string $el): bool
    {
        return (bool) preg_match('/^0\s*-\s*\S+/', $el);
    }

    /** "- 116/26", "- 03/2026" — debit (outgoing) payment reference */
    private function isDebitRef(string $el): bool
    {
        return (bool) preg_match('/^-\s*\S+$/', $el);
    }

    /** Strings ending or starting with "/" mark purposes (svrha doznake) */
    private function isPurpose(string $el): bool
    {
        return str_ends_with($el, '/') || str_starts_with($el, '/');
    }

    /** Monetary amount like "2,000.00" or "0.00" */
    private function isAmount(string $el): bool
    {
        return (bool) preg_match('/^\d{1,3}(,\d{3})*\.\d{2}$/', $el);
    }

    /** Parse "2,000.00" → 2000.0 */
    private function parseAmount(string $amount): float
    {
        return (float) str_replace(',', '', $amount);
    }

    /** Find index of first occurrence of a specific label in the elements array. */
    private function findLabelIndex(array $elements, string $label): ?int
    {
        foreach ($elements as $i => $el) {
            if (trim($el) === $label) {
                return $i;
            }
        }
        return null;
    }

    /** Find the index of the first monetary amount element. */
    private function findFirstAmountIndex(array $elements): ?int
    {
        foreach ($elements as $i => $el) {
            if ($this->isAmount($el)) {
                return $i;
            }
        }
        return null;
    }

    /**
     * Extract just the person/company name from a contact line.
     * Stops at the first word that contains a digit (house number, postal code).
     * Limits to 4 words to avoid capturing address info.
     */
    private function extractNameFromContactLine(string $line): string
    {
        $words     = preg_split('/\s+/', trim($line));
        $nameParts = [];

        foreach ($words as $word) {
            if (preg_match('/\d/', $word)) {
                break;
            }
            if (strlen(trim($word, ',. ')) < 2) {
                break;
            }
            $nameParts[] = rtrim($word, ',');
            if (count($nameParts) >= 4) {
                break;
            }
        }

        return implode(' ', $nameParts);
    }

    private function calculateMod97(string $callNumber): string
    {
        $numberWith00 = $callNumber . '00';
        $remainder    = intval($numberWith00) % 97;
        $checkDigit   = 98 - $remainder;
        return str_pad((string) $checkDigit, 2, '0', STR_PAD_LEFT);
    }
}
