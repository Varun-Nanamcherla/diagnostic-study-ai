import os
import shutil
from fastapi import FastAPI, Depends, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from backend.database import init_db, get_db, User, Document, Topic, QuizAttempt, RevisionPlan
from backend.models import LoginRequest, SubmitQuizRequest, PlanRequest, ChatRequest
from backend.ingestion import ingest_document
from backend.rag_engine import (
    retrieve_by_doc_type,
    retrieve_topic_context,
    generate_syllabus_tree,
    extract_past_paper_questions,
    match_question_to_topic,
    generate_grounded_quiz,
    evaluate_student_answer,
    generate_adaptive_schedule,
    answer_grounded_tutor_chat,
)
from backend.diagnostic import build_gap_report

app = FastAPI(title="AI-Powered Diagnostic Study Assistant")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def on_startup():
    init_db()
    # Pre-seed demo user
    db = next(get_db())
    if not db.query(User).filter(User.email == "student@demo.com").first():
        db.add(User(email="student@demo.com", password="demo123", full_name="Alex (Demo Student)"))
        db.commit()

# --- 1. Authentication ---
@app.post("/api/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email, User.password == payload.password).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials. Use student@demo.com / demo123")
    return {"user_id": user.id, "email": user.email, "full_name": user.full_name, "token": f"demo-token-{user.id}"}

# --- 2. Document Ingestion ---
@app.post("/api/upload")
async def upload_file(
    user_id: int = Form(...),
    doc_type: str = Form(...),  # "syllabus", "notes", "past_paper"
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    save_path = f"./storage/uploads/{user_id}_{file.filename}"
    with open(save_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    page_count = ingest_document(save_path, file.filename, doc_type, user_id)
    doc_record = Document(user_id=user_id, filename=file.filename, doc_type=doc_type, page_count=page_count)
    db.add(doc_record)
    db.commit()

    return {"status": "indexed", "filename": file.filename, "doc_type": doc_type, "pages": page_count}

@app.get("/api/documents/{user_id}")
def list_documents(user_id: int, db: Session = Depends(get_db)):
    return db.query(Document).filter(Document.user_id == user_id).all()

# --- 3. Syllabus Mapping & Exam Weightage ---
@app.post("/api/map-syllabus/{user_id}")
def build_syllabus_map(user_id: int, db: Session = Depends(get_db)):
    syllabus_chunks = retrieve_by_doc_type(user_id, "syllabus", limit=40)
    if not syllabus_chunks:
        raise HTTPException(status_code=400, detail="Upload a Syllabus file first.")

    tree = generate_syllabus_tree(syllabus_chunks)

    # Clear old topics for fresh mapping
    db.query(Topic).filter(Topic.user_id == user_id).delete()
    db.commit()

    topic_records = {}
    for t in tree.topics:
        rec = Topic(user_id=user_id, name=t.name, subtopics=t.subtopics, past_paper_frequency=0)
        db.add(rec)
        db.flush()
        topic_records[t.name] = rec

    # Calculate past paper frequency via vector similarity
    paper_chunks = retrieve_by_doc_type(user_id, "past_paper", limit=40)
    if paper_chunks and topic_records:
        questions = extract_past_paper_questions(paper_chunks)
        topic_names = list(topic_records.keys())
        for q in questions:
            matched_topic = match_question_to_topic(q, topic_names, user_id)
            if matched_topic in topic_records:
                topic_records[matched_topic].past_paper_frequency += 1

    db.commit()
    return db.query(Topic).filter(Topic.user_id == user_id).all()

@app.get("/api/topics/{user_id}")
def get_topics(user_id: int, db: Session = Depends(get_db)):
    return db.query(Topic).filter(Topic.user_id == user_id).all()

# --- 4 & 5. Grounded Diagnostic Quiz & Evaluation ---
@app.get("/api/quiz/{user_id}/{topic_id}")
def get_diagnostic_quiz(user_id: int, topic_id: int, db: Session = Depends(get_db)):
    topic = db.query(Topic).filter(Topic.id == topic_id, Topic.user_id == user_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")

    # Stage A: Retrieve strictly from study notes
    context_blocks = retrieve_topic_context(user_id, topic.name, doc_type="notes", top_k=5)
    if not context_blocks:
        raise HTTPException(status_code=400, detail="No Study Material chunks found for this topic.")

    # Stage B: Generate cited questions
    quiz = generate_grounded_quiz(topic.name, context_blocks)
    return {"topic_id": topic.id, "topic_name": topic.name, "questions": [q.model_dump() for q in quiz.questions]}

@app.post("/api/quiz/submit")
def submit_quiz(payload: SubmitQuizRequest, db: Session = Depends(get_db)):
    topic = db.query(Topic).filter(Topic.id == payload.topic_id).first()
    context_blocks = retrieve_topic_context(payload.user_id, topic.name, doc_type="notes", top_k=5)

    evaluations = []
    correct_count = 0
    missed_concepts = []

    for item in payload.answers:
        eval_res = evaluate_student_answer(
            item.question, item.student_answer, item.correct_answer, context_blocks
        )
        if eval_res.is_correct:
            correct_count += 1
        elif eval_res.missed_concept:
            missed_concepts.append(eval_res.missed_concept)
        evaluations.append({
            "question": item.question,
            "is_correct": eval_res.is_correct,
            "feedback": eval_res.feedback,
            "citation": item.citation,
        })

    total = len(payload.answers)
    accuracy = (correct_count / total) if total > 0 else 0.0
    prev_attempts = db.query(QuizAttempt).filter(
        QuizAttempt.user_id == payload.user_id, QuizAttempt.topic_id == payload.topic_id
    ).count()

    attempt = QuizAttempt(
        user_id=payload.user_id,
        topic_id=payload.topic_id,
        attempt_number=prev_attempts + 1,
        score=correct_count,
        total=total,
        accuracy=accuracy,
        missed_concepts=missed_concepts,
    )
    db.add(attempt)
    db.commit()

    return {
        "score": correct_count,
        "total": total,
        "accuracy_pct": round(accuracy * 100, 1),
        "evaluations": evaluations,
    }

# --- 6. Gap Report & Progress History ---
@app.get("/api/gap-report/{user_id}")
def get_gap_report(user_id: int, db: Session = Depends(get_db)):
    return build_gap_report(user_id, db)

@app.get("/api/progress/{user_id}")
def get_progress(user_id: int, db: Session = Depends(get_db)):
    attempts = (
        db.query(QuizAttempt, Topic.name)
        .join(Topic, QuizAttempt.topic_id == Topic.id)
        .filter(QuizAttempt.user_id == user_id)
        .order_by(QuizAttempt.created_at.asc())
        .all()
    )
    return [
        {
            "attempt_id": a.QuizAttempt.id,
            "topic": a.name,
            "attempt_number": a.QuizAttempt.attempt_number,
            "accuracy_pct": round(a.QuizAttempt.accuracy * 100, 1),
            "score": f"{a.QuizAttempt.score}/{a.QuizAttempt.total}",
        }
        for a in attempts
    ]

# --- 7. Adaptive Revision Plan & Grounded Tutor Chat ---
@app.post("/api/revision-plan")
def create_revision_plan(payload: PlanRequest, db: Session = Depends(get_db)):
    gap_report = build_gap_report(payload.user_id, db)
    if not gap_report:
        raise HTTPException(status_code=400, detail="Map your syllabus before generating a plan.")

    plan = generate_adaptive_schedule(gap_report, payload.days_left, payload.hours_per_day)
    plan_data = plan.model_dump()

    record = RevisionPlan(
        user_id=payload.user_id,
        days_available=payload.days_left,
        hours_per_day=payload.hours_per_day,
        schedule_json=plan_data,
    )
    db.add(record)
    db.commit()
    return plan_data

@app.post("/api/chat")
def grounded_chat(payload: ChatRequest):
    # Strict Step 4 RAG Pipeline
    retrieved = retrieve_topic_context(
        payload.user_id, f"{payload.topic_name}: {payload.question}", doc_type="notes", top_k=4
    )
    reply = answer_grounded_tutor_chat(payload.topic_name, payload.question, retrieved)
    return {"reply": reply, "sources_used": [b["citation"] for b in retrieved]}

# --- Frontend SPA Entry Point ---
@app.get("/", response_class=HTMLResponse)
def serve_frontend():
    with open("frontend/index.html", "r", encoding="utf-8") as f:
        return f.read()