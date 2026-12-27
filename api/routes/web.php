<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'message' => 'API only mode. Use /api/v1 endpoints.',
    ]);
});
