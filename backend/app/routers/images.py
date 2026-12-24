
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.listing import Listing
from app.models.book_image import BookImage
from app.models.user import User


router = APIRouter(prefix="/listings", tags=["Book Images"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads" / "books"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 5 * 1024 * 1024

ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def validate_image(content: bytes, content_type: str) -> None:
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(400, "Only JPEG, PNG and WEBP are allowed")

    if not content:
        raise HTTPException(400, "Empty file")

    if content_type == "image/jpeg":
        valid = content.startswith(b"\xff\xd8\xff")
    elif content_type == "image/png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")
    else:
        valid = (
            len(content) >= 12
            and content[:4] == b"RIFF"
            and content[8:12] == b"WEBP"
        )

    if not valid:
        raise HTTPException(400, "Invalid image file")


async def read_image(file: UploadFile) -> bytes:
    content = await file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "Image must be 5 MB or smaller")

    validate_image(content, file.content_type or "")

    return content


def check_listing_owner(
    db: Session,
    listing_id: int,
    current_user: User,
) -> Listing:
    listing = db.get(Listing, listing_id)

    if listing is None:
        raise HTTPException(404, "Listing not found")

    if listing.owner_id != current_user.id:
        raise HTTPException(403, "You do not own this listing")

    return listing


def image_response(image: BookImage):
    return {
        "id": image.id,
        "listing_id": image.listing_id,
        "image_type": image.image_type,
        "image_url": image.image_url,
        "sort_order": image.sort_order,
    }


@router.post("/{listing_id}/images/batch", status_code=201)
async def upload_book_images(
    listing_id: int,
    cover: UploadFile = File(...),
    pages: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    saved_paths: list[Path] = []
    files = [cover, *pages]

    try:
        check_listing_owner(db, listing_id, current_user)

        if len(pages) != 2:
            raise HTTPException(
                400,
                "Exactly two page images are required",
            )

        existing_count = db.scalar(
            select(func.count(BookImage.id)).where(
                BookImage.listing_id == listing_id
            )
        ) or 0

        if existing_count:
            raise HTTPException(
                409,
                "Images have already been uploaded for this listing",
            )

        contents = []

        for file in files:
            contents.append(await read_image(file))

        image_data = [
            ("cover", contents[0], 0, cover.content_type),
            ("page", contents[1], 1, pages[0].content_type),
            ("page", contents[2], 2, pages[1].content_type),
        ]

        created_images = []

        for image_type, content, sort_order, content_type in image_data:
            filename = f"{uuid4().hex}{ALLOWED_TYPES[content_type]}"
            file_path = UPLOAD_DIR / filename

            file_path.write_bytes(content)
            saved_paths.append(file_path)

            image = BookImage(
                listing_id=listing_id,
                image_url=f"/uploads/books/{filename}",
                image_type=image_type,
                sort_order=sort_order,
            )

            db.add(image)
            created_images.append(image)

        db.commit()

        for image in created_images:
            db.refresh(image)

        return [image_response(image) for image in created_images]

    except HTTPException:
        db.rollback()

        for path in saved_paths:
            path.unlink(missing_ok=True)

        raise

    except Exception:
        db.rollback()

        for path in saved_paths:
            path.unlink(missing_ok=True)

        raise HTTPException(500, "Could not upload image")

    finally:
        for file in files:
            await file.close()


@router.post("/{listing_id}/images", status_code=201)
async def upload_book_image(
    listing_id: int,
    image_type: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    file_path = None

    try:
        check_listing_owner(db, listing_id, current_user)

        if image_type not in {"cover", "page"}:
            raise HTTPException(400, "Invalid image type")

        existing_count = db.scalar(
            select(func.count(BookImage.id)).where(
                BookImage.listing_id == listing_id,
                BookImage.image_type == image_type,
            )
        ) or 0

        maximum = 1 if image_type == "cover" else 2

        if existing_count >= maximum:
            raise HTTPException(
                409,
                "Maximum number of images for this type has been reached",
            )

        content = await read_image(file)

        filename = f"{uuid4().hex}{ALLOWED_TYPES[file.content_type]}"
        file_path = UPLOAD_DIR / filename
        file_path.write_bytes(content)

        image = BookImage(
            listing_id=listing_id,
            image_url=f"/uploads/books/{filename}",
            image_type=image_type,
            sort_order=existing_count,
        )

        db.add(image)
        db.commit()
        db.refresh(image)

        return image_response(image)

    except HTTPException:
        db.rollback()

        if file_path:
            file_path.unlink(missing_ok=True)

        raise

    except Exception:
        db.rollback()

        if file_path:
            file_path.unlink(missing_ok=True)

        raise HTTPException(500, "Could not upload image")

    finally:
        await file.close()
