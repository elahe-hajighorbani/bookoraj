
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.listing import Listing
from app.models.payment import PaymentTransaction, PaidListingSlot


router = APIRouter(prefix="/payments", tags=["Payments"])

MAX_PAID_LISTING_SLOTS = 10


class CreatePaymentRequest(BaseModel):
    quantity: int = Field(ge=1, le=MAX_PAID_LISTING_SLOTS)
    idempotency_key: str = Field(min_length=8, max_length=100)


def payment_response(payment: PaymentTransaction):
    return {
        "id": payment.id,
        "amount": payment.amount,
        "quantity": payment.quantity,
        "currency": payment.currency,
        "purpose": payment.purpose,
        "status": payment.status,
        "reference": payment.reference,
        "created_at": payment.created_at,
    }


def ensure_sandbox_enabled():
    if not settings.fake_payments_enabled:
        raise HTTPException(
            status_code=403,
            detail="پرداخت آزمایشی در این محیط فعال نیست.",
        )


def lock_user(db: Session, user_id: int):
    user = db.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update()
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="کاربر پیدا نشد.",
        )

    return user


def get_active_listing_count(db: Session, user_id: int) -> int:
    return db.scalar(
        select(func.count(Listing.id)).where(
            Listing.owner_id == user_id,
            Listing.status.in_(["available", "reserved"]),
        )
    ) or 0


def get_available_slot_count(db: Session, user_id: int) -> int:
    return db.scalar(
        select(func.count(PaidListingSlot.id)).where(
            PaidListingSlot.user_id == user_id,
            PaidListingSlot.status == "available",
        )
    ) or 0


def get_used_slot_count(db: Session, user_id: int) -> int:
    return db.scalar(
        select(func.count(PaidListingSlot.id)).where(
            PaidListingSlot.user_id == user_id,
            PaidListingSlot.status == "used",
        )
    ) or 0


def get_total_purchased_slot_count(db: Session, user_id: int) -> int:
    return db.scalar(
        select(func.count(PaidListingSlot.id)).where(
            PaidListingSlot.user_id == user_id,
        )
    ) or 0


def get_pending_payment(db: Session, user_id: int):
    return db.scalar(
        select(PaymentTransaction)
        .where(
            PaymentTransaction.user_id == user_id,
            PaymentTransaction.purpose == "listing_slot",
            PaymentTransaction.status == "pending",
        )
        .order_by(PaymentTransaction.id.desc())
    )


def get_pending_slot_count(
    db: Session,
    user_id: int,
    exclude_payment_id: int | None = None,
) -> int:
    query = select(
        func.coalesce(func.sum(PaymentTransaction.quantity), 0)
    ).where(
        PaymentTransaction.user_id == user_id,
        PaymentTransaction.purpose == "listing_slot",
        PaymentTransaction.status == "pending",
    )

    if exclude_payment_id is not None:
        query = query.where(
            PaymentTransaction.id != exclude_payment_id
        )

    return int(db.scalar(query) or 0)


def get_payment_slot_count(
    db: Session,
    payment_id: int,
) -> int:
    return db.scalar(
        select(func.count(PaidListingSlot.id)).where(
            PaidListingSlot.payment_id == payment_id,
        )
    ) or 0


def create_payment_slots(
    db: Session,
    payment: PaymentTransaction,
    quantity: int,
):
    slots = [
        PaidListingSlot(
            user_id=payment.user_id,
            payment_id=payment.id,
            listing_id=None,
            status="available",
        )
        for _ in range(quantity)
    ]

    db.add_all(slots)


# --------------------------------------------------
# وضعیت ظرفیت‌های آگهی
# --------------------------------------------------

@router.get("/listing-slots")
def get_listing_slots(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    active_count = get_active_listing_count(
        db,
        current_user.id,
    )

    available_slots = get_available_slot_count(
        db,
        current_user.id,
    )

    used_slots = get_used_slot_count(
        db,
        current_user.id,
    )

    total_purchased = get_total_purchased_slot_count(
        db,
        current_user.id,
    )

    pending_payment = get_pending_payment(
        db,
        current_user.id,
    )

    pending_slots = get_pending_slot_count(
        db,
        current_user.id,
    )

    free_limit = settings.FREE_LISTING_LIMIT
    max_active = free_limit + MAX_PAID_LISTING_SLOTS

    remaining_purchases = max(
        0,
        MAX_PAID_LISTING_SLOTS - total_purchased - pending_slots,
    )

    return {
        "free_limit": free_limit,
        "max_paid_slots": MAX_PAID_LISTING_SLOTS,
        "max_active_listings": max_active,
        "slot_price": settings.FAKE_LISTING_SLOT_PRICE,
        "active_listings": active_count,
        "available_paid_slots": available_slots,
        "used_paid_slots": used_slots,
        "total_purchased_slots": total_purchased,
        "pending_paid_slots": pending_slots,
        "remaining_purchases": remaining_purchases,
        "can_create_free": active_count < free_limit,
        "can_create_paid": (
            active_count >= free_limit
            and active_count < max_active
            and remaining_purchases > 0
            and settings.fake_payments_enabled
        ),
        "pending_payment": (
            payment_response(pending_payment)
            if pending_payment
            else None
        ),
        "sandbox_enabled": settings.fake_payments_enabled,
    }


# --------------------------------------------------
# ایجاد تراکنش خرید ظرفیت
# --------------------------------------------------

@router.post("/listing-slot")
def create_listing_slot_payment(
    payload: CreatePaymentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ensure_sandbox_enabled()

    try:
        lock_user(db, current_user.id)

        existing = db.scalar(
            select(PaymentTransaction).where(
                PaymentTransaction.user_id == current_user.id,
                PaymentTransaction.idempotency_key == payload.idempotency_key,
            )
        )

        if existing:
            db.commit()
            return payment_response(existing)

        # فقط یک پرداخت در انتظار برای هر کاربر
        pending_payment = get_pending_payment(
            db,
            current_user.id,
        )

        if pending_payment:
            db.commit()
            return payment_response(pending_payment)

        active_count = get_active_listing_count(
            db,
            current_user.id,
        )

        free_limit = settings.FREE_LISTING_LIMIT
        max_active = free_limit + MAX_PAID_LISTING_SLOTS

        if active_count < free_limit:
            raise HTTPException(
                status_code=409,
                detail="هنوز ظرفیت رایگان آگهی دارید.",
            )

        if active_count >= max_active:
            raise HTTPException(
                status_code=409,
                detail="به حداکثر تعداد آگهی فعال رسیده‌اید.",
            )

        total_purchased = get_total_purchased_slot_count(
            db,
            current_user.id,
        )

        remaining = MAX_PAID_LISTING_SLOTS - total_purchased

        if payload.quantity > remaining:
            raise HTTPException(
                status_code=409,
                detail=f"حداکثر {remaining} ظرفیت دیگر می‌توانید خریداری کنید.",
            )

        payment = PaymentTransaction(
            user_id=current_user.id,
            amount=(
                settings.FAKE_LISTING_SLOT_PRICE * payload.quantity
            ),
            quantity=payload.quantity,
            currency="IRT",
            purpose="listing_slot",
            status="pending",
            reference=f"TEST-{uuid4().hex}",
            idempotency_key=payload.idempotency_key,
        )

        db.add(payment)
        db.commit()
        db.refresh(payment)

        return payment_response(payment)

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="خطا در ایجاد تراکنش پرداخت.",
        )


# --------------------------------------------------
# تأیید پرداخت آزمایشی
# --------------------------------------------------

@router.post("/{transaction_id}/sandbox/success")
def simulate_payment_success(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ensure_sandbox_enabled()

    try:
        lock_user(db, current_user.id)

        payment = db.scalar(
            select(PaymentTransaction)
            .where(
                PaymentTransaction.id == transaction_id,
                PaymentTransaction.user_id == current_user.id,
            )
            .with_for_update()
        )

        if not payment:
            raise HTTPException(
                status_code=404,
                detail="تراکنش پیدا نشد.",
            )

        if payment.purpose != "listing_slot":
            raise HTTPException(
                status_code=400,
                detail="نوع تراکنش برای خرید ظرفیت آگهی نیست.",
            )

        existing_slots = get_payment_slot_count(
            db,
            payment.id,
        )

        # پرداخت موفق قبلی؛ در صورت ناقص بودن ظرفیت‌ها بازیابی کن.
        if payment.status == "succeeded":
            missing_slots = max(
                0,
                payment.quantity - existing_slots,
            )

            if missing_slots:
                total_purchased = get_total_purchased_slot_count(
                    db,
                    current_user.id,
                )

                if total_purchased + missing_slots > MAX_PAID_LISTING_SLOTS:
                    raise HTTPException(
                        status_code=409,
                        detail="امکان بازیابی ظرفیت‌ها وجود ندارد؛ سقف خرید تکمیل شده است.",
                    )

                create_payment_slots(
                    db,
                    payment,
                    missing_slots,
                )

            db.commit()
            db.refresh(payment)

            return {
                "payment": payment_response(payment),
                "slot_created": missing_slots > 0,
                "slots_created": missing_slots,
                "message": (
                    "ظرفیت‌های پرداخت قبلی بازیابی شدند."
                    if missing_slots
                    else "این پرداخت قبلاً تأیید شده است."
                ),
            }

        if payment.status != "pending":
            raise HTTPException(
                status_code=409,
                detail="این تراکنش در وضعیت قابل تأیید نیست.",
            )

        total_purchased = get_total_purchased_slot_count(
            db,
            current_user.id,
        )

        other_pending_slots = get_pending_slot_count(
            db,
            current_user.id,
            exclude_payment_id=payment.id,
        )

        if (
            total_purchased
            + payment.quantity
            + other_pending_slots
            > MAX_PAID_LISTING_SLOTS
        ):
            raise HTTPException(
                status_code=409,
                detail="سقف ۱۰ ظرفیت پولی تکمیل شده است.",
            )

        active_count = get_active_listing_count(
            db,
            current_user.id,
        )

        max_active = (
            settings.FREE_LISTING_LIMIT + MAX_PAID_LISTING_SLOTS
        )

        if active_count >= max_active:
            raise HTTPException(
                status_code=409,
                detail="به حداکثر تعداد آگهی فعال رسیده‌اید.",
            )

        create_payment_slots(
            db,
            payment,
            payment.quantity,
        )

        payment.status = "succeeded"

        db.commit()
        db.refresh(payment)

        return {
            "payment": payment_response(payment),
            "slot_created": True,
            "slots_created": payment.quantity,
            "message": (
                f"پرداخت موفق بود و {payment.quantity} ظرفیت جدید اضافه شد."
            ),
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="خطا در تأیید پرداخت آزمایشی.",
        )


# --------------------------------------------------
# ناموفق کردن پرداخت آزمایشی
# --------------------------------------------------

@router.post("/{transaction_id}/sandbox/failure")
def simulate_payment_failure(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ensure_sandbox_enabled()

    try:
        lock_user(db, current_user.id)

        payment = db.scalar(
            select(PaymentTransaction)
            .where(
                PaymentTransaction.id == transaction_id,
                PaymentTransaction.user_id == current_user.id,
            )
            .with_for_update()
        )

        if not payment:
            raise HTTPException(
                status_code=404,
                detail="تراکنش پیدا نشد.",
            )

        if payment.status != "pending":
            raise HTTPException(
                status_code=409,
                detail="این تراکنش در وضعیت قابل تغییر نیست.",
            )

        payment.status = "failed"

        db.commit()
        db.refresh(payment)

        return {
            "payment": payment_response(payment),
            "slot_created": False,
            "slots_created": 0,
            "message": "پرداخت آزمایشی ناموفق بود.",
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="خطا در ثبت نتیجه پرداخت.",
        )


# --------------------------------------------------
# تاریخچه پرداخت‌ها
# --------------------------------------------------

@router.get("/history")
def get_payment_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    payments = db.scalars(
        select(PaymentTransaction)
        .where(PaymentTransaction.user_id == current_user.id)
        .order_by(PaymentTransaction.created_at.desc())
    ).all()

    return [
        payment_response(payment)
        for payment in payments
    ]
