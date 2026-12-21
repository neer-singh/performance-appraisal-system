import sys
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from app.analytics import (
    _compensation_budget,
    _manager_calibration,
    _pip_completion,
    _rating_distribution,
    compute_goals_summary,
    compute_people_analytics,
    fetch_and_compute_goals_summary,
    fetch_and_compute_people_analytics,
)
from app.main import app
from app.config import Settings, settings
from app.security import ActorContext, verify_internal_gateway

client = TestClient(app)


def _install_fake_psycopg(monkeypatch, org_rows, app_results=(), cycle_budget=None):
    executed = []

    class Cursor:
        def __init__(self, results):
            self.results = iter(results)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, query, params):
            executed.append((query, params))

        def fetchall(self):
            return next(self.results)

        def fetchone(self):
            return None if cycle_budget is None else (cycle_budget,)

    class Connection:
        def __init__(self, results):
            self.db_cursor = Cursor(results)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def cursor(self):
            return self.db_cursor

    def connect(dsn):
        return Connection([org_rows] if dsn == "org" else app_results)

    monkeypatch.setitem(sys.modules, "psycopg", SimpleNamespace(connect=connect))
    return executed


def test_health_open():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"


@pytest.mark.parametrize("secret", ["dev-gateway-secret-change-in-prod", "DEV-GATEWAY-SECRET-CHANGE-IN-PROD"])
def test_production_settings_reject_default_internal_secret(secret):
    with pytest.raises(ValidationError, match="INTERNAL_GATEWAY_SECRET"):
        Settings(app_env="Production", internal_gateway_secret=secret)


def test_production_settings_accept_strong_internal_secret():
    configured = Settings(app_env="Production", internal_gateway_secret="a" * 32)
    assert configured.internal_gateway_secret == "a" * 32


def test_production_settings_reject_placeholder_internal_secret():
    with pytest.raises(ValidationError, match="INTERNAL_GATEWAY_SECRET"):
        Settings(app_env="Production", internal_gateway_secret="REPLACE_WITH_" + "x" * 30)


def test_rejects_missing_gateway_secret():
    resp = client.get(
        "/internal/analytics/goals-summary?cycleId=33333333-3333-3333-3333-333333333301",
        headers={"X-User-Id": "u1", "X-User-Permissions": "analytics.read,analytics.org"},
    )
    assert resp.status_code == 401


def test_rejects_invalid_secret_and_missing_user_context():
    verify_args = {
        "x_internal_gateway_secret": "wrong",
        "x_user_id": "u1",
        "x_user_permissions": "analytics.read,analytics.org",
    }
    with pytest.raises(HTTPException) as exc:
        verify_internal_gateway(**verify_args)
    assert exc.value.status_code == 401

    verify_args["x_internal_gateway_secret"] = settings.internal_gateway_secret
    verify_args["x_user_id"] = None
    with pytest.raises(HTTPException) as exc:
        verify_internal_gateway(**verify_args)
    assert exc.value.status_code == 401


def test_security_role_parsing_and_actor_admin_context():
    with pytest.raises(HTTPException) as exc:
        verify_internal_gateway(
            settings.internal_gateway_secret, "u1", " , goals.read, "
        )
    assert exc.value.status_code == 403

    manager = verify_internal_gateway(
        settings.internal_gateway_secret, "m1", " , analytics.read, "
    )
    assert manager.user_id == "m1"
    assert manager.permissions == {"analytics.read"}
    assert manager.is_admin is False
    assert ActorContext("hr", {"analytics.read", "analytics.org"}).is_admin is True


def test_rejects_employee_role():
    resp = client.get(
        "/internal/analytics/goals-summary?cycleId=33333333-3333-3333-3333-333333333301",
        headers={
            "X-Internal-Gateway-Secret": settings.internal_gateway_secret,
            "X-User-Id": "u1",
            "X-User-Permissions": "goals.read",
        },
    )
    assert resp.status_code == 403


def test_compute_goals_summary_funnel_and_departments():
    snapshots = [
        {"employee_id": "e1", "department_name": "Engineering"},
        {"employee_id": "e2", "department_name": "Engineering"},
        {"employee_id": "e3", "department_name": "Engineering"},
        {"employee_id": "e4", "department_name": "Product"},
    ]
    plans = [
        {"id": "p1", "employee_id": "e1", "status": "Approved"},
        {"id": "p2", "employee_id": "e2", "status": "Submitted"},
        {"id": "p3", "employee_id": "e3", "status": "Draft"},
    ]
    kras = [
        {"goal_plan_id": "p1", "weightage": 60.0},
        {"goal_plan_id": "p1", "weightage": 40.0},
        {"goal_plan_id": "p2", "weightage": 100.0},
        {"goal_plan_id": "p3", "weightage": 75.0},
    ]

    result = compute_goals_summary(snapshots, plans, kras)
    assert result["totalEmployees"] == 4
    assert result["submittedOrApprovedCount"] == 2
    assert result["approvedOrLockedCount"] == 1
    assert result["completionRatePct"] == 50.0
    assert result["weightageCompliantCount"] == 2
    assert result["avgKrasPerEmployee"] == 1.33

    funnel = {item["status"]: item["count"] for item in result["statusFunnel"]}
    assert funnel["Approved"] == 1
    assert funnel["Submitted"] == 1
    assert funnel["Draft"] == 1
    assert funnel["NotStarted"] == 1

    depts = {d["departmentName"]: d for d in result["departmentProgress"]}
    assert depts["Engineering"]["total"] == 3
    assert depts["Engineering"]["submittedOrApproved"] == 2
    assert depts["Engineering"]["completionPct"] == 66.7
    assert depts["Product"]["total"] == 1
    assert depts["Product"]["completionPct"] == 0.0


def test_compute_goals_summary_empty_and_without_plans_or_kras():
    empty = compute_goals_summary([], [], [])
    assert empty["totalEmployees"] == 0
    assert empty["completionRatePct"] == 0.0
    assert len(empty["statusFunnel"]) == 6
    assert empty["departmentProgress"] == []

    summary = compute_goals_summary(
        [{"employee_id": "e1", "department_name": "Ops"}], [], []
    )
    assert summary["totalEmployees"] == 1
    assert summary["statusFunnel"][0] == {"status": "NotStarted", "count": 1}
    assert summary["avgKrasPerEmployee"] == 0.0
    assert summary["meanWeightage"] == 0.0
    assert summary["departmentProgress"][0]["completionPct"] == 0.0


def test_fetch_goals_summary_admin_path_and_kra_query(monkeypatch):
    executed = _install_fake_psycopg(
        monkeypatch,
        [("e1", "Engineering", "m1", None)],
        [[("p1", "e1", "Submitted")], [("p1", 60.0), ("p1", 40.0)]],
    )
    result = fetch_and_compute_goals_summary("cycle", "hr", True, "org", "app")
    assert result["totalEmployees"] == 1
    assert result["submittedOrApprovedCount"] == 1
    assert result["weightageCompliantCount"] == 1
    assert "WITH RECURSIVE" not in executed[0][0]
    assert executed[0][1] == ("cycle", "hr")
    assert "FROM kras" in executed[2][0]
    assert executed[2][1] == (["p1"],)


def test_fetch_goals_summary_manager_and_empty_plan_paths(monkeypatch):
    executed = _install_fake_psycopg(
        monkeypatch,
        [("e1", "Engineering", "manager", None)],
        [[]],
    )
    result = fetch_and_compute_goals_summary("cycle", "manager", False, "org", "app")
    assert result["totalEmployees"] == 1
    assert result["statusFunnel"][0]["count"] == 1
    assert "WITH RECURSIVE" in executed[0][0]
    assert executed[0][1] == ("cycle", "manager", "manager", "cycle", "manager")
    assert len(executed) == 2


def test_fetch_goals_summary_returns_early_without_snapshots(monkeypatch):
    executed = _install_fake_psycopg(monkeypatch, [])
    result = fetch_and_compute_goals_summary("cycle", "manager", False, "org", "app")
    assert result["totalEmployees"] == 0
    assert len(executed) == 1


def test_admin_role_passes_auth_guard_with_mocked_fetch(monkeypatch):
    def fake_fetch(cycle_id, actor_id, is_hr, org_dsn, appraisal_dsn):
        return {
            "totalEmployees": 2,
            "completionRatePct": 100.0,
            "submittedOrApprovedCount": 2,
            "approvedOrLockedCount": 2,
            "avgKrasPerEmployee": 3.0,
            "meanWeightage": 100.0,
            "weightageCompliantCount": 2,
            "statusFunnel": [],
            "departmentProgress": [],
        }

    monkeypatch.setattr("app.main.fetch_and_compute_goals_summary", fake_fetch)

    resp = client.get(
        "/internal/analytics/goals-summary?cycleId=33333333-3333-3333-3333-333333333301",
        headers={
            "X-Internal-Gateway-Secret": settings.internal_gateway_secret,
            "X-User-Id": "admin-1",
            "X-User-Permissions": "analytics.read,analytics.org",
        },
    )
    assert resp.status_code == 200
    assert resp.json()["totalEmployees"] == 2


def test_people_analytics_handles_low_samples_and_aggregates_without_identifiers():
    snapshots = [{"employee_id": f"e{i}"} for i in range(15)]
    manager_ratings = []
    for manager, score in (("m1", 2), ("m2", 3), ("m3", 5)):
        manager_ratings.extend(
            {"employee_id": f"e{i}", "reviewer_id": manager, "score": score}
            for i in range(5)
        )
    manager_ratings.append(
        {"employee_id": "e1", "reviewer_id": "under-sampled", "score": 5}
    )
    result = compute_people_analytics(
        snapshots,
        [{"employee_id": "e1", "composite_score": 4.7},
         {"employee_id": "e2", "composite_score": None}],
        manager_ratings,
        [{"status": "Completed"}, {"status": "Active"}],
        [{"status": "Approved", "increment_percent": 4.0},
         {"status": "PendingAdmin", "increment_percent": 2.0},
         {"status": "Rejected", "increment_percent": 10.0}],
        actor_id="m1",
        is_admin=False,
        budget_guideline_percent=8.0,
    )

    calibration = result["managerCalibration"]
    assert calibration["managerCount"] == 4
    assert calibration["eligibleManagerCount"] == 3
    assert calibration["actorLeniencyZScore"] < 0
    assert calibration["actorSeverityZScore"] > 0
    assert calibration["actorSampleCount"] == 5
    assert result["ratingDistribution"]["sampleSize"] == 1
    assert result["ratingDistribution"]["bands"][4]["count"] == 1
    assert result["pipCompletion"]["completionPct"] == 50.0
    assert result["compensationBudget"]["reservedIncrementPercentPoints"] == 6.0
    assert result["compensationBudget"]["utilizationPct"] == 5.0
    serialized = str(result)
    assert "m1" not in serialized
    assert "under-sampled" not in serialized
    assert "e1" not in serialized


def test_people_analytics_returns_null_z_scores_when_comparison_is_not_possible():
    result = compute_people_analytics(
        [{"employee_id": "e1"}],
        [{"composite_score": None}],
        [{"employee_id": "e1", "reviewer_id": "manager", "score": 4}] * 5,
        [],
        [],
        actor_id="manager",
        is_admin=False,
    )
    assert result["managerCalibration"]["actorLeniencyZScore"] is None
    assert result["managerCalibration"]["actorSeverityZScore"] is None
    assert result["ratingDistribution"]["sampleSize"] == 0
    assert result["compensationBudget"]["utilizationPct"] == 0.0


def test_people_analytics_empty_snapshot_short_circuit():
    result = compute_people_analytics([], [], [], [], [], "admin", True)
    assert result["employeeCount"] == 0
    assert result["managerCalibration"]["anonymizedManagerZScores"] == []
    assert result["ratingDistribution"]["sampleSize"] == 0
    assert result["pipCompletion"]["completionPct"] == 0.0
    assert result["compensationBudget"]["utilizationPct"] is None


def test_manager_calibration_filters_invalid_data_and_anonymizes_admin_results():
    ratings = [
        {"reviewer_id": "bad", "employee_id": "e1", "score": "not-a-number"},
        {"reviewer_id": "bad", "employee_id": "e1", "score": 6},
        {"reviewer_id": None, "employee_id": "e1", "score": 3},
        {"reviewer_id": "bad", "employee_id": None, "score": 3},
    ]
    manager_ratings = [
        {"reviewer_id": manager, "employee_id": f"{manager}-{i}", "score": score}
        for manager, score in (("m1", 2), ("m2", 4))
        for i in range(5)
    ]
    admin = _manager_calibration(ratings + manager_ratings, "m1", True)
    assert admin["managerCount"] == 2
    assert admin["eligibleManagerCount"] == 2
    assert admin["meanLeniencyZScore"] == 0.0
    assert admin["actorLeniencyZScore"] is None
    assert admin["actorSampleCount"] is None
    assert admin["anonymizedManagerZScores"] == [
        {"leniencyZScore": -1.0, "severityZScore": 1.0, "employeeSampleCount": 5},
        {"leniencyZScore": 1.0, "severityZScore": -1.0, "employeeSampleCount": 5},
    ]


def test_rating_pip_and_compensation_edge_cases():
    distribution = _rating_distribution(
        [
            {"composite_score": None},
            {"composite_score": "bad"},
            {"composite_score": 0.99},
            {"composite_score": 1.49},
            {"composite_score": 1.5},
            {"composite_score": 5.9},
        ]
    )
    assert distribution["sampleSize"] == 2
    assert distribution["bands"][0]["count"] == 1
    assert distribution["bands"][1]["count"] == 1
    assert distribution["bands"][4]["count"] == 0

    pip = _pip_completion(
        [{"status": "Completed"}, {"status": ""}, {"status": "Active"},
         {"status": "Completed"}]
    )
    assert pip["planCount"] == 3
    assert pip["completedCount"] == 2
    assert pip["statusCounts"] == {"Active": 1, "Completed": 2}
    assert _pip_completion([{"status": None}])["completionPct"] == 0.0

    budget = _compensation_budget(
        [
            {"status": "Approved", "increment_percent": "4"},
            {"status": "PendingManager", "increment_percent": 2},
            {"status": "PendingAdmin", "increment_percent": 3},
            {"status": "Rejected", "increment_percent": 100},
            {"status": "Approved", "increment_percent": "bad"},
            {"status": "Approved", "increment_percent": -1},
            {"status": "Approved", "increment_percent": float("inf")},
            {"status": "Approved", "increment_percent": None},
        ],
        2,
        float("nan"),
    )
    assert budget["budgetGuidelinePercentPerEmployee"] == 0.0
    assert budget["budgetCapacityPercentPoints"] == 0.0
    assert budget["reservedIncrementPercentPoints"] == 9.0
    assert budget["approvedIncrementPercentPoints"] == 4.0
    assert budget["pendingIncrementPercentPoints"] == 5.0
    assert budget["utilizationPct"] is None
    assert _compensation_budget([], 1, -3)["budgetGuidelinePercentPerEmployee"] == 0.0
    assert _compensation_budget([], 1, 8)["utilizationPct"] == 0.0


def test_fetch_people_analytics_admin_path_and_aggregates(monkeypatch):
    executed = _install_fake_psycopg(
        monkeypatch,
        [("e1", "Engineering", "m1", "m2")],
        [
            [("e1", 4.0)],
            [("e1", "m1", "L1", 4)],
            [("Completed",)],
            [("Approved", 3.0)],
        ],
    )
    result = fetch_and_compute_people_analytics(
        "cycle", "admin", True, "org", "app", 10.0
    )
    assert result["employeeCount"] == 1
    assert result["ratingDistribution"]["sampleSize"] == 1
    assert result["pipCompletion"]["completedCount"] == 1
    assert result["compensationBudget"]["budgetCapacityPercentPoints"] == 10.0
    assert "WITH RECURSIVE" not in executed[0][0]
    assert "IncrementBudgetPercent" in executed[1][0]
    assert len(executed) == 6


def test_fetch_people_analytics_manager_empty_scope(monkeypatch):
    executed = _install_fake_psycopg(monkeypatch, [])
    result = fetch_and_compute_people_analytics(
        "cycle", "manager", False, "org", "app"
    )
    assert result["employeeCount"] == 0
    assert "WITH RECURSIVE" in executed[0][0]
    assert len(executed) == 2


def test_fetch_people_analytics_uses_the_cycle_budget(monkeypatch):
    _install_fake_psycopg(
        monkeypatch,
        [("e1", "Engineering", "m1", "m2")],
        [[], [], [], [("Approved", 3.0)]],
        cycle_budget=6.0,
    )
    budget = fetch_and_compute_people_analytics("cycle", "admin", True, "org", "app", 10.0)["compensationBudget"]
    assert budget["budgetGuidelinePercentPerEmployee"] == 6.0
    assert budget["utilizationPct"] == 50.0


def test_people_analytics_endpoint_requires_auth_and_returns_aggregates(monkeypatch):
    def fake_fetch(cycle_id, actor_id, is_admin, org_dsn, appraisal_dsn, budget_guideline_percent):
        return {"employeeCount": 0, "managerCalibration": {}, "ratingDistribution": {},
                "pipCompletion": {}, "compensationBudget": {}}

    monkeypatch.setattr("app.main.fetch_and_compute_people_analytics", fake_fetch)
    unauthorized = client.get(
        "/internal/analytics/people-summary?cycleId=cycle",
        headers={"X-User-Id": "manager", "X-User-Permissions": "analytics.read"},
    )
    assert unauthorized.status_code == 401
    authorized = client.get(
        "/internal/analytics/people-summary?cycleId=cycle",
        headers={
            "X-Internal-Gateway-Secret": settings.internal_gateway_secret,
            "X-User-Id": "manager",
            "X-User-Permissions": "analytics.read",
        },
    )
    assert authorized.status_code == 200


def test_rating_by_project_hides_small_groups_and_unknown_people():
    snapshots = (
        [{"employee_id": f"a{i}", "department_name": "Alpha"} for i in range(4)]
        + [{"employee_id": f"b{i}", "department_name": "Beta"} for i in range(2)]
        + [{"employee_id": "n1"}]
    )
    reviews = (
        [{"employee_id": f"a{i}", "composite_score": 4.0} for i in range(4)]
        + [{"employee_id": f"b{i}", "composite_score": 3.0} for i in range(2)]
        + [{"employee_id": "ghost", "composite_score": 5.0}]
    )
    result = compute_people_analytics(snapshots, reviews, [], [], [], "admin", True)

    by_project = result["ratingByProject"]
    assert [p["projectName"] for p in by_project] == ["Alpha"]
    assert by_project[0]["sampleSize"] == 4
    assert by_project[0]["bands"][3]["count"] == 4
