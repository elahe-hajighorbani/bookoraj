
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.routers import admin_reports
from app.routers.requests import router as requests_router
from app.routers.auth import router as auth_router
from app.routers.listings import router as listings_router
from app.routers.images import router as images_router
from app.routers.dev import router as dev_router
from app.routers.notifications import router as notifications_router
from app.routers.chat import router as chat_router
from app.routers.admin_requests import router as admin_requests_router
from app.routers.admin_users import router as admin_users_router
from app.routers.admin_listings import router as admin_listings_router
from app.routers.locations import router as locations_router
from app.routers.payments import router as payments_router


app = FastAPI(
    title="Bookoraj API",
    description="Book exchange, donation and lending platform",
    version="1.0.0",
)


# ----------------------------------------
# CORS Configuration
# ----------------------------------------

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


# ----------------------------------------
# API Routers
# ----------------------------------------

app.include_router(auth_router)
app.include_router(listings_router)
app.include_router(images_router)
app.include_router(requests_router)
app.include_router(dev_router)
app.include_router(notifications_router)
app.include_router(chat_router)

app.include_router(admin_reports.router)
app.include_router(admin_requests_router)
app.include_router(admin_users_router)
app.include_router(admin_listings_router)

app.include_router(locations_router)
app.include_router(payments_router)


# ----------------------------------------
# Basic Endpoints
# ----------------------------------------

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


# ----------------------------------------
# Legacy Local Uploads
# ----------------------------------------

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads",
)
