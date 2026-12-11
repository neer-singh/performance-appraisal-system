import hmac
from fastapi import Header, HTTPException, status
from app.config import settings

ALLOWED_ANALYTICS_ROLES = {"Admin", "HR", "Manager"}


class ActorContext:
    def __init__(self, user_id: str, roles: set[str]):
        self.user_id = user_id
        self.roles = roles

    @property
    def is_admin(self) -> bool:
        return bool(self.roles.intersection({"Admin", "HR"}))


def verify_internal_gateway(
    x_internal_gateway_secret: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
    x_user_roles: str | None = Header(default=None),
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

    roles = {r.strip() for r in (x_user_roles or "").split(",") if r.strip()}
    if not roles.intersection(ALLOWED_ANALYTICS_ROLES):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Analytics requires Admin, HR, or Manager role.",
        )

    return ActorContext(user_id=x_user_id, roles=roles)
