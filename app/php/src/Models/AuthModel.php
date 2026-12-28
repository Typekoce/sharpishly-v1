<?php

declare(strict_types=1);

namespace App\Models;

class AuthModel extends BaseModel
{
    public const TERMS_VERSION = '2026-12-v1';

    public function findByEmail(string $email): ?array
    {
        $rows = $this->read([
            'tbl'   => 'auth',
            'where' => ['email' => strtolower(trim($email))],
            'limit' => 1,
        ]);

        return is_array($rows) && !empty($rows[0]) ? $rows[0] : null;
    }

    public function findByProviderUid(string $provider, string $uid): ?array
    {
        if ($uid === '') {
            return null;
        }

        $rows = $this->read([
            'tbl'   => 'auth',
            'where' => ['provider' => $provider, 'provider_uid' => $uid],
            'limit' => 1,
        ]);

        return is_array($rows) && !empty($rows[0]) ? $rows[0] : null;
    }

    public function register(array $input): array
    {
        $email = strtolower(trim((string) ($input['email'] ?? '')));
        $password = (string) ($input['password'] ?? '');

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return ['error' => 'Valid email is required.'];
        }
        if (strlen($password) < 8) {
            return ['error' => 'Password must be at least 8 characters.'];
        }
        if (empty($input['terms_accepted'])) {
            return ['error' => 'You must agree to the Consumer Terms & Usage Policy.'];
        }
        if ($this->findByEmail($email)) {
            return ['error' => 'Account already exists.'];
        }

        $authId = $this->saveAuthRow([
            'provider'      => 'email',
            'email'         => $email,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'status'        => 'active',
        ]);
        if ($authId <= 0) {
            return ['error' => 'Unable to create account.'];
        }

        $this->saveProfile($authId, [
            'display_name'     => (string) ($input['display_name'] ?? ''),
            'terms_accepted'   => true,
            'marketing_opt_in' => !empty($input['marketing_opt_in']),
        ]);

        return ['user' => $this->profile($authId)];
    }

    public function login(string $email, string $password): array
    {
        $user = $this->findByEmail($email);
        if (!$user || empty($user['password_hash']) || !password_verify($password, (string) $user['password_hash'])) {
            return ['error' => 'Invalid email or password.'];
        }

        return ['user' => $this->profile((int) $user['id'])];
    }

    public function oauthLogin(string $provider, array $info, array $consents = []): array
    {
        $email = strtolower(trim((string) ($info['email'] ?? '')));
        $sub = trim((string) ($info['sub'] ?? ''));

        if ($sub === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || empty($info['email_verified'])) {
            return ['error' => 'A verified email address is required.'];
        }

        $linked = $this->findByProviderUid($provider, $sub);
        if ($linked) {
            return ['user' => $this->profile((int) $linked['id'])];
        }

        $existing = $this->findByEmail($email);
        if ($existing) {
            // Google links made by the earlier code kept provider = "email".
            if ($provider === 'google' && ($existing['provider_uid'] ?? '') === $sub) {
                return ['user' => $this->profile((int) $existing['id'])];
            }
            // Never link by email alone: registration does not verify addresses.
            return ['error' => 'This email already has an account. Sign in the way you did before.'];
        }

        if (empty($consents['terms_accepted'])) {
            return ['error' => 'Tick the terms box before creating an account.'];
        }

        $authId = $this->saveAuthRow([
            'provider'     => $provider,
            'provider_uid' => $sub,
            'email'        => $email,
            'status'       => 'active',
        ]);
        if ($authId <= 0) {
            return ['error' => 'Unable to create account.'];
        }

        $this->saveProfile($authId, [
            'display_name'     => (string) ($info['name'] ?? ''),
            'avatar_url'       => (string) ($info['picture'] ?? ''),
            'terms_accepted'   => true,
            'marketing_opt_in' => !empty($consents['marketing_opt_in']),
        ]);

        return ['user' => $this->profile($authId)];
    }

    public function profile(int $userId): ?array
    {
        $rows = $this->read([
            'tbl'   => 'auth',
            'where' => ['id' => $userId],
            'limit' => 1,
        ]);
        if (!is_array($rows) || empty($rows[0])) {
            return null;
        }

        $auth = $rows[0];
        $p = $this->readProfile($userId) ?? [];

        return [
            'id'               => (int) $auth['id'],
            'email'            => (string) $auth['email'],
            'provider'         => (string) $auth['provider'],
            'display_name'     => (string) ($p['display_name'] ?? ''),
            'avatar_url'       => (string) ($p['avatar_url'] ?? ''),
            'terms_accepted'   => !empty($p['terms_accepted']),
            'terms_version'    => (string) ($p['terms_version'] ?? self::TERMS_VERSION),
            'marketing_opt_in' => !empty($p['marketing_opt_in']),
        ];
    }

    public function updateProfile(int $userId, array $input): array
    {
        if (empty($input['terms_accepted'])) {
            return ['error' => 'Consumer Terms & Usage Policy must remain accepted.'];
        }

        $this->saveProfile($userId, [
            'display_name'     => (string) ($input['display_name'] ?? ''),
            'terms_accepted'   => true,
            'marketing_opt_in' => !empty($input['marketing_opt_in']),
        ]);

        return ['user' => $this->profile($userId)];
    }

    private function readProfile(int $userId): ?array
    {
        $rows = $this->read([
            'tbl'   => 'user_profiles',
            'where' => ['user_id' => $userId],
            'limit' => 1,
        ]);

        return is_array($rows) && !empty($rows[0]) ? $rows[0] : null;
    }

    private function saveAuthRow(array $data): int
    {
        $res = $this->update('auth', $data);
        if (is_array($res) && !empty($res['id'])) {
            return (int) $res['id'];
        }
        if (is_numeric($res) && (int) $res > 0) {
            return (int) $res;
        }
        $lastId = method_exists($this->db, 'lastInsertId') ? (string) $this->db->lastInsertId() : '';
        return ctype_digit($lastId) ? (int) $lastId : 0;
    }

    private function saveProfile(int $userId, array $input): void
    {
        $now = gmdate('Y-m-d H:i:s');
        $existing = $this->readProfile($userId);

        $termsAccepted = !empty($input['terms_accepted']) ? 1 : 0;
        $marketingOptIn = !empty($input['marketing_opt_in']) ? 1 : 0;

        $prevTerms = $existing ? (!empty($existing['terms_accepted']) ? 1 : 0) : 0;
        $prevPromo = $existing ? (!empty($existing['marketing_opt_in']) ? 1 : 0) : 0;

        $termsAcceptedAt = $existing['terms_accepted_at'] ?? null;
        if ($termsAccepted && (!$existing || $prevTerms !== 1)) {
            $termsAcceptedAt = $now;
        } elseif (!$termsAccepted) {
            $termsAcceptedAt = null;
        }

        $marketingOptInAt = $existing['marketing_opt_in_at'] ?? null;
        if ($marketingOptIn && (!$existing || $prevPromo !== 1)) {
            $marketingOptInAt = $now;
        }

        $displayName = array_key_exists('display_name', $input)
            ? trim((string) $input['display_name'])
            : (string) ($existing['display_name'] ?? '');

        $avatarUrl = array_key_exists('avatar_url', $input)
            ? trim((string) $input['avatar_url'])
            : (string) ($existing['avatar_url'] ?? '');

        $row = [
            'user_id'             => $userId,
            'display_name'        => $displayName,
            'avatar_url'          => $avatarUrl,
            'terms_accepted'      => $termsAccepted,
            'terms_version'       => self::TERMS_VERSION,
            'terms_accepted_at'   => $termsAcceptedAt,
            'marketing_opt_in'    => $marketingOptIn,
            'marketing_opt_in_at' => $marketingOptInAt,
        ];

        if ($existing && !empty($existing['id'])) {
            $row['id'] = (int) $existing['id'];
        }

        $this->update('user_profiles', $row);
    }
}
