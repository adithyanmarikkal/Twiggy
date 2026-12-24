
from pydantic import BaseModel, ConfigDict
from decimal import Decimal


class RestaurantResponse(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str | None
    rating: float
    price_band: int
    is_open: bool
    min_prep_minutes: int
    distance_km: float | None = None
    delivery_eta_minutes: int | None = None

    model_config = ConfigDict(from_attributes=True)


class DishResponse(BaseModel):
    id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: Decimal
    prep_minutes: int
    rating: float

    model_config = ConfigDict(from_attributes=True)
