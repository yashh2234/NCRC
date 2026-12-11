<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return (bool) ($user && ($user->canManageUsers() || in_array('updateUser', $user->legacyPermissions(), true)));
    }

    public function rules(): array
    {
        /** @var User|null $targetUser */
        $targetUser = $this->route('user');

        return [
            'group_id' => ['nullable', 'integer', Rule::exists('groups', 'id')],
            'is_admin' => ['nullable', 'boolean'],
            'tracker_role' => ['nullable', 'string', Rule::in(\App\Models\User::JOB_ROLES)],
            'allowed_modules' => ['nullable', 'array'],
            'allowed_modules.*' => ['string', Rule::in(\App\Models\User::FEATURE_KEYS)],
            // Job role Client: the PMC projects whose approved DPRs they see
            'pmc_project_ids' => ['nullable', 'array', 'max:200'],
            'pmc_project_ids.*' => ['integer', 'distinct', Rule::exists('pmc_projects', 'id')],
            'username' => [
                'required',
                'string',
                'min:5',
                'max:12',
                Rule::unique('users', 'username')->ignore($targetUser?->id),
            ],
            // Optional, but a user needs an email or a mobile number to log in
            'email' => [
                'nullable',
                'required_without:phone',
                'string',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($targetUser?->id),
            ],
            'password' => ['nullable', 'string', 'min:8', 'confirmed'],
            'firstname' => ['required', 'string', 'max:255'],
            'lastname' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:20', function (string $attribute, mixed $value, \Closure $fail) use ($targetUser): void {
                if (trim((string) $value) === '') {
                    return;
                }
                if (\App\Models\User::normalizePhone((string) $value) === null) {
                    $fail('Enter a 10 digit mobile number starting with 6, 7, 8 or 9 (for example 9829012345).');
                } elseif (\App\Models\User::withPhone((string) $value, $targetUser?->id)->isNotEmpty()) {
                    $fail('Another user already has this mobile number. It is used to log in, so it must be different for each user.');
                }
            }],
            'gender' => ['required', 'integer', Rule::in([1, 2])],
            'date_of_birth' => ['nullable', 'date_format:Y-m-d', 'before:today'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return ['email.required_without' => 'Enter an email or a mobile number. One of them is needed to log in.'];
    }
}
