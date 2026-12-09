<?php

namespace Tests\Unit;

use App\Services\StudentSpreadsheetImportService;
use App\Services\TeacherSpreadsheetImportService;
use Illuminate\Http\UploadedFile;
use PhpOffice\PhpSpreadsheet\Reader\Exception as SpreadsheetReaderException;
use Tests\TestCase;
use ZipArchive;

/**
 * Empirical verification for ASVS V1.5.1 (XXE / unsafe deserialization).
 *
 * TeacherSpreadsheetImportService and StudentSpreadsheetImportService both
 * hand user-uploaded .xlsx files straight to
 * PhpOffice\PhpSpreadsheet\IOFactory::createReaderForFile()->load(), which
 * parses XML internally. These tests craft a minimal .xlsx whose worksheet
 * part carries a classic external-entity payload and confirm the library's
 * XmlScanner rejects it before any entity is resolved, rather than trusting
 * that behaviour from reading the code alone.
 */
class SpreadsheetImportXxeTest extends TestCase
{
    private const CONTENT_TYPES = <<<'XML'
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
        <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
        </Types>
        XML;

    private const ROOT_RELS = <<<'XML'
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
        </Relationships>
        XML;

    private const WORKBOOK = <<<'XML'
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>
        </workbook>
        XML;

    private const WORKBOOK_RELS = <<<'XML'
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
        </Relationships>
        XML;

    private const MALICIOUS_SHEET = <<<'XML'
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
        <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>name</t></is></c><c r="B1" t="inlineStr"><is><t>email</t></is></c></row>
        <row r="2"><c r="A2" t="inlineStr"><is><t>&xxe;</t></is></c><c r="B2" t="inlineStr"><is><t>a@b.com</t></is></c></row>
        </sheetData>
        </worksheet>
        XML;

    private const BENIGN_SHEET = <<<'XML'
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>name</t></is></c><c r="B1" t="inlineStr"><is><t>email</t></is></c></row>
        <row r="2"><c r="A2" t="inlineStr"><is><t>Budi</t></is></c><c r="B2" t="inlineStr"><is><t>a@b.com</t></is></c></row>
        </sheetData>
        </worksheet>
        XML;

    public function test_teacher_import_rejects_xxe_payload_and_does_not_leak_file_contents(): void
    {
        $path = $this->buildXlsx(self::MALICIOUS_SHEET);

        try {
            $service = new TeacherSpreadsheetImportService();
            $uploaded = new UploadedFile($path, 'malicious.xlsx', null, null, true);

            $this->expectException(SpreadsheetReaderException::class);
            $this->expectExceptionMessageMatches('/ENTITY/i');

            $service->parse($uploaded);
        } finally {
            @unlink($path);
        }
    }

    public function test_student_import_rejects_xxe_payload_and_does_not_leak_file_contents(): void
    {
        $path = $this->buildXlsx(self::MALICIOUS_SHEET);

        try {
            $service = new StudentSpreadsheetImportService();
            $uploaded = new UploadedFile($path, 'malicious.xlsx', null, null, true);

            $this->expectException(SpreadsheetReaderException::class);
            $this->expectExceptionMessageMatches('/ENTITY/i');

            $service->parse($uploaded);
        } finally {
            @unlink($path);
        }
    }

    public function test_root_rels_xxe_payload_is_also_rejected(): void
    {
        // The very first part PhpSpreadsheet reads (_rels/.rels) is scanned
        // too, so a payload doesn't need to be in the worksheet to be caught.
        $maliciousRootRels = <<<'XML'
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
            <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
            </Relationships>
            XML;

        $path = tempnam(sys_get_temp_dir(), 'xxe_test_').'.xlsx';
        $zip = new ZipArchive();
        $zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', self::CONTENT_TYPES);
        $zip->addFromString('_rels/.rels', $maliciousRootRels);
        $zip->addFromString('xl/workbook.xml', self::WORKBOOK);
        $zip->addFromString('xl/_rels/workbook.xml.rels', self::WORKBOOK_RELS);
        $zip->addFromString('xl/worksheets/sheet1.xml', self::BENIGN_SHEET);
        $zip->close();

        try {
            $service = new TeacherSpreadsheetImportService();
            $uploaded = new UploadedFile($path, 'malicious.xlsx', null, null, true);

            $this->expectException(SpreadsheetReaderException::class);
            $this->expectExceptionMessageMatches('/ENTITY/i');

            $service->parse($uploaded);
        } finally {
            @unlink($path);
        }
    }

    public function test_benign_xlsx_still_imports_normally(): void
    {
        // Control case: confirms the rejection above is specific to the XXE
        // payload, not a side effect of the hand-built xlsx being malformed.
        $path = $this->buildXlsx(self::BENIGN_SHEET);

        try {
            $service = new TeacherSpreadsheetImportService();
            $uploaded = new UploadedFile($path, 'benign.xlsx', null, null, true);

            $result = $service->parse($uploaded);

            $this->assertSame('Budi', $result['rows'][0]['name']);
            $this->assertSame('a@b.com', $result['rows'][0]['email']);
        } finally {
            @unlink($path);
        }
    }

    private function buildXlsx(string $sheetXml): string
    {
        $path = tempnam(sys_get_temp_dir(), 'xxe_test_').'.xlsx';

        $zip = new ZipArchive();
        $zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', self::CONTENT_TYPES);
        $zip->addFromString('_rels/.rels', self::ROOT_RELS);
        $zip->addFromString('xl/workbook.xml', self::WORKBOOK);
        $zip->addFromString('xl/_rels/workbook.xml.rels', self::WORKBOOK_RELS);
        $zip->addFromString('xl/worksheets/sheet1.xml', $sheetXml);
        $zip->close();

        return $path;
    }
}
