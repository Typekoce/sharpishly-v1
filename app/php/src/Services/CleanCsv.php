<?php

declare(strict_types=1);

namespace App\Services;

final class CleanCsv
{
    public function __construct(
        private readonly string $delimiter = ',',
        private readonly string $enclosure = '"',
        private readonly string $escape = '\\'
    ) {
        if (mb_strlen($delimiter, '8bit') !== 1) {
            throw new \InvalidArgumentException('Delimiter must be a single byte.');
        }

        if (mb_strlen($enclosure, '8bit') !== 1) {
            throw new \InvalidArgumentException('Enclosure must be a single byte.');
        }

        if ($escape !== '' && mb_strlen($escape, '8bit') !== 1) {
            throw new \InvalidArgumentException('Escape must be a single byte or an empty string.');
        }
    }

    /**
     * Reads a file (or accepts raw CSV content if a non-path CSV string is passed),
     * cleans it, and returns a normalized CSV string ready for CsvToPhpConverter::convertString().
     */
    public function cleanFile(string $filePathOrCsv): string
    {
        if (is_file($filePathOrCsv)) {
            if (!is_readable($filePathOrCsv)) {
                throw new \RuntimeException("CSV file is not readable: {$filePathOrCsv}");
            }

            $contents = file_get_contents($filePathOrCsv);
            if ($contents === false) {
                throw new \RuntimeException("Failed to read CSV file: {$filePathOrCsv}");
            }

            return $this->cleanString($contents);
        }

        // Guard against raw CSV content being passed into a file-path argument
        if (str_contains($filePathOrCsv, $this->delimiter) && str_contains($filePathOrCsv, "\n")) {
            return $this->cleanString($filePathOrCsv);
        }

        throw new \InvalidArgumentException("CSV file not found or unreadable: {$filePathOrCsv}");
    }

    /**
     * Cleans a CSV file and writes the sanitized output to a destination file.
     */
    public function cleanToFile(string $sourcePath, string $destinationPath): void
    {
        $cleaned = $this->cleanFile($sourcePath);
        $dir = dirname($destinationPath);

        if (!is_dir($dir) || !is_writable($dir)) {
            throw new \RuntimeException("Destination directory is not writable: {$dir}");
        }

        if (file_put_contents($destinationPath, $cleaned, LOCK_EX) === false) {
            throw new \RuntimeException("Failed to write cleaned CSV to: {$destinationPath}");
        }
    }

    /**
     * Normalizes line endings, encoding artifacts, unbalanced quotes, and row widths
     * so every row aligns cleanly with the header.
     */
    public function cleanString(string $csv): string
    {
        // Strip UTF-8 BOM if present
        if (str_starts_with($csv, "\xEF\xBB\xBF")) {
            $csv = substr($csv, 3);
        }

        // Remove null bytes and normalize CRLF / lone CR to LF
        $csv = str_replace(["\0", "\r\n", "\r"], ['', "\n", "\n"], $csv);

        // Balance any stray unescaped enclosure characters outside valid quoted pairs
        $csv = $this->balanceEnclosures($csv);

        $rows = $this->parseLines($csv);
        if ($rows === []) {
            return '';
        }

        $expectedColumns = count($rows[0]);
        $normalizedRows = [];

        foreach ($rows as $row) {
            if ($this->isBlankRow($row)) {
                continue;
            }

            $row = array_map(
                fn (?string $cell): string => $this->cleanCell((string) ($cell ?? '')),
                $row
            );

            $count = count($row);
            if ($count < $expectedColumns) {
                $row = array_pad($row, $expectedColumns, '');
            } elseif ($count > $expectedColumns) {
                $row = $this->mergeOverflowColumns($row, $expectedColumns);
            }

            $normalizedRows[] = $this->formatRow($row);
        }

        return implode("\n", $normalizedRows) . "\n";
    }

    /**
     * @return list<list<string|null>>
     */
    private function parseLines(string $csv): array
    {
        $handle = fopen('php://temp', 'r+');
        if ($handle === false) {
            throw new \RuntimeException('Unable to open temporary stream.');
        }

        fwrite($handle, $csv);
        rewind($handle);

        $rows = [];
        while (($row = fgetcsv($handle, 0, $this->delimiter, $this->enclosure, $this->escape)) !== false) {
            $rows[] = $row;
        }

        fclose($handle);

        return $rows;
    }

    private function balanceEnclosures(string $csv): string
    {
        $enc = $this->enclosure;
        $lines = explode("\n", $csv);
        $inQuote = false;

        foreach ($lines as $i => $line) {
            $quoteCount = substr_count($line, $enc);
            if ($quoteCount % 2 !== 0) {
                if ($inQuote) {
                    $inQuote = false;
                } else {
                    $lastPos = strrpos($line, $enc);
                    $afterLast = $lastPos !== false ? substr($line, $lastPos + 1) : '';
                    if ($afterLast === '' || str_starts_with($afterLast, $this->delimiter)) {
                        $inQuote = true;
                    } else {
                        $lines[$i] = $this->escapeStrayQuotes($line);
                    }
                }
            }
        }

        return implode("\n", $lines);
    }

    private function escapeStrayQuotes(string $line): string
    {
        $enc = preg_quote($this->enclosure, '/');
        $delim = preg_quote($this->delimiter, '/');

        return (string) preg_replace(
            '/(?<!^)(?<!' . $delim . ')(?<!' . $enc . ')' . $enc . '(?!' . $delim . '|$|' . $enc . ')/',
            $this->enclosure . $this->enclosure,
            $line
        );
    }

    private function cleanCell(string $cell): string
    {
        $cleaned = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $cell) ?? $cell;
        return trim($cleaned);
    }

    /**
     * @param list<string> $row
     * @return list<string>
     */
    private function mergeOverflowColumns(array $row, int $expectedColumns): array
    {
        $head = array_slice($row, 0, $expectedColumns - 1);
        $tail = array_slice($row, $expectedColumns - 1);
        $head[] = implode($this->delimiter . ' ', $tail);

        return $head;
    }

    /**
     * @param list<string> $row
     */
    private function formatRow(array $row): string
    {
        $enc = $this->enclosure;
        $delim = $this->delimiter;

        $encoded = array_map(function (string $field) use ($enc, $delim): string {
            $needsEnclosure = str_contains($field, $delim)
                || str_contains($field, $enc)
                || str_contains($field, "\n");

            $escaped = str_replace($enc, $enc . $enc, $field);

            return $needsEnclosure ? $enc . $escaped . $enc : $escaped;
        }, $row);

        return implode($delim, $encoded);
    }

    /**
     * @param list<string|null> $row
     */
    private function isBlankRow(array $row): bool
    {
        foreach ($row as $cell) {
            if ($cell !== null && trim($cell) !== '') {
                return false;
            }
        }

        return true;
    }
}