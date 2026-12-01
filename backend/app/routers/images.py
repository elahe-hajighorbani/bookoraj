
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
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


@router.post("/{listing_id}/images", status_code=201)
async def upload_book_image(
    listing_id: int,
    image_type: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if image_type not in {"cover", "page"}:
        raise HTTPException(400, "Invalid image type")

    listing = db.get(Listing, listing_id)

    if listing is None:
        raise HTTPException(404, "Listing not found")

    if listing.owner_id != current_user.id:
        raise HTTPException(403, "You do not own this listing")

    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(400, "Only JPEG, PNG and WEBP are allowed")

    content = await file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "Image must be 5 MB or smaller")

    if not content:
        raise HTTPException(400, "Empty file")

    filename = f"{uuid4().hex}{ALLOWED_TYPES[file.content_type]}"
    file_path = UPLOAD_DIR / filename

    try:
        file_path.write_bytes(content)

        image = BookImage(
            listing_id=listing_id,
            image_url=f"/uploads/books/{filename}",
            image_type=image_type,
        )

        db.add(image)
        db.commit()
        db.refresh(image)

        return {
            "id": image.id,
            "listing_id": image.listing_id,
            "image_type": image.image_type,
            "image_url": image.image_url,
        }

    except Exception:
        db.rollback()
        file_path.unlink(missing_ok=True)
        raise HTTPException(500, "Could not upload image")
    finally:
        await file.close()
