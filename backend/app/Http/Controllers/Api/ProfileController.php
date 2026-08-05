<?php

namespace App\Http\Controllers\Api;

use App\Services\ImageService;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

class ProfileController extends BaseController
{
    protected ImageService $imageService;

    public function __construct(ImageService $imageService)
    {
        $this->imageService = $imageService;
    }

    /**
     * Get current user profile
     */
    public function show(): JsonResponse
    {
        $user = auth()->user();

        return $this->sendResponse([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar' => $user->avatar ? asset('storage/'.ltrim($user->avatar, '/')) : null,
            'avatar_path' => $user->avatar,
            'roles' => $user->getRoleNames(),
            'status' => $user->status,
            'email_verified_at' => $user->email_verified_at,
            'created_at' => $user->created_at,
            'last_login_at' => $user->last_login_at,
            'two_factor_enabled' => $user->hasTwoFactorEnabled(),
            'recovery_codes_remaining' => $user->recoveryCodesCount(),
        ]);
    }

    /**
     * Update profile information
     */
    public function update(Request $request): JsonResponse
    {
        $user = auth()->user();

        $request->validate([
            'name' => 'sometimes|string|max:255',
            'phone' => 'nullable|string|max:20',
        ]);

        $user->update($request->only(['name', 'phone']));

        return $this->sendResponse([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar' => $user->avatar ? asset('storage/'.ltrim($user->avatar, '/')) : null,
        ], 'Profile updated successfully');
    }

    /**
     * Upload avatar/profile picture
     */
    public function uploadAvatar(Request $request): JsonResponse
    {
        $request->validate([
            'avatar' => 'required|image|mimes:jpeg,png,jpg,webp|max:5120', // Max 5MB
        ]);

        $user = auth()->user();

        // Delete old avatar if exists
        if ($user->avatar) {
            $this->imageService->delete($user->avatar);
        }

        // Upload and compress new avatar
        $path = $this->imageService->uploadAndCompress(
            $request->file('avatar'),
            'avatars',
            'avatar',
            85
        );

        if (! $path) {
            return $this->sendError('Failed to upload avatar', [], 500);
        }

        $user->update(['avatar' => $path]);

        return $this->sendResponse([
            'avatar' => asset('storage/'.$path),
            'avatar_path' => $path,
        ], 'Avatar uploaded successfully');
    }

    /**
     * Remove avatar
     */
    public function removeAvatar(): JsonResponse
    {
        $user = auth()->user();

        if ($user->avatar) {
            $this->imageService->delete($user->avatar);
            $user->update(['avatar' => null]);
        }

        return $this->sendResponse(null, 'Avatar removed successfully');
    }

    /**
     * Change password
     */
    public function changePassword(Request $request): JsonResponse
    {
        $request->validate([
            'current_password' => 'required|string',
            'new_password' => ['required', 'confirmed', Password::min(8)->mixedCase()->numbers()],
        ]);

        $user = auth()->user();

        // Verify current password
        if (! Hash::check($request->current_password, $user->password)) {
            return $this->sendError('Current password is incorrect', [], 422);
        }

        // Update password
        $user->update([
            'password' => Hash::make($request->new_password),
        ]);

        return $this->sendResponse(null, 'Password changed successfully');
    }

    /**
     * Get user's activity summary
     */
    public function activitySummary(): JsonResponse
    {
        $user = auth()->user();

        // This can be expanded based on user role
        $summary = [
            'last_login' => $user->last_login_at,
            'account_created' => $user->created_at,
            'days_since_registration' => $user->created_at?->diffInDays(now()),
        ];

        // Add role-specific data
        if ($user->hasRole('student')) {
            $summary['enrolled_courses'] = $user->enrollments()->count();
            $summary['completed_courses'] = $user->enrollments()->where('status', 'completed')->count();
        } elseif ($user->hasRole('teacher')) {
            $summary['created_courses'] = $user->courses()->count();
            $summary['total_students'] = $user->courses()
                ->withCount('students')
                ->get()
                ->sum('students_count');
        }

        return $this->sendResponse($summary);
    }

    /**
     * Create or rotate 2FA setup secret and return otpauth URI.
     */
    public function setupTwoFactor(Request $request): JsonResponse
    {
        if (! config('security.two_factor.enabled', false)) {
            return $this->sendError('Two-factor authentication is disabled by policy', [], 400);
        }

        $user = auth()->user();
        $google2fa = app('pragmarx.google2fa');
        $secret = $google2fa->generateSecretKey();

        $user->update([
            'two_factor_secret' => encrypt($secret),
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ]);

        $issuer = config('app.name', 'LMS');
        $otpauthUrl = $google2fa->getQRCodeUrl($issuer, $user->email, $secret);
        $qrWriter = new Writer(new ImageRenderer(
            new RendererStyle(256, 2),
            new SvgImageBackEnd,
        ));
        $qrSvg = $qrWriter->writeString($otpauthUrl);

        return $this->sendResponse([
            'two_factor_enabled' => false,
            'manual_entry_key' => $secret,
            'otpauth_url' => $otpauthUrl,
            'qr_code_data_uri' => 'data:image/svg+xml;base64,'.base64_encode($qrSvg),
        ], 'Two-factor setup secret generated');
    }

    /**
     * Confirm 2FA setup by verifying first OTP.
     */
    public function confirmTwoFactor(Request $request): JsonResponse
    {
        $request->validate([
            'otp' => 'required|string|min:6|max:10',
        ]);

        if (! config('security.two_factor.enabled', false)) {
            return $this->sendError('Two-factor authentication is disabled by policy', [], 400);
        }

        $user = auth()->user();
        if (! $user->two_factor_secret) {
            return $this->sendError('Two-factor setup has not been initialized', [], 400);
        }

        $secret = $this->resolveTwoFactorSecret((string) $user->two_factor_secret);
        if ($secret === '') {
            return $this->sendError('Stored 2FA secret is invalid', [], 500);
        }

        $google2fa = app('pragmarx.google2fa');
        $valid = (bool) $google2fa->verifyKey($secret, (string) $request->input('otp'));

        if (! $valid) {
            return $this->sendError('Invalid OTP code', [], 422);
        }

        $user->update([
            'two_factor_confirmed_at' => now(),
        ]);

        $recoveryCodes = $user->generateRecoveryCodes();
        $user->save();

        return $this->sendResponse([
            'two_factor_enabled' => true,
            'confirmed_at' => $user->fresh()->two_factor_confirmed_at,
            'recovery_codes' => $recoveryCodes,
            'recovery_codes_remaining' => $user->recoveryCodesCount(),
        ], 'Two-factor authentication enabled');
    }

    /**
     * Regenerate 2FA recovery codes after verifying password + OTP.
     */
    public function regenerateRecoveryCodes(Request $request): JsonResponse
    {
        $request->validate([
            'current_password' => 'required|string',
            'otp' => 'required|string|min:6|max:10',
        ]);

        if (! config('security.two_factor.enabled', false)) {
            return $this->sendError('Two-factor authentication is disabled by policy', [], 400);
        }

        $user = auth()->user();
        if (! $user->hasTwoFactorEnabled()) {
            return $this->sendError('Two-factor authentication is not enabled', [], 400);
        }

        if (! Hash::check((string) $request->input('current_password'), (string) $user->password)) {
            return $this->sendError('Current password is incorrect', [], 422);
        }

        $secret = $this->resolveTwoFactorSecret((string) $user->two_factor_secret);
        if ($secret === '') {
            return $this->sendError('Stored 2FA secret is invalid', [], 500);
        }

        $google2fa = app('pragmarx.google2fa');
        $valid = (bool) $google2fa->verifyKey($secret, (string) $request->input('otp'));

        if (! $valid) {
            return $this->sendError('Invalid OTP code', [], 422);
        }

        $codes = $user->generateRecoveryCodes();
        $user->save();

        return $this->sendResponse([
            'recovery_codes' => $codes,
            'recovery_codes_remaining' => $user->recoveryCodesCount(),
        ], 'Recovery codes regenerated');
    }

    /**
     * Disable 2FA after verifying password and OTP.
     */
    public function disableTwoFactor(Request $request): JsonResponse
    {
        $request->validate([
            'current_password' => 'required|string',
            'otp' => 'required|string|min:6|max:10',
        ]);

        $user = auth()->user();
        if (! $user->hasTwoFactorEnabled()) {
            return $this->sendError('Two-factor authentication is not enabled', [], 400);
        }

        if (! Hash::check((string) $request->input('current_password'), (string) $user->password)) {
            return $this->sendError('Current password is incorrect', [], 422);
        }

        $secret = $this->resolveTwoFactorSecret((string) $user->two_factor_secret);
        if ($secret === '') {
            return $this->sendError('Stored 2FA secret is invalid', [], 500);
        }

        $google2fa = app('pragmarx.google2fa');
        $valid = (bool) $google2fa->verifyKey($secret, (string) $request->input('otp'));

        if (! $valid) {
            return $this->sendError('Invalid OTP code', [], 422);
        }

        $user->update([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ]);

        return $this->sendResponse([
            'two_factor_enabled' => false,
        ], 'Two-factor authentication disabled');
    }

    /**
     * Resolve 2FA secret allowing encrypted-at-rest and legacy plain-text values.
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
