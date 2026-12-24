
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_admin_user
from app.models.user import User


router = APIRouter(
    prefix="/admin/users",
    tags=["Admin Users"],
)


@router.get("")
def get_admin_users(
    q: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    filters = []

    if q and q.strip():
        search = f"%{q.strip()}%"
        filters.append(
            or_(
                User.full_name.ilike(search),
                User.phone_number.ilike(search),
                User.student_number.ilike(search),
            )
        )

    if is_active is not None:
        filters.append(User.is_active == is_active)

    count_query = (
        select(func.count(User.id))
        .where(*filters)
    )

    total = db.scalar(count_query) or 0

    users_query = (
        select(User)
        .where(*filters)
        .order_by(User.created_at.desc())
        .offset(offset)
        .limit(limit)
    )

    users = db.scalars(users_query).all()

    return {
        "items": [
            {
                "id": user.id,
                "full_name": user.full_name,
                "phone_number": user.phone_number,
                "student_number": user.student_number,
                "is_active": user.is_active,
                "is_admin": user.is_admin,
                "created_at": user.created_at,
                "last_seen_at": user.last_seen_at,
            }
            for user in users
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }
