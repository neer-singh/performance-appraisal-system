import hmac
from fastapi import Header, HTTPException, status
from app.config import settings



class ActorContext:
    def __init__(self, user_id: str, permissions: set[str]):
        self.user_id = user_id
        self.permissions = permissions

    @property
    def is_admin(self) -> bool:
        """Holds the organisation-wide analytics key (sees everyone, not just their own reports)."""
        return "analytics.org" in self.permissions


def verify_internal_gateway(
    x_internal_gateway_secret: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
    x_user_permissions: str | None = Header(default=None),
) -> ActorContext:
    if not x_internal_gateway_secret or not hmac.compare_digest(
        x_internal_gateway_secret, settings.internal_gateway_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid internal gateway secret.",
        )

    if not x_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authenticated user context.",
        )

    permissions = {p.strip() for p in (x_user_permissions or "").split(",") if p.strip()}
    if "analytics.read" not in permissions:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view analytics.",
        )

    return ActorContext(user_id=x_user_id, permissions=permissions)
