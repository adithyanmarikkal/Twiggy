
import httpx

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from genie.app.config import COMMERCE_API_URL


security = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """
    Validate the user's JWT through the Commerce API
    and retrieve their profile.
    """

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    token = credentials.credentials

    try:
        async with httpx.AsyncClient(
            base_url=COMMERCE_API_URL,
            timeout=10.0,
        ) as client:

            response = await client.get(
                "/api/auth/me",
                headers={
                    "Authorization": f"Bearer {token}"
                },
            )

        if response.status_code == 401:
            raise HTTPException(
                status_code=401,
                detail="Invalid or expired token.",
            )

        response.raise_for_status()

        return {
            "token": token,
            "profile": response.json(),
        }

    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Commerce API is unavailable.",
        )

    except httpx.HTTPStatusError:
        raise HTTPException(
            status_code=502,
            detail="Unable to retrieve user profile.",
        )
