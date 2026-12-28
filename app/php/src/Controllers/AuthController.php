<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\AuthModel;

class AuthController extends BaseController
{
    private const MAX_LOGIN_ATTEMPTS = 5;
    private const LOCKOUT_SECONDS = 900;

    /** Credentials come from <NAME>_OAUTH_CLIENT_ID, _CLIENT_SECRET and _REDIRECT_URI. */
    private const PROVIDERS = [
        'google' => [
            'auth'  => 'https://accounts.google.com/o/oauth2/v2/auth',
            'token' => 'https://oauth2.googleapis.com/token',
            'user'  => 'https://openidconnect.googleapis.com/v1/userinfo',
            'scope' => 'openid email profile',
        ],
        // "consumers" allows personal accounts only. Work account emails are not proof of ownership.
        'microsoft' => [
            'auth'  => 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize',
            'token' => 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
            'user'  => 'https://graph.microsoft.com/oidc/userinfo',
            'scope' => 'openid email profile',
        ],
        'github' => [
            'auth'  => 'https://github.com/login/oauth/authorize',
            'token' => 'https://github.com/login/oauth/access_token',
            'user'  => 'https://api.github.com/user',
            'scope' => 'read:user user:email',
        ],
    ];

    private AuthModel $auth;

    public function __construct()
    {
        parent::__construct();
        $this->auth = new AuthModel();
    }

    public function status(): void
    {
        $userId = (int) ($_SESSION['auth_user_id'] ?? 0);
        $error = $_SESSION['auth_flash_error'] ?? null;
        unset($_SESSION['auth_flash_error']);

        $this->json([
            'ok'            => true,
            'authenticated' => $userId > 0,
            'user'          => $userId > 0 ? $this->auth->profile($userId) : null,
            'providers'     => array_values(array_filter(
                array_keys(self::PROVIDERS),
                fn(string $p): bool => $this->config($p) !== null
            )),
            'error'         => $error,
        ]);
    }

    public function googleStart(): void       { $this->start('google'); }
    public function googleCallback(): void    { $this->callback('google'); }
    public function microsoftStart(): void    { $this->start('microsoft'); }
    public function microsoftCallback(): void { $this->callback('microsoft'); }
    public function githubStart(): void       { $this->start('github'); }
    public function githubCallback(): void    { $this->callback('github'); }

    /** @return array{id: string, secret: string, redirect: string}|null */
    private function config(string $provider): ?array
    {

        $env = function (string $key) use ($provider): string {
            $name = strtoupper($provider) . "_OAUTH_{$key}";
            return trim((string) (defined($name) ? constant($name) : getenv($name)));
        };
        // $env = fn(string $key): string => trim((string) getenv(strtoupper($provider) . "_OAUTH_{$key}"));
        $config = ['id' => $env('CLIENT_ID'), 'secret' => $env('CLIENT_SECRET'), 'redirect' => $env('REDIRECT_URI')];

        return in_array('', $config, true) ? null : $config;
    }

    private function start(string $provider): void
    {
        $config = $this->config($provider);
        if ($config === null) {
            $this->json(['ok' => false, 'error' => 'This sign-in method is not configured.'], 500);
        }

        $in = $this->input();
        $state = bin2hex(random_bytes(16));
        $_SESSION['oauth'] = [
            'state'    => $state,
            'provider' => $provider,
            'consents' => [
                'terms_accepted'   => !empty($in['terms_accepted']),
                'marketing_opt_in' => !empty($in['marketing_opt_in']),
            ],
        ];

        $url = self::PROVIDERS[$provider]['auth'] . '?' . http_build_query([
            'client_id'     => $config['id'],
            'redirect_uri'  => $config['redirect'],
            'response_type' => 'code',
            'scope'         => self::PROVIDERS[$provider]['scope'],
            'state'         => $state,
            'prompt'        => 'select_account',
        ]);

        $this->json(['ok' => true, 'url' => $url]);
    }

    public function register(): void
    {
        $res = $this->auth->register($this->input());
        if (!empty($res['error'])) {
            $this->json(['ok' => false, 'error' => $res['error']], 422);
        }

        $this->loginSession((int) $res['user']['id']);
        $this->json(['ok' => true, 'user' => $res['user']], 201);
    }

    public function login(): void
    {
        $in = $this->input();
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        $lockKey = 'login_lock_' . sha1($email . '|' . (string) ($_SERVER['REMOTE_ADDR'] ?? ''));
        $lock = $_SESSION[$lockKey] ?? ['count' => 0, 'until' => 0];

        if (($lock['until'] ?? 0) > time()) {
            $this->json(['ok' => false, 'error' => 'Too many sign-in attempts. Try again later.'], 429);
        }

        $res = $this->auth->login($email, (string) ($in['password'] ?? ''));
        if (!empty($res['error'])) {
            $lock['count'] = (int) ($lock['count'] ?? 0) + 1;
            if ($lock['count'] >= self::MAX_LOGIN_ATTEMPTS) {
                $lock['until'] = time() + self::LOCKOUT_SECONDS;
                $lock['count'] = 0;
            }
            $_SESSION[$lockKey] = $lock;
            $this->json(['ok' => false, 'error' => $res['error']], 401);
        }

        unset($_SESSION[$lockKey]);
        $this->loginSession((int) $res['user']['id']);
        $this->json(['ok' => true, 'user' => $res['user']]);
    }

    public function profile(): void
    {
        $userId = $this->requireUserId();
        $this->json(['ok' => true, 'user' => $this->auth->profile($userId)]);
    }

    public function updateProfile(): void
    {
        $userId = $this->requireUserId();
        $res = $this->auth->updateProfile($userId, $this->input());
        if (!empty($res['error'])) {
            $this->json(['ok' => false, 'error' => $res['error']], 422);
        }
        $this->json(['ok' => true, 'user' => $res['user']]);
    }

    public function logout(): void
    {
        $_SESSION = [];
        if (session_status() === PHP_SESSION_ACTIVE) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', [
                'expires'  => time() - 3600,
                'path'     => $params['path'] ?: '/',
                'domain'   => $params['domain'] ?: '',
                'secure'   => (bool) $params['secure'],
                'httponly' => true,
                'samesite' => $params['samesite'] ?: 'Lax',
            ]);
            session_destroy();
        }
        $this->json(['ok' => true]);
    }

    private function input(): array
    {
        $json = json_decode((string) file_get_contents('php://input'), true);
        return is_array($json) ? $json : $this->getPost();
    }

    private function loginSession(int $userId): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }
        $_SESSION['auth_user_id'] = $userId;
    }

    private function requireUserId(): int
    {
        $userId = (int) ($_SESSION['auth_user_id'] ?? 0);
        if ($userId <= 0) {
            $this->json(['ok' => false, 'error' => 'Unauthenticated.'], 401);
        }
        return $userId;
    }

    private function redirectLoginError(string $message): void
    {
        $_SESSION['auth_flash_error'] = $message;
        header('Location: /#login');
        exit;
    }

    private function callback(string $provider): void
    {
        $flow = $_SESSION['oauth'] ?? [];
        unset($_SESSION['oauth']);

        if (!empty($_GET['error'])) {
            $this->redirectLoginError('Sign-in was cancelled or refused.');
        }

        $state = (string) ($_GET['state'] ?? '');
        if ($state === '' || ($flow['provider'] ?? '') !== $provider
            || !hash_equals((string) ($flow['state'] ?? ''), $state)) {
            $this->redirectLoginError('Invalid OAuth state.');
        }

        $config = $this->config($provider);
        $code = trim((string) ($_GET['code'] ?? ''));
        if ($config === null || $code === '') {
            $this->redirectLoginError('Sign-in could not be completed.');
        }

        $token = $this->request(self::PROVIDERS[$provider]['token'], [], [
            'code'          => $code,
            'client_id'     => $config['id'],
            'client_secret' => $config['secret'],
            'redirect_uri'  => $config['redirect'],
            'grant_type'    => 'authorization_code',
        ]);
        $accessToken = (string) ($token['access_token'] ?? '');
        if ($accessToken === '') {
            $this->redirectLoginError('Token exchange failed.');
        }

        $res = $this->auth->oauthLogin(
            $provider,
            $this->fetchUser($provider, $accessToken),
            $flow['consents'] ?? []
        );
        if (!empty($res['error'])) {
            $this->redirectLoginError((string) $res['error']);
        }

        // $this->loginSession((int) $res['user']['id']);
        // header('Location: /#login');
        // exit;

        $this->loginSession((int) $res['user']['id']);
        header('Location: /');   // was /#login
        exit;
    }

    /** Returns sub, email, email_verified, name and picture for any provider. */
    private function fetchUser(string $provider, string $accessToken): array
    {
        $auth = ["Authorization: Bearer {$accessToken}"];
        $user = $this->request(self::PROVIDERS[$provider]['user'], $auth);

        if ($provider === 'microsoft') {
            // Accepted only because the endpoints above are limited to personal accounts.
            $user['email_verified'] = !empty($user['email']);
        }

        if ($provider === 'github') {
            $primary = [];
            foreach ($this->request('https://api.github.com/user/emails', $auth) as $row) {
                if (!empty($row['primary']) && !empty($row['verified'])) {
                    $primary = $row;
                }
            }
            $user = [
                'sub'            => (string) ($user['id'] ?? ''),
                'email'          => (string) ($primary['email'] ?? ''),
                'email_verified' => $primary !== [],
                'name'           => (string) ($user['name'] ?? $user['login'] ?? ''),
                'picture'        => (string) ($user['avatar_url'] ?? ''),
            ];
        }

        return $user;
    }

    private function request(string $url, array $headers = [], ?array $post = null): array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_HTTPHEADER     => [...$headers, 'Accept: application/json', 'User-Agent: Sharpishly'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 20,
        ]);
        if ($post !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($post));
        }
        $raw = (string) curl_exec($ch);
        curl_close($ch);

        return json_decode($raw, true) ?: [];
    }
}
