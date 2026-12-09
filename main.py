from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from faster_whisper import WhisperModel
from pydantic import BaseModel
from pathlib import Path
from functools import lru_cache
from threading import Lock
import sqlite3
import tempfile
import os

app = FastAPI(title="LinguaLive AI")

BASE = Path(__file__).resolve().parent
DB = BASE / "transcriptions.db"

app.mount(
    "/static",
    StaticFiles(directory=BASE / "static"),
    name="static"
)

model_lock = Lock()


@lru_cache(maxsize=1)
def get_model():
    return WhisperModel(
        "base",
        device="cpu",
        compute_type="int8"
    )


def connect():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn


with connect() as conn:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS transcriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            text TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)


class Transcription(BaseModel):
    text: str


@app.get("/")
def home():
    return FileResponse(BASE / "static/index.html")


@app.get("/health")
def health():
    return {"status": "running"}


@app.post("/transcribe")
def transcribe(audio: UploadFile = File(...)):
    data = audio.file.read(5 * 1024 * 1024 + 1)

    if not data or len(data) > 5 * 1024 * 1024:
        raise HTTPException(400, "Invalid audio size")

    with tempfile.NamedTemporaryFile(
        suffix=".webm", delete=False
    ) as temp:
        temp.write(data)
        path = temp.name

    try:
        with model_lock:
            segments, info = get_model().transcribe(
                path,
                task="transcribe",
                beam_size=1,
                vad_filter=True
            )

            text = " ".join(
                segment.text.strip()
                for segment in segments
            )

        return {
            "text": text,
            "language": info.language
        }

    finally:
        os.remove(path)


@app.post("/history")
def save_transcription(item: Transcription):
    with connect() as conn:
        cursor = conn.execute(
            "INSERT INTO transcriptions (text) VALUES (?)",
            (item.text,)
        )

        return {
            "message": "Saved successfully",
            "id": cursor.lastrowid
        }


@app.get("/history")
def get_history():
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM transcriptions ORDER BY id DESC"
        ).fetchall()

        return [dict(row) for row in rows]


@app.put("/history/{item_id}")
def update_transcription(
    item_id: int, item: Transcription
):
    with connect() as conn:
        cursor = conn.execute(
            "UPDATE transcriptions SET text=? WHERE id=?",
            (item.text, item_id)
        )

        if cursor.rowcount == 0:
            raise HTTPException(404, "Not found")

    return {"message": "Updated successfully"}


@app.delete("/history/{item_id}")
def delete_transcription(item_id: int):
    with connect() as conn:
        cursor = conn.execute(
            "DELETE FROM transcriptions WHERE id=?",
            (item_id,)
        )

        if cursor.rowcount == 0:
            raise HTTPException(404, "Not found")

    return {"message": "Deleted successfully"}