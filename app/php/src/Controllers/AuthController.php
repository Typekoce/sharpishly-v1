<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\AuthModel;

class AuthController extends BaseController
{
    private const MAX_LOGIN_ATTEMPTS = 5;
    private const LOCKOUT_SECONDS = 900;

    private AuthModel $auth;

    public function __construct()
    {
        parent::__construct();
        $this->auth = new AuthModel();
    }

    public function status(): void
    {
        $userId = (int) ($_SESSION['auth_user_id'] ?? 0);
        $redirectUri = trim((string) getenv('GOOGLE_OAUTH_REDIRECT_URI'));
        $clientId = trim((string) getenv('GOOGLE_OAUTH_CLIENT_ID'));

        $this->json([
            'ok'            => true,
            'authenticated' => $userId > 0,
            'user'          => $userId > 0 ? $this->auth->profile($userId) : null,
            'googleEnabled' => $clientId !== '' && $redirectUri !== '',
        ]);
    }

    public function googleStart(): void
    {
        $clientId = trim((string) getenv('GOOGLE_OAUTH_CLIENT_ID'));
        $redirectUri = trim((string) getenv('GOOGLE_OAUTH_REDIRECT_URI'));
        if ($clientId === '' || $redirectUri === '') {
            $this->json(['ok' => false, 'error' => 'Google OAuth is not configured.'], 500);
        }

        $in = $this->getPost();
        $state = bin2hex(random_bytes(16));
        $_SESSION['google_state'] = $state;
        $_SESSION['google_consents'] = [
            'terms_accepted'   => !empty($in['terms_accepted']),
            'marketing_opt_in' => !empty($in['marketing_opt_in']),
        ];

        $url = 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
            'client_id'     => $clientId,
            'redirect_uri'  => $redirectUri,
            'response_type' => 'code',
            'scope'         => 'openid email profile',
            'state'         => $state,
            'prompt'        => 'select_account',
        ]);

        $this->json(['ok' => true, 'url' => $url]);
    }

    public function register(): void
    {
        $res = $this->auth->register($this->getPost());
        if (!empty($res['error'])) {
            $this->json(['ok' => false, 'error' => $res['error']], 422);
        }

        $this->loginSession((int) $res['user']['id']);
        $this->json(['ok' => true, 'user' => $res['user']], 201);
    }

    public function login(): void
    {
        $in = $this->getPost();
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

    public function googleCallback(): void
    {
        if (!empty($_GET['error'])) {
            $this->redirectLoginError((string) $_GET['error_description'] ?: (string) $_GET['error']);
        }

        $state = (string) ($_GET['state'] ?? '');
        if ($state === '' || !hash_equals((string) ($_SESSION['google_state'] ?? ''), $state)) {
            $this->redirectLoginError('Invalid OAuth state.');
        }
        unset($_SESSION['google_state']);

        $redirectUri = trim((string) getenv('GOOGLE_OAUTH_REDIRECT_URI'));
        if ($redirectUri === '') {
            $this->redirectLoginError('GOOGLE_OAUTH_REDIRECT_URI is not configured.');
        }

        $code = trim((string) ($_GET['code'] ?? ''));
        if ($code === '') {
            $this->redirectLoginError('Missing OAuth authorization code.');
        }

        $token = $this->exchangeGoogleCode($code, $redirectUri);
        $accessToken = (string) ($token['access_token'] ?? '');
        if ($accessToken === '') {
            $this->redirectLoginError('Google token exchange failed.');
        }

        $info = $this->fetchGoogleUser($accessToken);
        $consents = $_SESSION['google_consents'] ?? [];
        unset($_SESSION['google_consents']);

        $res = $this->auth->googleLogin($info, $consents);
        if (!empty($res['error'])) {
            $this->redirectLoginError((string) $res['error']);
        }

        $this->loginSession((int) $res['user']['id']);
        header('Location: /#login');
        exit;
    }

    public function profile(): void
    {
        $userId = $this->requireUserId();
        $this->json(['ok' => true, 'user' => $this->auth->profile($userId)]);
    }

    public function updateProfile(): void
    {
        $userId = $this->requireUserId();
        $res = $this->auth->updateProfile($userId, $this->getPost());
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

    private function exchangeGoogleCode(string $code, string $redirectUri): array
    {
        $ch = curl_init('https://oauth2.googleapis.com/token');
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => http_build_query([
                'code'          => $code,
                'client_id'     => (string) getenv('GOOGLE_OAUTH_CLIENT_ID'),
                'client_secret' => (string) getenv('GOOGLE_OAUTH_CLIENT_SECRET'),
                'redirect_uri'  => $redirectUri,
                'grant_type'    => 'authorization_code',
            ]),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 20,
        ]);
        $raw = (string) curl_exec($ch);
        curl_close($ch);
        return json_decode($raw, true) ?: [];
    }

    private function fetchGoogleUser(string $accessToken): array
    {
        $ch = curl_init('https://openidconnect.googleapis.com/v1/userinfo');
        curl_setopt_array($ch, [
            CURLOPT_HTTPHEADER     => ["Authorization: Bearer {$accessToken}"],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 20,
        ]);
        $raw = (string) curl_exec($ch);
        curl_close($ch);
        return json_decode($raw, true) ?: [];
    }
}
