
import uuid

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.cart import Cart
from app.models.user import User


def get_or_create_cart(db: Session, user: User) -> Cart:
    """
    Get the user's cart, creating it if it doesn't exist.

    PostgreSQL ON CONFLICT prevents duplicate carts
    if two requests arrive at nearly the same time.
    """

    db.execute(
        pg_insert(Cart)
        .values(
            id=uuid.uuid4(),
            user_id=user.id,
        )
        .on_conflict_do_nothing(
            index_elements=[Cart.user_id]
        )
    )

    cart = db.scalar(
        select(Cart).where(Cart.user_id == user.id)
    )

    return cart
