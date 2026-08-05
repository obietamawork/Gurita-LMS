<?php

namespace App\Http\Requests;

use App\Rules\NoHtmlTags;
use App\Rules\StrongPassword;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CreateUserRequest extends FormRequest
{
  public function authorize(): bool
  {
    return $this->user()->hasRole('admin');
  }

  public function rules(): array
  {
    return [
      'name' => [
        'required',
        'string',
        'min:2',
        'max:100',
        new NoHtmlTags(),
      ],
      'email' => [
        'required',
        'email:rfc,dns',
        'max:255',
        Rule::unique('users', 'email'),
      ],
      'password' => [
        'required',
        'string',
        'min:8',
        'max:128',
        'confirmed',
        new StrongPassword(),
      ],
      'role' => [
        'required',
        'string',
        Rule::in(['admin', 'teacher', 'student', 'auditor']),
      ],
      'status' => [
        'sometimes',
        'string',
        Rule::in(['active', 'inactive', 'banned']),
      ],
    ];
  }

  public function messages(): array
  {
    return [
      'name.required' => 'Nama wajib diisi',
      'name.min' => 'Nama minimal 2 karakter',
      'name.max' => 'Nama maksimal 100 karakter',
      'email.required' => 'Email wajib diisi',
      'email.email' => 'Format email tidak valid',
      'email.unique' => 'Email sudah terdaftar',
      'password.required' => 'Password wajib diisi',
      'password.min' => 'Password minimal 8 karakter',
      'password.confirmed' => 'Konfirmasi password tidak cocok',
      'role.required' => 'Role wajib dipilih',
      'role.in' => 'Role tidak valid',
      'status.in' => 'Status tidak valid',
    ];
  }
}
