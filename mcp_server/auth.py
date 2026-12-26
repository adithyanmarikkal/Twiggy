
import jwt

from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken, TokenVerifier

from mcp_server.config import JWT_ALGORITHM, JWT_SECRET_KEY


class TwiggyTokenVerifier(TokenVerifier):
    """Verify JWTs issued by the Twiggy Commerce API."""

    async def verify_token(self, token: str) -> AccessToken | None:
        try:
            payload = jwt.decode(
                token,
                JWT_SECRET_KEY,
                algorithms=[JWT_ALGORITHM],
                options={"require": ["sub", "exp"]},
            )

            user_id = payload.get("sub")

            if not user_id:
                return None

            return AccessToken(
                token=token,
                client_id="twiggy-client",
                subject=str(user_id),
                scopes=["twiggy"],
                expires_at=payload["exp"],
                claims=payload,
            )

        except (jwt.PyJWTError, KeyError, TypeError, ValueError):
            return None


def get_user_token() -> str:
    """Get the authenticated user's JWT inside an MCP tool."""

    access_token = get_access_token()

    if access_token is None:
        raise RuntimeError("Authentication required.")

    return access_token.token
