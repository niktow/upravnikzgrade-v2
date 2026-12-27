<!DOCTYPE html>
<html lang="sr">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
    <title>Memorandum – {{ $community->name }}</title>
    <style>
        @page {
            margin: 20mm 20mm 25mm 20mm;
            size: A4;
        }

        * {
            box-sizing: border-box;
        }

        body {
            font-family: 'DejaVu Sans', sans-serif;
            font-size: 10pt;
            line-height: 1.6;
            color: #111;
            margin: 0;
            padding: 0;
        }

        /* ── Letterhead header ── */
        .letterhead-header {
            border-bottom: 2px solid #1a3a6b;
            padding-bottom: 6mm;
            margin-bottom: 10mm;
            color: #1a3a6b;
        }

        .letterhead-name {
            font-size: 14pt;
            font-weight: bold;
            letter-spacing: 0.02em;
            margin-bottom: 3mm;
        }

        .header-cols {
            display: table;
            width: 100%;
            border-collapse: collapse;
        }

        .header-col {
            display: table-cell;
            width: 60%;
            vertical-align: top;
        }

        .header-col-right {
            display: table-cell;
            width: 40%;
            vertical-align: top;
        }

        .letterhead-info {
            font-size: 8.5pt;
            color: #333;
        }

        .letterhead-info table {
            border-collapse: collapse;
            width: 100%;
        }

        .letterhead-info td {
            padding: 1px 8px 1px 0;
            vertical-align: top;
        }

        .letterhead-info .lbl {
            color: #666;
            white-space: nowrap;
            width: 1%;
        }

        .letterhead-info .val {
            font-weight: bold;
        }

        /* ── Document body content ── */
        .document-body {
            font-size: 10pt;
            line-height: 1.7;
        }

        .document-body h1 {
            font-size: 14pt;
            font-weight: bold;
            margin: 0 0 4mm 0;
        }

        .document-body h2 {
            font-size: 12pt;
            font-weight: bold;
            margin: 4mm 0 3mm 0;
        }

        .document-body h3 {
            font-size: 11pt;
            font-weight: bold;
            margin: 3mm 0 2mm 0;
        }

        .document-body p {
            margin: 0 0 3mm 0;
        }

        .document-body ul,
        .document-body ol {
            margin: 0 0 3mm 5mm;
            padding: 0;
        }

        .document-body li {
            margin-bottom: 1mm;
        }

        /* ── Stamp image – top-right, just below the header, 1 cm past the page edge ── */
        .stamp-image {
            position: fixed;
            right: -40mm;
            top: 160mm;
            width: 120mm;
            height: 120mm;
            opacity: 0.38;
        }
    </style>
</head>
<body>

    {{-- Letterhead header --}}
    <div class="letterhead-header">
        <div class="letterhead-name">{{ $community->name }}</div>

        <div class="header-cols">
            {{-- Leva kolona: adresa, matični broj, PIB --}}
            <div class="header-col">
                <div class="letterhead-info">
                    <table>
                        @if($community->address_line || $community->city)
                        <tr>
                            <td class="lbl">Adresa:</td>
                            <td class="val">{{ $community->address_line }}{{ ($community->address_line && $community->city) ? ', ' : '' }}{{ $community->city }}{{ $community->postal_code ? ' ' . $community->postal_code : '' }}</td>
                        </tr>
                        @endif
                        @if($community->registry_number)
                        <tr>
                            <td class="lbl">Matični broj:</td>
                            <td class="val">{{ $community->registry_number }}</td>
                        </tr>
                        @endif
                        @if($community->tax_id)
                        <tr>
                            <td class="lbl">PIB:</td>
                            <td class="val">{{ $community->tax_id }}</td>
                        </tr>
                        @endif
                    </table>
                </div>
            </div>

            {{-- Desna kolona: tekući račun, e-pošta, telefon --}}
            <div class="header-col-right">
                <div class="letterhead-info">
                    <table>
                        @if($community->bank_account_number)
                        <tr>
                            <td class="lbl">Tekući račun:</td>
                            <td class="val">{{ $community->bank_account_number }}</td>
                        </tr>
                        @endif
                        @if($community->contact_email)
                        <tr>
                            <td class="lbl">E-pošta:</td>
                            <td class="val">{{ $community->contact_email }}</td>
                        </tr>
                        @endif
                        @if($community->contact_phone)
                        <tr>
                            <td class="lbl">Telefon:</td>
                            <td class="val">{{ $community->contact_phone }}</td>
                        </tr>
                        @endif
                    </table>
                </div>
            </div>
        </div>
    </div>

    {{-- User-authored content --}}
    <div class="document-body">
        {!! $htmlContent !!}
    </div>

    {{-- Stamp (optional) --}}
    @if($stampImageBase64)
    <img class="stamp-image" src="{{ $stampImageBase64 }}" alt="" />
    @endif

</body>
</html>
