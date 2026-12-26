
import httpx

from mcp_server.auth import get_user_token
from mcp_server.config import COMMERCE_API_URL


async def commerce_request(
    method: str,
    path: str,
    *,
    params: dict | None = None,
    json: dict | None = None,
) -> dict:
    """Make an authenticated request to the Commerce API."""

    token = get_user_token()

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
    }

    try:
        async with httpx.AsyncClient(
            base_url=COMMERCE_API_URL,
            timeout=20.0,
        ) as client:
            response = await client.request(
                method,
                path,
                headers=headers,
                params=params,
                json=json,
            )

        response.raise_for_status()

        if response.status_code == 204:
            return {
                "success": True,
                "data": None,
            }

        try:
            data = response.json()
        except ValueError:
            return {
                "success": False,
                "error": "invalid_response",
                "message": "Commerce API returned an invalid response.",
            }

        return {
            "success": True,
            "data": data,
        }

    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code

        try:
            body = exc.response.json()
            detail = body.get("detail", "Commerce API request failed.")
        except (ValueError, AttributeError):
            detail = "Commerce API request failed."

        return {
            "success": False,
            "error": "commerce_api_error",
            "message": str(detail),
            "status_code": status_code,
        }

    except httpx.TimeoutException:
        return {
            "success": False,
            "error": "timeout",
            "message": "The Commerce API took too long to respond.",
        }

    except httpx.RequestError:
        return {
            "success": False,
            "error": "connection_error",
            "message": "Unable to connect to the Twiggy Commerce API.",
        }
