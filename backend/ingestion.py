import os
import fitz  # PyMuPDF
import chromadb

os.makedirs("./storage/chroma_db", exist_ok=True)
chroma_client = chromadb.PersistentClient(path="./storage/chroma_db")

def get_user_collection(user_id: int):
    return chroma_client.get_or_create_collection(name=f"user_{user_id}_materials")

def detect_heading(text_block: str) -> str:
    first_line = text_block.splitlines()[0].strip() if text_block.splitlines() else ""
    if 3 <= len(first_line) <= 75 and not first_line.endswith("."):
        return first_line
    return "General Section"

def ingest_document(file_path: str, filename: str, doc_type: str, user_id: int) -> int:
    pages = []
    if filename.lower().endswith(".pdf"):
        doc = fitz.open(file_path)
        for idx in range(len(doc)):
            page_text = doc[idx].get_text("text").strip()
            if page_text:
                pages.append((idx + 1, page_text))
    else:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            raw_text = f.read().strip()
            # Split plain text into ~2500-char virtual pages
            for idx, i in enumerate(range(0, len(raw_text), 2500)):
                pages.append((idx + 1, raw_text[i : i + 2500]))

    collection = get_user_collection(user_id)
    documents, metadatas, ids = [], [], []

    chunk_size = 700
    step = 550  # 150-character overlap

    for page_num, text in pages:
        for chunk_idx, start in enumerate(range(0, len(text), step)):
            chunk = text[start : start + chunk_size].strip()
            if len(chunk) < 40:
                continue
            heading = detect_heading(chunk)
            chunk_id = f"{filename}_p{page_num}_c{chunk_idx}"

            documents.append(chunk)
            metadatas.append({
                "user_id": user_id,
                "filename": filename,
                "doc_type": doc_type,  # "syllabus", "notes", "past_paper"
                "page": page_num,
                "section_heading": heading
            })
            ids.append(chunk_id)

    if documents:
        collection.upsert(documents=documents, metadatas=metadatas, ids=ids)

    return len(pages)