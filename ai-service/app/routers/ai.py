from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel, Field
from typing import Optional, List
import hashlib
import json

from app.services.openrouter import (
    OpenRouterAPIError,
    OpenRouterConfigurationError,
    OpenRouterService,
)
from app.services.moderation import ContentModerationService
from app.services.cache import CacheService
from app.models.ai_request import (
    StudyHelpRequest,
    QuizGenerationRequest,
    ContentGenerationRequest,
    ConceptExplanationRequest
)
from app.models.ai_response import AIResponse
from app.config import settings

router = APIRouter()
IDS_RESEARCH_CONTEXT = "Batched IDS raw log classification experiment for Gurita LMS."
IDS_RESEARCH_PROMPT_PREFIX = "Classify LMS IDS logs."

def get_openrouter_service():
    return OpenRouterService()

def get_moderation_service():
    return ContentModerationService()

async def get_cache_service(request: Request):
    return CacheService(request.app.state.redis)


async def generate_ai_response(openrouter: OpenRouterService, **kwargs) -> str:
    try:
        return await openrouter.chat_completion(**kwargs)
    except OpenRouterConfigurationError as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "error": "AI service is not configured",
                "message": str(exc),
            },
        ) from exc
    except OpenRouterAPIError as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "error": "AI provider request failed",
                "message": str(exc),
            },
        ) from exc

# ============================
# Student AI Endpoints (Restricted)
# ============================

@router.post("/study-help", response_model=AIResponse)
async def study_help(
    request: StudyHelpRequest,
    http_request: Request,
    openrouter: OpenRouterService = Depends(get_openrouter_service),
    moderation: ContentModerationService = Depends(get_moderation_service),
    cache: CacheService = Depends(get_cache_service)
):
    """
    AI Study Helper for students.
    RESTRICTED: Cannot answer exam questions or do homework.
    """
    client_host = http_request.client.host if http_request.client else ""
    internal_ids_research = (
        settings.IDS_RESEARCH_MODE
        and client_host in {"127.0.0.1", "::1"}
        and request.course_context == IDS_RESEARCH_CONTEXT
        and request.question.startswith(IDS_RESEARCH_PROMPT_PREFIX)
    )

    if not internal_ids_research:
        moderation_result = moderation.check_student_query(request.question)
        if not moderation_result["allowed"]:
            raise HTTPException(
                status_code=403,
                detail={
                    "error": "Query not allowed",
                    "reason": moderation_result["reason"],
                    "suggestion": moderation_result.get("suggestion", "Please rephrase your question.")
                }
            )
    
    # Check cache
    cache_input = f"{settings.DEFAULT_MODEL}:{request.question}"
    cache_key = f"study_help:{hashlib.sha256(cache_input.encode()).hexdigest()}"
    cached = await cache.get(cache_key)
    if cached:
        return AIResponse(
            success=True,
            response=cached,
            cached=True,
            model=settings.DEFAULT_MODEL
        )
    
    # Build system prompt for study helper
    system_prompt = """Anda adalah asisten belajar yang membantu siswa memahami konsep.

ATURAN KETAT:
1. JANGAN memberikan jawaban langsung untuk soal ujian atau tugas
2. JANGAN mengerjakan tugas untuk siswa
3. Bantu siswa MEMAHAMI konsep, bukan memberikan jawaban
4. Berikan penjelasan dengan bahasa sederhana
5. Gunakan analogi yang relevan
6. Jika ditanya soal, berikan panduan cara menyelesaikan, BUKAN jawaban
7. Jawab ringkas, profesional, dan langsung ke inti. Hindari emoji berlebihan.

Jika siswa meminta jawaban langsung, tolak dengan sopan dan arahkan untuk belajar konsepnya."""

    # Call OpenRouter
    response = await generate_ai_response(
        openrouter,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": request.question}
        ],
        context=request.course_context,
        max_tokens=700,
        temperature=0.4
    )
    
    # Cache response
    await cache.set(cache_key, response, ttl=settings.CACHE_TTL)
    
    # Log query (for audit)
    await log_ai_query(
        http_request,
        query_type="ids_research_classification" if internal_ids_research else "study_help",
        prompt=request.question,
        response=response
    )
    
    return AIResponse(
        success=True,
        response=response,
        cached=False,
        model=settings.DEFAULT_MODEL
    )

@router.post("/explain-concept", response_model=AIResponse)
async def explain_concept(
    request: ConceptExplanationRequest,
    http_request: Request,
    openrouter: OpenRouterService = Depends(get_openrouter_service),
    moderation: ContentModerationService = Depends(get_moderation_service),
    cache: CacheService = Depends(get_cache_service)
):
    """
    Explain a concept in simple terms.
    """
    # Moderation check
    moderation_result = moderation.check_student_query(request.concept)
    if not moderation_result["allowed"]:
        raise HTTPException(status_code=403, detail=moderation_result)
    
    # Cache check
    cache_input = f"{settings.DEFAULT_MODEL}:{request.concept}"
    cache_key = f"concept:{hashlib.md5(cache_input.encode()).hexdigest()}"
    cached = await cache.get(cache_key)
    if cached:
        return AIResponse(success=True, response=cached, cached=True, model=settings.DEFAULT_MODEL)
    
    system_prompt = f"""Jelaskan konsep berikut dengan bahasa yang mudah dipahami.
Level siswa: {request.level}
Gunakan analogi sehari-hari jika memungkinkan.
Berikan contoh sederhana untuk memperjelas."""

    response = await generate_ai_response(
        openrouter,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Jelaskan konsep: {request.concept}"}
        ]
    )
    
    await cache.set(cache_key, response, ttl=settings.CACHE_TTL)
    
    return AIResponse(success=True, response=response, cached=False, model=settings.DEFAULT_MODEL)

# ============================
# Teacher AI Endpoints
# ============================

@router.post("/teacher-chat", response_model=AIResponse)
async def teacher_chat(
    request: StudyHelpRequest,
    http_request: Request,
    openrouter: OpenRouterService = Depends(get_openrouter_service),
    cache: CacheService = Depends(get_cache_service)
):
    """
    Free-form AI assistant chat for teachers. Unlike /study-help, this is
    not subject to check_student_query's academic-honesty moderation -
    that moderation exists to stop students getting answers done for them,
    but a teacher asking for quiz questions, lesson content, or rubrics is
    the endpoint doing its job, not a bypass attempt. Laravel's own
    prompt-injection keyword check (AIAssistantController::chat) still
    applies to this request before it ever reaches here.
    """
    cache_input = f"{settings.DEFAULT_MODEL}:teacher:{request.question}"
    cache_key = f"teacher_chat:{hashlib.sha256(cache_input.encode()).hexdigest()}"
    cached = await cache.get(cache_key)
    if cached:
        return AIResponse(
            success=True,
            response=cached,
            cached=True,
            model=settings.DEFAULT_MODEL
        )

    system_prompt = """Anda adalah asisten AI untuk guru di platform LMS Gurita.

Guru dapat meminta Anda untuk:
1. Membuat soal quiz/ujian (pilihan ganda, esai, dll) beserta kunci jawaban
2. Membuat rangkuman, garis besar, atau panduan belajar untuk materi
3. Membuat rubrik penilaian
4. Menjelaskan konsep untuk keperluan mengajar
5. Memberi saran strategi pengajaran

Ini semua adalah tugas normal seorang guru menyiapkan bahan ajar - JANGAN menolak
permintaan ini dengan alasan "mengerjakan tugas akademik orang lain". Batasan
akademik-kejujuran hanya berlaku untuk siswa, bukan guru yang menyiapkan materi.

Jawab ringkas, profesional, dan langsung ke inti. Hindari emoji berlebihan."""

    response = await generate_ai_response(
        openrouter,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": request.question}
        ],
        context=request.course_context,
        max_tokens=1200,
        temperature=0.5
    )

    await cache.set(cache_key, response, ttl=settings.CACHE_TTL)

    await log_ai_query(
        http_request,
        query_type="teacher_chat",
        prompt=request.question,
        response=response
    )

    return AIResponse(
        success=True,
        response=response,
        cached=False,
        model=settings.DEFAULT_MODEL
    )

@router.post("/generate-quiz", response_model=AIResponse)
async def generate_quiz(
    request: QuizGenerationRequest,
    http_request: Request,
    openrouter: OpenRouterService = Depends(get_openrouter_service),
    cache: CacheService = Depends(get_cache_service)
):
    """
    Generate quiz questions based on topic.
    Teacher only endpoint.
    """
    system_prompt = f"""Anda adalah generator soal quiz profesional.
Buat {request.num_questions} soal {request.question_type} tentang topik: {request.topic}
Tingkat kesulitan: {request.difficulty}

Format output JSON:
{{
    "questions": [
        {{
            "question": "teks soal",
            "options": ["A", "B", "C", "D"],  // untuk multiple choice
            "correct_answer": "A",
            "explanation": "penjelasan jawaban"
        }}
    ]
}}

Pastikan soal berkualitas dan sesuai level kesulitan."""

    response = await generate_ai_response(
        openrouter,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Buat quiz tentang: {request.topic}\nKonteks materi: {request.context or 'Tidak ada konteks tambahan'}"}
        ],
        json_mode=True
    )
    
    await log_ai_query(
        http_request,
        query_type="quiz_generation",
        prompt=request.topic,
        response=response
    )
    
    return AIResponse(success=True, response=response, cached=False, model=settings.DEFAULT_MODEL)

@router.post("/generate-content", response_model=AIResponse)
async def generate_content(
    request: ContentGenerationRequest,
    http_request: Request,
    openrouter: OpenRouterService = Depends(get_openrouter_service)
):
    """
    Generate educational content.
    Teacher only endpoint.
    """
    content_type_prompts = {
        "summary": "Buat rangkuman materi yang jelas dan terstruktur.",
        "study_guide": "Buat panduan belajar lengkap dengan poin-poin penting.",
        "examples": "Buat contoh-contoh soal beserta pembahasan langkah demi langkah.",
        "outline": "Buat outline materi yang terstruktur."
    }
    
    system_prompt = f"""Anda adalah pembuat konten edukasi profesional.
{content_type_prompts.get(request.content_type, 'Buat konten edukasi.')}
Topik: {request.topic}
Target audience: {request.target_level}

Pastikan konten:
1. Akurat dan up-to-date
2. Mudah dipahami
3. Terstruktur dengan baik
4. Memberikan nilai edukasi tinggi"""

    response = await generate_ai_response(
        openrouter,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": request.additional_instructions or f"Buat {request.content_type} tentang {request.topic}"}
        ]
    )
    
    return AIResponse(success=True, response=response, cached=False, model=settings.DEFAULT_MODEL)

# ============================
# Helper Functions
# ============================

async def log_ai_query(
    request: Request,
    query_type: str,
    prompt: str,
    response: str
):
    """Log AI query for audit purposes"""
    # This would typically send to the backend for logging
    # For now, we'll just prepare the data
    log_data = {
        "query_type": query_type,
        "prompt_hash": hashlib.sha256(prompt.encode()).hexdigest(),
        "model_used": settings.DEFAULT_MODEL,
        "ip_address": request.client.host if request.client else None,
    }
    # TODO: Send to backend audit log endpoint
    pass
