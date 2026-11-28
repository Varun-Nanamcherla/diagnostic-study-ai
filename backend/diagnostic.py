from sqlalchemy.orm import Session
from backend.database import Topic, QuizAttempt
from backend.rag_engine import generate_diagnostic_summary

def classify_topic_gap(accuracy: float, attempted: bool, exam_frequency: int) -> dict:
    if not attempted:
        status = "Weak" if exam_frequency > 0 else "Unassessed"
        color = "red" if exam_frequency > 0 else "gray"
    elif accuracy < 0.50:
        status = "Weak"
        color = "red"
    elif accuracy < 0.80:
        status = "Medium"
        color = "yellow"
    else:
        status = "Strong"
        color = "green"

    # Priority = (1 - Accuracy) * Exam_Weightage
    exam_weightage = 1.0 + (exam_frequency * 0.25)
    priority_score = round((1.0 - accuracy) * exam_weightage, 2)

    return {
        "accuracy_pct": round(accuracy * 100, 1),
        "status": status,
        "badge_color": color,
        "priority_score": priority_score
    }

def build_gap_report(user_id: int, db: Session) -> list[dict]:
    topics = db.query(Topic).filter(Topic.user_id == user_id).all()
    report = []

    for topic in topics:
        latest_attempt = (
            db.query(QuizAttempt)
            .filter(QuizAttempt.user_id == user_id, QuizAttempt.topic_id == topic.id)
            .order_by(QuizAttempt.id.desc())
            .first()
        )

        if latest_attempt:
            accuracy = latest_attempt.accuracy
            attempted = True
            diagnosis = generate_diagnostic_summary(
                topic.name,
                latest_attempt.missed_concepts or [],
                latest_attempt.score,
                latest_attempt.total,
            )
            score_label = f"{latest_attempt.score}/{latest_attempt.total}"
        else:
            accuracy = 0.0
            attempted = False
            diagnosis = (
                f"High-priority unattempted topic ({topic.past_paper_frequency} past exam appearances)."
                if topic.past_paper_frequency > 0
                else "Not yet tested. Take a diagnostic quiz to measure mastery."
            )
            score_label = "Not Attempted"

        metrics = classify_topic_gap(accuracy, attempted, topic.past_paper_frequency)
        report.append({
            "topic_id": topic.id,
            "topic_name": topic.name,
            "subtopics": topic.subtopics,
            "exam_frequency": topic.past_paper_frequency,
            "score_label": score_label,
            "diagnosis": diagnosis,
            **metrics,
        })

    # Sort Weak / highest priority topics to the top
    report.sort(key=lambda x: x["priority_score"], reverse=True)
    return report