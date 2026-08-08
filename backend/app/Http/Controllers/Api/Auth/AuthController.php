<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Api\BaseController;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Models\User;
use App\Services\SecurityService;
use App\Support\AuthCookie;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Tymon\JWTAuth\Facades\JWTAuth;
use Tymon\JWTAuth\Exceptions\JWTException;

class AuthController extends BaseController
{
    /**
     * Register a new user
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        try {
            DB::beginTransaction();

            $user = User::create([
                'name' => $request->name,
                'email' => $request->email,
                'password' => Hash::make($request->password),
                'password_changed_at' => now(),
            ]);

            // Assign default role (student)
            $user->assignRole('student');

            // Generate token
            $token = JWTAuth::fromUser($user);

            DB::commit();

            // Log successful registration
            $this->logLoginAttempt($request, $user->email, true);

            return $this->withAuthCookie($this->sendResponse([
                'user' => $this->formatUserData($user),
            ], 'Registration successful', 201), $token);
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->sendError('Registration failed', ['error' => $e->getMessage()], 500);
        }
    }

    /**
     * Login user and create token
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $credentials = $request->only('email', 'password');

        // Check for account lockout
        if ($this->isAccountLocked($request->email)) {
            $this->logLoginAttempt($request, $request->email, false, 'Account locked');
            return $this->sendError('Account is temporarily locked. Please try again later.', [], 423);
        }

        try {
            if (!$token = JWTAuth::attempt($credentials)) {
                $this->logLoginAttempt($request, $request->email, false, 'Invalid credentials');
                $this->incrementFailedAttempts($request->email);
                return $this->sendUnauthorized('Invalid email or password');
            }

            $user = auth()->user();

            // Enforce 2FA setup for privileged roles before allowing session.
            if ($this->requiresTwoFactorSetup($user) && !$user->hasTwoFactorEnabled()) {
                // Allow a limited post-login setup flow: user must complete 2FA setup promptly.
                $this->logLoginAttempt($request, $request->email, true, 'Login allowed with 2FA setup required');

                return $this->withAuthCookie($this->sendResponse([
                    'user' => $this->formatUserData($user),
                    'requires_2fa_setup' => true,
                    'requires_2fa' => false,
                    'requires_password_change' => $user->needsPasswordChange(),
                ], 'Login successful. Two-factor setup is required for your role.'), $token);
            }

            // Check if user is active (status column = 'active', 'inactive', or 'banned')
            if ($user->status !== 'active') {
                JWTAuth::setToken($token)->invalidate();
                $this->logLoginAttempt($request, $request->email, false, 'Account deactivated');
                return $this->sendError('Your account has been deactivated', [], 403);
            }

            if ($this->requiresTwoFactorVerification($user)) {
                JWTAuth::setToken($token)->invalidate();
                $challenge = $this->createTwoFactorChallenge($user, $request);

                return $this->sendResponse([
                    'requires_2fa' => true,
                    'challenge_id' => $challenge['challenge_id'],
                    'expires_in' => $challenge['expires_in'],
                    'user' => [
                        'id' => $user->id,
                        'email' => $user->email,
                        'name' => $user->name,
                    ],
                ], 'Two-factor verification required');
            }

            // Update last login info
            $user->update([
                'last_login_at' => now(),
                'last_login_ip' => $request->ip(),
            ]);

            // Reset failed attempts
            $this->resetFailedAttempts($request->email);

            // Log successful login
            try {
                $this->logLoginAttempt($request, $request->email, true);
            } catch (\Exception $logEx) {
                Log::warning('Could not log login attempt: ' . $logEx->getMessage());
            }

            return $this->withAuthCookie($this->sendResponse([
                'user' => $this->formatUserData($user),
                'requires_2fa' => $user->hasTwoFactorEnabled(),
                'requires_2fa_setup' => false,
                'requires_password_change' => $user->needsPasswordChange(),
            ], 'Login successful'), $token);
        } catch (JWTException $e) {
            Log::error('JWT Exception during login: ' . $e->getMessage());
            $this->logLoginAttempt($request, $request->email, false, 'Token creation failed');
            return $this->sendError('Could not create token', [], 500);
        } catch (\Exception $e) {
            Log::error('Login error: ' . $e->getMessage());
            return $this->sendError('Login failed', [], 500);
        }
    }

    /**
     * Logout user (invalidate token)
     */
    public function logout(): JsonResponse
    {
        try {
            JWTAuth::invalidate(JWTAuth::getToken());
            $response = $this->sendResponse(null, 'Successfully logged out');
            $response->headers->setCookie(AuthCookie::forget());

            return $response;
        } catch (JWTException $e) {
            return $this->sendError('Failed to logout', [], 500);
        }
    }

    /**
     * Refresh a token
     */
    public function refresh(): JsonResponse
    {
        try {
            $token = JWTAuth::refresh(JWTAuth::getToken());

            return $this->withAuthCookie(
                $this->sendResponse(['expires_in' => config('jwt.ttl') * 60], 'Token refreshed'),
                $token,
            );
        } catch (JWTException $e) {
            return $this->sendUnauthorized('Token refresh failed');
        }
    }

    /**
     * Get authenticated user
     */
    public function me(): JsonResponse
    {
        $user = auth()->user();

        return $this->sendResponse([
            'user' => $this->formatUserData($user),
        ]);
    }

    /**
     * Get login history for the authenticated user
     */
    public function loginHistory(Request $request): JsonResponse
    {
        try {
            $history = DB::table('audit.login_attempts')
                ->where('email', auth()->user()->email)
                ->orderBy('created_at', 'desc')
                ->limit(20)
                ->get(['id', 'ip_address', 'user_agent', 'successful', 'created_at']);

            return $this->sendResponse($history);
        } catch (\Exception $e) {
            Log::error('Failed to fetch login history: ' . $e->getMessage());
            return $this->sendResponse([]);
        }
    }

    /**
     * Verify OTP for a pending 2FA challenge and issue JWT token.
     */
    public function verifyTwoFactor(Request $request): JsonResponse
    {
        $request->validate([
            'challenge_id' => 'required|string|max:120',
            'otp' => 'nullable|string|min:6|max:10|required_without:recovery_code',
            'recovery_code' => 'nullable|string|min:8|max:20|required_without:otp',
        ]);

        $challengeId = trim((string) $request->input('challenge_id'));
        $otp = trim((string) $request->input('otp', ''));
        $recoveryCode = trim((string) $request->input('recovery_code', ''));
        $cacheKey = $this->getTwoFactorCacheKey($challengeId);

        $challenge = Cache::get($cacheKey);
        if (!is_array($challenge)) {
            return $this->sendUnauthorized('2FA challenge expired or invalid');
        }

        $user = User::find($challenge['user_id'] ?? null);
        if (!$user || $user->status !== 'active') {
            Cache::forget($cacheKey);
            return $this->sendUnauthorized('User is no longer valid for 2FA verification');
        }

        $expectedIp = (string) ($challenge['ip'] ?? '');
        if ($expectedIp !== '' && $expectedIp !== (string) $request->ip()) {
            return $this->sendUnauthorized('2FA challenge origin mismatch');
        }

        if (!$user->hasTwoFactorEnabled()) {
            Cache::forget($cacheKey);
            return $this->sendError('Two-factor authentication is not enabled for this account', [], 403);
        }

        $secret = $this->resolveTwoFactorSecret((string) $user->two_factor_secret);
        if ($secret === '') {
            return $this->sendError('Two-factor authentication secret is invalid', [], 500);
        }

        $google2fa = app('pragmarx.google2fa');
        $isValidOtp = $otp !== '' && (bool) $google2fa->verifyKey($secret, $otp);
        $isValidRecoveryCode = !$isValidOtp && $recoveryCode !== '' && $user->consumeRecoveryCode($recoveryCode);

        if (!$isValidOtp && !$isValidRecoveryCode) {
            $attempts = (int) ($challenge['attempts'] ?? 0) + 1;
            $challenge['attempts'] = $attempts;
            if ($attempts >= 5) {
                Cache::forget($cacheKey);
                $this->logLoginAttempt($request, $user->email, false, '2FA verification failed too many times');
                return $this->sendUnauthorized('Invalid OTP. Challenge locked. Please login again');
            }

            Cache::put($cacheKey, $challenge, now()->addMinutes(5));
            return $this->sendUnauthorized('Invalid OTP');
        }

        Cache::forget($cacheKey);

        if ($isValidRecoveryCode) {
            $user->save();
        }

        $token = JWTAuth::fromUser($user);

        $user->update([
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ]);

        $this->resetFailedAttempts($user->email);
        $this->logLoginAttempt($request, $user->email, true, '2FA verified');

        return $this->withAuthCookie($this->sendResponse([
            'user' => $this->formatUserData($user),
            'requires_2fa' => false,
            'recovery_codes_remaining' => $user->recoveryCodesCount(),
            'requires_password_change' => $user->needsPasswordChange(),
        ], 'Two-factor verification successful'), $token);
    }

    /**
     * Attach the JWT as an httpOnly cookie instead of exposing it to JS.
     */
    private function withAuthCookie(JsonResponse $response, string $token): JsonResponse
    {
        $response->headers->setCookie(AuthCookie::issue($token, (int) config('jwt.ttl')));

        return $response;
    }

    /**
     * Format user data for response
     */
    private function formatUserData(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar' => $user->avatar ? asset('storage/' . ltrim($user->avatar, '/')) : null,
            'avatar_path' => $user->avatar,
            'roles' => $user->getRoleNames(),
            'permissions' => $user->getAllPermissions()->pluck('name'),
            'email_verified' => !is_null($user->email_verified_at),
            'two_factor_enabled' => $user->hasTwoFactorEnabled(),
            'requires_two_factor_setup' => $this->requiresTwoFactorSetup($user) && !$user->hasTwoFactorEnabled(),
            'created_at' => $user->created_at,
            'last_login_at' => $user->last_login_at,
        ];
    }

    /**
     * Log login attempt
     */
    private function logLoginAttempt(Request $request, string $email, bool $success, ?string $reason = null): void
    {
        try {
            DB::table('audit.login_attempts')->insert([
                'id' => \Illuminate\Support\Str::uuid(),
                'email' => $email,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'successful' => $success,
                'failure_reason' => $reason,
                'created_at' => now(),
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to log login attempt: ' . $e->getMessage());
        }
    }

    /**
     * Check if account is locked
     */
    private function isAccountLocked(string $email): bool
    {
        $maxAttempts = config('security.lockout.max_attempts', 5);
        $lockoutDuration = config('security.lockout.lockout_duration', 15);

        $recentAttempts = DB::table('audit.login_attempts')
            ->where('email', $email)
            ->where('successful', false)
            ->where('created_at', '>=', now()->subMinutes($lockoutDuration))
            ->count();

        return $recentAttempts >= $maxAttempts;
    }

    /**
     * Increment failed login attempts.
     *
     * Attempt counting itself already happens implicitly via logLoginAttempt()
     * writing to audit.login_attempts (isAccountLocked() counts those rows).
     * This method's only job is the IDS side-effect: once the count reaches
     * the lockout threshold, raise a brute-force alert. It previously did
     * nothing, which meant brute-force attacks never produced an IDS alert.
     */
    private function incrementFailedAttempts(string $email): void
    {
        $maxAttempts = config('security.lockout.max_attempts', 5);
        $lockoutDuration = config('security.lockout.lockout_duration', 15);

        $recentAttempts = DB::table('audit.login_attempts')
            ->where('email', $email)
            ->where('successful', false)
            ->where('created_at', '>=', now()->subMinutes($lockoutDuration))
            ->count();

        if ($recentAttempts >= $maxAttempts) {
            app(SecurityService::class)->logSecurityEvent('brute_force_attempt', [
                'email' => $email,
                'attempts' => $recentAttempts,
            ]);
        }
    }

    /**
     * Reset failed login attempts
     */
    private function resetFailedAttempts(string $email): void
    {
        // Attempts are time-based, no reset needed
    }

    /**
     * Determine whether the authenticated user role requires 2FA setup.
     */
    private function requiresTwoFactorSetup(User $user): bool
    {
        if (!config('security.two_factor.enabled', false)) {
            return false;
        }

        $requiredRoles = (array) config('security.two_factor.required_for_roles', []);
        if (empty($requiredRoles)) {
            return false;
        }

        return $user->hasAnyRole($requiredRoles);
    }

    /**
     * Require 2FA verification when enabled and user has confirmed secret.
     */
    private function requiresTwoFactorVerification(User $user): bool
    {
        return config('security.two_factor.enabled', false) && $user->hasTwoFactorEnabled();
    }

    /**
     * Create a short-lived challenge used by the OTP verification step.
     */
    private function createTwoFactorChallenge(User $user, Request $request): array
    {
        $challengeId = (string) Str::uuid();
        $ttlSeconds = 300;

        Cache::put($this->getTwoFactorCacheKey($challengeId), [
            'user_id' => $user->id,
            'email' => $user->email,
            'ip' => $request->ip(),
            'attempts' => 0,
            'created_at' => now()->toIso8601String(),
        ], now()->addSeconds($ttlSeconds));

        return [
            'challenge_id' => $challengeId,
            'expires_in' => $ttlSeconds,
        ];
    }

    private function getTwoFactorCacheKey(string $challengeId): string
    {
        return 'auth:2fa:challenge:' . $challengeId;
    }

    /**
     * Resolve 2FA secret allowing legacy plain-text and encrypted-at-rest formats.
     */
    private function resolveTwoFactorSecret(string $secret): string
    {
        if ($secret === '') {
            return '';
        }

        try {
            $decrypted = decrypt($secret);
            return is_string($decrypted) ? $decrypted : '';
        } catch (\Throwable $e) {
            return $secret;
        }
    }
}
