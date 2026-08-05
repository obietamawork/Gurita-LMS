<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\IOFactory;

class StudentSpreadsheetImportService
{
    private const MAX_ROWS = 5000;

    private const MAX_COLUMNS = 50;

    private const HEADER_ALIASES = [
        'no' => 'student_number',
        'no_absen' => 'student_number',
        'nomor' => 'student_number',
        'nomor_absen' => 'student_number',
        'student_number' => 'student_number',
        'nis' => 'nis',
        'nama' => 'name',
        'nama_siswa' => 'name',
        'name' => 'name',
        'tingkat' => 'grade',
        'grade' => 'grade',
        'kelas' => 'classroom',
        'classroom' => 'classroom',
        'konsentrasi_keahlian' => 'department',
        'kompetensi_keahlian' => 'department',
        'konsentrasi' => 'department',
        'jurusan' => 'department',
        'department' => 'department',
        'email' => 'email',
    ];

    /**
     * Parse normalized templates, semicolon/comma CSV, and school attendance
     * workbooks without evaluating spreadsheet formulas.
     *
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

        $matrices = [];
        $delimiter = null;

        if (in_array($extension, ['csv', 'txt'], true)) {
            $delimiter = $this->detectDelimiter($path);
            $matrices[] = [
                'sheet' => 'CSV',
                'rows' => $this->readCsv($path, $delimiter),
            ];
        } else {
            $reader = IOFactory::createReaderForFile($path);
            $reader->setReadDataOnly(true);
            $spreadsheet = $reader->load($path);

            foreach ($spreadsheet->getWorksheetIterator() as $worksheet) {
                $highestRow = $worksheet->getHighestDataRow();
                $highestColumn = $worksheet->getHighestDataColumn();
                if ($highestRow > self::MAX_ROWS + 80
                    || Coordinate::columnIndexFromString($highestColumn) > self::MAX_COLUMNS) {
                    $spreadsheet->disconnectWorksheets();
                    throw ValidationException::withMessages([
                        'file' => 'Workbook terlalu besar. Maksimal 5.000 baris data dan 50 kolom per sheet.',
                    ]);
                }
                $matrices[] = [
                    'sheet' => $worksheet->getTitle(),
                    'rows' => $worksheet->rangeToArray(
                        'A1:'.$highestColumn.$highestRow,
                        null,
                        true,
                        true,
                        false,
                    ),
                ];
            }

            $spreadsheet->disconnectWorksheets();
        }

        $rows = [];
        $detections = [];
        foreach ($matrices as $matrix) {
            $extracted = $this->extractRows($matrix['rows'], $matrix['sheet']);
            if ($extracted['rows'] !== []) {
                array_push($rows, ...$extracted['rows']);
                $detections[] = $extracted['detection'];
            }
        }

        if ($rows === []) {
            throw ValidationException::withMessages([
                'file' => 'Header siswa tidak ditemukan. Minimal tersedia kolom NIS dan Nama Siswa.',
            ]);
        }

        return [
            'rows' => $rows,
            'meta' => [
                'format' => in_array($extension, ['xlsx', 'xls'], true) ? 'excel' : 'csv',
                'delimiter' => $delimiter === "\t" ? 'tab' : $delimiter,
                'sheets' => $detections,
                'row_count' => count($rows),
                'privacy' => 'Pemetaan dilakukan lokal tanpa mengirim data siswa ke penyedia AI eksternal.',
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
            if (count($rows) > self::MAX_ROWS + 80 || count($row) > self::MAX_COLUMNS) {
                fclose($handle);
                throw ValidationException::withMessages([
                    'file' => 'CSV terlalu besar. Maksimal 5.000 baris data dan 50 kolom.',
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
     * @return array{rows: array<int, array<string, mixed>>, detection: array<string, mixed>}
     */
    private function extractRows(array $matrix, string $sheet): array
    {
        $bestHeaderIndex = null;
        $bestColumns = [];
        $bestScore = 0;

        foreach (array_slice($matrix, 0, 80, true) as $rowIndex => $row) {
            $columns = [];
            foreach ($row as $columnIndex => $cell) {
                $canonical = self::HEADER_ALIASES[$this->normalizeHeader($cell)] ?? null;
                if ($canonical !== null && ! in_array($canonical, $columns, true)) {
                    $columns[$columnIndex] = $canonical;
                }
            }

            $score = count($columns);
            if ($score > $bestScore
                && in_array('nis', $columns, true)
                && in_array('name', $columns, true)) {
                $bestHeaderIndex = $rowIndex;
                $bestColumns = $columns;
                $bestScore = $score;
            }
        }

        if ($bestHeaderIndex === null) {
            return ['rows' => [], 'detection' => ['sheet' => $sheet, 'status' => 'ignored']];
        }

        $metadata = $this->detectClassMetadata(array_slice($matrix, 0, $bestHeaderIndex + 1));
        $rows = [];
        foreach (array_slice($matrix, $bestHeaderIndex + 1, null, true) as $rowIndex => $row) {
            $data = [];
            foreach ($bestColumns as $columnIndex => $columnName) {
                $data[$columnName] = $this->cleanCell($row[$columnIndex] ?? '');
            }

            if (($data['nis'] ?? '') === '' && ($data['name'] ?? '') === '') {
                continue;
            }

            foreach (['grade', 'classroom', 'department'] as $field) {
                if (($data[$field] ?? '') === '' && isset($metadata[$field])) {
                    $data[$field] = $metadata[$field];
                }
            }

            $this->inferFromClassroom($data);
            $data['_row'] = $rowIndex + 1;
            $data['_sheet'] = $sheet;
            $rows[] = $data;
        }

        return [
            'rows' => $rows,
            'detection' => [
                'sheet' => $sheet,
                'status' => 'mapped',
                'header_row' => $bestHeaderIndex + 1,
                'columns' => array_values($bestColumns),
                'class_metadata' => $metadata,
            ],
        ];
    }

    /** @param array<int, array<int, mixed>> $rows */
    private function detectClassMetadata(array $rows): array
    {
        foreach ($rows as $row) {
            $text = strtoupper(implode(' ', array_map(fn ($cell) => $this->cleanCell($cell), $row)));
            if (preg_match('/\b(XII|XI|X)\s+([A-Z][A-Z0-9]{1,7})\s+([0-9A-Z]+)\b/', $text, $matches)) {
                return [
                    'grade' => $matches[1],
                    'department' => $matches[2],
                    'classroom' => $matches[2].' '.$matches[3],
                ];
            }
        }

        return [];
    }

    /** @param array<string, mixed> $data */
    private function inferFromClassroom(array &$data): void
    {
        $classroom = strtoupper(trim((string) ($data['classroom'] ?? '')));
        $classroom = (string) preg_replace('/\s+/', ' ', $classroom);

        if (preg_match('/^(XII|XI|X)\s+(.+)$/', $classroom, $matches)) {
            $data['grade'] = ($data['grade'] ?? '') ?: $matches[1];
            $classroom = trim($matches[2]);
        }

        if (preg_match('/^([A-Z][A-Z0-9]{1,7})\s+[0-9A-Z]+\b/', $classroom, $matches)) {
            $data['department'] = ($data['department'] ?? '') ?: $matches[1];
        }

        $data['classroom'] = $classroom;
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
