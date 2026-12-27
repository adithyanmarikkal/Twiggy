
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class EvalProfile(BaseModel):
    diet: Literal["veg", "jain", "eggetarian", "nonveg"]
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(min_length=1, max_length=100)
    budget: Decimal = Field(default=Decimal("500"), ge=0)


class EvalTokenRequest(BaseModel):
    profile: EvalProfile


class EvalTokenResponse(BaseModel):
    token: str
