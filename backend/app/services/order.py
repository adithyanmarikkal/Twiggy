
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.cart import Cart, CartItem
from app.models.dish import Dish
from app.models.restaurant import Restaurant
from app.models.user import User
from app.services.restaurant import get_eligible_dish_filters


def prepare_cart_for_order(db: Session, user: User):
    cart = db.scalar(
        select(Cart).where(Cart.user_id == user.id)
    )

    if cart is None:
        raise HTTPException(400, "Your cart is empty")

    rows = db.execute(
        select(CartItem, Dish)
        .join(Dish, CartItem.dish_id == Dish.id)
        .where(CartItem.cart_id == cart.id)
        .order_by(Dish.id)
    ).all()

    if not rows:
        raise HTTPException(400, "Your cart is empty")

    restaurant_ids = {
        dish.restaurant_id for _, dish in rows
    }

    if len(restaurant_ids) != 1:
        raise HTTPException(
            409,
            "All cart items must belong to one restaurant",
        )

    restaurant_id = next(iter(restaurant_ids))
    restaurant = db.get(Restaurant, restaurant_id)

    if restaurant is None or not restaurant.is_open:
        raise HTTPException(
            409,
            "Restaurant is closed or unavailable",
        )

    eligible_filters = get_eligible_dish_filters(
        user.diet,
        user.allergens,
    )

    items = []
    snapshot = []
    subtotal = Decimal("0.00")
    item_count = 0

    for cart_item, dish in rows:
        # Recheck dietary and allergen rules at order time.
        from sqlalchemy import select as sql_select

        eligible = db.scalar(
            sql_select(Dish.id).where(
                Dish.id == dish.id,
                *eligible_filters,
            )
        )

        if eligible is None:
            raise HTTPException(
                409,
                f"{dish.name} is no longer compatible with your food preferences",
            )

        current_price = Decimal(str(dish.price))
        cart_price = Decimal(str(cart_item.price_at_add))

        if current_price != cart_price:
            raise HTTPException(
                409,
                f"The price of {dish.name} has changed. Please remove and add it again.",
            )

        line_total = current_price * cart_item.quantity

        items.append({
            "dish_id": dish.id,
            "dish_name": dish.name,
            "quantity": cart_item.quantity,
            "unit_price": current_price,
            "line_total": line_total,
        })

        snapshot.append({
            "dish_id": dish.id,
            "quantity": cart_item.quantity,
            "unit_price": str(current_price),
        })

        subtotal += line_total
        item_count += cart_item.quantity

    return {
        "cart": cart,
        "restaurant": restaurant,
        "items": items,
        "snapshot": snapshot,
        "subtotal": subtotal,
        "item_count": item_count,
    }
