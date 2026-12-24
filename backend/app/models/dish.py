
from sqlalchemy import (
    String,
    Integer,
    Boolean,
    Float,
    Numeric,
    ForeignKey,
    CheckConstraint,
    Index,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Dish(Base):
    __tablename__ = "dishes"

    id: Mapped[str] = mapped_column(
        String(10),
        primary_key=True,
    )

    restaurant_id: Mapped[str] = mapped_column(
        String(10),
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    veg_type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        index=True,
    )

    jain_friendly: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
    )

    spice_level: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    allergens: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
    )

    price: Mapped[float] = mapped_column(
        Numeric(10, 2),
        nullable=False,
    )

    prep_minutes: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    rating: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    restaurant: Mapped["Restaurant"] = relationship(
        back_populates="dishes",
    )

    __table_args__ = (
        CheckConstraint(
            "spice_level >= 0 AND spice_level <= 5",
            name="ck_dish_spice_level",
        ),
        CheckConstraint(
            "veg_type IN ('veg', 'egg', 'nonveg')",
            name="ck_dish_veg_type",
        ),
        CheckConstraint(
            "price >= 0",
            name="ck_dish_price",
        ),
        CheckConstraint(
            "prep_minutes >= 0",
            name="ck_dish_prep_minutes",
        ),
        Index(
            "ix_dish_restaurant_veg_price",
            "restaurant_id",
            "veg_type",
            "price",
        ),
    )
