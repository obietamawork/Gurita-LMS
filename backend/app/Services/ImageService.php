<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ImageService
{
  /**
   * Maximum width for different image types
   */
  private const MAX_WIDTHS = [
    'thumbnail' => 800,
    'avatar' => 400,
    'banner' => 1920,
    'default' => 1200,
  ];

  /**
   * Default quality for compression (0-100)
   */
  private const DEFAULT_QUALITY = 80;

  /**
   * Upload and compress an image
   *
   * @param UploadedFile $file
   * @param string $directory Storage directory
   * @param string $type Image type (thumbnail, avatar, banner, default)
   * @param int|null $quality Compression quality (0-100)
   * @return string|null Path to the stored file
   */
  public function uploadAndCompress(
    UploadedFile $file,
    string $directory,
    string $type = 'default',
    ?int $quality = null
  ): ?string {
    try {
      // Get max width for this type
      $maxWidth = self::MAX_WIDTHS[$type] ?? self::MAX_WIDTHS['default'];
      $quality = $quality ?? self::DEFAULT_QUALITY;

      // Generate unique filename
      $extension = $this->getOptimalExtension($file);
      $filename = Str::uuid() . '.' . $extension;
      $path = $directory . '/' . $filename;

      // Read the image
      $image = $this->createImageResource($file);
      if (!$image) {
        // Fallback: store original file if GD fails
        return $file->store($directory, 'public');
      }

      // Get original dimensions
      $originalWidth = \imagesx($image);
      $originalHeight = \imagesy($image);

      // Calculate new dimensions
      if ($originalWidth > $maxWidth) {
        $ratio = $maxWidth / $originalWidth;
        $newWidth = $maxWidth;
        $newHeight = (int) ($originalHeight * $ratio);
      } else {
        $newWidth = $originalWidth;
        $newHeight = $originalHeight;
      }

      // Create resized image
      $resized = \imagecreatetruecolor($newWidth, $newHeight);

      // Preserve transparency for PNG
      if ($extension === 'png') {
        \imagealphablending($resized, false);
        \imagesavealpha($resized, true);
        $transparent = \imagecolorallocatealpha($resized, 0, 0, 0, 127);
        \imagefilledrectangle($resized, 0, 0, $newWidth, $newHeight, $transparent);
      }

      // Resample
      \imagecopyresampled(
        $resized,
        $image,
        0,
        0,
        0,
        0,
        $newWidth,
        $newHeight,
        $originalWidth,
        $originalHeight
      );

      // Save to storage
      $fullPath = storage_path('app/public/' . $path);
      $this->ensureDirectoryExists(dirname($fullPath));

      // Output based on format
      $saved = false;
      switch ($extension) {
        case 'webp':
          if (\function_exists('imagewebp')) {
            $saved = \imagewebp($resized, $fullPath, $quality);
          }
          break;
        case 'png':
          if (\function_exists('imagepng')) {
            // PNG quality is 0-9 (0 = no compression)
            $pngQuality = (int) (9 - ($quality / 100 * 9));
            $saved = \imagepng($resized, $fullPath, $pngQuality);
          }
          break;
        case 'jpg':
        case 'jpeg':
        default:
          if (\function_exists('imagejpeg')) {
            $saved = \imagejpeg($resized, $fullPath, $quality);
          }
          break;
      }

      // Free memory
      \imagedestroy($image);
      \imagedestroy($resized);

      return $saved ? $path : $file->store($directory, 'public');
    } catch (\Exception $e) {
      Log::error('Image compression failed: ' . $e->getMessage());
      // Fallback: store original
      return $file->store($directory, 'public');
    }
  }

  /**
   * Create a GD image resource from uploaded file
   */
  private function createImageResource(UploadedFile $file)
  {
    $mimeType = $file->getMimeType();
    $path = $file->getPathname();

    switch ($mimeType) {
      case 'image/jpeg':
        if (\function_exists('imagecreatefromjpeg')) {
          return @\imagecreatefromjpeg($path);
        }
        break;
      case 'image/png':
        if (\function_exists('imagecreatefrompng')) {
          return @\imagecreatefrompng($path);
        }
        break;
      case 'image/gif':
        if (\function_exists('imagecreatefromgif')) {
          return @\imagecreatefromgif($path);
        }
        break;
      case 'image/webp':
        if (\function_exists('imagecreatefromwebp')) {
          return @\imagecreatefromwebp($path);
        }
        break;
    }

    return null;
  }

  /**
   * Get optimal extension based on browser support
   * For now, keep original format, can convert to WebP in the future
   */
  private function getOptimalExtension(UploadedFile $file): string
  {
    $mimeType = $file->getMimeType();

    switch ($mimeType) {
      case 'image/jpeg':
        return 'jpg';
      case 'image/png':
        return 'png';
      case 'image/gif':
        return 'gif';
      case 'image/webp':
        return 'webp';
      default:
        return 'jpg';
    }
  }

  /**
   * Ensure directory exists
   */
  private function ensureDirectoryExists(string $directory): void
  {
    if (!is_dir($directory)) {
      mkdir($directory, 0755, true);
    }
  }

  /**
   * Delete an image from storage
   */
  public function delete(string $path): bool
  {
    if (Storage::disk('public')->exists($path)) {
      return Storage::disk('public')->delete($path);
    }
    return false;
  }

  /**
   * Generate thumbnail from an existing image
   */
  public function generateThumbnail(string $sourcePath, int $width = 300): ?string
  {
    try {
      $fullSourcePath = storage_path('app/public/' . $sourcePath);
      if (!file_exists($fullSourcePath)) {
        return null;
      }

      // Get mime type
      $info = \getimagesize($fullSourcePath);
      if (!$info) {
        return null;
      }

      $mimeType = $info['mime'];

      // Create image resource
      switch ($mimeType) {
        case 'image/jpeg':
          if (!\function_exists('imagecreatefromjpeg')) return null;
          $image = @\imagecreatefromjpeg($fullSourcePath);
          break;
        case 'image/png':
          if (!\function_exists('imagecreatefrompng')) return null;
          $image = @\imagecreatefrompng($fullSourcePath);
          break;
        default:
          return null;
      }

      if (!$image) {
        return null;
      }

      // Calculate dimensions
      $originalWidth = \imagesx($image);
      $originalHeight = \imagesy($image);
      $ratio = $width / $originalWidth;
      $newHeight = (int) ($originalHeight * $ratio);

      // Create thumbnail
      $thumbnail = \imagecreatetruecolor($width, $newHeight);
      \imagecopyresampled($thumbnail, $image, 0, 0, 0, 0, $width, $newHeight, $originalWidth, $originalHeight);

      // Save thumbnail
      $pathInfo = \pathinfo($sourcePath);
      $thumbPath = $pathInfo['dirname'] . '/thumb_' . $pathInfo['basename'];
      $fullThumbPath = storage_path('app/public/' . $thumbPath);

      if (\function_exists('imagejpeg')) {
        \imagejpeg($thumbnail, $fullThumbPath, 75);
      }

      \imagedestroy($image);
      \imagedestroy($thumbnail);

      return $thumbPath;
    } catch (\Exception $e) {
      Log::error('Thumbnail generation failed: ' . $e->getMessage());
      return null;
    }
  }
}
