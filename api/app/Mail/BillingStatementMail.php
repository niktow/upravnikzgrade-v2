<?php

namespace App\Mail;

use App\Models\UnitBillingStatement;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class BillingStatementMail extends Mailable
{
    use Queueable, SerializesModels;

    public UnitBillingStatement $statement;
    private string $pdfPath;

    public function __construct(UnitBillingStatement $statement, string $pdfPath)
    {
        $this->statement = $statement;
        $this->pdfPath = $pdfPath;
    }

    public function build(): self
    {
        $communityName = optional($this->statement->housingCommunity)->name ?? '';
        $periodLabel = $this->statement->period_label;

        return $this
            ->subject("Račun za {$periodLabel} - {$communityName}")
            ->view('emails.billing-statement')
            ->with([
                'periodLabel' => $periodLabel,
                'communityName' => $communityName,
                'closingBalance' => number_format((float) $this->statement->closing_balance, 2, ',', '.'),
            ])
            ->attach($this->pdfPath, [
                'as' => sprintf('racun_%s.pdf', $this->statement->period),
                'mime' => 'application/pdf',
            ]);
    }
}
