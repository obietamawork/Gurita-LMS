<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Hash;
use Spatie\Activitylog\Models\Concerns\HasActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Permission\Traits\HasRoles;
use Tymon\JWTAuth\Contracts\JWTSubject;

class User extends Authenticatable implements JWTSubject
{
    use HasActivity, HasFactory, HasRoles, HasUuids, Notifiable, SoftDeletes;

    /**
     * Disable activity logging during seeding
     */
    public static bool $logDisabled = false;

    /**
     * The attributes that are mass assignable.
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'phone',
        'avatar',
        'status',
        'email_verified_at',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'two_factor_confirmed_at',
        'last_login_at',
        'last_login_ip',
        'password_changed_at',
        'tokens_invalidated_at',
    ];

    /**
     * The attributes that should be hidden for serialization.
     */
    protected $hidden = [
        'password',
        'remember_token',
        'two_factor_secret',
        'two_factor_recovery_codes',
    ];

    /**
     * The attributes that should be cast.
     */
    protected $casts = [
        'email_verified_at' => 'datetime',
        'two_factor_confirmed_at' => 'datetime',
        'two_factor_recovery_codes' => 'array',
        'last_login_at' => 'datetime',
        'password_changed_at' => 'datetime',
        'tokens_invalidated_at' => 'datetime',
        'password' => 'hashed',
    ];

    /**
     * Activity log options
     */
    public function getActivitylogOptions(): LogOptions
    {
        if (static::$logDisabled) {
            return LogOptions::defaults()
                ->logOnly([])
                ->dontLogEmptyChanges();
        }

        return LogOptions::defaults()
            ->logOnly(['name', 'email', 'status'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    /**
     * Get the identifier for JWT
     */
    public function getJWTIdentifier()
    {
        return $this->getKey();
    }

    /**
     * Return custom claims for JWT
     */
    public function getJWTCustomClaims()
    {
        return [
            'roles' => $this->getRoleNames(),
            'permissions' => $this->getAllPermissions()->pluck('name'),
        ];
    }

    /**
     * Courses created by teacher
     */
    public function createdCourses(): HasMany
    {
        return $this->hasMany(Course::class, 'teacher_id');
    }

    /**
     * Courses enrolled as student
     */
    public function enrolledCourses(): BelongsToMany
    {
        return $this->belongsToMany(Course::class, 'enrollments')
            ->withPivot(['enrolled_at', 'completed_at', 'progress', 'grade'])
            ->withTimestamps();
    }

    /**
     * Quiz attempts
     */
    public function quizAttempts(): HasMany
    {
        return $this->hasMany(QuizAttempt::class);
    }

    /**
     * Assignment submissions
     */
    public function submissions(): HasMany
    {
        return $this->hasMany(Submission::class);
    }

    /**
     * AI query logs
     */
    public function aiQueries(): HasMany
    {
        return $this->hasMany(AiQueryLog::class);
    }

    /**
     * Check if the user has never changed their initial (often
     * admin-generated) password. Deliberately NOT age-based: forced
     * periodic rotation is no longer recommended (ASVS V6.2.10) since it
     * tends to push people toward weaker, predictable passwords. Only the
     * breach check (Password::uncompromised()) and this one-time initial-
     * password nudge apply here.
     */
    public function needsPasswordChange(): bool
    {
        return ! $this->password_changed_at;
    }

    /**
     * Check if 2FA is enabled
     */
    public function hasTwoFactorEnabled(): bool
    {
        return ! is_null($this->two_factor_confirmed_at);
    }

    /**
     * Return number of available recovery codes.
     */
    public function recoveryCodesCount(): int
    {
        $codes = $this->two_factor_recovery_codes;

        return is_array($codes) ? count($codes) : 0;
    }

    /**
     * Generate plain-text recovery codes and store their hashes.
     */
    public function generateRecoveryCodes(int $count = 8): array
    {
        $codes = [];
        $hashes = [];

        for ($i = 0; $i < $count; $i++) {
            $plain = strtoupper(bin2hex(random_bytes(4)));
            $formatted = substr($plain, 0, 4).'-'.substr($plain, 4, 4);
            $codes[] = $formatted;
            $hashes[] = Hash::make($formatted);
        }

        $this->two_factor_recovery_codes = $hashes;

        return $codes;
    }

    /**
     * Verify and consume one recovery code if valid.
     */
    public function consumeRecoveryCode(string $code): bool
    {
        $normalized = strtoupper(trim($code));
        $hashes = is_array($this->two_factor_recovery_codes)
            ? $this->two_factor_recovery_codes
            : [];

        foreach ($hashes as $idx => $hash) {
            if (! is_string($hash)) {
                continue;
            }

            if (Hash::check($normalized, $hash)) {
                unset($hashes[$idx]);
                $this->two_factor_recovery_codes = array_values($hashes);

                return true;
            }
        }

        return false;
    }

    /**
     * Scope for active users
     */
    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    /**
     * Scope for teachers
     */
    public function scopeTeachers($query)
    {
        return $query->role('teacher');
    }

    /**
     * Scope for students
     */
    public function scopeStudents($query)
    {
        return $query->role('student');
    }

    // ===========================================
    // SMK STRUCTURE RELATIONS
    // ===========================================

    /**
     * Get student profile (for students)
     */
    public function studentProfile(): HasOne
    {
        return $this->hasOne(StudentProfile::class);
    }

    /**
     * Get teacher profile (for teachers)
     */
    public function teacherProfile(): HasOne
    {
        return $this->hasOne(TeacherProfile::class);
    }

    /**
     * Get classrooms where user is a student
     */
    public function classrooms(): BelongsToMany
    {
        return $this->belongsToMany(Classroom::class, 'classroom_students', 'student_id', 'classroom_id')
            ->withPivot(['academic_year_id', 'student_number', 'status'])
            ->withTimestamps();
    }

    /**
     * Get current classroom for student
     */
    public function currentClassroom()
    {
        return $this->classrooms()
            ->wherePivot('status', 'active')
            ->whereHas('academicYear', fn ($q) => $q->where('is_active', true))
            ->first();
    }

    /**
     * Get classrooms where user is homeroom teacher
     */
    public function homeroomClassrooms(): HasMany
    {
        return $this->hasMany(Classroom::class, 'homeroom_teacher_id');
    }

    /**
     * Get teacher assignments
     */
    public function teacherAssignments(): HasMany
    {
        return $this->hasMany(TeacherAssignment::class, 'teacher_id');
    }

    /**
     * Get department (for students via profile)
     */
    public function getDepartmentAttribute()
    {
        if ($this->hasRole('student') && $this->studentProfile) {
            return $this->studentProfile->department;
        }
        if ($this->hasRole('teacher') && $this->teacherProfile) {
            return $this->teacherProfile->department;
        }

        return null;
    }
}
