<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HousingCommunity;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminLetterheadDocumentController extends Controller
{
    /**
     * Tags that are safe to render inside dompdf.
     */
    private const ALLOWED_TAGS = '<p><b><strong><i><em><u><s><strike><h1><h2><h3><h4><ul><ol><li><br><span><div><table><tr><td><th>';

    public function generate(Request $request): StreamedResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'housing_community_id' => ['required', 'integer', 'exists:housing_communities,id'],
            'html_content'         => ['required', 'string', 'max:200000'],
            'stamp_image'          => ['nullable', 'file', 'mimes:png,jpg,jpeg,gif', 'max:5120'],
        ]);

        /** @var HousingCommunity $community */
        $community = HousingCommunity::findOrFail($validated['housing_community_id']);

        $htmlContent = strip_tags($validated['html_content'], self::ALLOWED_TAGS);

        $stampImageBase64 = null;
        if ($request->hasFile('stamp_image')) {
            $file = $request->file('stamp_image');
            $mime = $file->getMimeType() ?? 'image/png';
            $data = base64_encode((string) file_get_contents($file->getRealPath()));
            $stampImageBase64 = "data:{$mime};base64,{$data}";
        }

        $pdf = Pdf::loadView('letterhead.document', [
            'community'        => $community,
            'htmlContent'      => $htmlContent,
            'stampImageBase64' => $stampImageBase64,
        ])
            ->setPaper('a4')
            ->setOption('defaultFont', 'DejaVu Sans')
            ->setOption('isRemoteEnabled', false);

        return response()->streamDownload(
            function () use ($pdf) {
                echo $pdf->output();
            },
            'memorandum.pdf',
            ['Content-Type' => 'application/pdf']
        );
    }

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->isManager()) {
            abort(403, 'Nemate pristup ovom endpoint-u.');
        }
    }
}
