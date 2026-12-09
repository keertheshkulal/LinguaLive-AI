
# LinguaLive AI

An AI-powered multilingual speech-to-text web application.

## Features

- Microphone-based speech recognition
- Multilingual transcription
- Transcription history
- Create, read, update and delete operations
- Interactive web dashboard

## Technology Stack

- Python
- FastAPI
- Faster-Whisper
- SQLite
- HTML, CSS and JavaScript

## Installation

pip install -r requirements.txt

## Run Application

python -m uvicorn main:app --reload

Open http://127.0.0.1:8000 in your browser.

## Architecture

Microphone → JavaScript → FastAPI → Whisper AI → SQLite

## Developer

Keerthesh K U
