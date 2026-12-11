from fastapi.testclient import TestClient
from app.analytics import compute_goals_summary, compute_people_analytics
from app.main import app
from app.config import settings

client = TestClient(app)


def test_health_open():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"


def test_rejects_missing_gateway_secret():
    resp = client.get(
        "/internal/analytics/goals-summary?cycleId=33333333-3333-3333-3333-333333333301",
        headers={"X-User-Id": "u1", "X-User-Roles": "HR"},
    )
    assert resp.status_code == 401


def test_rejects_employee_role():
    resp = client.get(
        "/internal/analytics/goals-summary?cycleId=33333333-3333-3333-3333-333333333301",
        headers={
            "X-Internal-Gateway-Secret": settings.internal_gateway_secret,
            "X-User-Id": "u1",
            "X-User-Roles": "Employee",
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
            "X-User-Roles": "Admin",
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


def test_people_analytics_endpoint_requires_auth_and_returns_aggregates(monkeypatch):
    def fake_fetch(cycle_id, actor_id, is_admin, org_dsn, appraisal_dsn, budget_guideline_percent):
        return {"employeeCount": 0, "managerCalibration": {}, "ratingDistribution": {},
                "pipCompletion": {}, "compensationBudget": {}}

    monkeypatch.setattr("app.main.fetch_and_compute_people_analytics", fake_fetch)
    unauthorized = client.get(
        "/internal/analytics/people-summary?cycleId=cycle",
        headers={"X-User-Id": "manager", "X-User-Roles": "Manager"},
    )
    assert unauthorized.status_code == 401
    authorized = client.get(
        "/internal/analytics/people-summary?cycleId=cycle",
        headers={
            "X-Internal-Gateway-Secret": settings.internal_gateway_secret,
            "X-User-Id": "manager",
            "X-User-Roles": "Manager",
        },
    )
    assert authorized.status_code == 200
