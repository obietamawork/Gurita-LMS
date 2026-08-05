<?php

namespace App\Http\Requests;

use App\Rules\NoHtmlTags;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreLessonRequest extends FormRequest
{
  public function authorize(): bool
  {
    return $this->user()->hasAnyRole(['admin', 'teacher']);
  }

  public function rules(): array
  {
    return [
      'module_id' => [
        'required',
        'uuid',
        Rule::exists('modules', 'id'),
      ],
      'title' => [
        'required',
        'string',
        'min:3',
        'max:200',
        new NoHtmlTags(),
      ],
      'content' => [
        'required',
        'string',
        'min:50',
        'max:100000', // ~100KB of text
      ],
      'content_type' => [
        'required',
        'string',
        Rule::in(['text', 'video', 'document', 'interactive']),
      ],
      'video_url' => [
        'required_if:content_type,video',
        'nullable',
        'url',
        'regex:/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\/.+$/i',
      ],
      'document_url' => [
        'required_if:content_type,document',
        'nullable',
        'url',
      ],
      'duration_minutes' => [
        'sometimes',
        'nullable',
        'integer',
        'min:1',
        'max:480', // Max 8 hours
      ],
      'order' => [
        'sometimes',
        'integer',
        'min:0',
        'max:200',
      ],
      'is_free_preview' => [
        'sometimes',
        'boolean',
      ],
      'is_published' => [
        'sometimes',
        'boolean',
      ],
      'attachments' => [
        'sometimes',
        'array',
        'max:10',
      ],
      'attachments.*' => [
        'file',
        'mimes:pdf,doc,docx,ppt,pptx,xls,xlsx,zip',
        'max:10240', // 10MB
      ],
    ];
  }

  public function messages(): array
  {
    return [
      'module_id.required' => 'Modul wajib dipilih',
      'module_id.exists' => 'Modul tidak ditemukan',
      'title.required' => 'Judul materi wajib diisi',
      'title.min' => 'Judul materi minimal 3 karakter',
      'title.max' => 'Judul materi maksimal 200 karakter',
      'content.required' => 'Konten materi wajib diisi',
      'content.min' => 'Konten materi minimal 50 karakter',
      'content_type.required' => 'Tipe konten wajib dipilih',
      'content_type.in' => 'Tipe konten tidak valid',
      'video_url.required_if' => 'URL video wajib diisi untuk materi video',
      'video_url.url' => 'Format URL video tidak valid',
      'video_url.regex' => 'Hanya video dari YouTube atau Vimeo yang diperbolehkan',
      'document_url.required_if' => 'URL dokumen wajib diisi untuk materi dokumen',
      'duration_minutes.min' => 'Durasi minimal 1 menit',
      'duration_minutes.max' => 'Durasi maksimal 480 menit (8 jam)',
      'attachments.max' => 'Maksimal 10 lampiran per materi',
      'attachments.*.mimes' => 'Format lampiran tidak didukung',
      'attachments.*.max' => 'Ukuran lampiran maksimal 10MB',
    ];
  }
}
