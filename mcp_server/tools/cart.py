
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
