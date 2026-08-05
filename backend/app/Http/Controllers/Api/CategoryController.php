<?php

namespace App\Http\Controllers\Api;

use App\Models\Category;
use Illuminate\Http\JsonResponse;

class CategoryController extends BaseController
{
  /**
   * Display active categories for course forms.
   */
  public function index(): JsonResponse
  {
    $categories = Category::query()
      ->active()
      ->orderBy('order')
      ->orderBy('name')
      ->get([
        'id',
        'name',
        'slug',
        'parent_id',
        'order',
      ]);

    return $this->sendResponse($categories);
  }
}
