
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.orm import Session, aliased, selectinload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.chat_message import ChatMessage
from app.models.chat_message_report import ChatMessageReport
from app.models.chat_attachment import ChatAttachment


router = APIRouter(
    prefix="/admin/reports",
    tags=["Admin Reports"],
)


UPLOAD_DIR = (
    Path(__file__).resolve().parents[2] / "uploads" / "chat"
).resolve()


# ---------------------------------------------------------
# Schemas
# ---------------------------------------------------------

class ReportStatusUpdate(BaseModel):
    status: Literal["pending", "reviewed", "dismissed"]


# ---------------------------------------------------------
# Admin permission
# ---------------------------------------------------------

def require_admin(
    current_user: User = Depends(get_current_user),
):
    if not current_user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="دسترسی فقط برای مدیر مجاز است.",
        )

    return current_user


# ---------------------------------------------------------
# Helpers
# ---------------------------------------------------------

def report_to_dict(report, message, sender, reporter):
    return {
        "id": report.id,
        "message_id": message.id,
        "conversation_id": message.conversation_id,
        "message_content": message.content,
        "message_type": message.message_type,
        "message_created_at": message.created_at,
        "message_deleted_at": message.deleted_at,
        "sender": {
            "id": sender.id,
            "full_name": sender.full_name,
        },
        "reporter": {
            "id": reporter.id,
            "full_name": reporter.full_name,
        },
        "reason": report.reason,
        "description": report.description,
        "status": report.status,
        "created_at": report.created_at,
    }


def attachment_to_dict(attachment):
    return {
        "id": attachment.id,
        "file_type": attachment.file_type,
        "original_filename": attachment.original_filename,
        "mime_type": attachment.mime_type,
        "size_bytes": attachment.size_bytes,
        "duration_seconds": attachment.duration_seconds,
        "url": f"/admin/reports/attachments/{attachment.id}",
    }


def context_message_to_dict(message, reported_message_id: int):
    return {
        "id": message.id,
        "content": message.content,
        "message_type": message.message_type,
        "created_at": message.created_at,
        "deleted_at": message.deleted_at,
        "sender": {
            "id": message.sender.id,
            "full_name": message.sender.full_name,
        },
        "is_reported": message.id == reported_message_id,
        "attachments": [
            attachment_to_dict(attachment)
            for attachment in message.attachments
        ],
    }


# ---------------------------------------------------------
# GET /admin/reports
# Get reports list
# ---------------------------------------------------------

@router.get("")
def get_admin_reports(
    status: Literal["pending", "reviewed", "dismissed"] | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    Sender = aliased(User)
    Reporter = aliased(User)

    count_query = (
        select(func.count(ChatMessageReport.id))
        .join(
            ChatMessage,
            ChatMessage.id == ChatMessageReport.message_id,
        )
    )

    if status:
        count_query = count_query.where(
            ChatMessageReport.status == status
        )

    total = db.scalar(count_query) or 0

    query = (
        select(
            ChatMessageReport,
            ChatMessage,
            Sender,
            Reporter,
        )
        .join(
            ChatMessage,
            ChatMessage.id == ChatMessageReport.message_id,
        )
        .join(
            Sender,
            Sender.id == ChatMessage.sender_id,
        )
        .join(
            Reporter,
            Reporter.id == ChatMessageReport.reporter_id,
        )
    )

    if status:
        query = query.where(
            ChatMessageReport.status == status
        )

    query = (
        query
        .order_by(desc(ChatMessageReport.created_at))
        .offset(offset)
        .limit(limit)
    )

    rows = db.execute(query).all()

    items = [
        report_to_dict(report, message, sender, reporter)
        for report, message, sender, reporter in rows
    ]

    return {
        "items": items,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


# ---------------------------------------------------------
# GET /admin/reports/{report_id}/context
# Get conversation context
# ---------------------------------------------------------

@router.get("/{report_id}/context")
def get_admin_report_context(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    report = db.scalar(
        select(ChatMessageReport).where(
            ChatMessageReport.id == report_id
        )
    )

    if report is None:
        raise HTTPException(
            status_code=404,
            detail="گزارش موردنظر پیدا نشد.",
        )

    reported_message = db.scalar(
        select(ChatMessage)
        .options(
            selectinload(ChatMessage.sender),
            selectinload(ChatMessage.attachments),
        )
        .where(ChatMessage.id == report.message_id)
    )

    if reported_message is None:
        raise HTTPException(
            status_code=404,
            detail="پیام گزارش‌شده پیدا نشد.",
        )

    conversation_id = reported_message.conversation_id
    message_created_at = reported_message.created_at
    message_id = reported_message.id

    before_condition = or_(
        ChatMessage.created_at < message_created_at,
        and_(
            ChatMessage.created_at == message_created_at,
            ChatMessage.id < message_id,
        ),
    )

    after_condition = or_(
        ChatMessage.created_at > message_created_at,
        and_(
            ChatMessage.created_at == message_created_at,
            ChatMessage.id > message_id,
        ),
    )

    before_messages = db.scalars(
        select(ChatMessage)
        .options(
            selectinload(ChatMessage.sender),
            selectinload(ChatMessage.attachments),
        )
        .where(
            ChatMessage.conversation_id == conversation_id,
            before_condition,
        )
        .order_by(
            desc(ChatMessage.created_at),
            desc(ChatMessage.id),
        )
        .limit(10)
    ).all()

    after_messages = db.scalars(
        select(ChatMessage)
        .options(
            selectinload(ChatMessage.sender),
            selectinload(ChatMessage.attachments),
        )
        .where(
            ChatMessage.conversation_id == conversation_id,
            after_condition,
        )
        .order_by(
            ChatMessage.created_at,
            ChatMessage.id,
        )
        .limit(10)
    ).all()

    messages = [
        *reversed(before_messages),
        reported_message,
        *after_messages,
    ]

    return {
        "report_id": report.id,
        "messages": [
            context_message_to_dict(message, reported_message.id)
            for message in messages
        ],
    }


# ---------------------------------------------------------
# GET /admin/reports/attachments/{attachment_id}
# Download / view report conversation attachment
# ---------------------------------------------------------

@router.get("/attachments/{attachment_id}")
def get_admin_report_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    # ادمین می‌تواند پیوست هر پیام را دریافت کند.
    # محدودیت به پیام اصلی گزارش‌شده برداشته شده است.
    attachment = db.scalar(
        select(ChatAttachment).where(
            ChatAttachment.id == attachment_id
        )
    )

    if attachment is None:
        raise HTTPException(
            status_code=404,
            detail="پیوست موردنظر در دیتابیس پیدا نشد.",
        )

    file_path = (
        UPLOAD_DIR / attachment.storage_key
    ).resolve()

    # جلوگیری از دسترسی به مسیرهای خارج از پوشه آپلود
    if not file_path.is_relative_to(UPLOAD_DIR):
        raise HTTPException(
            status_code=403,
            detail="مسیر فایل معتبر نیست.",
        )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="فایل پیوست روی سرور وجود ندارد.",
        )

    return FileResponse(
        path=file_path,
        media_type=attachment.mime_type,
        filename=attachment.original_filename,
    )


# ---------------------------------------------------------
# PATCH /admin/reports/{report_id}/status
# Update report status
# ---------------------------------------------------------

@router.patch("/{report_id}/status")
def update_admin_report_status(
    report_id: int,
    payload: ReportStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    report = db.scalar(
        select(ChatMessageReport)
        .where(ChatMessageReport.id == report_id)
        .with_for_update()
    )

    if report is None:
        raise HTTPException(
            status_code=404,
            detail="گزارش موردنظر پیدا نشد.",
        )

    report.status = payload.status

    db.commit()
    db.refresh(report)

    return {
        "message": "وضعیت گزارش با موفقیت تغییر کرد.",
        "id": report.id,
        "status": report.status,
    }
