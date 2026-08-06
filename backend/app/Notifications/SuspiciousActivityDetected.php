<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class SuspiciousActivityDetected extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        private readonly string $activityType,
        private readonly string $severity,
        private readonly ?string $ipAddress,
        private readonly array $details = [],
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $idsUrl = rtrim((string) env('FRONTEND_URL', config('app.url')), '/') . '/auditor/ids';

        return (new MailMessage)
            ->subject('[' . strtoupper($this->severity) . '] Peringatan Keamanan Terdeteksi - Gurita LMS')
            ->greeting('Peringatan Keamanan')
            ->line('Sistem IDS mendeteksi aktivitas mencurigakan dengan tingkat keparahan **' . strtoupper($this->severity) . '**.')
            ->line('Jenis aktivitas: ' . $this->activityType)
            ->line('Alamat IP: ' . ($this->ipAddress ?? 'Tidak diketahui'))
            ->action('Buka IDS Center', $idsUrl)
            ->line('Segera periksa IDS Center untuk detail lengkap dan ambil tindakan yang diperlukan.')
            ->salutation('Notifikasi otomatis dari sistem keamanan Gurita LMS.');
    }
}
