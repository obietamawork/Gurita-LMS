<?php

namespace Tests\Unit;

use App\Http\Middleware\SanitizeInput;
use App\Services\SecurityService;
use Illuminate\Http\Request;
use Tests\TestCase;

class SanitizeInputTest extends TestCase
{
    public function test_lesson_markdown_preserves_inline_and_fenced_html_examples(): void
    {
        config()->set('security.ids.detection_enabled', false);

        $markdown = <<<'MARKDOWN'
            Gunakan `<form>` untuk membungkus input.

            ```html
            <!DOCTYPE html>
            <html>
              <head><title>Judul Halaman</title></head>
              <body><h1>Halo</h1></body>
            </html>
            ```
            MARKDOWN;

        $request = Request::create('/api/v1/modules/example/lessons', 'POST', [
            'content' => $markdown,
        ]);

        $middleware = new SanitizeInput(new SecurityService());
        $response = $middleware->handle(
            $request,
            fn () => response()->json(['content' => $request->input('content')])
        );

        $this->assertSame($markdown, $response->getData(true)['content']);
    }

    public function test_unclassified_fields_still_strip_html_tags(): void
    {
        config()->set('security.ids.detection_enabled', false);

        $request = Request::create('/api/v1/example', 'POST', [
            'unclassified_field' => '<script>alert("xss")</script>',
        ]);

        $middleware = new SanitizeInput(new SecurityService());
        $response = $middleware->handle(
            $request,
            fn () => response()->json([
                'value' => $request->input('unclassified_field'),
            ])
        );

        $this->assertSame(
            'alert(&quot;xss&quot;)',
            $response->getData(true)['value']
        );
    }

    public function test_content_on_non_lesson_routes_keeps_existing_html_sanitizer(): void
    {
        config()->set('security.ids.detection_enabled', false);

        $request = Request::create('/api/v1/ai/content', 'POST', [
            'content' => '<p>Aman</p><script>alert("xss")</script>',
        ]);

        $middleware = new SanitizeInput(new SecurityService());
        $response = $middleware->handle(
            $request,
            fn () => response()->json(['content' => $request->input('content')])
        );

        $this->assertSame(
            '<p>Aman</p>alert("xss")',
            $response->getData(true)['content']
        );
    }
}
