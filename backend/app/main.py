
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
app.include_router(dev_router)
app.include_router(notifications_router)
app.include_router(chat_router)
app.include_router(admin_reports.router)
app.include_router(admin_requests_router)
app.include_router(admin_users_router)
app.include_router(admin_listings_router)

app.include_router(locations_router)
app.include_router(payments_router)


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


UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"

app.mount(
    "/uploads",
    StaticFiles(directory=UPLOAD_DIR),
    name="uploads",
)
