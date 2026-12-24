
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class OrderPreviewItem(BaseModel):
    dish_id: str
    dish_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class OrderPreviewResponse(BaseModel):
    confirmation_id: UUID
    expires_at: datetime
    restaurant_id: str
    restaurant_name: str
    items: list[OrderPreviewItem]
    item_count: int
    subtotal: Decimal
    requires_additional_confirmation: bool
    message: str


class PlaceOrderRequest(BaseModel):
    confirmation_id: UUID
    high_value_confirmed: bool = False


class OrderItemResponse(BaseModel):
    id: UUID
    dish_id: str
    dish_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal

    model_config = ConfigDict(from_attributes=True)


class OrderResponse(BaseModel):
    id: UUID
    restaurant_id: str
    status: str
    total_amount: Decimal
    delivery_address: str
    placed_at: datetime
    updated_at: datetime
    delivered_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class OrderDetailResponse(OrderResponse):
    items: list[OrderItemResponse]
