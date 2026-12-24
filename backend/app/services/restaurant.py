
from math import radians, sin, cos, asin, sqrt

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.restaurant import Restaurant
from app.models.dish import Dish


def get_eligible_dish_filters(diet: str, allergens: list[str]):
    """
    Build SQL conditions for dishes compatible
    with the user's diet and allergen restrictions.
    """

    filters = []

    if diet == "veg":
        filters.append(Dish.veg_type == "veg")

    elif diet == "jain":
        filters.extend([
            Dish.veg_type == "veg",
            Dish.jain_friendly.is_(True),
        ])

    elif diet == "eggetarian":
        filters.append(
            Dish.veg_type.in_(["veg", "egg"])
        )

    # nonveg allows all dish types

    for allergen in allergens:
        filters.append(
            ~Dish.allergens.contains([allergen])
        )

    return filters


def calculate_distance_km(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    """Calculate distance using the Haversine formula."""

    lat1, lon1, lat2, lon2 = map(
        radians,
        [lat1, lon1, lat2, lon2],
    )

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        sin(dlat / 2) ** 2
        + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    )

    c = 2 * asin(sqrt(a))

    return 6371 * c


def calculate_delivery_eta(
    prep_minutes: int,
    distance_km: float,
) -> int:
    """
    Estimate delivery time.

    Assumption: average delivery speed of 25 km/h
    plus 5 minutes for handoff/dispatch.
    """

    travel_minutes = (distance_km / 25) * 60

    return prep_minutes + round(travel_minutes) + 5


def search_restaurants(
    db: Session,
    city: str,
    diet: str,
    allergens: list[str],
    cuisine: str | None = None,
    min_rating: float | None = None,
    max_price_band: int | None = None,
    is_open: bool | None = None,
    veg_only: bool = False,
):
    dish_filters = get_eligible_dish_filters(
        diet,
        allergens,
    )

    if veg_only:
        dish_filters.append(Dish.veg_type == "veg")

    eligible_dishes = (
        select(
            Dish.restaurant_id.label("restaurant_id"),
            func.min(Dish.prep_minutes).label("min_prep_minutes"),
        )
        .where(*dish_filters)
        .group_by(Dish.restaurant_id)
        .subquery()
    )

    query = (
        select(
            Restaurant,
            eligible_dishes.c.min_prep_minutes,
        )
        .join(
            eligible_dishes,
            Restaurant.id == eligible_dishes.c.restaurant_id,
        )
        .where(func.lower(Restaurant.city) == city.lower())
    )

    if cuisine:
        query = query.where(
            func.lower(Restaurant.cuisine).contains(cuisine.lower())
        )

    if min_rating is not None:
        query = query.where(Restaurant.rating >= min_rating)

    if max_price_band is not None:
        query = query.where(
            Restaurant.price_band <= max_price_band
        )

    if is_open is not None:
        query = query.where(Restaurant.is_open == is_open)

    return db.execute(
        query.order_by(Restaurant.rating.desc())
    ).all()


def get_restaurant_menu(
    db: Session,
    restaurant_id: str,
    diet: str,
    allergens: list[str],
):
    filters = get_eligible_dish_filters(
        diet,
        allergens,
    )

    query = (
        select(Dish)
        .where(
            Dish.restaurant_id == restaurant_id,
            *filters,
        )
        .order_by(Dish.rating.desc())
    )

    return db.scalars(query).all()
