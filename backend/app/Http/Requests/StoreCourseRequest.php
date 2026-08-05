<?php

namespace App\Http\Requests;

use App\Rules\NoHtmlTags;
use App\Rules\SafeFilename;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCourseRequest extends FormRequest
{
  public function authorize(): bool
  {
    return $this->user()->hasAnyRole(['admin', 'teacher']);
  }

  public function rules(): array
  {
    return [
      'title' => [
        'required',
        'string',
        'min:5',
        'max:200',
        new NoHtmlTags(),
      ],
      'slug' => [
        'sometimes',
        'string',
        'max:200',
        'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
        Rule::unique('courses', 'slug'),
      ],
      'description' => [
        'required',
        'string',
        'min:20',
        'max:5000',
      ],
      'short_description' => [
        'sometimes',
        'nullable',
        'string',
        'max:500',
        new NoHtmlTags(),
      ],
      'category_id' => [
        'required',
        'uuid',
        Rule::exists('categories', 'id'),
      ],
      'thumbnail' => [
        'sometimes',
        'nullable',
        'image',
        'mimes:jpeg,png,webp',
        'max:2048', // 2MB
        'dimensions:min_width=320,min_height=180,max_width=1920,max_height=1080',
      ],
      'status' => [
        'sometimes',
        'string',
        Rule::in(['draft', 'published', 'archived']),
      ],
      'is_featured' => [
        'sometimes',
        'boolean',
      ],
      'price' => [
        'sometimes',
        'nullable',
        'numeric',
        'min:0',
        'max:9999999',
      ],
      'modules' => [
        'sometimes',
        'array',
        'max:50',
      ],
      'modules.*.title' => [
        'required_with:modules',
        'string',
        'min:3',
        'max:200',
        new NoHtmlTags(),
      ],
      'modules.*.description' => [
        'sometimes',
        'nullable',
        'string',
        'max:1000',
      ],
      'modules.*.order' => [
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
      'title.required' => 'Judul kursus wajib diisi',
      'title.min' => 'Judul kursus minimal 5 karakter',
      'title.max' => 'Judul kursus maksimal 200 karakter',
      'slug.regex' => 'Slug hanya boleh berisi huruf kecil, angka, dan strip',
      'slug.unique' => 'Slug sudah digunakan',
      'description.required' => 'Deskripsi kursus wajib diisi',
      'description.min' => 'Deskripsi kursus minimal 20 karakter',
      'category_id.required' => 'Kategori wajib dipilih',
      'category_id.exists' => 'Kategori tidak ditemukan',
      'thumbnail.image' => 'File harus berupa gambar',
      'thumbnail.mimes' => 'Format gambar harus JPEG, PNG, atau WebP',
      'thumbnail.max' => 'Ukuran gambar maksimal 2MB',
      'thumbnail.dimensions' => 'Dimensi gambar tidak sesuai (320x180 - 1920x1080)',
      'status.in' => 'Status tidak valid',
      'price.numeric' => 'Harga harus berupa angka',
      'price.min' => 'Harga tidak boleh negatif',
      'modules.max' => 'Maksimal 50 modul per kursus',
      'modules.*.title.required_with' => 'Judul modul wajib diisi',
    ];
  }

  protected function prepareForValidation(): void
  {
    // Auto-generate slug if not provided
    if (!$this->has('slug') && $this->has('title')) {
      $this->merge([
        'slug' => \Illuminate\Support\Str::slug($this->title),
      ]);
    }
  }
}
