<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\IOFactory;

/**
 * Teacher import is intentionally simpler than StudentSpreadsheetImportService:
 * teachers have no classroom/capacity/student-number concerns, just
 * name + email + subjects, so a fixed header-row (row 1) assumption is enough.
 */
class TeacherSpreadsheetImportService
{
    private const MAX_ROWS = 2000;

    private const HEADER_ALIASES = [
        'nama' => 'name',
        'nama_guru' => 'name',
        'name' => 'name',
        'email' => 'email',
        'mata_pelajaran' => 'subjects',
        'mapel' => 'subjects',
        'subjects' => 'subjects',
        'subject' => 'subjects',
        'konsentrasi_keahlian' => 'department',
        'konsentrasi' => 'department',
        'jurusan' => 'department',
        'department' => 'department',
    ];

    /**
     * @return array{rows: array<int, array<string, mixed>>, meta: array<string, mixed>}
     */
    public function parse(UploadedFile $file): array
    {
        $extension = strtolower($file->getClientOriginalExtension());
        $path = $file->getRealPath();

        if (! $path || ! in_array($extension, ['csv', 'txt', 'xlsx', 'xls'], true)) {
            throw ValidationException::withMessages([
                'file' => 'Gunakan file Excel (.xlsx/.xls) atau CSV (.csv/.txt).',
            ]);
        }

        if (in_array($extension, ['csv', 'txt'], true)) {
            $delimiter = $this->detectDelimiter($path);
            $matrix = $this->readCsv($path, $delimiter);
        } else {
            $reader = IOFactory::createReaderForFile($path);
            $reader->setReadDataOnly(true);
            $spreadsheet = $reader->load($path);
            $worksheet = $spreadsheet->getActiveSheet();
            $highestRow = $worksheet->getHighestDataRow();
            $highestColumn = $worksheet->getHighestDataColumn();

            if ($highestRow > self::MAX_ROWS + 20 || Coordinate::columnIndexFromString($highestColumn) > 20) {
                $spreadsheet->disconnectWorksheets();
                throw ValidationException::withMessages([
                    'file' => 'Workbook terlalu besar. Maksimal 2.000 baris data.',
                ]);
            }

            $matrix = $worksheet->rangeToArray('A1:'.$highestColumn.$highestRow, null, true, true, false);
            $spreadsheet->disconnectWorksheets();
        }

        $rows = $this->extractRows($matrix);

        if ($rows === []) {
            throw ValidationException::withMessages([
                'file' => 'Header guru tidak ditemukan. Minimal tersedia kolom Nama dan Email.',
            ]);
        }

        return [
            'rows' => $rows,
            'meta' => [
                'format' => in_array($extension, ['xlsx', 'xls'], true) ? 'excel' : 'csv',
                'row_count' => count($rows),
            ],
        ];
    }

    /** @return array<int, array<int, string>> */
    private function readCsv(string $path, string $delimiter): array
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            throw ValidationException::withMessages(['file' => 'File CSV tidak dapat dibaca.']);
        }

        $rows = [];
        while (($row = fgetcsv($handle, 0, $delimiter)) !== false) {
            if (count($rows) > self::MAX_ROWS + 20) {
                fclose($handle);
                throw ValidationException::withMessages([
                    'file' => 'CSV terlalu besar. Maksimal 2.000 baris data.',
                ]);
            }
            $rows[] = array_map(fn ($value) => $this->cleanCell($value), $row);
        }
        fclose($handle);

        return $rows;
    }

    private function detectDelimiter(string $path): string
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            return ',';
        }

        $sample = '';
        while (($line = fgets($handle)) !== false) {
            if (trim($line) !== '') {
                $sample = $line;
                break;
            }
        }
        fclose($handle);

        $scores = [];
        foreach ([',', ';', "\t"] as $candidate) {
            $scores[$candidate] = count(str_getcsv($sample, $candidate));
        }
        arsort($scores);

        return (string) array_key_first($scores);
    }

    /**
     * @param  array<int, array<int, mixed>>  $matrix
     * @return array<int, array<string, mixed>>
     */
    private function extractRows(array $matrix): array
    {
        if (empty($matrix)) {
            return [];
        }

        $headerRow = $matrix[0] ?? [];
        $columns = [];
        foreach ($headerRow as $columnIndex => $cell) {
            $canonical = self::HEADER_ALIASES[$this->normalizeHeader($cell)] ?? null;
            if ($canonical !== null && ! in_array($canonical, $columns, true)) {
                $columns[$columnIndex] = $canonical;
            }
        }

        if (! in_array('name', $columns, true) || ! in_array('email', $columns, true)) {
            return [];
        }

        $rows = [];
        foreach (array_slice($matrix, 1, null, true) as $rowIndex => $row) {
            $data = [];
            foreach ($columns as $columnIndex => $columnName) {
                $data[$columnName] = $this->cleanCell($row[$columnIndex] ?? '');
            }

            if (($data['name'] ?? '') === '' && ($data['email'] ?? '') === '') {
                continue;
            }

            $data['_row'] = $rowIndex + 1;
            $rows[] = $data;
        }

        return $rows;
    }

    private function normalizeHeader(mixed $value): string
    {
        $value = strtolower($this->cleanCell($value));
        $value = (string) preg_replace('/[^a-z0-9]+/u', '_', $value);

        return trim($value, '_');
    }

    private function cleanCell(mixed $value): string
    {
        $value = trim((string) $value);

        return trim($value, "\xEF\xBB\xBF \t\n\r\0\x0B");
    }
}
