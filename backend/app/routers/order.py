
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import get_current_user
from app.models.cart import CartItem
from app.models.order import Order, OrderItem, OrderConfirmation
from app.models.user import User
from app.schemas.order import (
    OrderPreviewResponse,
    OrderPreviewItem,
    PlaceOrderRequest,
    OrderResponse,
    OrderDetailResponse,
    OrderItemResponse,
)
from app.services.order import prepare_cart_for_order


router = APIRouter(
    prefix="/api/orders",
    tags=["Orders"],
)

ORDER_STATUSES = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
]


def get_owned_order(
    db: Session,
    order_id: UUID,
    user: User,
) -> Order:
    order = db.scalar(
        select(Order).where(
            Order.id == order_id,
            Order.user_id == user.id,
        )
    )

    if order is None:
        raise HTTPException(
            status_code=404,
            detail="Order not found",
        )

    return order


def build_order_detail(
    db: Session,
    order: Order,
) -> OrderDetailResponse:
    items = db.scalars(
        select(OrderItem).where(
            OrderItem.order_id == order.id
        )
    ).all()

    return OrderDetailResponse(
        id=order.id,
        restaurant_id=order.restaurant_id,
        status=order.status,
        total_amount=order.total_amount,
        delivery_address=order.delivery_address,
        placed_at=order.placed_at,
        updated_at=order.updated_at,
        delivered_at=order.delivered_at,
        items=[
            OrderItemResponse.model_validate(item)
            for item in items
        ],
    )


# 1. PREVIEW ORDER
@router.post(
    "/preview",
    response_model=OrderPreviewResponse,
)
def preview_order(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.delivery_address:
        raise HTTPException(
            status_code=400,
            detail="Please add a delivery address to your profile before ordering",
        )

    prepared = prepare_cart_for_order(db, current_user)

    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    confirmation = OrderConfirmation(
        user_id=current_user.id,
        restaurant_id=prepared["restaurant"].id,
        cart_snapshot=prepared["snapshot"],
        total_amount=prepared["subtotal"],
        expires_at=expires_at,
        used=False,
    )

    db.add(confirmation)
    db.commit()
    db.refresh(confirmation)

    requires_extra_confirmation = (
        prepared["subtotal"] > 2000
    )

    message = (
        "This order exceeds ₹2,000. Explicitly confirm the high-value order before placing it."
        if requires_extra_confirmation
        else "Review your order and confirm to place it."
    )

    return OrderPreviewResponse(
        confirmation_id=confirmation.id,
        expires_at=confirmation.expires_at,
        restaurant_id=prepared["restaurant"].id,
        restaurant_name=prepared["restaurant"].name,
        items=[
            OrderPreviewItem(**item)
            for item in prepared["items"]
        ],
        item_count=prepared["item_count"],
        subtotal=prepared["subtotal"],
        requires_additional_confirmation=requires_extra_confirmation,
        message=message,
    )


# 2. PLACE ORDER
@router.post(
    "",
    response_model=OrderDetailResponse,
    status_code=status.HTTP_201_CREATED,
)
def place_order(
    request: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Lock the confirmation row to prevent simultaneous reuse.
    confirmation = db.scalar(
        select(OrderConfirmation)
        .where(
            OrderConfirmation.id == request.confirmation_id,
            OrderConfirmation.user_id == current_user.id,
        )
        .with_for_update()
    )

    if confirmation is None:
        raise HTTPException(
            status_code=404,
            detail="Order confirmation not found",
        )

    if confirmation.used:
        raise HTTPException(
            status_code=409,
            detail="This confirmation has already been used",
        )

    now = datetime.now(timezone.utc)

    if confirmation.expires_at <= now:
        raise HTTPException(
            status_code=409,
            detail="Order confirmation has expired. Please preview your cart again.",
        )

    if (
        confirmation.total_amount > 2000
        and not request.high_value_confirmed
    ):
        raise HTTPException(
            status_code=400,
            detail="Explicit high-value order confirmation is required",
        )

    if not current_user.delivery_address:
        raise HTTPException(
            status_code=400,
            detail="Please add a delivery address",
        )

    # Revalidate the cart and its current contents.
    prepared = prepare_cart_for_order(db, current_user)

    if prepared["snapshot"] != confirmation.cart_snapshot:
        raise HTTPException(
            status_code=409,
            detail="Your cart changed after preview. Please preview the order again.",
        )

    if prepared["subtotal"] != confirmation.total_amount:
        raise HTTPException(
            status_code=409,
            detail="Order total changed. Please preview the order again.",
        )

    if prepared["restaurant"].id != confirmation.restaurant_id:
        raise HTTPException(
            status_code=409,
            detail="Restaurant changed. Please preview the order again.",
        )

    order = Order(
        user_id=current_user.id,
        restaurant_id=prepared["restaurant"].id,
        status="PLACED",
        total_amount=prepared["subtotal"],
        delivery_address=current_user.delivery_address,
    )

    db.add(order)
    db.flush()

    for item in prepared["items"]:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_id=item["dish_id"],
                dish_name=item["dish_name"],
                quantity=item["quantity"],
                unit_price=item["unit_price"],
                line_total=item["line_total"],
            )
        )

    confirmation.used = True

    # Clear the cart only after successful order creation.
    db.execute(
        delete(CartItem).where(
            CartItem.cart_id == prepared["cart"].id
        )
    )

    db.commit()
    db.refresh(order)

    return build_order_detail(db, order)


# 3. LIST USER ORDERS
@router.get(
    "",
    response_model=list[OrderResponse],
)
def list_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    orders = db.scalars(
        select(Order)
        .where(Order.user_id == current_user.id)
        .order_by(Order.placed_at.desc())
    ).all()

    return orders


# 4. GET ORDER DETAILS
@router.get(
    "/{order_id}",
    response_model=OrderDetailResponse,
)
def get_order_details(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = get_owned_order(db, order_id, current_user)

    return build_order_detail(db, order)


# 5. TRACK ORDER
@router.get(
    "/{order_id}/track",
    response_model=dict,
)
def track_order(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = get_owned_order(db, order_id, current_user)

    return {
        "order_id": str(order.id),
        "status": order.status,
        "placed_at": order.placed_at,
        "updated_at": order.updated_at,
        "delivered_at": order.delivered_at,
        "is_delivered": order.status == "DELIVERED",
    }


# 6. DEMO STATUS SIMULATOR
@router.post(
    "/{order_id}/simulate-next",
    response_model=OrderResponse,
)
def simulate_next_status(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = get_owned_order(db, order_id, current_user)

    if order.status == "DELIVERED":
        raise HTTPException(
            status_code=409,
            detail="Order is already delivered",
        )

    current_index = ORDER_STATUSES.index(order.status)
    order.status = ORDER_STATUSES[current_index + 1]

    now = datetime.now(timezone.utc)
    order.updated_at = now

    if order.status == "DELIVERED":
        order.delivered_at = now

    db.commit()
    db.refresh(order)

    return order
