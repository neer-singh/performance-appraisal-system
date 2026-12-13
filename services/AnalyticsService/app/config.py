from typing import Self

from pydantic import model_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_env: str = "Development"
    internal_gateway_secret: str = "dev-gateway-secret-change-in-prod"
    org_db_dsn: str = "postgresql://postgres:postgres_dev_only@localhost:5432/org_db"
    appraisal_db_dsn: str = "postgresql://postgres:postgres_dev_only@localhost:5432/appraisal_db"
    people_analytics_budget_guideline_percent: float = 8.0

    model_config = {"env_prefix": "", "case_sensitive": False}

    @model_validator(mode="after")
    def validate_production_secret(self) -> Self:
        if self.app_env.casefold() != "development" and (
            len(self.internal_gateway_secret) < 32
            or self.internal_gateway_secret.casefold() == "dev-gateway-secret-change-in-prod"
            or "replace_with" in self.internal_gateway_secret.casefold()
        ):
            raise ValueError(
                "A non-default INTERNAL_GATEWAY_SECRET of at least 32 characters is required outside Development."
            )
        return self


settings = Settings()
