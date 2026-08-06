<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class BaseController extends Controller
{
    /**
     * Convert a raw timestamp value (string or Carbon) to an ISO-8601 string in
     * Asia/Jakarta wall time with the +07:00 offset, so JavaScript clients can
     * reliably render it through Date and toLocaleString.
     */
    protected function wib(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        try {
            // Most `timestamp without time zone` columns in this app are
            // written by Eloquent using Carbon::now() under APP_TIMEZONE, so
            // the raw string is already Asia/Jakarta wall-clock (no offset
            // suffix). A few columns are genuine `timestamp with time zone`
            // (e.g. audit.activity_logs, DEFAULT CURRENT_TIMESTAMP) and come
            // back with an explicit UTC offset. Only assume Asia/Jakarta when
            // the string does not already carry its own offset.
            $hasOffset = (bool) preg_match('/(Z|[+\-]\d{2}:?\d{2})$/', trim($value));

            $carbon = $hasOffset
                ? \Carbon\Carbon::parse($value)
                : \Carbon\Carbon::parse($value, 'Asia/Jakarta');

            return $carbon->setTimezone('Asia/Jakarta')->toIso8601String();
        } catch (\Throwable $e) {
            return $value;
        }
    }

    /**
     * Recursively walk an array/object of raw DB rows and replace known timestamp
     * fields with Asia/Jakarta ISO-8601 strings. Unknown fields are left intact.
     *
     * @param iterable $rows
     * @param array<int,string> $fields
     */
    protected function normalizeTimestamps($rows, array $fields): array
    {
        if ($rows instanceof \Illuminate\Support\Collection) {
            $rows = $rows->all();
        }
        if ($rows instanceof \stdClass) {
            $rows = [$rows];
        }
        if (! is_array($rows)) {
            return [];
        }
        $out = [];
        foreach ($rows as $key => $row) {
            $item = is_object($row) ? (array) $row : $row;
            if (is_array($item)) {
                foreach ($fields as $field) {
                    if (array_key_exists($field, $item) && is_string($item[$field])) {
                        $item[$field] = $this->wib($item[$field]);
                    }
                }
            }
            $out[$key] = $item;
        }

        return $out;
    }

    /**
     * Success response method
     */
    protected function sendResponse($result, string $message = 'Success', int $code = 200): JsonResponse
    {
        $response = [
            'success' => true,
            'message' => $message,
            'data' => $result,
        ];

        return response()->json($response, $code);
    }

    /**
     * Error response method
     */
    protected function sendError(string $error, $errorMessages = [], int $code = 400): JsonResponse
    {
        $response = [
            'success' => false,
            'message' => $error,
        ];

        if (!empty($errorMessages)) {
            $response['errors'] = $errorMessages;
        }

        return response()->json($response, $code);
    }

    /**
     * Validation error response
     */
    protected function sendValidationError($errors): JsonResponse
    {
        return $this->sendError('Validation Error', $errors, 422);
    }

    /**
     * Not found response
     */
    protected function sendNotFound(string $message = 'Resource not found'): JsonResponse
    {
        return $this->sendError($message, [], 404);
    }

    /**
     * Unauthorized response
     */
    protected function sendUnauthorized(string $message = 'Unauthorized'): JsonResponse
    {
        return $this->sendError($message, [], 401);
    }

    /**
     * Forbidden response
     */
    protected function sendForbidden(string $message = 'Access denied'): JsonResponse
    {
        return $this->sendError($message, [], 403);
    }

    /**
     * Paginated response
     */
    protected function sendPaginatedResponse(
        $paginator,
        string $message = 'Success',
        array $additionalMeta = []
    ): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $paginator->items(),
            'meta' => array_merge([
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ], $additionalMeta),
            'links' => [
                'first' => $paginator->url(1),
                'last' => $paginator->url($paginator->lastPage()),
                'prev' => $paginator->previousPageUrl(),
                'next' => $paginator->nextPageUrl(),
            ],
        ]);
    }
}
