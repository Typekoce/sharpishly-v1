<?php

declare(strict_types=1);

namespace App\Services;

final class InboxToJson
{
    /**
     * Parse Himalaya's Unicode box-drawing envelope table into structured records.
     *
     * @return list<array{
     *     id: int|string,
     *     flags: string,
     *     subject: string,
     *     from: string,
     *     date: string,
     *     size: string,
     *     truncated: bool,
     *     column_count: int,
     *     extra_columns: list<string>
     * }>
     */
    public function parseTable(string $tableOutput): array
    {
        $lines = preg_split('/\R/u', trim($tableOutput)) ?: [];
        $rows = [];

        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || !$this->isDataRow($trimmed)) {
                continue;
            }

            $inner = mb_substr($trimmed, 1, -1, 'UTF-8');
            $cells = array_map(
                static fn(string $cell): string => trim($cell),
                explode('┆', $inner)
            );

            $columnCount = count($cells);
            if ($columnCount === 0) {
                continue;
            }

            $first = (string) ($cells[0] ?? '');
            if ($first === '' || strcasecmp($first, 'ID') === 0) {
                continue;
            }

            $padded = array_pad($cells, 6, '');
            [$idRaw, $flags, $subject, $from, $date, $size] = array_slice($padded, 0, 6);
            $extraColumns = $columnCount > 6 ? array_slice($cells, 6) : [];

            $id = ctype_digit($idRaw) ? (int) $idRaw : $idRaw;
            $truncated = str_ends_with($subject, '…') || str_ends_with($subject, '...');

            $rows[] = [
                'id'            => $id,
                'flags'         => $flags,
                'subject'       => $subject,
                'from'          => $from,
                'date'          => $date,
                'size'          => $size,
                'truncated'     => $truncated,
                'column_count'  => $columnCount,
                'extra_columns' => $extraColumns,
            ];
        }

        return $rows;
    }

    public function toJson(
        string $tableOutput,
        int $flags = JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    ): string {
        $rows = $this->parseTable($tableOutput);

        $payload = [
            'count' => count($rows),
            'inbox' => $rows,
        ];

        $json = json_encode($payload, $flags);
        if ($json === false) {
            throw new RuntimeException('Failed to encode inbox table to JSON: ' . json_last_error_msg());
        }

        return $json;
    }

    private function isDataRow(string $line): bool
    {
        return str_starts_with($line, '│') && str_ends_with($line, '│');
    }
}

// CLI usage: php inboxToJson.php < inbox.txt
if (PHP_SAPI === 'cli' && isset($_SERVER['argv'][0]) && realpath($_SERVER['argv'][0]) === __FILE__) {
    $input = stream_get_contents(STDIN);
    if ($input === false || trim($input) === '') {
        fwrite(STDERR, "No Himalaya inbox table received on STDIN.\n");
        exit(1);
    }

    $converter = new InboxToJson();
    echo $converter->toJson($input) . PHP_EOL;
}