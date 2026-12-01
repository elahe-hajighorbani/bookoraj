
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers.requests import router as requests_router
from app.routers.auth import router as auth_router
from app.routers.listings import router as listings_router
from app.routers.images import router as images_router
from fastapi.staticfiles import StaticFiles

app = FastAPI(
    title="Bookoraj API",
    description="Book exchange, donation and lending platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(listings_router)
app.include_router(images_router)
app.include_router(requests_router)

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

from pathlib import Path

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")