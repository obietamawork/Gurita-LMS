<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Spatie\Permission\Models\Role;

class CreateAdmin extends Command
{
    protected $signature = 'app:create-admin {--email=} {--name=Administrator}';

    protected $description = 'Interactively create the initial production administrator';

    public function handle(): int
    {
        $email = strtolower(trim((string) ($this->option('email') ?: $this->ask('Administrator email'))));
        $name = trim((string) ($this->option('name') ?: 'Administrator'));

        $identityValidator = Validator::make(
            ['email' => $email, 'name' => $name],
            ['email' => ['required', 'email:rfc', 'max:255'], 'name' => ['required', 'string', 'max:255']],
        );

        if ($identityValidator->fails()) {
            $this->error($identityValidator->errors()->first());
            return self::FAILURE;
        }

        if (User::query()->where('email', $email)->exists()) {
            $this->error('A user with this email already exists; no role was changed.');
            return self::FAILURE;
        }

        if (!Role::query()->where('name', 'admin')->exists()) {
            $this->error('The admin role does not exist. Run the production-safe database seeder first.');
            return self::FAILURE;
        }

        $password = (string) $this->secret('Password (minimum 12 characters with upper, lower, number, and symbol)');
        $confirmation = (string) $this->secret('Confirm password');

        $passwordValidator = Validator::make(
            ['password' => $password, 'password_confirmation' => $confirmation],
            [
                'password' => [
                    'required',
                    'confirmed',
                    'string',
                    'min:12',
                    'regex:/[a-z]/',
                    'regex:/[A-Z]/',
                    'regex:/[0-9]/',
                    'regex:/[^A-Za-z0-9]/',
                ],
            ],
        );

        if ($passwordValidator->fails()) {
            $this->error($passwordValidator->errors()->first());
            return self::FAILURE;
        }

        DB::transaction(function () use ($email, $name, $password): void {
            $user = User::query()->create([
                'name' => $name,
                'email' => $email,
                'password' => $password,
                'status' => 'active',
                'email_verified_at' => now(),
                'password_changed_at' => now(),
            ]);

            $user->assignRole('admin');
        });

        Log::notice('Initial administrator provisioned from the console', [
            'email_sha256' => hash('sha256', $email),
        ]);

        $this->info('Administrator created. Complete 2FA setup at first login.');
        return self::SUCCESS;
    }
}
