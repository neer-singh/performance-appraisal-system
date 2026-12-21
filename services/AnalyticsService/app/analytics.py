import math
from typing import Any
import polars as pl
from scipy import stats

RATING_GUIDELINE = {1: 5.0, 2: 15.0, 3: 60.0, 4: 15.0, 5: 5.0}
MANAGER_MINIMUM_EMPLOYEES = 5
PROJECT_MINIMUM_RATED = 3

STATUS_ORDER = [
    "NotStarted",
    "Draft",
    "Submitted",
    "ChangesRequested",
    "Approved",
    "Locked",
]


def compute_goals_summary(
    snapshots: list[dict[str, Any]],
    plans: list[dict[str, Any]],
    kras: list[dict[str, Any]],
) -> dict[str, Any]:
    if not snapshots:
        return {
            "totalEmployees": 0,
            "completionRatePct": 0.0,
            "submittedOrApprovedCount": 0,
            "approvedOrLockedCount": 0,
            "avgKrasPerEmployee": 0.0,
            "meanWeightage": 0.0,
            "weightageCompliantCount": 0,
            "statusFunnel": [{"status": s, "count": 0} for s in STATUS_ORDER],
            "departmentProgress": [],
        }

    snap_df = pl.DataFrame(snapshots).unique(subset=["employee_id"])

    if plans:
        plan_df = pl.DataFrame(plans).select(["id", "employee_id", "status"])
    else:
        plan_df = pl.DataFrame(
            schema={"id": pl.Utf8, "employee_id": pl.Utf8, "status": pl.Utf8}
        )

    if kras:
        kra_df = (
            pl.DataFrame(kras)
            .with_columns(pl.col("weightage").cast(pl.Float64))
            .group_by("goal_plan_id")
            .agg(
                [
                    pl.len().alias("kra_count"),
                    pl.col("weightage").sum().round(2).alias("total_weightage"),
                ]
            )
        )
    else:
        kra_df = pl.DataFrame(
            schema={
                "goal_plan_id": pl.Utf8,
                "kra_count": pl.UInt32,
                "total_weightage": pl.Float64,
            }
        )

    merged = (
        snap_df.join(plan_df, on="employee_id", how="left")
        .join(kra_df, left_on="id", right_on="goal_plan_id", how="left")
        .with_columns(
            [
                pl.col("status").fill_null("NotStarted"),
                pl.col("kra_count").fill_null(0).cast(pl.Int64),
                pl.col("total_weightage").fill_null(0.0).cast(pl.Float64),
            ]
        )
    )

    total_employees = merged.height
    submitted_or_approved = merged.filter(
        pl.col("status").is_in(["Submitted", "Approved", "Locked"])
    ).height
    approved_or_locked = merged.filter(
        pl.col("status").is_in(["Approved", "Locked"])
    ).height

    weightage_compliant = merged.filter(
        (pl.col("total_weightage") - 100.0).abs() < 0.01
    ).height

    active_kra_counts = merged.filter(pl.col("kra_count") > 0)["kra_count"].to_list()
    avg_kras = round(float(stats.tmean(active_kra_counts)), 2) if active_kra_counts else 0.0

    weights = merged.filter(pl.col("total_weightage") > 0)["total_weightage"].to_list()
    mean_weightage = round(float(stats.tmean(weights)), 2) if weights else 0.0

    counts_by_status = {
        row["status"]: int(row["len"])
        for row in merged.group_by("status").len().to_dicts()
    }
    status_funnel = [
        {"status": s, "count": counts_by_status.get(s, 0)} for s in STATUS_ORDER
    ]

    dept_df = (
        merged.group_by("department_name")
        .agg(
            [
                pl.len().alias("total"),
                pl.col("status")
                .is_in(["Submitted", "Approved", "Locked"])
                .sum()
                .alias("submittedOrApproved"),
                pl.col("status")
                .is_in(["Approved", "Locked"])
                .sum()
                .alias("approvedOrLocked"),
            ]
        )
        .sort("department_name")
    )

    department_progress = []
    for row in dept_df.to_dicts():
        tot = int(row["total"])
        sub_app = int(row["submittedOrApproved"])
        app_loc = int(row["approvedOrLocked"])
        department_progress.append(
            {
                "departmentName": row["department_name"],
                "total": tot,
                "submittedOrApproved": sub_app,
                "approvedOrLocked": app_loc,
                "completionPct": round((sub_app / tot) * 100.0, 1) if tot > 0 else 0.0,
            }
        )

    return {
        "totalEmployees": total_employees,
        "completionRatePct": round((submitted_or_approved / total_employees) * 100.0, 1),
        "submittedOrApprovedCount": submitted_or_approved,
        "approvedOrLockedCount": approved_or_locked,
        "avgKrasPerEmployee": avg_kras,
        "meanWeightage": mean_weightage,
        "weightageCompliantCount": weightage_compliant,
        "statusFunnel": status_funnel,
        "departmentProgress": department_progress,
    }


def fetch_and_compute_goals_summary(
    cycle_id: str,
    actor_id: str,
    is_hr: bool,
    org_dsn: str,
    appraisal_dsn: str,
) -> dict[str, Any]:
    import psycopg

    with psycopg.connect(org_dsn) as org_conn:
        with org_conn.cursor() as cur:
            if is_hr:
                cur.execute(
                    """
                    SELECT "EmployeeId"::text, "DepartmentName", "L1ManagerId"::text, "L2ManagerId"::text
                    FROM cycle_employee_snapshots
                    WHERE "CycleId"::text = %s AND "EmployeeId"::text <> %s
                    """,
                    (cycle_id, actor_id),
                )
            else:
                cur.execute(
                    """
                    WITH RECURSIVE reporting_tree AS (
                        SELECT "EmployeeId"::text AS emp_id, "DepartmentName", "L1ManagerId"::text AS l1_id, "L2ManagerId"::text AS l2_id
                        FROM cycle_employee_snapshots
                        WHERE "CycleId"::text = %s
                          AND ("L1ManagerId"::text = %s OR "L2ManagerId"::text = %s)
                        UNION
                        SELECT s."EmployeeId"::text, s."DepartmentName", s."L1ManagerId"::text, s."L2ManagerId"::text
                        FROM cycle_employee_snapshots s
                        INNER JOIN reporting_tree rt ON s."L1ManagerId"::text = rt.emp_id
                        WHERE s."CycleId"::text = %s
                          AND s."EmployeeId"::text <> %s
                    )
                    SELECT emp_id, "DepartmentName", l1_id, l2_id
                    FROM reporting_tree
                    """,
                    (cycle_id, actor_id, actor_id, cycle_id, actor_id),
                )
            snapshots = [
                {
                    "employee_id": r[0],
                    "department_name": r[1],
                    "l1_manager_id": r[2],
                    "l2_manager_id": r[3],
                }
                for r in cur.fetchall()
            ]

    if not snapshots:
        return compute_goals_summary([], [], [])

    emp_ids = [s["employee_id"] for s in snapshots]

    with psycopg.connect(appraisal_dsn) as app_conn:
        with app_conn.cursor() as cur:
            cur.execute(
                """
                SELECT "Id"::text, "EmployeeId"::text, "Status"
                FROM goal_plans
                WHERE "CycleId"::text = %s AND "EmployeeId"::text = ANY(%s)
                """,
                (cycle_id, emp_ids),
            )
            plans = [
                {"id": r[0], "employee_id": r[1], "status": r[2]}
                for r in cur.fetchall()
            ]

            plan_ids = [p["id"] for p in plans]
            kras: list[dict[str, Any]] = []
            if plan_ids:
                cur.execute(
                    """
                    SELECT "GoalPlanId"::text, "Weightage"::float8
                    FROM kras
                    WHERE "GoalPlanId"::text = ANY(%s)
                    """,
                    (plan_ids,),
                )
                kras = [
                    {"goal_plan_id": r[0], "weightage": float(r[1])}
                    for r in cur.fetchall()
                ]

    return compute_goals_summary(snapshots, plans, kras)


def compute_people_analytics(
    snapshots: list[dict[str, Any]],
    reviews: list[dict[str, Any]],
    manager_ratings: list[dict[str, Any]],
    pip_plans: list[dict[str, Any]],
    compensation: list[dict[str, Any]],
    actor_id: str,
    is_admin: bool,
    budget_guideline_percent: float = 8.0,
) -> dict[str, Any]:
    employee_ids = {row["employee_id"] for row in snapshots}
    if not employee_ids:
        return {
            "employeeCount": 0,
            "managerCalibration": _manager_calibration([], actor_id, is_admin),
            "ratingDistribution": _rating_distribution([]),
            "pipCompletion": _pip_completion([]),
            "compensationBudget": _compensation_budget([], 0, budget_guideline_percent),
        }

    ratings = [
        row for row in manager_ratings
        if row.get("reviewer_id") and row.get("score") is not None
        and row.get("employee_id") in employee_ids
    ]
    return {
        "employeeCount": len(employee_ids),
        "managerCalibration": _manager_calibration(ratings, actor_id, is_admin),
        "ratingDistribution": _rating_distribution(reviews),
        "ratingByProject": _rating_by_project(snapshots, reviews),
        "pipCompletion": _pip_completion(pip_plans),
        "compensationBudget": _compensation_budget(
            compensation, len(employee_ids), budget_guideline_percent
        ),
    }


def _rating_by_project(
    snapshots: list[dict[str, Any]], reviews: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """Rating split for each project or team. Groups with too few rated people are hidden so nobody can be identified."""
    project_of = {row["employee_id"]: row.get("department_name") or "No project" for row in snapshots}
    grouped: dict[str, list[dict[str, Any]]] = {}
    for row in reviews:
        project = project_of.get(row.get("employee_id"))
        if project is not None:
            grouped.setdefault(project, []).append(row)
    result = []
    for project in sorted(grouped):
        distribution = _rating_distribution(grouped[project])
        if distribution["sampleSize"] >= PROJECT_MINIMUM_RATED:
            result.append({"projectName": project, **distribution})
    return result


def _manager_calibration(
    ratings: list[dict[str, Any]], actor_id: str, is_admin: bool
) -> dict[str, Any]:
    grouped: dict[str, dict[str, list[float]]] = {}
    for row in ratings:
        try:
            score = float(row["score"])
        except (TypeError, ValueError):
            continue
        employee_id = row.get("employee_id")
        if 1 <= score <= 5 and row.get("reviewer_id") and employee_id:
            grouped.setdefault(str(row["reviewer_id"]), {}).setdefault(
                str(employee_id), []
            ).append(score)

    eligible = {
        manager: employee_scores for manager, employee_scores in grouped.items()
        if len(employee_scores) >= MANAGER_MINIMUM_EMPLOYEES
    }
    averages = [
        float(stats.tmean([float(stats.tmean(scores)) for scores in employee_scores.values()]))
        for employee_scores in eligible.values()
    ]
    z_values: list[float] = []
    if len(averages) >= 2 and float(stats.tstd(averages, ddof=0)) > 0:
        z_values = [float(value) for value in stats.zscore(averages, ddof=0)]
    z_by_manager = dict(zip(eligible.keys(), z_values))
    own_z = z_by_manager.get(actor_id)
    result = {
        "managerCount": len(grouped),
        "eligibleManagerCount": len(eligible),
        "minimumEmployeesPerManager": MANAGER_MINIMUM_EMPLOYEES,
        "meanLeniencyZScore": round(float(stats.tmean(z_values)), 3) if z_values else None,
        "meanSeverityZScore": round(-float(stats.tmean(z_values)), 3) if z_values else None,
        "leniencyOutlierCount": sum(value >= 2.0 for value in z_values),
        "severityOutlierCount": sum(value <= -2.0 for value in z_values),
        "actorLeniencyZScore": round(own_z, 3) if own_z is not None and not is_admin else None,
        "actorSeverityZScore": round(-own_z, 3) if own_z is not None and not is_admin else None,
        "actorSampleCount": len(grouped.get(actor_id, {})) if not is_admin else None,
    }
    if is_admin:
        result["anonymizedManagerZScores"] = [
            {
                "leniencyZScore": round(value, 3),
                "severityZScore": round(-value, 3),
                "employeeSampleCount": len(eligible[manager]),
            }
            for manager, value in z_by_manager.items()
        ]
    return result


def _rating_distribution(reviews: list[dict[str, Any]]) -> dict[str, Any]:
    counts = {score: 0 for score in RATING_GUIDELINE}
    for row in reviews:
        value = row.get("composite_score")
        if value is None:
            continue
        try:
            value = float(value)
        except (TypeError, ValueError):
            continue
        if not 1 <= value <= 5:
            continue
        counts[min(5, max(1, int(value + 0.5)))] += 1
    total = sum(counts.values())
    return {
        "sampleSize": total,
        "bands": [
            {
                "rating": score,
                "count": counts[score],
                "actualPct": round(counts[score] * 100.0 / total, 1) if total else 0.0,
                "guidelinePct": RATING_GUIDELINE[score],
            }
            for score in RATING_GUIDELINE
        ],
    }


def _pip_completion(plans: list[dict[str, Any]]) -> dict[str, Any]:
    counts: dict[str, int] = {}
    for row in plans:
        status = row.get("status")
        if status:
            counts[str(status)] = counts.get(str(status), 0) + 1
    total = sum(counts.values())
    completed = counts.get("Completed", 0)
    return {
        "planCount": total,
        "completedCount": completed,
        "completionPct": round(completed * 100.0 / total, 1) if total else 0.0,
        "statusCounts": {status: counts[status] for status in sorted(counts)},
    }


def _compensation_budget(
    recommendations: list[dict[str, Any]], employee_count: int, budget_guideline_percent: float
) -> dict[str, Any]:
    if not math.isfinite(budget_guideline_percent) or budget_guideline_percent < 0:
        budget_guideline_percent = 0.0
    reserved = 0.0
    approved = 0.0
    pending = 0.0
    for row in recommendations:
        status = row.get("status")
        try:
            amount = float(row.get("increment_percent"))
        except (TypeError, ValueError):
            continue
        if not math.isfinite(amount) or amount < 0:
            continue
        if status == "Approved":
            reserved += amount
            approved += amount
        elif status in {"PendingManager", "PendingAdmin"}:
            reserved += amount
            pending += amount
    capacity = max(0.0, employee_count * budget_guideline_percent)
    return {
        "budgetGuidelinePercentPerEmployee": budget_guideline_percent,
        "budgetCapacityPercentPoints": round(capacity, 2),
        "approvedIncrementPercentPoints": round(approved, 2),
        "pendingIncrementPercentPoints": round(pending, 2),
        "reservedIncrementPercentPoints": round(reserved, 2),
        "utilizationPct": round(reserved * 100.0 / capacity, 1) if capacity > 0 else None,
        "basis": "increment-percent-points; salary-weighted budget data is not stored",
    }


def fetch_and_compute_people_analytics(
    cycle_id: str,
    actor_id: str,
    is_admin: bool,
    org_dsn: str,
    appraisal_dsn: str,
    budget_guideline_percent: float = 8.0,
) -> dict[str, Any]:
    import psycopg

    with psycopg.connect(org_dsn) as org_conn:
        with org_conn.cursor() as cur:
            if is_admin:
                cur.execute(
                    """
                    SELECT "EmployeeId"::text, "DepartmentName",
                           "L1ManagerId"::text, "L2ManagerId"::text
                    FROM cycle_employee_snapshots
                    WHERE "CycleId"::text = %s
                    """,
                    (cycle_id,),
                )
            else:
                cur.execute(
                    """
                    WITH RECURSIVE reporting_tree AS (
                        SELECT "EmployeeId"::text AS employee_id, "DepartmentName",
                               "L1ManagerId"::text AS l1_manager_id,
                               "L2ManagerId"::text AS l2_manager_id
                        FROM cycle_employee_snapshots
                        WHERE "CycleId"::text = %s
                          AND ("L1ManagerId"::text = %s OR "L2ManagerId"::text = %s)
                          AND "EmployeeId"::text <> %s
                        UNION
                        SELECT s."EmployeeId"::text, s."DepartmentName",
                               s."L1ManagerId"::text, s."L2ManagerId"::text
                        FROM cycle_employee_snapshots s
                        INNER JOIN reporting_tree rt ON s."L1ManagerId"::text = rt.employee_id
                        WHERE s."CycleId"::text = %s
                          AND s."EmployeeId"::text <> %s
                    )
                    SELECT employee_id, "DepartmentName", l1_manager_id, l2_manager_id
                    FROM reporting_tree
                    """,
                    (cycle_id, actor_id, actor_id, actor_id, cycle_id, actor_id),
                )
            snapshots = [
                {"employee_id": row[0], "department_name": row[1],
                 "l1_manager_id": row[2], "l2_manager_id": row[3]}
                for row in cur.fetchall()
            ]

            # The cycle's own increment budget; the setting is only a fallback.
            cur.execute(
                'SELECT "IncrementBudgetPercent"::float8 FROM appraisal_cycles WHERE "Id"::text = %s',
                (cycle_id,),
            )
            budget_row = cur.fetchone()
            if budget_row and budget_row[0] is not None:
                budget_guideline_percent = budget_row[0]

    employee_ids = [row["employee_id"] for row in snapshots]
    if not employee_ids:
        return compute_people_analytics([], [], [], [], [], actor_id, is_admin, budget_guideline_percent)

    with psycopg.connect(appraisal_dsn) as app_conn:
        with app_conn.cursor() as cur:
            cur.execute(
                """
                SELECT "EmployeeId"::text,
                       COALESCE(
                           (SELECT a."Rating" FROM calibration_adjustments a
                            WHERE a."CycleId" = appraisal_reviews."CycleId"
                              AND a."EmployeeId" = appraisal_reviews."EmployeeId" AND a."Rating" > 0
                            ORDER BY a."CreatedAtUtc" DESC LIMIT 1),
                           "CompositeScore"
                       )::float8
                FROM appraisal_reviews
                WHERE "CycleId"::text = %s
                  AND "EmployeeId"::text = ANY(%s)
                  AND "Status" = 'Calibrated'
                """,
                (cycle_id, employee_ids),
            )
            reviews = [{"employee_id": row[0], "composite_score": row[1]} for row in cur.fetchall()]

            cur.execute(
                """
                SELECT r."EmployeeId"::text, rating."ReviewerId"::text,
                       rating."Level", rating."Score"
                FROM manager_kra_ratings rating
                INNER JOIN appraisal_reviews r ON r."Id" = rating."AppraisalReviewId"
                WHERE r."CycleId"::text = %s
                  AND r."EmployeeId"::text = ANY(%s)
                  AND r."Status" = 'Calibrated'
                  AND rating."Level" IN ('L1', 'L2')
                """,
                (cycle_id, employee_ids),
            )
            manager_ratings = [
                {"employee_id": row[0], "reviewer_id": row[1], "level": row[2], "score": row[3]}
                for row in cur.fetchall()
            ]

            cur.execute(
                """
                SELECT "Status"
                FROM pip_plans
                WHERE "CycleId"::text = %s AND "EmployeeId"::text = ANY(%s)
                """,
                (cycle_id, employee_ids),
            )
            pip_plans = [{"status": row[0]} for row in cur.fetchall()]

            cur.execute(
                """
                SELECT "Status", "IncrementPercent"::float8
                FROM compensation_recommendations
                WHERE "CycleId"::text = %s AND "EmployeeId"::text = ANY(%s)
                """,
                (cycle_id, employee_ids),
            )
            compensation = [
                {"status": row[0], "increment_percent": row[1]}
                for row in cur.fetchall()
            ]

    return compute_people_analytics(
        snapshots, reviews, manager_ratings, pip_plans, compensation,
        actor_id, is_admin, budget_guideline_percent,
    )
