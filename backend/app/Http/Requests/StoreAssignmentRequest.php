<?php

namespace App\Http\Requests;

use App\Rules\NoHtmlTags;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreAssignmentRequest extends FormRequest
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
        'min:5',
        'max:200',
        new NoHtmlTags(),
      ],
      'description' => [
        'required',
        'string',
        'min:20',
        'max:10000',
      ],
      'instructions' => [
        'sometimes',
        'nullable',
        'string',
        'max:10000',
      ],
      'max_score' => [
        'required',
        'integer',
        'min:1',
        'max:1000',
      ],
      'due_date' => [
        'required',
        'date',
        'after:today',
      ],
      'allow_late_submission' => [
        'sometimes',
        'boolean',
      ],
      'late_penalty_percent' => [
        'required_if:allow_late_submission,true',
        'integer',
        'min:0',
        'max:100',
      ],
      'max_file_size_mb' => [
        'sometimes',
        'integer',
        'min:1',
        'max:50',
      ],
      'allowed_file_types' => [
        'sometimes',
        'array',
      ],
      'allowed_file_types.*' => [
        'string',
        Rule::in(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'zip', 'rar', 'jpg', 'png', 'mp4']),
      ],
      'is_group_assignment' => [
        'sometimes',
        'boolean',
      ],
      'max_group_members' => [
        'required_if:is_group_assignment,true',
        'integer',
        'min:2',
        'max:10',
      ],
      'rubric' => [
        'sometimes',
        'nullable',
        'array',
      ],
      'rubric.*.criteria' => [
        'required_with:rubric',
        'string',
        'min:5',
        'max:200',
      ],
      'rubric.*.max_points' => [
        'required_with:rubric',
        'integer',
        'min:1',
        'max:100',
      ],
      'rubric.*.description' => [
        'sometimes',
        'nullable',
        'string',
        'max:500',
      ],
      'is_published' => [
        'sometimes',
        'boolean',
      ],
    ];
  }

  public function messages(): array
  {
    return [
      'module_id.required' => 'Modul wajib dipilih',
      'module_id.exists' => 'Modul tidak ditemukan',
      'title.required' => 'Judul tugas wajib diisi',
      'title.min' => 'Judul tugas minimal 5 karakter',
      'title.max' => 'Judul tugas maksimal 200 karakter',
      'description.required' => 'Deskripsi tugas wajib diisi',
      'description.min' => 'Deskripsi tugas minimal 20 karakter',
      'max_score.required' => 'Nilai maksimal wajib diisi',
      'max_score.min' => 'Nilai maksimal minimal 1',
      'max_score.max' => 'Nilai maksimal maksimal 1000',
      'due_date.required' => 'Tanggal deadline wajib diisi',
      'due_date.after' => 'Tanggal deadline harus setelah hari ini',
      'late_penalty_percent.required_if' => 'Persentase penalti keterlambatan wajib diisi',
      'late_penalty_percent.min' => 'Penalti minimal 0%',
      'late_penalty_percent.max' => 'Penalti maksimal 100%',
      'max_file_size_mb.min' => 'Ukuran file minimal 1MB',
      'max_file_size_mb.max' => 'Ukuran file maksimal 50MB',
      'allowed_file_types.*.in' => 'Tipe file tidak didukung',
      'max_group_members.required_if' => 'Jumlah anggota grup wajib diisi untuk tugas kelompok',
      'max_group_members.min' => 'Minimal 2 anggota per grup',
      'max_group_members.max' => 'Maksimal 10 anggota per grup',
      'rubric.*.criteria.required_with' => 'Kriteria rubrik wajib diisi',
      'rubric.*.max_points.required_with' => 'Poin rubrik wajib diisi',
    ];
  }
}
