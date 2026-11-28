import os
import shutil
from pathlib import Path
from fastapi import UploadFile

# Base storage paths
BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage"
UPLOADS_DIR = STORAGE_DIR / "uploads"
CHROMA_DIR = STORAGE_DIR / "chroma_db"
DB_PATH = STORAGE_DIR / "study_app.db"


def ensure_storage_dirs() -> None:
    """Guarantees all required storage directories exist before startup."""
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    CHROMA_DIR.mkdir(parents=True, exist_ok=True)


def save_uploaded_file(user_id: int, file: UploadFile) -> Path:
    """Safely writes an uploaded PDF/TXT file into storage/uploads/."""
    ensure_storage_dirs()
    safe_filename = os.path.basename(file.filename)
    destination = UPLOADS_DIR / f"{user_id}_{safe_filename}"

    with destination.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return destination


def get_storage_stats() -> dict:
    """Returns disk usage and file counts across storage folders."""
    ensure_storage_dirs()
    uploaded_files = [
        f.name for f in UPLOADS_DIR.iterdir() if f.is_file() and f.name != ".gitkeep"
    ]
    db_size_kb = round(DB_PATH.stat().st_size / 1024, 2) if DB_PATH.exists() else 0.0

    return {
        "uploads_dir": str(UPLOADS_DIR),
        "uploaded_file_count": len(uploaded_files),
        "uploaded_files": uploaded_files,
        "chroma_db_dir": str(CHROMA_DIR),
        "sqlite_db_path": str(DB_PATH),
        "sqlite_db_size_kb": db_size_kb,
    }


def reset_all_storage() -> None:
    """Wipes uploaded files, vector embeddings, and the SQLite database for a clean reset."""
    if UPLOADS_DIR.exists():
        for item in UPLOADS_DIR.iterdir():
            if item.name != ".gitkeep":
                item.unlink() if item.is_file() else shutil.rmtree(item)

    if CHROMA_DIR.exists():
        for item in CHROMA_DIR.iterdir():
            if item.name != ".gitkeep":
                item.unlink() if item.is_file() else shutil.rmtree(item)

    if DB_PATH.exists():
        DB_PATH.unlink()

    ensure_storage_dirs()   