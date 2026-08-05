<?php

namespace App\Http\Requests;

use App\Rules\NoHtmlTags;
use App\Rules\StrongPassword;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends FormRequest
{
  public function authorize(): bool
  {
    return $this->user()->hasRole('admin');
  }

  public function rules(): array
  {
    $userId = $this->route('id');

    return [
      'name' => [
        'sometimes',
        'string',
        'min:2',
        'max:100',
        new NoHtmlTags(),
      ],
      'email' => [
        'sometimes',
        'email:rfc,dns',
        'max:255',
        Rule::unique('users', 'email')->ignore($userId),
      ],
      'password' => [
        'sometimes',
        'nullable',
        'string',
        'min:8',
        'max:128',
        'confirmed',
        new StrongPassword(),
      ],
      'role' => [
        'sometimes',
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
      'name.min' => 'Nama minimal 2 karakter',
      'name.max' => 'Nama maksimal 100 karakter',
      'email.email' => 'Format email tidak valid',
      'email.unique' => 'Email sudah digunakan',
      'password.min' => 'Password minimal 8 karakter',
      'password.confirmed' => 'Konfirmasi password tidak cocok',
      'role.in' => 'Role tidak valid',
      'status.in' => 'Status tidak valid',
    ];
  }
}
