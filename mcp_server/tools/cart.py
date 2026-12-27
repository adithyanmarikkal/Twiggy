
from typing import Annotated

from pydantic import Field

from mcp_server.api_client import commerce_request
from mcp_server.instance import mcp


@mcp.tool()
async def add_to_cart(
    dish_id: Annotated[
        str,
        Field(description="The dish ID from the restaurant menu, for example D0001.")
    ],
    quantity: Annotated[
        int,
        Field(description="Number of portions to add.", ge=1, le=99)
    ] = 1,
) -> dict:
    """Add a dish to the authenticated user's shopping cart."""

    return await commerce_request(
        "POST",
        "/api/cart/items",
        json={
            "dish_id": dish_id,
            "quantity": quantity,
        },
    )


@mcp.tool()
async def view_cart() -> dict:
    """View the authenticated user's current shopping cart and total."""

    return await commerce_request(
        "GET",
        "/api/cart",
    )


@mcp.tool()
async def update_cart_item(
    item_id: Annotated[
        str,
        Field(description="The cart item UUID (`id` from view_cart), not the dish_id.")
    ],
    quantity: Annotated[
        int,
        Field(description="New quantity for the cart item.", ge=1, le=99)
    ],
) -> dict:
    """Update the quantity of an existing item in the authenticated user's cart."""

    return await commerce_request(
        "PATCH",
        f"/api/cart/items/{item_id}",
        json={"quantity": quantity},
    )


@mcp.tool()
async def remove_from_cart(
    item_id: Annotated[
        str,
        Field(description="The cart item UUID (`id` from view_cart), not the dish_id.")
    ],
) -> dict:
    """Remove a single item from the authenticated user's shopping cart."""

    return await commerce_request(
        "DELETE",
        f"/api/cart/items/{item_id}",
    )


@mcp.tool()
async def clear_cart() -> dict:
    """Remove all items from the authenticated user's shopping cart."""

    return await commerce_request(
        "DELETE",
        "/api/cart",
    )
