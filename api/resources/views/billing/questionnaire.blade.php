<!DOCTYPE html>
<html lang="sr">
<head>
    <meta charset="UTF-8">
    <style>
        @page {
            size: A4 portrait;
            margin: 15mm;
        }

        body {
            color: #000;
            font-family: 'DejaVu Sans', sans-serif;
            font-size: 10pt;
            line-height: 1.4;
            margin: 0;
            padding: 0;
        }

        .header {
            border-bottom: 2px solid #000;
            padding-bottom: 10px;
            margin-bottom: 12px;
        }

        .header h1 {
            margin: 0 0 3px 0;
            font-size: 13pt;
            font-weight: bold;
        }

        .header .subtitle {
            font-size: 8pt;
        }

        .period-badge {
            display: inline-block;
            border: 2px solid #000;
            padding: 3px 10px;
            font-size: 9pt;
            margin-top: 6px;
            font-weight: bold;
        }

        .info-card-title {
            font-size: 8pt;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-bottom: 8px;
            border-bottom: 2px solid #000;
            padding-bottom: 4px;
        }

        .info-row {
            display: table;
            width: 100%;
            margin-bottom: 4px;
        }

        .info-label {
            display: table-cell;
            width: 40%;
            font-size: 8pt;
        }

        .info-value {
            display: table-cell;
            font-weight: bold;
            font-size: 9pt;
        }

        .info-value.large {
            font-size: 11pt;
        }

        p {
            margin: 0;
        }

        table {
            border-collapse: collapse;
            width: 100%;
        }

        .summary {
            margin-top: 10px;
            font-size: 9px;
        }

        .summary th, .summary td {
            width: 50%;
            vertical-align: top;
        }

        .summary th, .summary td {
            border: 1px solid #cbd5e1;
            padding: 4px 5px;
            text-align: left;
        }

        .summary th {
            background: #f1f5f9;
            font-weight: bold;
        }

        .manager-contact {
            margin-top: 8px;
            page-break-inside: avoid;
        }

        .questionnaire {
            color: #172033;
            font-size: 9px;
            line-height: 1.25;
        }

        .cut-line {
            display: table;
            width: 100%;
            margin: 12px 0 8px;
        }

        .cut-icon, .cut-rule {
            display: table-cell;
            vertical-align: middle;
        }

        .cut-icon {
            font-size: 14pt;
            padding-right: 5px;
            width: 20px;
        }

        .cut-rule div {
            border-top: 1px dashed #000;
        }

        .questionnaire-header {
            page-break-inside: avoid;
        }

        .questionnaire-unit {
            margin-bottom: 7px;
        }

        .intro {
            margin-bottom: 7px;
        }

        .contact-fields {
            margin-bottom: 7px;
        }

        .field-line {
            border-bottom: 1px solid #64748b;
            display: inline-block;
            height: 13px;
            margin-left: 4px;
            width: 175px;
        }

        .field-line.email {
            width: 245px;
        }

        .proposal-box {
            border: 1px solid #334155;
            height: 25mm;
            margin-top: 4px;
            page-break-inside: avoid;
        }
    </style>
</head>
<body>
    @include('billing.partials.unit-header', ['badge' => 'IZVEŠTAJ ' . $year, 'showOccupantCount' => false])

    <section>
        <table class="summary">
            <thead>
                <tr>
                    <th>Izdati računi</th>
                    <th>Evidentirane uplate</th>
                </tr>
            </thead>
            <tbody>
                @for($index = 0; $index < max(1, $invoices->count(), $payments->count()); $index++)
                    <tr>
                        <td>
                            @if(isset($invoices[$index]))
                                {{ $invoices[$index]->period }} — {{ number_format((float) $invoices[$index]->charges, 2, ',', '.') }} RSD
                            @elseif($index === 0)
                                Nema izdatih računa.
                            @endif
                        </td>
                        <td>
                            @if(isset($payments[$index]))
                                {{ $payments[$index]->date->format('d.m.Y.') }} — {{ number_format((float) $payments[$index]->amount, 2, ',', '.') }} RSD
                            @elseif($index === 0)
                                Nema evidentiranih uplata.
                            @endif
                        </td>
                    </tr>
                @endfor
                @php($yearBalance = round((float) $invoices->sum('charges') - (float) $payments->sum('amount'), 2))
                <tr>
                    <th colspan="2">
                        Trenutno stanje za {{ $year }}. godinu:
                        @if($yearBalance > 0)
                            dug {{ number_format($yearBalance, 2, ',', '.') }} RSD
                        @elseif($yearBalance < 0)
                            Svi računi izmireni + pretplata {{ number_format(abs($yearBalance), 2, ',', '.') }} RSD
                        @else
                            Svi računi izmireni
                        @endif
                    </th>
                </tr>
            </tbody>
        </table>
    </section>

    <section class="questionnaire">
        <div class="questionnaire-header">
            <div class="cut-line">
                <div class="cut-icon">&#9986;</div>
                <div class="cut-rule"><div></div></div>
            </div>
            <p class="intro">
                Donji deo popunite i dostavite direktno upravniku ili ubacite u sanduče stana 13.
            </p>
            <div class="questionnaire-unit">
                <p>Jedinica: <strong>{{ $unit->identifier }}</strong></p>
                <p style="margin-top: 4px;">Vlasnik: <strong>{{ $owners->first() ? $owners->first()->full_name : '-' }}</strong></p>
            </div>
        </div>
        <div class="contact-fields">
            <p>Broj telefona:<span class="field-line"></span></p>
            <p style="margin-top: 4px;">Email adresa:<span class="field-line email"></span></p>
            <p style="margin-top: 4px;">Broj članova domaćinstva:<span class="field-line"></span></p>
        </div>
        <p>Predlog za realizaciju:</p>
        <div class="proposal-box"></div>
        <p style="margin-top: 7px;">Svi predlozi za realizaciju biće popisani i razmotreni na narednoj skupštini stanara.</p>
        <p class="manager-contact">
            Upravnik stambene zajednice<br>
            Nikola Tomić<br>
            Tel: 065 220768<br>
            E-mail: szcaradusana14a@gmail.com
        </p>
    </section>
</body>
</html>
