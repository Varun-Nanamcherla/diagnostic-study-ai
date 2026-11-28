from pydantic import BaseModel, Field
from typing import List, Optional

# --- API Request Models ---
class LoginRequest(BaseModel):
    email: str
    password: str

class QuizSubmissionItem(BaseModel):
    question: str
    student_answer: str
    correct_answer: str
    citation: str

class SubmitQuizRequest(BaseModel):
    user_id: int
    topic_id: int
    answers: List[QuizSubmissionItem]

class PlanRequest(BaseModel):
    user_id: int
    days_left: int
    hours_per_day: float

class ChatRequest(BaseModel):
    user_id: int
    topic_name: str
    question: str

# --- LLM Structured Output Schemas ---
class ExtractedTopic(BaseModel):
    name: str = Field(description="Main syllabus topic name")
    subtopics: List[str] = Field(description="List of specific subtopics under this topic")

class SyllabusTreeSchema(BaseModel):
    topics: List[ExtractedTopic]

class PastPaperQuestionsSchema(BaseModel):
    questions: List[str] = Field(description="Individual exam questions extracted from past papers")

class QuizQuestionSchema(BaseModel):
    question: str
    question_type: str = Field(description="'mcq' or 'short_answer'")
    options: List[str] = Field(description="4 options if mcq, empty list if short_answer")
    correct_answer: str
    explanation: str
    citation: str = Field(description="Exact source citation e.g. 'Notes.pdf, Page 4'")

class DiagnosticQuizSchema(BaseModel):
    questions: List[QuizQuestionSchema]

class AnswerEvaluationSchema(BaseModel):
    is_correct: bool
    feedback: str
    missed_concept: Optional[str] = Field(description="Short phrase describing the concept missed if incorrect, else null")

class StudyTaskSchema(BaseModel):
    topic: str
    duration_hours: float
    action_items: str

class DailyScheduleSchema(BaseModel):
    day: int
    focus_theme: str
    tasks: List[StudyTaskSchema]

class AdaptivePlanSchema(BaseModel):
    schedule: List[DailyScheduleSchema]