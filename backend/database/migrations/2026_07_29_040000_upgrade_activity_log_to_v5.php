<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('activity_log', function (Blueprint $table): void {
            $table->json('attribute_changes')->nullable()->after('causer_id');
        });

        DB::table('activity_log')
            ->whereNotNull('properties')
            ->orderBy('id')
            ->chunkById(500, function ($rows): void {
                foreach ($rows as $row) {
                    $properties = json_decode((string) $row->properties, true);

                    if (! is_array($properties)) {
                        continue;
                    }

                    $attributeChanges = array_intersect_key(
                        $properties,
                        array_flip(['attributes', 'old'])
                    );
                    $customProperties = array_diff_key(
                        $properties,
                        array_flip(['attributes', 'old'])
                    );

                    DB::table('activity_log')
                        ->where('id', $row->id)
                        ->update([
                            'attribute_changes' => $attributeChanges === []
                                ? null
                                : json_encode($attributeChanges, JSON_THROW_ON_ERROR),
                            'properties' => $customProperties === []
                                ? null
                                : json_encode($customProperties, JSON_THROW_ON_ERROR),
                        ]);
                }
            });

        Schema::table('activity_log', function (Blueprint $table): void {
            $table->dropColumn('batch_uuid');
        });
    }

    public function down(): void
    {
        Schema::table('activity_log', function (Blueprint $table): void {
            $table->uuid('batch_uuid')->nullable()->after('properties');
        });

        DB::table('activity_log')
            ->whereNotNull('attribute_changes')
            ->orderBy('id')
            ->chunkById(500, function ($rows): void {
                foreach ($rows as $row) {
                    $properties = json_decode((string) ($row->properties ?? '{}'), true);
                    $attributeChanges = json_decode((string) $row->attribute_changes, true);

                    DB::table('activity_log')
                        ->where('id', $row->id)
                        ->update([
                            'properties' => json_encode(
                                array_merge(
                                    is_array($properties) ? $properties : [],
                                    is_array($attributeChanges) ? $attributeChanges : []
                                ),
                                JSON_THROW_ON_ERROR
                            ),
                        ]);
                }
            });

        Schema::table('activity_log', function (Blueprint $table): void {
            $table->dropColumn('attribute_changes');
        });
    }
};
