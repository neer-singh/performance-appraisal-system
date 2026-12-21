using System.Diagnostics.CodeAnalysis;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Data;

[ExcludeFromCodeCoverage]
public static class AppraisalSchemaInitializer
{
    private static readonly string[] Phase2Statements =
    [
        """
        CREATE TABLE IF NOT EXISTS kpi_actuals (
            "Id" uuid PRIMARY KEY,
            "GoalSelfRatingId" uuid NOT NULL REFERENCES goal_self_ratings ("Id") ON DELETE CASCADE,
            "KpiId" uuid NOT NULL,
            "ActualValue" character varying(120) NOT NULL
        )
        """,
        "CREATE UNIQUE INDEX IF NOT EXISTS \"IX_kpi_actuals_GoalSelfRatingId_KpiId\" ON kpi_actuals (\"GoalSelfRatingId\", \"KpiId\")",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"Category\" character varying(30) NOT NULL DEFAULT 'Objective'",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"PerformanceMeasure\" character varying(500) NOT NULL DEFAULT ''",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"Status\" character varying(20) NOT NULL DEFAULT 'NotStarted'",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"ManagerRating\" integer NULL",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"EditRequestStatus\" character varying(20) NOT NULL DEFAULT 'None'",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"EditRequestReason\" character varying(1000) NULL",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"StartDate\" date NULL",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"EndDate\" date NULL",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"DoneAtUtc\" timestamp with time zone NULL",
        "ALTER TABLE kras ADD COLUMN IF NOT EXISTS \"ClosedAtUtc\" timestamp with time zone NULL",
        "ALTER TABLE kpis ADD COLUMN IF NOT EXISTS \"Direction\" character varying(10) NOT NULL DEFAULT 'Higher'",
        // Targets are plain numbers now; drop old comparison signs such as ">=95".
        "UPDATE kpis SET \"TargetValue\" = regexp_replace(\"TargetValue\", '^[<>=\\s]+', '') WHERE \"TargetValue\" ~ '^[<>=\\s]+'",
        """
        CREATE TABLE IF NOT EXISTS kra_feedback (
            "Id" uuid PRIMARY KEY,
            "KraReviewId" uuid NOT NULL REFERENCES kra_reviews ("Id") ON DELETE CASCADE,
            "KraId" uuid NOT NULL,
            "KraTitle" character varying(200) NOT NULL,
            "Comment" character varying(1000) NOT NULL
        );
        CREATE INDEX IF NOT EXISTS "IX_kra_feedback_KraReviewId" ON kra_feedback ("KraReviewId");
        """,
        """
        CREATE TABLE IF NOT EXISTS appraisal_reviews (
            "Id" uuid PRIMARY KEY,
            "CycleId" uuid NOT NULL,
            "EmployeeId" uuid NOT NULL,
            "GoalPlanId" uuid NOT NULL REFERENCES goal_plans ("Id") ON DELETE RESTRICT,
            "Status" character varying(32) NOT NULL,
            "CreatedAtUtc" timestamp with time zone NOT NULL,
            "UpdatedAtUtc" timestamp with time zone NOT NULL,
            "SelfSubmittedAtUtc" timestamp with time zone NULL,
            "L1SubmittedAtUtc" timestamp with time zone NULL,
            "L2SubmittedAtUtc" timestamp with time zone NULL,
            "CalibratedAtUtc" timestamp with time zone NULL,
            "KraCompositeScore" numeric(5,2) NULL,
            "CompetencyCompositeScore" numeric(5,2) NULL,
            "CompositeScore" numeric(5,2) NULL,
            "L1Strengths" character varying(4000) NULL,
            "L1GrowthAreas" character varying(4000) NULL,
            "L2Strengths" character varying(4000) NULL,
            "L2GrowthAreas" character varying(4000) NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS competency_frameworks (
            "Id" uuid PRIMARY KEY,
            "Name" character varying(160) NOT NULL,
            "Role" character varying(64) NULL,
            "DepartmentId" uuid NULL,
            "IsActive" boolean NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS competency_items (
            "Id" uuid PRIMARY KEY,
            "CompetencyFrameworkId" uuid NOT NULL REFERENCES competency_frameworks ("Id") ON DELETE CASCADE,
            "Name" character varying(160) NOT NULL,
            "Description" character varying(2000) NOT NULL,
            "BehavioralAnchors" character varying(4000) NOT NULL,
            "SortOrder" integer NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS goal_self_ratings (
            "Id" uuid PRIMARY KEY,
            "AppraisalReviewId" uuid NOT NULL REFERENCES appraisal_reviews ("Id") ON DELETE CASCADE,
            "KraId" uuid NOT NULL REFERENCES kras ("Id") ON DELETE RESTRICT,
            "AchievementSummary" character varying(4000) NOT NULL,
            "EvidenceLinks" character varying(4000) NULL,
            "Score" integer NOT NULL,
            "UpdatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS manager_kra_ratings (
            "Id" uuid PRIMARY KEY,
            "AppraisalReviewId" uuid NOT NULL REFERENCES appraisal_reviews ("Id") ON DELETE CASCADE,
            "KraId" uuid NOT NULL REFERENCES kras ("Id") ON DELETE RESTRICT,
            "ReviewerId" uuid NOT NULL,
            "Level" character varying(8) NOT NULL,
            "Score" integer NOT NULL,
            "Comment" character varying(2000) NULL,
            "UpdatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS competency_ratings (
            "Id" uuid PRIMARY KEY,
            "AppraisalReviewId" uuid NOT NULL REFERENCES appraisal_reviews ("Id") ON DELETE CASCADE,
            "CompetencyItemId" uuid NOT NULL REFERENCES competency_items ("Id") ON DELETE RESTRICT,
            "ReviewerId" uuid NOT NULL,
            "Level" character varying(8) NOT NULL,
            "Score" integer NOT NULL,
            "Comment" character varying(2000) NULL,
            "UpdatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS l2_private_notes (
            "Id" uuid PRIMARY KEY,
            "AppraisalReviewId" uuid NOT NULL REFERENCES appraisal_reviews ("Id") ON DELETE CASCADE,
            "AuthorId" uuid NOT NULL,
            "Note" character varying(4000) NOT NULL,
            "CreatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_appraisal_reviews_CycleId_EmployeeId" ON appraisal_reviews ("CycleId", "EmployeeId")""",
        """CREATE INDEX IF NOT EXISTS "IX_competency_frameworks_Role_DepartmentId_IsActive" ON competency_frameworks ("Role", "DepartmentId", "IsActive")""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_goal_self_ratings_AppraisalReviewId_KraId" ON goal_self_ratings ("AppraisalReviewId", "KraId")""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_manager_kra_ratings_AppraisalReviewId_KraId_Level" ON manager_kra_ratings ("AppraisalReviewId", "KraId", "Level")""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_competency_ratings_AppraisalReviewId_CompetencyItemId_Level" ON competency_ratings ("AppraisalReviewId", "CompetencyItemId", "Level")""",
        "ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS \"OverallRating\" character varying(30) NULL",
        "ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS \"OverallComments\" character varying(2000) NULL",
        "ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS \"DevelopmentPlan\" character varying(2000) NULL",
        "ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS \"EmployeeSignedAtUtc\" timestamp with time zone NULL",
        "ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS \"ManagerSignedAtUtc\" timestamp with time zone NULL",
        "ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS \"ManagerSignedById\" uuid NULL"
    ];

    private static readonly string[] Phase3Statements =
    [
        // Employee self-nomination was replaced by manager-raised requests; its tables and data are removed.
        "DROP TABLE IF EXISTS peer_feedback_responses",
        "DROP TABLE IF EXISTS peer_nominations",
        """
        CREATE TABLE IF NOT EXISTS feedback_requests (
            "Id" uuid PRIMARY KEY, "CycleId" uuid NOT NULL, "EmployeeId" uuid NOT NULL,
            "ProviderId" uuid NOT NULL, "RequestedById" uuid NOT NULL, "Note" character varying(1000) NULL,
            "Score" integer NULL, "Comment" character varying(2000) NULL,
            "CreatedAtUtc" timestamp with time zone NOT NULL, "SubmittedAtUtc" timestamp with time zone NULL
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_feedback_requests_CycleId_EmployeeId_ProviderId" ON feedback_requests ("CycleId", "EmployeeId", "ProviderId")""",
        """CREATE INDEX IF NOT EXISTS "IX_feedback_requests_CycleId_ProviderId" ON feedback_requests ("CycleId", "ProviderId")""",
        """
        CREATE TABLE IF NOT EXISTS calibration_sessions (
            "Id" uuid PRIMARY KEY, "CycleId" uuid NOT NULL, "Name" character varying(160) NOT NULL,
            "CreatedById" uuid NOT NULL, "CreatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS calibration_adjustments (
            "Id" uuid PRIMARY KEY, "SessionId" uuid NOT NULL REFERENCES calibration_sessions ("Id") ON DELETE RESTRICT,
            "CycleId" uuid NOT NULL, "EmployeeId" uuid NOT NULL, "Rating" integer NOT NULL DEFAULT 0,
            "Reason" character varying(1000) NOT NULL,
            "AdjustedById" uuid NOT NULL, "CreatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """ALTER TABLE calibration_adjustments ADD COLUMN IF NOT EXISTS "Rating" integer NOT NULL DEFAULT 0""",
        // Older databases keep the unused Performance and Potential columns; new rows must not need them.
        """
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'calibration_adjustments' AND column_name = 'Performance') THEN
                ALTER TABLE calibration_adjustments ALTER COLUMN "Performance" SET DEFAULT 0, ALTER COLUMN "Potential" SET DEFAULT 0;
            END IF;
        END $$
        """,
        """CREATE INDEX IF NOT EXISTS "IX_calibration_adjustments_SessionId_EmployeeId" ON calibration_adjustments ("SessionId", "EmployeeId")""",
        """
        CREATE TABLE IF NOT EXISTS calibration_audit_entries (
            "Id" uuid PRIMARY KEY, "SessionId" uuid NOT NULL, "CycleId" uuid NOT NULL, "EmployeeId" uuid NOT NULL,
            "ActorId" uuid NOT NULL, "Action" character varying(64) NOT NULL,
            "BeforeJson" character varying(2000) NOT NULL, "AfterJson" character varying(2000) NOT NULL,
            "Reason" character varying(1000) NOT NULL, "CreatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """
        CREATE OR REPLACE FUNCTION reject_calibration_audit_mutation() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'calibration audit entries are append-only'; END;
        $$ LANGUAGE plpgsql
        """,
        """
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'tr_calibration_audit_append_only') THEN
                CREATE TRIGGER tr_calibration_audit_append_only BEFORE UPDATE OR DELETE ON calibration_audit_entries
                FOR EACH ROW EXECUTE FUNCTION reject_calibration_audit_mutation();
            END IF;
        END $$
        """,
        """
        CREATE TABLE IF NOT EXISTS compensation_recommendations (
            "Id" uuid PRIMARY KEY, "CycleId" uuid NOT NULL, "EmployeeId" uuid NOT NULL,
            "RecommendedById" uuid NOT NULL, "IncrementPercent" numeric(5,2) NOT NULL,
            "PromotionRecommended" boolean NOT NULL, "Reason" character varying(1000) NOT NULL,
            "Status" character varying(32) NOT NULL, "ManagerApproverId" uuid NULL, "AdminApproverId" uuid NULL,
            "CreatedAtUtc" timestamp with time zone NOT NULL, "UpdatedAtUtc" timestamp with time zone NOT NULL,
            "Version" integer NOT NULL DEFAULT 0
        )
        """,
        """ALTER TABLE compensation_recommendations ADD COLUMN IF NOT EXISTS "NewJobTitle" character varying(200) NULL""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_compensation_recommendations_CycleId_EmployeeId" ON compensation_recommendations ("CycleId", "EmployeeId")"""
    ];

    private static readonly string[] Phase4Statements =
    [
        """
        CREATE TABLE IF NOT EXISTS pip_plans (
            "Id" uuid PRIMARY KEY,
            "CycleId" uuid NOT NULL,
            "EmployeeId" uuid NOT NULL,
            "CreatedById" uuid NOT NULL,
            "Goal" character varying(1000) NOT NULL,
            "SuccessCriteria" character varying(4000) NOT NULL,
            "Status" character varying(32) NOT NULL,
            "StartedAtUtc" timestamp with time zone NOT NULL,
            "ActivatedAtUtc" timestamp with time zone NULL,
            "EmployeeAcknowledgedAtUtc" timestamp with time zone NULL,
            "EmployeeAcknowledgement" character varying(2000) NULL,
            "CosignedById" uuid NULL,
            "CosignedAtUtc" timestamp with time zone NULL,
            "Version" integer NOT NULL DEFAULT 0
        )
        """,
        """CREATE INDEX IF NOT EXISTS "IX_pip_plans_CycleId_EmployeeId_Status" ON pip_plans ("CycleId", "EmployeeId", "Status")""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_pip_plans_one_open_per_employee" ON pip_plans ("CycleId", "EmployeeId") WHERE "Status" IN ('PendingApprovals', 'Active')""",
        """
        CREATE TABLE IF NOT EXISTS pip_milestones (
            "Id" uuid PRIMARY KEY,
            "PipPlanId" uuid NOT NULL REFERENCES pip_plans ("Id") ON DELETE CASCADE,
            "DayNumber" integer NOT NULL,
            "DueAtUtc" timestamp with time zone NOT NULL,
            "Objective" character varying(1000) NOT NULL,
            "Status" character varying(32) NOT NULL,
            "CompletedAtUtc" timestamp with time zone NULL,
            "Version" integer NOT NULL DEFAULT 0
        )
        """,
        """ALTER TABLE pip_milestones DROP CONSTRAINT IF EXISTS "CK_pip_milestones_DayNumber" """,
        """ALTER TABLE pip_milestones ADD COLUMN IF NOT EXISTS "StartDate" date NULL""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_pip_milestones_PipPlanId_DayNumber" ON pip_milestones ("PipPlanId", "DayNumber")""",
        """
        CREATE TABLE IF NOT EXISTS pip_checkins (
            "Id" uuid PRIMARY KEY,
            "PipPlanId" uuid NOT NULL REFERENCES pip_plans ("Id") ON DELETE CASCADE,
            "PipMilestoneId" uuid NULL REFERENCES pip_milestones ("Id") ON DELETE SET NULL,
            "AuthorId" uuid NOT NULL,
            "Note" character varying(4000) NOT NULL,
            "CreatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """CREATE INDEX IF NOT EXISTS "IX_pip_checkins_PipPlanId_CreatedAtUtc" ON pip_checkins ("PipPlanId", "CreatedAtUtc")""",
        """
        CREATE TABLE IF NOT EXISTS pip_audit_entries (
            "Id" uuid PRIMARY KEY,
            "PipPlanId" uuid NOT NULL REFERENCES pip_plans ("Id") ON DELETE RESTRICT,
            "CycleId" uuid NOT NULL,
            "EmployeeId" uuid NOT NULL,
            "ActorId" uuid NOT NULL,
            "Action" character varying(64) NOT NULL,
            "BeforeJson" text NOT NULL,
            "AfterJson" text NOT NULL,
            "CreatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """CREATE INDEX IF NOT EXISTS "IX_pip_audit_entries_PipPlanId_CreatedAtUtc" ON pip_audit_entries ("PipPlanId", "CreatedAtUtc")""",
        """
        CREATE OR REPLACE FUNCTION reject_pip_audit_mutation() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'PIP audit entries are append-only'; END;
        $$ LANGUAGE plpgsql
        """,
        """
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'tr_pip_audit_append_only') THEN
                CREATE TRIGGER tr_pip_audit_append_only BEFORE UPDATE OR DELETE ON pip_audit_entries
                FOR EACH ROW EXECUTE FUNCTION reject_pip_audit_mutation();
            END IF;
        END $$
        """,
        """
        CREATE TABLE IF NOT EXISTS deleted_records (
            "Id" uuid PRIMARY KEY,
            "CycleId" uuid NOT NULL,
            "EmployeeId" uuid NOT NULL,
            "Kind" character varying(32) NOT NULL,
            "ItemId" uuid NOT NULL,
            "Label" character varying(400) NOT NULL,
            "Payload" text NOT NULL,
            "Reason" character varying(500) NOT NULL,
            "DeletedById" uuid NOT NULL,
            "DeletedByName" character varying(200) NOT NULL,
            "DeletedAtUtc" timestamp with time zone NOT NULL,
            "RestoredAtUtc" timestamp with time zone NULL
        )
        """,
        """CREATE INDEX IF NOT EXISTS "IX_deleted_records_CycleId" ON deleted_records ("CycleId")""",
        // A deleted improvement plan leaves its append-only audit trail behind, so it cannot be a foreign key.
        """ALTER TABLE pip_audit_entries DROP CONSTRAINT IF EXISTS "FK_pip_audit_entries_pip_plans_PipPlanId" """,
        """ALTER TABLE pip_audit_entries DROP CONSTRAINT IF EXISTS "pip_audit_entries_PipPlanId_fkey" """
    ];

    public static async Task EnsurePhase2Async(AppraisalDbContext db, CancellationToken ct = default)
    {
        if (!string.Equals(db.Database.ProviderName, "Npgsql.EntityFrameworkCore.PostgreSQL", StringComparison.Ordinal))
        {
            return;
        }

        foreach (string statement in Phase2Statements)
        {
            await db.Database.ExecuteSqlRawAsync(statement, ct);
        }
    }

    public static async Task EnsurePhase3Async(AppraisalDbContext db, CancellationToken ct = default)
    {
        if (!string.Equals(db.Database.ProviderName, "Npgsql.EntityFrameworkCore.PostgreSQL", StringComparison.Ordinal))
        {
            return;
        }

        foreach (string statement in Phase3Statements)
        {
            await db.Database.ExecuteSqlRawAsync(statement, ct);
        }
    }

    public static async Task EnsurePhase4Async(AppraisalDbContext db, CancellationToken ct = default)
    {
        if (!string.Equals(db.Database.ProviderName, "Npgsql.EntityFrameworkCore.PostgreSQL", StringComparison.Ordinal))
        {
            return;
        }

        foreach (string statement in Phase4Statements)
        {
            await db.Database.ExecuteSqlRawAsync(statement, ct);
        }
    }

    /// <summary>MassTransit EF outbox tables (DDL generated from the EF model for MassTransit 8.4).</summary>
    private static readonly string[] OutboxStatements =
    [
        """
        CREATE TABLE IF NOT EXISTS "InboxState" (
            "Id" bigint GENERATED BY DEFAULT AS IDENTITY,
            "MessageId" uuid NOT NULL,
            "ConsumerId" uuid NOT NULL,
            "LockId" uuid NOT NULL,
            "RowVersion" bytea,
            "Received" timestamp with time zone NOT NULL,
            "ReceiveCount" integer NOT NULL,
            "ExpirationTime" timestamp with time zone,
            "Consumed" timestamp with time zone,
            "Delivered" timestamp with time zone,
            "LastSequenceNumber" bigint,
            CONSTRAINT "PK_InboxState" PRIMARY KEY ("Id"),
            CONSTRAINT "AK_InboxState_MessageId_ConsumerId" UNIQUE ("MessageId", "ConsumerId")
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS "OutboxState" (
            "OutboxId" uuid NOT NULL,
            "LockId" uuid NOT NULL,
            "RowVersion" bytea,
            "Created" timestamp with time zone NOT NULL,
            "Delivered" timestamp with time zone,
            "LastSequenceNumber" bigint,
            CONSTRAINT "PK_OutboxState" PRIMARY KEY ("OutboxId")
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS "OutboxMessage" (
            "SequenceNumber" bigint GENERATED BY DEFAULT AS IDENTITY,
            "EnqueueTime" timestamp with time zone,
            "SentTime" timestamp with time zone NOT NULL,
            "Headers" text,
            "Properties" text,
            "InboxMessageId" uuid,
            "InboxConsumerId" uuid,
            "OutboxId" uuid,
            "MessageId" uuid NOT NULL,
            "ContentType" character varying(256) NOT NULL,
            "MessageType" text NOT NULL,
            "Body" text NOT NULL,
            "ConversationId" uuid,
            "CorrelationId" uuid,
            "InitiatorId" uuid,
            "RequestId" uuid,
            "SourceAddress" character varying(256),
            "DestinationAddress" character varying(256),
            "ResponseAddress" character varying(256),
            "FaultAddress" character varying(256),
            "ExpirationTime" timestamp with time zone,
            CONSTRAINT "PK_OutboxMessage" PRIMARY KEY ("SequenceNumber"),
            CONSTRAINT "FK_OutboxMessage_InboxState_InboxMessageId_InboxConsumerId" FOREIGN KEY ("InboxMessageId", "InboxConsumerId") REFERENCES "InboxState" ("MessageId", "ConsumerId"),
            CONSTRAINT "FK_OutboxMessage_OutboxState_OutboxId" FOREIGN KEY ("OutboxId") REFERENCES "OutboxState" ("OutboxId")
        )
        """,
        """CREATE INDEX IF NOT EXISTS "IX_InboxState_Delivered" ON "InboxState" ("Delivered")""",
        """CREATE INDEX IF NOT EXISTS "IX_OutboxMessage_EnqueueTime" ON "OutboxMessage" ("EnqueueTime")""",
        """CREATE INDEX IF NOT EXISTS "IX_OutboxMessage_ExpirationTime" ON "OutboxMessage" ("ExpirationTime")""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_OutboxMessage_InboxMessageId_InboxConsumerId_SequenceNumber" ON "OutboxMessage" ("InboxMessageId", "InboxConsumerId", "SequenceNumber")""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_OutboxMessage_OutboxId_SequenceNumber" ON "OutboxMessage" ("OutboxId", "SequenceNumber")""",
        """CREATE INDEX IF NOT EXISTS "IX_OutboxState_Created" ON "OutboxState" ("Created")""",
        """
        CREATE TABLE IF NOT EXISTS idp_plans (
            "Id" uuid NOT NULL PRIMARY KEY, "CycleId" uuid NOT NULL, "EmployeeId" uuid NOT NULL,
            "ShortTermGoals" character varying(4000) NOT NULL DEFAULT '', "LongTermGoals" character varying(4000) NOT NULL DEFAULT '',
            "Strengths" character varying(4000) NOT NULL DEFAULT '', "AreasForImprovement" character varying(4000) NOT NULL DEFAULT '',
            "DevelopmentActivities" character varying(4000) NOT NULL DEFAULT '', "SupportNeeded" character varying(4000) NOT NULL DEFAULT '',
            "ProgressTracking" character varying(4000) NOT NULL DEFAULT '', "ManagerNote" character varying(2000) NULL,
            "EmployeeSignedAtUtc" timestamp with time zone NULL, "ManagerSignedAtUtc" timestamp with time zone NULL,
            "ManagerSignedById" uuid NULL, "CreatedAtUtc" timestamp with time zone NOT NULL, "UpdatedAtUtc" timestamp with time zone NOT NULL
        )
        """,
        """ALTER TABLE idp_plans ADD COLUMN IF NOT EXISTS "ReturnReason" character varying(1000) NULL""",
        """ALTER TABLE idp_plans ADD COLUMN IF NOT EXISTS "ReturnedByName" character varying(200) NULL""",
        """ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS "ReturnReason" character varying(500) NULL""",
        """ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS "ReturnedByName" character varying(200) NULL""",
        """ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS "SelfSkippedReason" character varying(500) NULL""",
        """ALTER TABLE appraisal_reviews ADD COLUMN IF NOT EXISTS "GoalComments" character varying(2000) NULL""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_idp_plans_CycleId_EmployeeId" ON idp_plans ("CycleId", "EmployeeId")"""
    ];

    /// <summary>Adds the transactional outbox tables to databases created before the outbox existed.</summary>
    public static async Task EnsureOutboxAsync(AppraisalDbContext db, CancellationToken ct = default)
    {
        if (!string.Equals(db.Database.ProviderName, "Npgsql.EntityFrameworkCore.PostgreSQL", StringComparison.Ordinal))
        {
            return;
        }

        foreach (string statement in OutboxStatements)
        {
            await db.Database.ExecuteSqlRawAsync(statement, ct);
        }
    }
}
