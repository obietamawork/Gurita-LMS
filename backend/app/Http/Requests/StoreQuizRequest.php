<?php

namespace App\Http\Requests;

use App\Rules\NoHtmlTags;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreQuizRequest extends FormRequest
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
      'description' => [
        'sometimes',
        'nullable',
        'string',
        'max:2000',
      ],
      'time_limit_minutes' => [
        'required',
        'integer',
        'min:1',
        'max:240', // Max 4 hours
      ],
      'passing_score' => [
        'required',
        'integer',
        'min:0',
        'max:100',
      ],
      'max_attempts' => [
        'required',
        'integer',
        'min:1',
        'max:10',
      ],
      'shuffle_questions' => [
        'sometimes',
        'boolean',
      ],
      'shuffle_options' => [
        'sometimes',
        'boolean',
      ],
      'show_correct_answers' => [
        'sometimes',
        'boolean',
      ],
      'is_published' => [
        'sometimes',
        'boolean',
      ],
      'available_from' => [
        'sometimes',
        'nullable',
        'date',
        'after_or_equal:today',
      ],
      'available_until' => [
        'sometimes',
        'nullable',
        'date',
        'after:available_from',
      ],
      'questions' => [
        'sometimes',
        'array',
        'min:1',
        'max:100',
      ],
      'questions.*.question_text' => [
        'required_with:questions',
        'string',
        'min:10',
        'max:2000',
      ],
      'questions.*.question_type' => [
        'required_with:questions',
        'string',
        Rule::in(['multiple_choice', 'true_false', 'short_answer', 'essay']),
      ],
      'questions.*.points' => [
        'required_with:questions',
        'integer',
        'min:1',
        'max:100',
      ],
      'questions.*.options' => [
        'required_if:questions.*.question_type,multiple_choice',
        'array',
        'min:2',
        'max:6',
      ],
      'questions.*.options.*.text' => [
        'required_with:questions.*.options',
        'string',
        'min:1',
        'max:500',
      ],
      'questions.*.options.*.is_correct' => [
        'required_with:questions.*.options',
        'boolean',
      ],
      'questions.*.correct_answer' => [
        'required_if:questions.*.question_type,true_false,short_answer',
        'string',
        'max:1000',
      ],
      'questions.*.explanation' => [
        'sometimes',
        'nullable',
        'string',
        'max:2000',
      ],
      'questions.*.order' => [
        'sometimes',
        'integer',
        'min:0',
        'max:100',
      ],
    ];
  }

  public function messages(): array
  {
    return [
      'module_id.required' => 'Modul wajib dipilih',
      'module_id.exists' => 'Modul tidak ditemukan',
      'title.required' => 'Judul kuis wajib diisi',
      'title.min' => 'Judul kuis minimal 3 karakter',
      'time_limit_minutes.required' => 'Batas waktu wajib diisi',
      'time_limit_minutes.min' => 'Batas waktu minimal 1 menit',
      'time_limit_minutes.max' => 'Batas waktu maksimal 240 menit',
      'passing_score.required' => 'Nilai kelulusan wajib diisi',
      'passing_score.min' => 'Nilai kelulusan minimal 0',
      'passing_score.max' => 'Nilai kelulusan maksimal 100',
      'max_attempts.required' => 'Jumlah percobaan wajib diisi',
      'max_attempts.min' => 'Minimal 1 percobaan',
      'max_attempts.max' => 'Maksimal 10 percobaan',
      'available_from.after_or_equal' => 'Tanggal mulai harus hari ini atau setelahnya',
      'available_until.after' => 'Tanggal berakhir harus setelah tanggal mulai',
      'questions.min' => 'Minimal 1 soal',
      'questions.max' => 'Maksimal 100 soal per kuis',
      'questions.*.question_text.required_with' => 'Teks soal wajib diisi',
      'questions.*.question_text.min' => 'Teks soal minimal 10 karakter',
      'questions.*.question_type.required_with' => 'Tipe soal wajib dipilih',
      'questions.*.question_type.in' => 'Tipe soal tidak valid',
      'questions.*.points.required_with' => 'Poin soal wajib diisi',
      'questions.*.options.required_if' => 'Pilihan jawaban wajib diisi untuk soal pilihan ganda',
      'questions.*.options.min' => 'Minimal 2 pilihan jawaban',
      'questions.*.options.max' => 'Maksimal 6 pilihan jawaban',
      'questions.*.correct_answer.required_if' => 'Jawaban benar wajib diisi',
    ];
  }
}
