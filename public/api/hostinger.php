<?php
declare(strict_types=1);

/* Hostinger Premium runtime bridge.
 *
 * The application itself is a static export. Only workflows that genuinely need
 * a server (mail delivery and remote media access) come through this endpoint.
 * File, text, calculator, document, PDF, image, audio, video, career, developer,
 * and social generators otherwise run in the visitor's browser.
 */

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Cache-Control: no-store');

const MAX_JSON_BYTES = 65536;
const MAX_OEMBED_BYTES = 524288;
const MAX_MANIFEST_BYTES = 1048576;
const MAX_THUMBNAIL_BYTES = 10485760;
const MAX_MEDIA_BYTES = 262144000;

function json_response(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $message, int $status = 400): never
{
    json_response(['ok' => false, 'error' => $message], $status);
}

function require_method(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
        header('Allow: ' . $method);
        fail('Unsupported request method.', 405);
    }
}

function request_json(): array
{
    $declared = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($declared > MAX_JSON_BYTES) {
        fail('The request is too large.', 413);
    }
    $source = file_get_contents('php://input', false, null, 0, MAX_JSON_BYTES + 1);
    if ($source === false || strlen($source) > MAX_JSON_BYTES) {
        fail('The request is too large.', 413);
    }
    try {
        $payload = json_decode($source, true, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        fail('The request body is not valid JSON.');
    }
    if (!is_array($payload)) {
        fail('The request body must be an object.');
    }
    return $payload;
}

function clean_text(mixed $value): string
{
    return trim(is_string($value) ? $value : '');
}

function host_matches(string $host, array $allowed): bool
{
    $host = strtolower(rtrim($host, '.'));
    foreach ($allowed as $candidate) {
        $candidate = strtolower($candidate);
        if ($host === $candidate || str_ends_with($host, '.' . $candidate)) {
            return true;
        }
    }
    return false;
}

function public_https_url(string $value, ?string $extensionPattern = null): array
{
    $value = trim($value);
    $parts = parse_url($value);
    if (!is_array($parts) || strtolower((string) ($parts['scheme'] ?? '')) !== 'https') {
        throw new RuntimeException('Only HTTPS URLs are supported.');
    }
    if (isset($parts['user']) || isset($parts['pass'])) {
        throw new RuntimeException('URLs containing credentials are not supported.');
    }
    $host = strtolower(rtrim((string) ($parts['host'] ?? ''), '.'));
    if ($host === '' || $host === 'localhost' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
        throw new RuntimeException('Local and private network addresses are not supported.');
    }
    $path = (string) ($parts['path'] ?? '/');
    if ($extensionPattern !== null && preg_match($extensionPattern, $path) !== 1) {
        throw new RuntimeException('The URL does not point to a supported media file.');
    }

    $addresses = [];
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        $addresses[] = $host;
    } else {
        $ipv4 = gethostbynamel($host);
        if (is_array($ipv4)) {
            $addresses = array_merge($addresses, $ipv4);
        }
        if (function_exists('dns_get_record')) {
            $records = @dns_get_record($host, DNS_AAAA);
            if (is_array($records)) {
                foreach ($records as $record) {
                    if (!empty($record['ipv6'])) {
                        $addresses[] = $record['ipv6'];
                    }
                }
            }
        }
    }
    $addresses = array_values(array_unique($addresses));
    if (!$addresses) {
        throw new RuntimeException('The remote host could not be resolved.');
    }
    foreach ($addresses as $address) {
        if (filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
            throw new RuntimeException('Local and private network addresses are not supported.');
        }
    }
    return ['url' => $value, 'host' => $host, 'ip' => $addresses[0], 'path' => $path];
}

function redirect_url(string $location, string $base): string
{
    if (preg_match('~^https://~i', $location) === 1) {
        return $location;
    }
    $parts = parse_url($base);
    if (!is_array($parts) || empty($parts['host'])) {
        throw new RuntimeException('The remote server returned an invalid redirect.');
    }
    $origin = 'https://' . $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '');
    if (str_starts_with($location, '/')) {
        return $origin . $location;
    }
    $directory = preg_replace('~/[^/]*$~', '/', (string) ($parts['path'] ?? '/')) ?: '/';
    return $origin . $directory . $location;
}

/* Fetches into a temporary file, pins each validated hostname to its checked IP,
 * revalidates every redirect, and stops the transfer at the supplied byte limit. */
function remote_file(string $initialUrl, int $maximumBytes, string $accept, ?array $allowedHosts = null): array
{
    if (!function_exists('curl_init')) {
        throw new RuntimeException('The Hostinger PHP cURL extension must be enabled for remote media tools.');
    }
    $url = $initialUrl;
    for ($redirect = 0; $redirect < 4; $redirect++) {
        $safe = public_https_url($url);
        if ($allowedHosts !== null && !host_matches($safe['host'], $allowedHosts)) {
            throw new RuntimeException('The remote host is not allowed for this workflow.');
        }
        $temporary = tmpfile();
        if ($temporary === false) {
            throw new RuntimeException('A temporary download file could not be created.');
        }
        $size = 0;
        $tooLarge = false;
        $headers = [];
        $curl = curl_init($safe['url']);
        $resolve = $safe['host'] . ':443:' . $safe['ip'];
        curl_setopt_array($curl, [
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_USERAGENT => 'NextgenDLM/1.0 (+https://nextgendlm.site)',
            CURLOPT_HTTPHEADER => ['Accept: ' . $accept],
            CURLOPT_RESOLVE => [$resolve],
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_HEADERFUNCTION => static function ($handle, string $line) use (&$headers): int {
                $length = strlen($line);
                $position = strpos($line, ':');
                if ($position !== false) {
                    $name = strtolower(trim(substr($line, 0, $position)));
                    $headers[$name] = trim(substr($line, $position + 1));
                }
                return $length;
            },
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use ($temporary, &$size, &$tooLarge, $maximumBytes): int {
                $length = strlen($chunk);
                $size += $length;
                if ($size > $maximumBytes) {
                    $tooLarge = true;
                    return 0;
                }
                return fwrite($temporary, $chunk);
            },
        ]);
        $completed = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $error = curl_error($curl);
        curl_close($curl);

        if ($tooLarge) {
            fclose($temporary);
            throw new RuntimeException('The remote file exceeds the safety limit.');
        }
        if ($completed === false) {
            fclose($temporary);
            throw new RuntimeException($error !== '' ? 'The remote file could not be opened.' : 'The remote transfer failed.');
        }
        if ($status >= 300 && $status < 400) {
            $location = $headers['location'] ?? '';
            fclose($temporary);
            if ($location === '') {
                throw new RuntimeException('The remote server returned an invalid redirect.');
            }
            $url = redirect_url($location, $safe['url']);
            continue;
        }
        if ($status < 200 || $status >= 300) {
            fclose($temporary);
            throw new RuntimeException('The remote file could not be opened.');
        }
        rewind($temporary);
        return ['stream' => $temporary, 'size' => $size, 'headers' => $headers, 'url' => $safe['url']];
    }
    throw new RuntimeException('The remote server redirected too many times.');
}

function remote_text(string $url, int $maximumBytes, string $accept, ?array $allowedHosts = null): string
{
    $remote = remote_file($url, $maximumBytes, $accept, $allowedHosts);
    $source = stream_get_contents($remote['stream']);
    fclose($remote['stream']);
    if ($source === false) {
        throw new RuntimeException('The remote response could not be read.');
    }
    return $source;
}

function youtube_id(string $value): ?string
{
    $parts = parse_url(trim($value));
    if (!is_array($parts)) {
        return null;
    }
    $host = strtolower((string) ($parts['host'] ?? ''));
    $path = trim((string) ($parts['path'] ?? ''), '/');
    if (host_matches($host, ['youtu.be']) && preg_match('~^([A-Za-z0-9_-]{11})~', $path, $match)) {
        return $match[1];
    }
    if (!host_matches($host, ['youtube.com', 'youtube-nocookie.com'])) {
        return null;
    }
    parse_str((string) ($parts['query'] ?? ''), $query);
    $candidate = is_string($query['v'] ?? null) ? $query['v'] : '';
    if ($candidate === '' && preg_match('~^(?:shorts|embed|live)/([A-Za-z0-9_-]{11})~', $path, $match)) {
        $candidate = $match[1];
    }
    return preg_match('~^[A-Za-z0-9_-]{11}$~', $candidate) ? $candidate : null;
}

function platform_result(string $platform, string $pageUrl, array $details, ?string $previewUrl = null, ?string $title = null): array
{
    return [
        'ok' => true,
        'text' => $title ?: $platform . ' source validated',
        'previewUrl' => $previewUrl,
        'details' => $details,
        'data' => [
            'platform' => $platform,
            'actionUrl' => $pageUrl,
            'actionLabel' => $platform === 'Vimeo' ? 'Open Vimeo download options' : 'Open on ' . $platform,
            'directDownload' => false,
            'rightsNotice' => 'Download only media you own or have permission to save. Platform availability and creator settings still apply.',
        ],
    ];
}

function normalised_platform_url(string $operation, string $value): string
{
    $parts = parse_url(trim($value));
    if (!is_array($parts) || strtolower((string) ($parts['scheme'] ?? '')) !== 'https') {
        throw new RuntimeException('Enter a valid public HTTPS URL.');
    }
    $host = strtolower((string) ($parts['host'] ?? ''));
    $allowed = match ($operation) {
        'instagram-download' => ['instagram.com'],
        'tiktok-download' => ['tiktok.com'],
        'facebook-download' => ['facebook.com', 'fb.watch'],
        'x-download' => ['x.com', 'twitter.com'],
        'vimeo-download' => ['vimeo.com'],
        default => [],
    };
    if (!host_matches($host, $allowed)) {
        throw new RuntimeException('Enter a valid public URL for the selected platform.');
    }
    $path = (string) ($parts['path'] ?? '/');
    if ($path === '/' || $path === '') {
        throw new RuntimeException('Enter a public post or video URL, not only the platform homepage.');
    }
    return 'https://' . $host . $path;
}

function inspect_hls(string $source, string $sourceUrl): array
{
    $lines = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', $source) ?: [])));
    if (($lines[0] ?? '') !== '#EXTM3U') {
        throw new RuntimeException('The remote file is not a valid HLS manifest.');
    }
    $variants = [];
    $audio = 0;
    $subtitles = 0;
    $segments = 0;
    $targetDuration = 0;
    foreach ($lines as $index => $line) {
        if (str_starts_with($line, '#EXT-X-STREAM-INF:')) {
            preg_match('/BANDWIDTH=(\d+)/', $line, $bandwidth);
            preg_match('/RESOLUTION=([^,]+)/', $line, $resolution);
            $variants[] = [
                'bandwidth' => (int) ($bandwidth[1] ?? 0),
                'resolution' => $resolution[1] ?? 'Adaptive',
                'uri' => (!str_starts_with($lines[$index + 1] ?? '#', '#')) ? ($lines[$index + 1] ?? '') : 'Not declared',
            ];
        }
        if (str_starts_with($line, '#EXT-X-MEDIA:') && str_contains($line, 'TYPE=AUDIO')) {
            $audio++;
        }
        if (str_starts_with($line, '#EXT-X-MEDIA:') && str_contains($line, 'TYPE=SUBTITLES')) {
            $subtitles++;
        }
        if (str_starts_with($line, '#EXTINF:')) {
            $segments++;
        }
        if (str_starts_with($line, '#EXT-X-TARGETDURATION:')) {
            $targetDuration = (int) substr($line, strlen('#EXT-X-TARGETDURATION:'));
        }
    }
    return [
        'kind' => count($variants) ? 'master' : 'media',
        'variants' => $variants,
        'audioTracks' => $audio,
        'subtitleTracks' => $subtitles,
        'segmentCount' => $segments,
        'targetDuration' => $targetDuration,
        'live' => !in_array('#EXT-X-ENDLIST', $lines, true),
        'sourceUrl' => $sourceUrl,
    ];
}

function action_contact(): never
{
    require_method('POST');
    $body = request_json();
    if (clean_text($body['website'] ?? '') !== '') {
        fail('The message could not be submitted.');
    }
    $name = clean_text($body['name'] ?? '');
    $email = clean_text($body['email'] ?? '');
    $message = clean_text($body['message'] ?? '');
    $subjectKey = clean_text($body['subject'] ?? 'support');
    $subjects = [
        'support' => 'Tool support',
        'bug' => 'Bug report',
        'feedback' => 'Product feedback',
        'partnership' => 'Partnership',
    ];
    if (strlen($name) < 2 || strlen($name) > 100) {
        fail('Please enter your name.');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254 || preg_match('/[\r\n]/', $email)) {
        fail('Please enter a valid email address.');
    }
    if (strlen($message) < 10 || strlen($message) > 2000) {
        fail('Please enter a message between 10 and 2000 characters.');
    }
    if (!isset($subjects[$subjectKey])) {
        $subjectKey = 'support';
    }
    $reference = 'NG-' . strtoupper(base_convert((string) time(), 10, 36)) . '-' . strtoupper(bin2hex(random_bytes(2)));
    $destination = getenv('NEXTGEN_SUPPORT_EMAIL') ?: 'support@nextgendlm.site';
    $mailSubject = '[Nextgen DLM ' . $reference . '] ' . $subjects[$subjectKey];
    $mailBody = "Reference: {$reference}\nName: {$name}\nEmail: {$email}\nCategory: {$subjects[$subjectKey]}\n\n{$message}\n";
    $headers = [
        'From: Nextgen DLM Website <no-reply@nextgendlm.site>',
        'Reply-To: ' . $email,
        'Content-Type: text/plain; charset=UTF-8',
        'X-Mailer: PHP/' . PHP_VERSION,
    ];
    if (!@mail($destination, $mailSubject, $mailBody, implode("\r\n", $headers))) {
        fail('Your message could not be delivered. Please email support@nextgendlm.site directly.', 503);
    }
    json_response([
        'ok' => true,
        'reference' => $reference,
        'message' => 'Thanks ' . $name . '. Your message was delivered to the support inbox.',
    ]);
}

function action_youtube_preview(): never
{
    require_method('POST');
    $body = request_json();
    $id = youtube_id(clean_text($body['url'] ?? ''));
    if ($id === null) {
        fail('Enter a valid YouTube video, Short, or live URL.');
    }
    $watchUrl = 'https://www.youtube.com/watch?v=' . $id;
    try {
        $source = remote_text(
            'https://www.youtube.com/oembed?url=' . rawurlencode($watchUrl) . '&format=json',
            MAX_OEMBED_BYTES,
            'application/json',
            ['youtube.com']
        );
        $metadata = json_decode($source, true, 16, JSON_THROW_ON_ERROR);
    } catch (Throwable) {
        fail('YouTube could not find a public, embeddable video at this URL.', 422);
    }
    json_response([
        'ok' => true,
        'text' => clean_text($metadata['title'] ?? '') ?: 'YouTube video',
        'previewUrl' => clean_text($metadata['thumbnail_url'] ?? '') ?: 'https://i.ytimg.com/vi/' . $id . '/hqdefault.jpg',
        'details' => [clean_text($metadata['author_name'] ?? '') ? 'Channel: ' . clean_text($metadata['author_name']) : 'Public YouTube video', 'Official YouTube preview', 'No video file is copied'],
        'data' => [
            'videoId' => $id,
            'watchUrl' => $watchUrl,
            'embedUrl' => 'https://www.youtube.com/embed/' . $id,
            'author' => clean_text($metadata['author_name'] ?? ''),
            'authorUrl' => clean_text($metadata['author_url'] ?? ''),
            'width' => (int) ($metadata['width'] ?? 0),
            'height' => (int) ($metadata['height'] ?? 0),
        ],
    ]);
}

function action_youtube_thumbnail(): never
{
    require_method('GET');
    $id = clean_text($_GET['id'] ?? '');
    if (!preg_match('/^[A-Za-z0-9_-]{11}$/', $id)) {
        fail('Invalid YouTube video ID.');
    }
    $qualities = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault'];
    $requested = clean_text($_GET['quality'] ?? 'maxresdefault');
    $offset = array_search($requested, $qualities, true);
    if ($offset === false) {
        fail('Unsupported thumbnail resolution.');
    }
    foreach (array_slice($qualities, (int) $offset) as $quality) {
        try {
            $remote = remote_file('https://i.ytimg.com/vi/' . $id . '/' . $quality . '.jpg', MAX_THUMBNAIL_BYTES, 'image/jpeg,image/*;q=0.8', ['ytimg.com']);
            $type = strtolower(explode(';', $remote['headers']['content-type'] ?? 'image/jpeg')[0]);
            if (!str_starts_with($type, 'image/')) {
                fclose($remote['stream']);
                continue;
            }
            header('Content-Type: ' . $type);
            header('Content-Length: ' . $remote['size']);
            header('Content-Disposition: attachment; filename="youtube-' . $id . '-' . $quality . '.jpg"');
            header('X-Thumbnail-Resolution: ' . $quality);
            header('Cache-Control: public, max-age=86400');
            fpassthru($remote['stream']);
            fclose($remote['stream']);
            exit;
        } catch (Throwable) {
            continue;
        }
    }
    fail('A public thumbnail could not be downloaded for this video.', 404);
}

function action_media_resolver(): never
{
    require_method('POST');
    $body = request_json();
    $operation = clean_text($body['operation'] ?? '');
    $allowed = ['youtube-download', 'instagram-download', 'tiktok-download', 'facebook-download', 'x-download', 'vimeo-download', 'direct-media-download', 'stream-download'];
    if (!in_array($operation, $allowed, true)) {
        fail('Unsupported media workflow.');
    }
    $input = clean_text($body['url'] ?? '');
    try {
        if ($operation === 'youtube-download') {
            $id = youtube_id($input);
            if ($id === null) {
                throw new RuntimeException('Enter a valid public YouTube video, Short, or live URL.');
            }
            $pageUrl = 'https://www.youtube.com/watch?v=' . $id;
            $title = 'Public YouTube video';
            $preview = 'https://i.ytimg.com/vi/' . $id . '/hqdefault.jpg';
            try {
                $metadata = json_decode(remote_text('https://www.youtube.com/oembed?url=' . rawurlencode($pageUrl) . '&format=json', MAX_OEMBED_BYTES, 'application/json', ['youtube.com']), true, 16, JSON_THROW_ON_ERROR);
                $title = clean_text($metadata['title'] ?? '') ?: $title;
                $preview = clean_text($metadata['thumbnail_url'] ?? '') ?: $preview;
            } catch (Throwable) {
                // The validated official page remains useful without oEmbed metadata.
            }
            json_response(platform_result('YouTube', $pageUrl, ['Public URL validated', 'Official player workflow', 'Direct file copying is not exposed by YouTube'], $preview, $title));
        }
        if (in_array($operation, ['instagram-download', 'tiktok-download', 'facebook-download', 'x-download'], true)) {
            $platform = match ($operation) {
                'instagram-download' => 'Instagram',
                'tiktok-download' => 'TikTok',
                'facebook-download' => 'Facebook',
                default => 'X',
            };
            $url = normalised_platform_url($operation, $input);
            json_response(platform_result($platform, $url, ['Public URL validated', 'Official source page', 'Creator rights and platform availability still apply']));
        }
        if ($operation === 'vimeo-download') {
            $url = normalised_platform_url($operation, $input);
            $title = 'Public Vimeo video';
            $preview = null;
            try {
                $metadata = json_decode(remote_text('https://vimeo.com/api/oembed.json?url=' . rawurlencode($url), MAX_OEMBED_BYTES, 'application/json', ['vimeo.com']), true, 16, JSON_THROW_ON_ERROR);
                $title = clean_text($metadata['title'] ?? '') ?: $title;
                $preview = clean_text($metadata['thumbnail_url'] ?? '') ?: null;
            } catch (Throwable) {
                // Official page remains the source of truth.
            }
            json_response(platform_result('Vimeo', $url, ['Public Vimeo URL validated', 'Downloads work only when the owner enables them', 'Use the Download button on the Vimeo video page'], $preview, $title));
        }

        $mediaPattern = '/\.(mp4|webm|mov|m4v|ogv|mp3|wav|m4a)$/i';
        $manifestPattern = '/\.m3u8$/i';
        if ($operation === 'stream-download' && preg_match($manifestPattern, (string) (parse_url($input, PHP_URL_PATH) ?? ''))) {
            $safe = public_https_url($input, $manifestPattern);
            $source = remote_text($safe['url'], MAX_MANIFEST_BYTES, 'application/vnd.apple.mpegurl,application/x-mpegURL,text/plain;q=0.8');
            $manifest = inspect_hls($source, $safe['url']);
            $renditions = count($manifest['variants']) ? count($manifest['variants']) . ' video renditions' : $manifest['segmentCount'] . ' media segments';
            json_response([
                'ok' => true,
                'text' => $manifest['kind'] === 'master' ? 'HLS master manifest inspected' : 'HLS media playlist inspected',
                'details' => [$renditions, $manifest['audioTracks'] . ' audio / ' . $manifest['subtitleTracks'] . ' subtitle tracks', $manifest['live'] ? 'Live/event playlist' : 'On-demand playlist'],
                'data' => [
                    'platform' => 'HLS stream',
                    'actionUrl' => $safe['url'],
                    'actionLabel' => 'Open authorized playlist',
                    'directDownload' => false,
                    'rightsNotice' => 'Manifest metadata was inspected. Segment copying is not performed; use only streams you own or are authorized to access.',
                    'manifest' => $manifest,
                    'requestedChecks' => is_array($body['options'] ?? null) ? $body['options'] : [],
                ],
            ]);
        }
        $safe = public_https_url($input, $mediaPattern);
        $fileName = preg_replace('/[^a-zA-Z0-9._-]/', '-', rawurldecode(basename($safe['path']))) ?: 'media-file';
        $downloadUrl = '/api/hostinger.php?action=media-download&url=' . rawurlencode($safe['url']);
        json_response([
            'ok' => true,
            'text' => $fileName,
            'details' => ['Direct HTTPS media link', 'Streamed through the Hostinger download endpoint', 'Maximum supported size: 250 MB'],
            'data' => [
                'platform' => $operation === 'stream-download' ? 'Direct stream' : 'Direct media',
                'actionUrl' => $safe['url'],
                'downloadUrl' => $downloadUrl,
                'actionLabel' => 'Download media file',
                'directDownload' => true,
                'fileName' => $fileName,
                'rightsNotice' => 'Download only media you own or have permission to save.',
            ],
        ]);
    } catch (Throwable $error) {
        fail($error->getMessage());
    }
}

function action_media_download(): never
{
    require_method('GET');
    try {
        $pattern = '/\.(mp4|webm|mov|m4v|ogv|mp3|wav|m4a)$/i';
        $safe = public_https_url(clean_text($_GET['url'] ?? ''), $pattern);
        $remote = remote_file($safe['url'], MAX_MEDIA_BYTES, 'video/*,audio/*,application/octet-stream;q=0.8');
        $type = strtolower(explode(';', $remote['headers']['content-type'] ?? 'application/octet-stream')[0]);
        if (!preg_match('~^(video/|audio/|application/octet-stream$)~i', $type)) {
            fclose($remote['stream']);
            throw new RuntimeException('The remote URL did not return a supported media file.');
        }
        $fileName = preg_replace('/[^a-zA-Z0-9._-]/', '-', rawurldecode(basename((string) parse_url($remote['url'], PHP_URL_PATH)))) ?: 'media-file';
        header('Content-Type: ' . $type);
        header('Content-Length: ' . $remote['size']);
        header('Content-Disposition: attachment; filename="' . $fileName . '"');
        header('Cache-Control: no-store');
        fpassthru($remote['stream']);
        fclose($remote['stream']);
        exit;
    } catch (Throwable $error) {
        fail($error->getMessage());
    }
}

$action = clean_text($_GET['action'] ?? '');
try {
    match ($action) {
        'contact' => action_contact(),
        'youtube-preview' => action_youtube_preview(),
        'youtube-thumbnail' => action_youtube_thumbnail(),
        'media-resolver' => action_media_resolver(),
        'media-download' => action_media_download(),
        default => fail('Unknown Hostinger API action.', 404),
    };
} catch (Throwable $error) {
    fail('The request could not be completed.', 500);
}
