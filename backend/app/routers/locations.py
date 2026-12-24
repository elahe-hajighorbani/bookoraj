
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.request import BookRequest
from app.models.location_agreement import (
    LocationSharingConsent,
    SharedUserLocation,
    LocationAgreement,
    LocationAgreementEvent,
)

router = APIRouter(prefix="/locations", tags=["Locations"])


class CoordinatesInput(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class UserLocationInput(CoordinatesInput):
    accuracy_m: float | None = Field(default=None, ge=0)
    captured_at: datetime


class MeetingPointInput(CoordinatesInput):
    place_name: str | None = Field(default=None, max_length=250)
    description: str | None = None


def get_authorized_request(
    request_id: int,
    current_user: User,
    db: Session,
) -> BookRequest:
    book_request = (
        db.query(BookRequest)
        .filter(BookRequest.id == request_id)
        .first()
    )

    if not book_request:
        raise HTTPException(status_code=404, detail="درخواست پیدا نشد.")

    if book_request.status != "approved":
        raise HTTPException(
            status_code=400,
            detail="این درخواست هنوز تأیید نشده است.",
        )

    owner_id = book_request.listing.owner_id
    requester_id = book_request.requester_id

    if current_user.id not in (owner_id, requester_id):
        raise HTTPException(status_code=403, detail="دسترسی غیرمجاز.")

    return book_request


def add_event(
    db: Session,
    request_id: int,
    actor_id: int,
    event_type: str,
    agreement_id: int | None = None,
    details: str | None = None,
):
    db.add(
        LocationAgreementEvent(
            request_id=request_id,
            agreement_id=agreement_id,
            actor_id=actor_id,
            event_type=event_type,
            details=details,
        )
    )


def get_active_consent(
    db: Session,
    request_id: int,
    user_id: int,
):
    return (
        db.query(LocationSharingConsent)
        .filter(
            LocationSharingConsent.request_id == request_id,
            LocationSharingConsent.user_id == user_id,
            LocationSharingConsent.revoked_at.is_(None),
        )
        .first()
    )


@router.post("/requests/{request_id}/consent")
def grant_location_consent(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_authorized_request(request_id, current_user, db)

    consent = get_active_consent(db, request_id, current_user.id)

    if consent:
        return {
            "message": "رضایت قبلاً ثبت شده است.",
            "consent_id": consent.id,
        }

    consent = LocationSharingConsent(
        request_id=request_id,
        user_id=current_user.id,
    )
    db.add(consent)

    add_event(
        db,
        request_id,
        current_user.id,
        "consent_granted",
    )

    db.commit()
    db.refresh(consent)

    return {
        "message": "رضایت اشتراک موقعیت ثبت شد.",
        "consent_id": consent.id,
    }


@router.delete("/requests/{request_id}/consent")
def revoke_location_consent(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_authorized_request(request_id, current_user, db)

    consent = get_active_consent(db, request_id, current_user.id)

    if not consent:
        raise HTTPException(
            status_code=404,
            detail="رضایت فعالی وجود ندارد.",
        )

    consent.revoked_at = datetime.now(timezone.utc)

    db.query(SharedUserLocation).filter(
        SharedUserLocation.consent_id == consent.id
    ).update(
        {
            SharedUserLocation.latitude: None,
            SharedUserLocation.longitude: None,
            SharedUserLocation.accuracy_m: None,
        },
        synchronize_session=False,
    )

    add_event(
        db,
        request_id,
        current_user.id,
        "consent_revoked",
    )

    db.commit()

    return {
        "message": "رضایت لغو شد و مختصات GPS حذف شدند."
    }


@router.post("/requests/{request_id}/my-position")
def share_my_position(
    request_id: int,
    data: UserLocationInput,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_authorized_request(request_id, current_user, db)

    consent = get_active_consent(db, request_id, current_user.id)

    if not consent:
        raise HTTPException(
            status_code=403,
            detail="ابتدا باید رضایت اشتراک موقعیت را ثبت کنید.",
        )

    location = SharedUserLocation(
        request_id=request_id,
        user_id=current_user.id,
        consent_id=consent.id,
        latitude=data.latitude,
        longitude=data.longitude,
        accuracy_m=data.accuracy_m,
        captured_at=data.captured_at,
    )

    db.add(location)

    add_event(
        db,
        request_id,
        current_user.id,
        "user_position_shared",
        details="GPS position shared",
    )

    db.commit()
    db.refresh(location)

    return {
        "message": "موقعیت شما ثبت شد.",
        "location_id": location.id,
    }


@router.post("/requests/{request_id}/proposals")
def propose_meeting_point(
    request_id: int,
    data: MeetingPointInput,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_authorized_request(request_id, current_user, db)

    db.query(BookRequest).filter(
        BookRequest.id == request_id
    ).with_for_update().first()

    previous = (
        db.query(LocationAgreement)
        .filter(
            LocationAgreement.request_id == request_id,
            LocationAgreement.is_current.is_(True),
        )
        .first()
    )

    if previous:
        previous.is_current = False
        previous.superseded_at = datetime.now(timezone.utc)

    agreement = LocationAgreement(
        request_id=request_id,
        proposer_id=current_user.id,
        latitude=data.latitude,
        longitude=data.longitude,
        place_name=data.place_name,
        description=data.description,
        is_current=True,
    )

    db.add(agreement)
    db.flush()

    add_event(
        db,
        request_id,
        current_user.id,
        "meeting_point_proposed",
        agreement_id=agreement.id,
        details=data.place_name,
    )

    db.commit()
    db.refresh(agreement)

    return {
        "message": "محل ملاقات پیشنهاد شد.",
        "agreement_id": agreement.id,
        "is_current": agreement.is_current,
    }


@router.post("/requests/{request_id}/proposals/{agreement_id}/approve")
def approve_meeting_point(
    request_id: int,
    agreement_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book_request = get_authorized_request(
        request_id,
        current_user,
        db,
    )

    agreement = (
        db.query(LocationAgreement)
        .filter(
            LocationAgreement.id == agreement_id,
            LocationAgreement.request_id == request_id,
            LocationAgreement.is_current.is_(True),
        )
        .with_for_update()
        .first()
    )

    if not agreement:
        raise HTTPException(
            status_code=404,
            detail="پیشنهاد جاری پیدا نشد.",
        )

    owner_id = book_request.listing.owner_id

    if current_user.id == owner_id:
        if agreement.owner_approved_at is not None:
            return {"message": "قبلاً تأیید کرده‌اید."}

        agreement.owner_approved_at = datetime.now(timezone.utc)
        event_type = "owner_approved"

    elif current_user.id == book_request.requester_id:
        if agreement.requester_approved_at is not None:
            return {"message": "قبلاً تأیید کرده‌اید."}

        agreement.requester_approved_at = datetime.now(timezone.utc)
        event_type = "requester_approved"

    else:
        raise HTTPException(
            status_code=403,
            detail="دسترسی غیرمجاز.",
        )

    add_event(
        db,
        request_id,
        current_user.id,
        event_type,
        agreement_id=agreement.id,
    )

    db.commit()

    return {
        "message": "تأیید شما ثبت شد.",
        "owner_approved": agreement.owner_approved_at is not None,
        "requester_approved": agreement.requester_approved_at is not None,
        "finalized": (
            agreement.owner_approved_at is not None
            and agreement.requester_approved_at is not None
        ),
    }


@router.get("/requests/{request_id}")
def get_location_agreements(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book_request = get_authorized_request(
        request_id,
        current_user,
        db,
    )

    agreements = (
        db.query(LocationAgreement)
        .filter(LocationAgreement.request_id == request_id)
        .order_by(LocationAgreement.created_at.desc())
        .all()
    )

    owner_id = book_request.listing.owner_id
    requester_id = book_request.requester_id

    shared_positions = []

    for user_id in (owner_id, requester_id):
        consent = get_active_consent(db, request_id, user_id)

        if not consent:
            continue

        position = (
            db.query(SharedUserLocation)
            .filter(
                SharedUserLocation.request_id == request_id,
                SharedUserLocation.user_id == user_id,
                SharedUserLocation.consent_id == consent.id,
                SharedUserLocation.latitude.is_not(None),
                SharedUserLocation.longitude.is_not(None),
            )
            .order_by(SharedUserLocation.created_at.desc())
            .first()
        )

        if position:
            shared_positions.append({
                "user_id": position.user_id,
                "latitude": float(position.latitude),
                "longitude": float(position.longitude),
                "accuracy_m": (
                    float(position.accuracy_m)
                    if position.accuracy_m is not None
                    else None
                ),
                "captured_at": position.captured_at,
            })

    current_agreement = next(
        (item for item in agreements if item.is_current),
        None,
    )

    return {
        "current_agreement": (
            {
                "id": current_agreement.id,
                "proposer_id": current_agreement.proposer_id,
                "latitude": float(current_agreement.latitude),
                "longitude": float(current_agreement.longitude),
                "place_name": current_agreement.place_name,
                "description": current_agreement.description,
                "owner_approved": current_agreement.owner_approved_at is not None,
                "requester_approved": current_agreement.requester_approved_at is not None,
                "finalized": (
                    current_agreement.owner_approved_at is not None
                    and current_agreement.requester_approved_at is not None
                ),
                "created_at": current_agreement.created_at,
            }
            if current_agreement
            else None
        ),
        "history": [
            {
                "id": item.id,
                "proposer_id": item.proposer_id,
                "place_name": item.place_name,
                "latitude": float(item.latitude),
                "longitude": float(item.longitude),
                "is_current": item.is_current,
                "owner_approved": item.owner_approved_at is not None,
                "requester_approved": item.requester_approved_at is not None,
                "created_at": item.created_at,
                "superseded_at": item.superseded_at,
            }
            for item in agreements
        ],
        "shared_positions": shared_positions,
    }
