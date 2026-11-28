import os
from backend.database import init_db, SessionLocal, User, Document
from backend.ingestion import ingest_document

SAMPLE_SYLLABUS = """
CS301: Operating Systems Syllabus
Unit 1: Process Management
Subtopics: Process States, PCB (Process Control Block), Context Switching, CPU Scheduling Algorithms (FCFS, SJF, Round Robin).
Unit 2: Deadlocks
Subtopics: Four Necessary Conditions (Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait), Banker's Algorithm, Deadlock Detection.
Unit 3: Virtual Memory
Subtopics: Paging, Page Tables, Translation Lookaside Buffer (TLB), Page Replacement Algorithms (FIFO, LRU, Optimal), Thrashing.
"""

SAMPLE_NOTES = """
Unit 1: Process Management
A process transitions through New, Ready, Running, Waiting, and Terminated states. Context switching saves the state of an old process in its PCB and loads the saved state of a new process; context switch time is pure overhead because the system does no useful work while switching. Round Robin scheduling assigns a fixed time quantum to each process in the ready queue, preventing starvation.

Unit 2: Deadlocks
A deadlock can arise if four conditions hold simultaneously: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait. Breaking any one of these four conditions prevents deadlock. Banker's Algorithm is a deadlock avoidance algorithm that tests for safety by simulating the allocation of predetermined maximum possible amounts of all resources.

Unit 3: Virtual Memory
Paging eliminates external fragmentation by dividing physical memory into fixed-size frames and logical memory into same-sized pages. The Translation Lookaside Buffer (TLB) is a fast hardware cache that stores recent virtual-to-physical page translations. Thrashing occurs when a process spends more time paging (swapping pages in and out of disk) than executing instructions, causing CPU utilization to plummet.
"""

SAMPLE_PAST_PAPER = """
CS301 Final Exam Past Questions
Q1. Explain the four necessary conditions required for a deadlock to occur and how breaking Hold and Wait prevents it.
Q2. Why is context switching considered pure system overhead, and what data structure stores the saved process state?
Q3. Compare FIFO and LRU page replacement policies and define thrashing in virtual memory systems.
Q4. Trace Banker's Algorithm to determine whether the given resource allocation state is safe.
Q5. Explain how a Translation Lookaside Buffer (TLB) reduces effective memory access time during paging.
"""

def seed():
    init_db()
    db = SessionLocal()
    user = db.query(User).filter(User.email == "student@demo.com").first()
    if not user:
        user = User(email="student@demo.com", password="demo123", full_name="Alex (Demo Student)")
        db.add(user)
        db.commit()
        db.refresh(user)

    os.makedirs("./storage/uploads", exist_ok=True)
    files = [
        ("CS301_Syllabus.txt", "syllabus", SAMPLE_SYLLABUS),
        ("CS301_Lecture_Notes.txt", "notes", SAMPLE_NOTES),
        ("CS301_Past_Exam.txt", "past_paper", SAMPLE_PAST_PAPER),
    ]

    for fname, dtype, content in files:
        path = f"./storage/uploads/{user.id}_{fname}"
        with open(path, "w", encoding="utf-8") as f:
            f.write(content.strip())
        pages = ingest_document(path, fname, dtype, user.id)
        if not db.query(Document).filter(Document.user_id == user.id, Document.filename == fname).first():
            db.add(Document(user_id=user.id, filename=fname, doc_type=dtype, page_count=pages))

    db.commit()
    print("Demo user (student@demo.com / demo123) and sample CS301 course documents seeded.")

if __name__ == "__main__":
    seed()