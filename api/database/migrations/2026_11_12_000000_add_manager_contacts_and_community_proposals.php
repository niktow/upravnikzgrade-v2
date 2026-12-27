<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('housing_communities', function (Blueprint $table) {
            $table->string('manager_name')->nullable();
            $table->string('manager_phone')->nullable();
            $table->string('manager_email')->nullable();
        });

        Schema::create('community_proposals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('housing_community_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->index(['housing_community_id', 'position']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('community_proposals');

        Schema::table('housing_communities', function (Blueprint $table) {
            $table->dropColumn(['manager_name', 'manager_phone', 'manager_email']);
        });
    }
};
