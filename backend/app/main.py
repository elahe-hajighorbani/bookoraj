
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.routers.requests import router as requests_router
from app.routers.auth import router as auth_router
from app.routers.listings import router as listings_router
from app.routers.images import router as images_router


app = FastAPI(
    title="Bookoraj API",
    description="Book exchange, donation and lending platform",
    version="1.0.0",
)


# CORS Configuration

frontend_urls = os.getenv("FRONTEND_URL", "")

allowed_origins = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
    "https://bookorazh-frontend.onrender.com",
}

for url in frontend_urls.split(","):
    url = url.strip().rstrip("/")
    if url:
        allowed_origins.add(url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(allowed_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# API Routers

app.include_router(auth_router)
app.include_router(listings_router)
app.include_router(images_router)
app.include_router(requests_router)


# Basic Endpoints

@app.get("/")
def home():
    return {
        "message": "Welcome to Bookoraj API",
        "project": "Bookoraj",
    }


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "bookoraj-backend",
    }


# Legacy Local Uploads

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads",
)
