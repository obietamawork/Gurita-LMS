<?php

use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Database\Migrations\Migration;

class CreateActivityLogTable extends Migration
{
    public function up()
    {
        Schema::create('activity_log', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('log_name')->nullable();
            $table->text('description');
            // Use UUID for subject (User model uses UUID)
            $table->string('subject_type')->nullable();
            $table->uuid('subject_id')->nullable();
            $table->index(['subject_type', 'subject_id'], 'subject');
            // Use UUID for causer (User model uses UUID)
            $table->string('causer_type')->nullable();
            $table->uuid('causer_id')->nullable();
            $table->index(['causer_type', 'causer_id'], 'causer');
            $table->json('properties')->nullable();
            $table->timestamps();
            $table->index('log_name');
        });
    }

    public function down()
    {
        Schema::dropIfExists('activity_log');
    }
}
