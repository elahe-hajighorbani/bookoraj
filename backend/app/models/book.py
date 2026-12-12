
from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Book(Base):
    __tablename__ = "books"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    title: Mapped[str] = mapped_column(
        String(200), nullable=False, index=True
    )

    author: Mapped[str] = mapped_column(
        String(150), nullable=False
    )

    isbn: Mapped[str] = mapped_column(
        String(20), nullable=False, index=True
    )

    publisher: Mapped[str] = mapped_column(
        String(150), nullable=False
    )

    publication_year: Mapped[int] = mapped_column(
        Integer, nullable=False
    )

    description: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    listings: Mapped[list["Listing"]] = relationship(
        back_populates="book"
    )
