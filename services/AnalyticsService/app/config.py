from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    internal_gateway_secret: str = "dev-gateway-secret-change-in-prod"
    org_db_dsn: str = "postgresql://postgres:postgres_dev_only@localhost:5432/org_db"
    appraisal_db_dsn: str = "postgresql://postgres:postgres_dev_only@localhost:5432/appraisal_db"
    people_analytics_budget_guideline_percent: float = 8.0

    model_config = {"env_prefix": "", "case_sensitive": False}


settings = Settings()
