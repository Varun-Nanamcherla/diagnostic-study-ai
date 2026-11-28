import os
from dotenv import load_dotenv
from google import genai
from google.genai import types
from backend.ingestion import get_user_collection
from backend.models import (
    SyllabusTreeSchema,
    PastPaperQuestionsSchema,
    DiagnosticQuizSchema,
    AnswerEvaluationSchema,
    AdaptivePlanSchema,
)

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
MODEL_ID = "gemini-2.5-flash"


def format_context(retrieved_blocks: list[dict]) -> str:
    parts = []
    for block in retrieved_blocks:
        cite = str(block.get("citation", "Unknown Source"))
        content = str(block.get("content", ""))
        parts.append("Source: " + cite + "\n" + content)
    return "\n\n---\n\n".join(parts)


# ==========================================
# STAGE A: DETERMINISTIC RETRIEVAL ONLY
# ==========================================

def retrieve_by_doc_type(user_id: int, doc_type: str, limit: int = 30) -> list[dict]:
    collection = get_user_collection(user_id)
    results = collection.get(where={"doc_type": doc_type}, limit=limit)
    blocks = []
    for doc, meta in zip(results.get("documents", []), results.get("metadatas", [])):
        heading = meta.get("section_heading", "Section")
        blocks.append({
            "content": doc,
            "citation": f"{meta['filename']}, Page {meta['page']} ({heading})",
        })
    return blocks


def retrieve_topic_context(
    user_id: int, query_text: str, doc_type: str = "notes", top_k: int = 4
) -> list[dict]:
    collection = get_user_collection(user_id)
    count = collection.count()
    if count == 0:
        return []

    results = collection.query(
        query_texts=[query_text],
        n_results=min(top_k, count),
        where={"doc_type": doc_type},
    )

    blocks = []
    docs = results.get("documents", [[]])[0]
    metas = results.get("metadatas", [[]])[0]
    for doc, meta in zip(docs, metas):
        blocks.append({
            "content": doc,
            "citation": f"{meta['filename']}, Page {meta['page']}",
        })
    return blocks


def match_question_to_topic(question: str, topic_names: list[str], user_id: int) -> str:
    """Uses vector similarity against topic-enriched embeddings to map past questions."""
    if not topic_names:
        return "General"

    notes_hits = retrieve_topic_context(user_id, question, doc_type="notes", top_k=1)
    search_anchor = f"{question} {notes_hits[0]['content']}" if notes_hits else question

    resp = client.models.embed_content(
        model="text-embedding-004",
        contents=[search_anchor] + topic_names,
    )
    vectors = [e.values for e in resp.embeddings]
    q_vec = vectors[0]
    topic_vecs = vectors[1:]

    def cosine_sim(a, b):
        dot = sum(x * y for x, y in zip(a, b))
        norm_a = sum(x * x for x in a) ** 0.5
        norm_b = sum(x * x for x in b) ** 0.5
        return dot / (norm_a * norm_b + 1e-9)

    scores = [cosine_sim(q_vec, tv) for tv in topic_vecs]
    best_idx = scores.index(max(scores))
    return topic_names[best_idx]


# ==========================================
# STAGE B: CONSTRAINED GENERATION ONLY
# ==========================================

def generate_syllabus_tree(syllabus_blocks: list[dict]) -> SyllabusTreeSchema:
    context = format_context(syllabus_blocks)
    prompt = f"""
    Extract the structured course syllabus hierarchy (Topics and Subtopics) strictly from the text below.
    Do not invent topics not present in the syllabus text.

    Syllabus Context:
    {context}
    """
    response = client.models.generate_content(
        model=MODEL_ID,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=SyllabusTreeSchema,
            temperature=0.1,
        ),
    )
    return SyllabusTreeSchema.model_validate_json(response.text)


def extract_past_paper_questions(paper_blocks: list[dict]) -> list[str]:
    context = format_context(paper_blocks)
    prompt = f"""
    Extract every distinct exam question found in the past exam paper excerpts below.
    Preserve the core wording of each question.

    Past Paper Context:
    {context}
    """
    response = client.models.generate_content(
        model=MODEL_ID,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=PastPaperQuestionsSchema,
            temperature=0.1,
        ),
    )
    return PastPaperQuestionsSchema.model_validate_json(response.text).questions


def generate_grounded_quiz(
    topic_name: str, retrieved_blocks: list[dict]
) -> DiagnosticQuizSchema:
    context = format_context(retrieved_blocks)
    prompt = f"""
    You are a strict diagnostic examiner. Generate 3 diagnostic questions (2 MCQs and 1 short_answer) for the topic "{topic_name}".

    MANDATORY RULES:
    1. Use ONLY the provided Context below. Never use outside knowledge.
    2. Every question MUST include the exact citation string from its Source header (e.g., "Biology_Ch1.pdf, Page 3").
    3. Explanations must cite the exact rule/fact from the text showing why the right answer is right and distractors are wrong.

    Context:
    {context}
    """
    response = client.models.generate_content(
        model=MODEL_ID,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=DiagnosticQuizSchema,
            temperature=0.2,
        ),
    )
    return DiagnosticQuizSchema.model_validate_json(response.text)


def evaluate_student_answer(
    question: str,
    student_answer: str,
    correct_answer: str,
    retrieved_blocks: list[dict],
) -> AnswerEvaluationSchema:
    context = format_context(retrieved_blocks)
    prompt = f"""
    Grade the student's answer strictly against the provided course material.

    Question: {question}
    Reference Answer: {correct_answer}
    Student Answer: {student_answer}

    Source Context:
    {context}

    Provide clear feedback citing the source text. If incorrect, identify the specific sub-concept the student failed to apply.
    """
    response = client.models.generate_content(
        model=MODEL_ID,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=AnswerEvaluationSchema,
            temperature=0.1,
        ),
    )
    return AnswerEvaluationSchema.model_validate_json(response.text)


def generate_diagnostic_summary(
    topic_name: str, missed_concepts: list[str], score: int, total: int
) -> str:
    if not missed_concepts:
        return f"Mastered {topic_name} ({score}/{total} correct) with no detected conceptual blind spots."
    prompt = f"""
    Write a single, sharp, medical-style diagnostic sentence (max 25 words) explaining why the student struggled on "{topic_name}" ({score}/{total} correct).
    Missed concepts: {", ".join(missed_concepts)}
    Example tone: "Missed 2/3 questions on Thermodynamics, specifically failing to apply the First Law to adiabatic processes."
    """
    response = client.models.generate_content(model=MODEL_ID, contents=prompt)
    return response.text.strip()


def generate_adaptive_schedule(
    prioritized_topics: list[dict], days_left: int, hours_per_day: float
) -> AdaptivePlanSchema:
    prompt = f"""
    Build a {days_left}-day adaptive study schedule with {hours_per_day} hours per day.
    Allocate time strictly proportional to the priority_score below. Skip or give minimal 15-min review to "Strong" topics.

    Prioritized Topic Diagnosis:
    {prioritized_topics}
    """
    response = client.models.generate_content(
        model=MODEL_ID,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=AdaptivePlanSchema,
            temperature=0.2,
        ),
    )
    return AdaptivePlanSchema.model_validate_json(response.text)


def answer_grounded_tutor_chat(
    topic_name: str, user_question: str, retrieved_blocks: list[dict]
) -> str:
    if not retrieved_blocks:
        return "Your uploaded study materials do not contain information on this topic."

    context = format_context(retrieved_blocks)
    prompt = f"""
    You are a grounded study tutor helping a student understand "{topic_name}".

    STRICT CONSTRAINTS:
    1. Answer ONLY using the Context provided below.
    2. If the answer is not explicitly in the Context, reply: "Your uploaded course material does not cover this detail."
    3. Cite the exact filename and page number inline (e.g., (Notes.pdf, Page 12)) for every claim.

    Context:
    {context}

    Student Question: {user_question}
    """
    response = client.models.generate_content(model=MODEL_ID, contents=prompt)
    return response.text.strip()