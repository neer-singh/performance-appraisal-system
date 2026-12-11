from fastapi import Depends, FastAPI, Query
from app.analytics import fetch_and_compute_goals_summary, fetch_and_compute_people_analytics
from app.config import settings
from app.security import ActorContext, verify_internal_gateway

app = FastAPI(title="Appraisal Analytics Service (Internal Only)", version="1.0.0")


@app.get("/health")
def health():
    return {"status": "healthy", "service": "AnalyticsService"}


@app.get("/internal/analytics/goals-summary")
def get_goals_summary(
    cycleId: str = Query(..., min_length=1),
    actor: ActorContext = Depends(verify_internal_gateway),
):
    return fetch_and_compute_goals_summary(
        cycle_id=cycleId,
        actor_id=actor.user_id,
        is_hr=actor.is_admin,
        org_dsn=settings.org_db_dsn,
        appraisal_dsn=settings.appraisal_db_dsn,
    )


@app.get("/internal/analytics/people-summary")
def get_people_analytics(
    cycleId: str = Query(..., min_length=1),
    actor: ActorContext = Depends(verify_internal_gateway),
):
    return fetch_and_compute_people_analytics(
        cycle_id=cycleId,
        actor_id=actor.user_id,
        is_admin=actor.is_admin,
        org_dsn=settings.org_db_dsn,
        appraisal_dsn=settings.appraisal_db_dsn,
        budget_guideline_percent=settings.people_analytics_budget_guideline_percent,
    )
