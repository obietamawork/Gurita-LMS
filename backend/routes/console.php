<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('audit:clean')
    ->dailyAt('02:00')
    ->withoutOverlapping()
    ->onOneServer();
