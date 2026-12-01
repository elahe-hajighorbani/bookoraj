
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.config import settings

from app.database import get_db
from app.models.user import User
from app.otp import generate_otp, save_otp, verify_otp
from app.security import create_access_token
from app.dependencies import get_current_user



router = APIRouter(prefix="/auth", tags=["Authentication"])


class OTPRequest(BaseModel):
    phone_number: str = Field(pattern=r"^09\d{9}$")

class OTPVerify(BaseModel):
    phone_number: str = Field(pattern=r"^09\d{9}$")
    otp: str = Field(pattern=r"^\d{6}$")
    full_name: str | None = Field(
        default=None,
        min_length=3,
        max_length=100,
    )
@router.post("/send-otp")
def send_otp(data: OTPRequest):
    if settings.APP_ENV == "production":
        raise HTTPException(
            status_code=503,
            detail="SMS service is not configured",
        )

    otp = generate_otp()

    if not save_otp(data.phone_number, otp):
        raise HTTPException(
            status_code=429,
            detail="Please wait 60 seconds before requesting another OTP",
        )

    return {
        "message": "OTP generated successfully",
        "development_otp": otp,
    }
@router.post("/verify-otp")
def verify_otp_code(
    data: OTPVerify,
    db: Session = Depends(get_db),
):
    user = db.scalar(
        select(User).where(User.phone_number == data.phone_number)
    )

    if user is None and (
        not data.full_name or not data.full_name.strip()
    ):
        raise HTTPException(
            status_code=400,
            detail="Full name is required for registration",
        )

    if not verify_otp(data.phone_number, data.otp):
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired OTP",
        )

    try:
        if user is None:
            user = User(
                phone_number=data.phone_number,
                full_name=data.full_name.strip(),
            )
            db.add(user)
            db.commit()
            db.refresh(user)

        access_token = create_access_token(user.id)

        return {
            "message": "Authentication successful",
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "full_name": user.full_name,
                "phone_number": user.phone_number,
            },
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="An error occurred during authentication",
        )

@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "phone_number": current_user.phone_number,
    }
