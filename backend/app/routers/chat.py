from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
)
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import exists, select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.conversation import Conversation
from app.models.request import BookRequest
from app.models.chat_message import ChatMessage
from app.models.chat_attachment import ChatAttachment
from app.models.chat_message_hidden import ChatMessageHidden
from app.models.listing import Listing
from app.models.chat_message_report import ChatMessageReport
from app.models.book import Book
from app.models.user import User


router = APIRouter(prefix="/chat", tags=["Chat"])

DELETE_FOR_EVERYONE_MINUTES = 15

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads" / "chat"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_IMAGE_SIZE = 5 * 1024 * 1024
MAX_VOICE_SIZE = 10 * 1024 * 1024

IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

VOICE_TYPES = {
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/mp4": ".m4a",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
}


class ChatMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    reply_to_id: int | None = None


class ChatMessageUpdate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)

class ChatMessageReportCreate(BaseModel):
    reason: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=1000)

def get_accessible_conversation(
    conversation_id: int,
    db: Session,
    current_user: User,
):
    conversation = db.scalar(
        select(Conversation).where(
            Conversation.id == conversation_id
        )
    )

    if conversation is None:
        raise HTTPException(404, "Conversation not found")

    if current_user.id not in (
        conversation.participant_1_id,
        conversation.participant_2_id,
    ):
        raise HTTPException(403, "You cannot access this conversation")

    return conversation


def get_conversation_message(
    conversation_id: int,
    message_id: int,
    db: Session,
):
    message = db.scalar(
        select(ChatMessage).where(
            ChatMessage.id == message_id,
            ChatMessage.conversation_id == conversation_id,
        )
    )

    if message is None:
        raise HTTPException(404, "Message not found")

    return message


def hidden_by_current_user_condition(user_id: int):
    return ~exists().where(
        ChatMessageHidden.message_id == ChatMessage.id,
        ChatMessageHidden.user_id == user_id,
    )


def enum_value(value):
    return value.value if hasattr(value, "value") else value


def attachment_response(attachment: ChatAttachment):
    return {
        "id": attachment.id,
        "file_type": attachment.file_type,
        "original_filename": attachment.original_filename,
        "mime_type": attachment.mime_type,
        "size_bytes": attachment.size_bytes,
        "duration_seconds": attachment.duration_seconds,
        "url": f"/chat/attachments/{attachment.id}",
        "created_at": attachment.created_at,
    }


def message_response(message: ChatMessage):
    reply = None

    if message.reply_to is not None:
        reply = {
            "id": message.reply_to.id,
            "sender_name": message.reply_to.sender.full_name,
            "content": message.reply_to.content,
            "message_type": message.reply_to.message_type,
            "deleted_at": message.reply_to.deleted_at,
        }

    return {
        "id": message.id,
        "conversation_id": message.conversation_id,
        "request_id": message.request_id,
        "sender_id": message.sender_id,
        "sender_name": message.sender.full_name,
        "content": message.content,
        "message_type": message.message_type,
        "reply_to_id": message.reply_to_id,
        "reply_to": reply,
        "attachments": [
            attachment_response(item)
            for item in message.attachments
        ],
        "created_at": message.created_at,
        "edited_at": message.edited_at,
        "deleted_at": message.deleted_at,
        "read_at": message.read_at,
    }


def conversation_response(
    conversation: Conversation,
    db: Session,
    current_user: User,
):
    other_user_id = (
        conversation.participant_2_id
        if conversation.participant_1_id == current_user.id
        else conversation.participant_1_id
    )

    other_user = db.get(User, other_user_id)

    last_message = db.scalar(
        select(ChatMessage)
        .where(
            ChatMessage.conversation_id == conversation.id,
            hidden_by_current_user_condition(current_user.id),
        )
        .order_by(
            ChatMessage.created_at.desc(),
            ChatMessage.id.desc(),
        )
        .limit(1)
    )

    related_requests = db.execute(
        select(BookRequest, Listing, Book)
        .join(Listing, BookRequest.listing_id == Listing.id)
        .join(Book, Listing.book_id == Book.id)
        .where(BookRequest.conversation_id == conversation.id)
        .order_by(BookRequest.created_at.desc())
    ).all()

    listings = []

    for request, listing, book in related_requests:
        listings.append({
            "request_id": request.id,
            "listing_id": listing.id,
            "title": book.title,
            "author": book.author,
            "listing_type": enum_value(listing.listing_type),
            "listing_status": enum_value(listing.status),
            "request_status": enum_value(request.status),
            "created_at": request.created_at,
        })

    return {
        "id": conversation.id,
        "created_at": conversation.created_at,
        "other_user": {
            "id": other_user.id,
            "full_name": other_user.full_name,
        },
        "listings": listings,
        "last_message": (
            message_response(last_message)
            if last_message
            else None
        ),
    }


def validate_file_signature(
    file_bytes: bytes,
    mime_type: str,
    file_type: str,
):
    if file_type == "image":
        if mime_type == "image/jpeg":
            return file_bytes.startswith(b"\xff\xd8\xff")
        if mime_type == "image/png":
            return file_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        if mime_type == "image/webp":
            return (
                len(file_bytes) >= 12
                and file_bytes[:4] == b"RIFF"
                and file_bytes[8:12] == b"WEBP"
            )

    if file_type == "voice":
        if mime_type == "audio/webm":
            return file_bytes.startswith(b"\x1a\x45\xdf\xa3")
        if mime_type == "audio/ogg":
            return file_bytes.startswith(b"OggS")
        if mime_type == "audio/wav":
            return (
                len(file_bytes) >= 12
                and file_bytes[:4] == b"RIFF"
                and file_bytes[8:12] == b"WAVE"
            )
        if mime_type == "audio/x-wav":
            return (
                len(file_bytes) >= 12
                and file_bytes[:4] == b"RIFF"
                and file_bytes[8:12] == b"WAVE"
            )
        if mime_type == "audio/mp4":
            return len(file_bytes) >= 12 and file_bytes[4:8] == b"ftyp"

    return False


@router.get("/conversations")
def get_conversations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conversations = db.scalars(
        select(Conversation)
        .where(
            (Conversation.participant_1_id == current_user.id)
            | (Conversation.participant_2_id == current_user.id)
        )
        .order_by(Conversation.created_at.desc())
    ).all()

    return {
        "items": [
            conversation_response(conversation, db, current_user)
            for conversation in conversations
        ]
    }


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conversation = get_accessible_conversation(
        conversation_id, db, current_user
    )

    return conversation_response(conversation, db, current_user)


@router.get("/conversations/{conversation_id}/messages")
def get_chat_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    get_accessible_conversation(conversation_id, db, current_user)

    messages = db.scalars(
        select(ChatMessage)
        .where(
            ChatMessage.conversation_id == conversation_id,
            hidden_by_current_user_condition(current_user.id),
        )
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .offset(offset)
        .limit(limit)
    ).all()

    return {"items": [message_response(message) for message in messages]}

@router.post(
    "/conversations/{conversation_id}/messages/{message_id}/reports",
    status_code=201,
)
def report_chat_message(
    conversation_id: int,
    message_id: int,
    data: ChatMessageReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_accessible_conversation(
        conversation_id, db, current_user
    )

    message = get_conversation_message(
        conversation_id, message_id, db
    )

    if message.sender_id == current_user.id:
        raise HTTPException(
            400,
            "You cannot report your own message",
        )

    existing_report = db.scalar(
        select(ChatMessageReport).where(
            ChatMessageReport.message_id == message_id,
            ChatMessageReport.reporter_id == current_user.id,
        )
    )

    if existing_report is not None:
        raise HTTPException(
            409,
            "You have already reported this message",
        )

    reason = data.reason.strip()
    description = (
        data.description.strip()
        if data.description
        else None
    )

    if not reason:
        raise HTTPException(422, "Report reason is required")

    report = ChatMessageReport(
        message_id=message_id,
        reporter_id=current_user.id,
        reason=reason,
        description=description or None,
        status="pending",
    )

    db.add(report)
    db.commit()
    db.refresh(report)

    return {
        "message": "Report submitted successfully",
        "report": {
            "id": report.id,
            "message_id": report.message_id,
            "reason": report.reason,
            "description": report.description,
            "status": report.status,
            "created_at": report.created_at,
        },
    }


@router.post("/conversations/{conversation_id}/read")
def mark_conversation_as_read(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_accessible_conversation(conversation_id, db, current_user)

    now = datetime.now(timezone.utc)

    result = db.execute(
        update(ChatMessage)
        .where(
            ChatMessage.conversation_id == conversation_id,
            ChatMessage.sender_id != current_user.id,
            ChatMessage.read_at.is_(None),
        )
        .values(read_at=now)
    )

    db.commit()

    return {
        "message": "Conversation marked as read",
        "updated_count": result.rowcount,
        "read_at": now,
    }


@router.post(
    "/conversations/{conversation_id}/messages",
    status_code=201,
)
def send_chat_message(
    conversation_id: int,
    data: ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_accessible_conversation(conversation_id, db, current_user)

    content = data.content.strip()

    if not content:
        raise HTTPException(422, "Message cannot be empty")

    if data.reply_to_id is not None:
        reply_message = get_conversation_message(
            conversation_id, data.reply_to_id, db
        )

        if reply_message.deleted_at is not None:
            raise HTTPException(400, "Cannot reply to a deleted message")

    message = ChatMessage(
        conversation_id=conversation_id,
        request_id=None,
        sender_id=current_user.id,
        content=content,
        message_type="text",
        reply_to_id=data.reply_to_id,
    )

    db.add(message)
    db.commit()
    db.refresh(message)

    return message_response(message)


@router.post(
    "/conversations/{conversation_id}/attachments",
    status_code=201,
)
async def upload_chat_attachment(
    conversation_id: int,
    file_type: str = Form(...),
    content: str | None = Form(default=None),
    file: UploadFile = File(...),
    reply_to_id: int | None = Form(default=None),
    duration_seconds: int | None = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_accessible_conversation(conversation_id, db, current_user)

    if file_type not in ("image", "voice"):
        raise HTTPException(400, "Invalid attachment type")

    if reply_to_id is not None:
        reply_message = get_conversation_message(
            conversation_id, reply_to_id, db
        )
        if reply_message.deleted_at is not None:
            raise HTTPException(400, "Cannot reply to a deleted message")

    allowed_types = IMAGE_TYPES if file_type == "image" else VOICE_TYPES
    max_size = MAX_IMAGE_SIZE if file_type == "image" else MAX_VOICE_SIZE

    mime_type = (file.content_type or "").lower().split(";")[0].strip()

    if mime_type not in allowed_types:
        raise HTTPException(400, "Unsupported file type")

    caption = (content or "").strip()

    if len(caption) > 2000:
        raise HTTPException(400, "Message is too long")

    if duration_seconds is not None:
        if file_type != "voice" or not 1 <= duration_seconds <= 300:
            raise HTTPException(400, "Invalid voice duration")

    file_bytes = await file.read(max_size + 1)

    try:
        if not file_bytes:
            raise HTTPException(400, "Empty file")

        if len(file_bytes) > max_size:
            raise HTTPException(413, "File is too large")

        if not validate_file_signature(file_bytes, mime_type, file_type):
            raise HTTPException(400, "File content does not match its type")

        extension = allowed_types[mime_type]
        filename = f"{uuid4().hex}{extension}"
        file_path = UPLOAD_DIR / filename

        safe_original_name = Path(file.filename or "attachment").name[:255]

        message = ChatMessage(
            conversation_id=conversation_id,
            request_id=None,
            sender_id=current_user.id,
            content=caption or None,
            message_type=file_type,
            reply_to_id=reply_to_id,
        )

        db.add(message)
        db.flush()

        attachment = ChatAttachment(
            message_id=message.id,
            file_type=file_type,
            storage_key=filename,
            original_filename=safe_original_name,
            mime_type=mime_type,
            size_bytes=len(file_bytes),
            duration_seconds=duration_seconds,
        )

        db.add(attachment)

        file_path.write_bytes(file_bytes)

        try:
            db.commit()
            db.refresh(message)
        except Exception:
            db.rollback()
            file_path.unlink(missing_ok=True)
            raise

        return message_response(message)

    finally:
        await file.close()


@router.get("/attachments/{attachment_id}")
def get_chat_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attachment = db.get(ChatAttachment, attachment_id)

    if attachment is None:
        raise HTTPException(404, "Attachment not found")

    message = db.get(ChatMessage, attachment.message_id)

    if message is None or message.deleted_at is not None:
        raise HTTPException(404, "Attachment not found")

    get_accessible_conversation(
        message.conversation_id, db, current_user
    )

    hidden = db.scalar(
        select(ChatMessageHidden).where(
            ChatMessageHidden.message_id == message.id,
            ChatMessageHidden.user_id == current_user.id,
        )
    )

    if hidden is not None:
        raise HTTPException(404, "Attachment not found")

    file_path = UPLOAD_DIR / attachment.storage_key

    if not file_path.is_file():
        raise HTTPException(404, "File not found")

    return FileResponse(
        path=file_path,
        media_type=attachment.mime_type,
        filename=attachment.original_filename,
        content_disposition_type="inline",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.patch(
    "/conversations/{conversation_id}/messages/{message_id}"
)
def edit_chat_message(
    conversation_id: int,
    message_id: int,
    data: ChatMessageUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_accessible_conversation(conversation_id, db, current_user)

    message = get_conversation_message(
        conversation_id, message_id, db
    )

    if message.sender_id != current_user.id:
        raise HTTPException(403, "You can only edit your own messages")

    if message.deleted_at is not None:
        raise HTTPException(400, "Deleted messages cannot be edited")

    if message.message_type != "text":
        raise HTTPException(400, "Only text messages can be edited")

    content = data.content.strip()

    if not content:
        raise HTTPException(422, "Message cannot be empty")

    message.content = content
    message.edited_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(message)

    return message_response(message)


@router.delete(
    "/conversations/{conversation_id}/messages/{message_id}"
)
def delete_chat_message(
    conversation_id: int,
    message_id: int,
    scope: str = Query(default="me"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_accessible_conversation(conversation_id, db, current_user)

    message = get_conversation_message(
        conversation_id, message_id, db
    )

    if scope not in ("me", "everyone"):
        raise HTTPException(422, "Invalid delete scope")

    if scope == "everyone":
        if message.sender_id != current_user.id:
            raise HTTPException(
                403,
                "You can only delete your own message for everyone",
            )

        if message.deleted_at is not None:
            raise HTTPException(400, "Message is already deleted")

        created_at = message.created_at

        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)

        now = datetime.now(timezone.utc)

        if now - created_at > timedelta(
            minutes=DELETE_FOR_EVERYONE_MINUTES
        ):
            raise HTTPException(
                400,
                "The 15-minute deletion period has expired",
            )

        stored_files = [
            UPLOAD_DIR / item.storage_key
            for item in message.attachments
        ]

        message.deleted_at = now
        message.content = None
        message.attachments.clear()

        db.commit()

        for stored_file in stored_files:
            stored_file.unlink(missing_ok=True)

        return {
            "message": "Message deleted for everyone",
            "message_id": message.id,
            "scope": "everyone",
        }

    existing_hidden_record = db.scalar(
        select(ChatMessageHidden).where(
            ChatMessageHidden.message_id == message.id,
            ChatMessageHidden.user_id == current_user.id,
        )
    )

    if existing_hidden_record is None:
        db.add(
            ChatMessageHidden(
                message_id=message.id,
                user_id=current_user.id,
            )
        )
        db.commit()

    return {
        "message": "Message hidden for you",
        "message_id": message.id,
        "scope": "me",
    }
