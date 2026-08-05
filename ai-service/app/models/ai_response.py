from pydantic import BaseModel
from typing import Optional, Any

class AIResponse(BaseModel):
    """Standard AI response model"""
    success: bool
    response: str
    cached: bool = False
    model: str
    tokens_used: Optional[int] = None
    
class ErrorResponse(BaseModel):
    """Error response model"""
    success: bool = False
    error: str
    reason: Optional[str] = None
    suggestion: Optional[str] = None
    
class QuizGenerationResponse(BaseModel):
    """Quiz generation response"""
    success: bool
    questions: list
    model: str
    topic: str
