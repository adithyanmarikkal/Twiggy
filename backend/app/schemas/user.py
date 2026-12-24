from decimal import Decimal
from typing import Literal
from pydantic import model_validator
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from uuid import UUID
DietType = Literal["veg", "jain", "eggetarian", "nonveg"]


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=150)

    city: str | None = None
    delivery_address: str | None = None
    diet: DietType = "nonveg"
    allergens: list[str] = Field(default_factory=list)
    default_budget: Decimal = Field(default=Decimal("500"), ge=0)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    city: str | None = Field(default=None, max_length=100)
    delivery_address: str | None = Field(default=None, max_length=500)
    diet: DietType | None = None
    allergens: list[str] | None = None
    default_budget: Decimal | None = Field(default=None, ge=0)
    @model_validator(mode="after")
    def validate_non_nullable_fields(self):
        for field in (
            "full_name",
            "diet",
            "allergens",
            "default_budget",
        ):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")

        return self


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    full_name: str
    city: str | None
    delivery_address: str | None
    diet: DietType
    allergens: list[str]
    default_budget: Decimal
    is_active: bool


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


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
