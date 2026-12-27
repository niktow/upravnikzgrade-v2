<div class="header">
    <h1>{{ $community->name }}</h1>
    <div class="subtitle">{{ $community->address_line }}, {{ $community->city }} | PIB: {{ $community->tax_id }}</div>
    <div class="period-badge">{{ $badge }}</div>
</div>

<div class="info-card-none">
    <div class="info-card-title">Podaci o jedinici</div>
    <div class="info-row">
        <div class="info-label">
            @if($unit->type === 'stan')
                Stambena jedinica:
            @elseif($unit->type === 'lokal')
                Poslovni prostor:
            @else
                Jedinica:
            @endif
        </div>
        <div class="info-value large">{{ $unit->identifier }}</div>
    </div>
    <div class="info-row">
        <div class="info-label">Vlasnik:</div>
        <div class="info-value large">
            @if($owners->count() > 0)
                {{ $owners->first()->full_name }}
            @else
                -
            @endif
        </div>
    </div>
    @if($unit->area)
    <div class="info-row">
        <div class="info-label">Površina:</div>
        <div class="info-value">{{ number_format((float) $unit->area, 2, ',', '.') }} m²</div>
    </div>
    @endif
    @if(($showOccupantCount ?? true) && $unit->type === 'stan' && $unit->occupant_count)
    <div class="info-row">
        <div class="info-label">Članova domaćinstva:</div>
        <div class="info-value">{{ $unit->occupant_count }}</div>
    </div>
    @endif
</div>
