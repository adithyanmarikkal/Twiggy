
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import get_current_user
from app.models.cart import Cart, CartItem
from app.models.dish import Dish
from app.models.restaurant import Restaurant
from app.models.user import User
from app.schemas.cart import (
    CartItemCreate,
    CartItemUpdate,
    CartItemResponse,
    CartResponse,
)
from app.services.cart import get_or_create_cart
from app.services.restaurant import get_eligible_dish_filters

router = APIRouter(
    prefix="/api/cart",
    tags=["Cart"],
)


def build_cart_response(db: Session, cart: Cart) -> CartResponse:
    rows = db.execute(
        select(CartItem, Dish)
        .join(Dish, CartItem.dish_id == Dish.id)
        .where(CartItem.cart_id == cart.id)
        .order_by(CartItem.created_at)
    ).all()

    items = []
    subtotal = Decimal("0.00")
    item_count = 0

    for cart_item, dish in rows:
        unit_price = Decimal(str(cart_item.price_at_add))
        line_total = unit_price * cart_item.quantity

        items.append(
            CartItemResponse(
                id=cart_item.id,
                dish_id=dish.id,
                restaurant_id=dish.restaurant_id,
                name=dish.name,
                veg_type=dish.veg_type,
                quantity=cart_item.quantity,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

        subtotal += line_total
        item_count += cart_item.quantity

    return CartResponse(
        cart_id=cart.id,
        items=items,
        item_count=item_count,
        subtotal=subtotal,
    )


def get_owned_cart(db: Session, user: User) -> Cart:
    return get_or_create_cart(db, user)


def get_eligible_dish(
    db: Session,
    dish_id: str,
    user: User,
) -> Dish:
    filters = get_eligible_dish_filters(
        user.diet,
        user.allergens,
    )

    dish = db.scalar(
        select(Dish).where(
            Dish.id == dish_id,
            *filters,
        )
    )

    if dish is None:
        # Do not reveal whether an incompatible dish exists.
        raise HTTPException(
            status_code=404,
            detail="Dish not found or not compatible with your food preferences",
        )

    restaurant = db.get(Restaurant, dish.restaurant_id)

    if restaurant is None:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found",
        )

    if not restaurant.is_open:
        raise HTTPException(
            status_code=409,
            detail="This restaurant is currently closed",
        )

    return dish


# 1. ADD ITEM TO CART
@router.post(
    "/items",
    response_model=CartResponse,
    status_code=status.HTTP_200_OK,
)
def add_cart_item(
    item_data: CartItemCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = get_owned_cart(db, current_user)

    dish = get_eligible_dish(
        db,
        item_data.dish_id,
        current_user,
    )

    # Keep the cart restricted to one restaurant.
    existing_restaurant_ids = db.scalars(
        select(Dish.restaurant_id)
        .join(CartItem, CartItem.dish_id == Dish.id)
        .where(CartItem.cart_id == cart.id)
        .distinct()
    ).all()

    if (
        existing_restaurant_ids
        and dish.restaurant_id not in existing_restaurant_ids
    ):
        raise HTTPException(
            status_code=409,
            detail="Your cart already contains items from another restaurant. Clear your cart first.",
        )

    cart_item = db.scalar(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.dish_id == dish.id,
        )
    )

    if cart_item:
        if cart_item.quantity + item_data.quantity > 99:
            raise HTTPException(
                status_code=400,
                detail="Maximum quantity per dish is 99",
            )

        cart_item.quantity += item_data.quantity

    else:
        cart_item = CartItem(
            cart_id=cart.id,
            dish_id=dish.id,
            quantity=item_data.quantity,
            price_at_add=dish.price,
        )
        db.add(cart_item)

    db.commit()
    db.refresh(cart)

    return build_cart_response(db, cart)


# 2. VIEW CART
@router.get("", response_model=CartResponse)
def view_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = get_owned_cart(db, current_user)

    return build_cart_response(db, cart)


# 3. UPDATE ITEM QUANTITY
@router.patch(
    "/items/{item_id}",
    response_model=CartResponse,
)
def update_cart_item(
    item_id: UUID,
    item_data: CartItemUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = get_owned_cart(db, current_user)

    cart_item = db.scalar(
        select(CartItem).where(
            CartItem.id == item_id,
            CartItem.cart_id == cart.id,
        )
    )

    if cart_item is None:
        raise HTTPException(
            status_code=404,
            detail="Cart item not found",
        )

    cart_item.quantity = item_data.quantity

    db.commit()
    db.refresh(cart)

    return build_cart_response(db, cart)


# 4. REMOVE ONE ITEM
@router.delete(
    "/items/{item_id}",
    response_model=CartResponse,
)
def remove_cart_item(
    item_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = get_owned_cart(db, current_user)

    cart_item = db.scalar(
        select(CartItem).where(
            CartItem.id == item_id,
            CartItem.cart_id == cart.id,
        )
    )

    if cart_item is None:
        raise HTTPException(
            status_code=404,
            detail="Cart item not found",
        )

    db.delete(cart_item)
    db.commit()

    return build_cart_response(db, cart)


# 5. CLEAR CART
@router.delete("", response_model=CartResponse)
def clear_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = get_owned_cart(db, current_user)

    db.execute(
        delete(CartItem).where(
            CartItem.cart_id == cart.id
        )
    )

    db.commit()

    return build_cart_response(db, cart)
