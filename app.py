"""Stateless HTTP layer. Run with python -m uvicorn app:app."""
import os
from pathlib import Path
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from learning.notes import MAX_BYTES, analyse, pages_from
from learning.tutor import Question, answer, TopicSet, retrieve
from learning.gemini import ready, authorised, augment

app = FastAPI(title="EduPilot", version="1.0.0")


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        size = request.headers.get("content-length", "0")
        if not size.isdigit() or len(size) > 10 or int(size) > MAX_BYTES:
            return JSONResponse({"detail": "Request exceeds 4 MB."}, status_code=413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/status")
def status():
    return {"ok": True, "mode": "source-search", "gemini": ready()}


@app.post("/api/material")
async def material(request: Request):
    kind = request.headers.get("content-type", "").split(";")[0]
    if kind not in ("text/plain", "application/pdf"):
        raise HTTPException(415, "Choose PDF, TXT or Markdown.")
    data = bytearray()
    async for piece in request.stream():
        if len(data) + len(piece) > MAX_BYTES:
            raise HTTPException(413, "Use a file up to 4 MB.")
        data.extend(piece)
    try:
        pages = await run_in_threadpool(pages_from, bytes(data), kind == "application/pdf")
        return await run_in_threadpool(analyse, pages)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@app.post("/api/ask")
def ask(question: Question, x_study_code: str = Header(default="")):
    if question.generate:
        if not authorised(x_study_code):
            raise HTTPException(403, "Gemini is locked. Check the study code or choose source search.")
        return augment(question, answer(question))
    return answer(question)


@app.post("/api/match")
def match(request: TopicSet):
    return [next(iter(retrieve(topic, request.parts)), None) for topic in request.topics]


# Vercel serves public/ at the root. Only the local development server needs this mount.
if not os.environ.get("VERCEL"):
    app.mount("/", StaticFiles(directory=Path(__file__).parent / "public", html=True), name="web")
else:
    @app.get("/")
    def home():
        return FileResponse(Path(__file__).parent / "public" / "index.html")
