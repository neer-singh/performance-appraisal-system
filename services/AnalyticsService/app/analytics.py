from typing import Any
import polars as pl
import psycopg
from scipy import stats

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
