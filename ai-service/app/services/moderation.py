import re
from typing import Dict, List

from app.config import settings

class ContentModerationService:
    """Service for moderating AI queries to prevent academic dishonesty"""
    
    def __init__(self):
        self.blocked_keywords = settings.BLOCKED_KEYWORDS
        self.max_prompt_length = settings.MAX_PROMPT_LENGTH
        
        # Patterns that suggest academic dishonesty
        self.dishonesty_patterns = [
            # Direct homework/exam requests
            r"(?:kerjakan|selesaikan|buat(?:kan)?|jawab(?:an)?)\s+(?:tugas|pr|ujian|quiz|uts|uas|essay|makalah)",
            r"(?:do|complete|solve|answer|write)\s+(?:my|this|the)\s+(?:homework|assignment|exam|quiz|test|essay)",
            
            # Copy-paste questions (numbered questions)
            r"^\s*(?:\d+[\.\)]\s*)+[A-Za-z]",
            
            # Requests for direct answers
            r"(?:berikan|kasih|beri)\s+(?:saya\s+)?jawaban",
            r"(?:give|tell)\s+(?:me\s+)?(?:the\s+)?answer",
            
            # Time pressure indicators (suggesting exam)
            r"(?:cepat|buru-buru|deadline|segera)",
            
            # Specific exam terms
            r"(?:soal\s+nomor|question\s+number)\s+\d+",
        ]
        
        # Allowed educational queries
        self.educational_patterns = [
            r"(?:jelaskan|explain)\s+(?:konsep|concept|pengertian|definisi|apa\s+itu)",
            r"(?:bagaimana|how)\s+(?:cara|to|does)",
            r"(?:mengapa|why)\s+(?:bisa|can|does|do)",
            r"(?:apa|what)\s+(?:perbedaan|difference|adalah|is)",
            r"(?:contoh|example|ilustrasi|illustration)",
            r"(?:bantu|help)\s+(?:saya\s+)?(?:memahami|understand|belajar|learn)",
        ]
    
    def check_student_query(self, query: str) -> Dict:
        """
        Check if a student query is allowed.
        
        Returns:
            Dict with 'allowed', 'reason', and optional 'suggestion'
        """
        query_lower = query.lower().strip()
        
        # Check length
        if len(query) > self.max_prompt_length:
            return {
                "allowed": False,
                "reason": "Query terlalu panjang",
                "suggestion": f"Batasi pertanyaan maksimal {self.max_prompt_length} karakter"
            }
        
        # Check blocked keywords
        for keyword in self.blocked_keywords:
            if keyword.lower() in query_lower:
                return {
                    "allowed": False,
                    "reason": f"Query mengandung kata yang tidak diizinkan",
                    "suggestion": "Ubah pertanyaan Anda untuk fokus pada pemahaman konsep, bukan meminta jawaban langsung"
                }
        
        # Check dishonesty patterns
        for pattern in self.dishonesty_patterns:
            if re.search(pattern, query_lower, re.IGNORECASE | re.MULTILINE):
                return {
                    "allowed": False,
                    "reason": "Query terdeteksi sebagai permintaan jawaban langsung",
                    "suggestion": "AI asisten belajar tidak dapat mengerjakan tugas untuk Anda. Coba tanyakan penjelasan konsep atau panduan langkah-langkah."
                }
        
        # Check if it looks like a copy-pasted exam question
        if self._looks_like_exam_question(query):
            return {
                "allowed": False,
                "reason": "Query terdeteksi sebagai soal ujian",
                "suggestion": "Jika Anda ingin memahami materi, tanyakan konsep-konsepnya secara terpisah tanpa menyertakan soal langsung."
            }
        
        # Passed all checks
        return {
            "allowed": True,
            "reason": None
        }
    
    def _looks_like_exam_question(self, query: str) -> bool:
        """
        Detect if query looks like a copy-pasted exam question.
        """
        indicators = 0
        
        # Multiple choice options (A, B, C, D)
        if re.search(r'\b[A-D][\.\)]\s*\w+', query, re.IGNORECASE):
            indicators += 2
        
        # Point values mentioned
        if re.search(r'\(?\d+\s*(?:poin|point|marks?|nilai)\)?', query, re.IGNORECASE):
            indicators += 2
        
        # Question number at start
        if re.match(r'^\s*(?:soal|nomor|question|no\.?)\s*\d+', query, re.IGNORECASE):
            indicators += 2
        
        # Time limit mentioned
        if re.search(r'\d+\s*(?:menit|detik|minute|second)', query, re.IGNORECASE):
            indicators += 1
        
        # Fill in the blank
        if re.search(r'_+|\.{3,}|\[\s*\]', query):
            indicators += 1
        
        # Benar/Salah True/False
        if re.search(r'\b(?:benar|salah|true|false)\b.*\b(?:benar|salah|true|false)\b', query, re.IGNORECASE):
            indicators += 1
        
        return indicators >= 2
    
    def sanitize_response(self, response: str) -> str:
        """
        Sanitize AI response to ensure it doesn't give direct answers.
        (Post-processing safety check)
        """
        # This is a secondary check in case the AI slips through
        # In production, you might want more sophisticated NLP here
        
        # Check for answer patterns
        direct_answer_patterns = [
            r"(?:jawabannya|the answer)\s+(?:adalah|is)\s*[:\s]*[A-D][\.\)]?",
            r"(?:pilih|choose|select)\s+(?:opsi|option|jawaban)?\s*[A-D]",
        ]
        
        for pattern in direct_answer_patterns:
            if re.search(pattern, response, re.IGNORECASE):
                return "Maaf, saya tidak dapat memberikan jawaban langsung. Mari saya bantu Anda memahami konsepnya:\n\n[Penjelasan konsep akan diberikan di sini. Silakan ajukan pertanyaan tentang konsep yang ingin Anda pahami.]"
        
        return response
    
    def get_moderation_summary(self, query: str) -> Dict:
        """Get detailed moderation analysis for logging"""
        result = self.check_student_query(query)
        
        matched_patterns = []
        for i, pattern in enumerate(self.dishonesty_patterns):
            if re.search(pattern, query.lower(), re.IGNORECASE):
                matched_patterns.append(f"dishonesty_pattern_{i}")
        
        for keyword in self.blocked_keywords:
            if keyword.lower() in query.lower():
                matched_patterns.append(f"blocked_keyword:{keyword}")
        
        return {
            **result,
            "query_length": len(query),
            "matched_patterns": matched_patterns
        }
