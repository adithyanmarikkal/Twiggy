
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db

from app.dependencies.auth import get_current_user
from app.models.restaurant import Restaurant
from app.models.user import User
from app.schemas.restaurant import (
    RestaurantResponse,
    DishResponse,
)
from app.services.restaurant import (
    search_restaurants,
    get_restaurant_menu,
    calculate_distance_km,
    calculate_delivery_eta,
)

router = APIRouter(
    prefix="/api/restaurants",
    tags=["Restaurants"],
)


# 1. SEARCH RESTAURANTS
@router.get("", response_model=list[RestaurantResponse])
def discover_restaurants(
    city: str | None = None,
    cuisine: str | None = None,
    min_rating: float | None = Query(default=None, ge=0, le=5),
    max_price_band: int | None = Query(default=None, ge=1, le=4),
    is_open: bool | None = None,
    veg_only: bool = False,
    delivery_lat: float | None = Query(default=None, ge=-90, le=90),
    delivery_lng: float | None = Query(default=None, ge=-180, le=180),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if (delivery_lat is None) != (delivery_lng is None):
        raise HTTPException(
            status_code=400,
            detail="Provide both delivery_lat and delivery_lng",
        )

    selected_city = city or current_user.city

    if not selected_city:
        raise HTTPException(
            status_code=400,
            detail="Please provide a city or update your profile",
        )

    results = search_restaurants(
        db=db,
        city=selected_city,
        diet=current_user.diet,
        allergens=current_user.allergens,
        cuisine=cuisine,
        min_rating=min_rating,
        max_price_band=max_price_band,
        is_open=is_open,
        veg_only=veg_only,
    )

    restaurants = []

    for restaurant, min_prep_minutes in results:
        distance_km = None
        eta = None

        if delivery_lat is not None and delivery_lng is not None:
            distance_km = calculate_distance_km(
                restaurant.lat,
                restaurant.lng,
                delivery_lat,
                delivery_lng,
            )

            eta = calculate_delivery_eta(
                min_prep_minutes,
                distance_km,
            )

        restaurants.append(
            RestaurantResponse(
                id=restaurant.id,
                name=restaurant.name,
                city=restaurant.city,
                cuisine=restaurant.cuisine,
                description=restaurant.description,
                rating=restaurant.rating,
                price_band=restaurant.price_band,
                is_open=restaurant.is_open,
                min_prep_minutes=min_prep_minutes,
                distance_km=(
                    round(distance_km, 2)
                    if distance_km is not None
                    else None
                ),
                delivery_eta_minutes=eta,
            )
        )

    return restaurants


# 2. GET RESTAURANT MENU
@router.get(
    "/{restaurant_id}/menu",
    response_model=list[DishResponse],
)
def restaurant_menu(
    restaurant_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    restaurant = db.get(Restaurant, restaurant_id)

    if restaurant is None:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found",
        )

    dishes = get_restaurant_menu(
        db=db,
        restaurant_id=restaurant_id,
        diet=current_user.diet,
        allergens=current_user.allergens,
    )

    return dishes
