from pydantic import BaseModel, Field
from typing import Optional, List, Literal

class StudyHelpRequest(BaseModel):
    """Request model for study help endpoint"""
    question: str = Field(..., min_length=5, max_length=4000, description="The question to ask")
    course_context: Optional[str] = Field(None, max_length=2000, description="Context from the course material")
    course_id: Optional[str] = Field(None, description="Related course ID for logging")

class ConceptExplanationRequest(BaseModel):
    """Request model for concept explanation"""
    concept: str = Field(..., min_length=2, max_length=500, description="The concept to explain")
    level: Literal["beginner", "intermediate", "advanced"] = Field(default="intermediate", description="Student level")
    course_context: Optional[str] = Field(None, description="Related course context")

class QuizGenerationRequest(BaseModel):
    """Request model for quiz generation (Teacher only)"""
    topic: str = Field(..., min_length=5, max_length=1000, description="Topic for quiz generation")
    num_questions: int = Field(default=5, ge=1, le=20, description="Number of questions to generate")
    question_type: Literal["multiple_choice", "true_false", "short_answer", "essay"] = Field(
        default="multiple_choice", 
        description="Type of questions"
    )
    difficulty: Literal["easy", "medium", "hard"] = Field(default="medium", description="Difficulty level")
    context: Optional[str] = Field(None, max_length=4000, description="Additional context or material")
    course_id: Optional[str] = Field(None, description="Course ID for logging")

class ContentGenerationRequest(BaseModel):
    """Request model for educational content generation (Teacher only)"""
    topic: str = Field(..., min_length=5, max_length=1000, description="Topic for content generation")
    content_type: Literal["summary", "study_guide", "examples", "outline"] = Field(
        default="summary",
        description="Type of content to generate"
    )
    target_level: Literal["beginner", "intermediate", "advanced"] = Field(
        default="intermediate",
        description="Target student level"
    )
    additional_instructions: Optional[str] = Field(None, max_length=2000, description="Additional instructions")
    course_id: Optional[str] = Field(None, description="Course ID for logging")
