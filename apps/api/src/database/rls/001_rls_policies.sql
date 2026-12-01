-- ==========================================
-- DROITS DU RÔLE APPLICATIF NON-SUPERUSER
-- ==========================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fasohack_app') THEN
    CREATE ROLE fasohack_app WITH LOGIN PASSWORD 'fasohack_app_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO fasohack_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO fasohack_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fasohack_app;

-- RG48 : Aucune modification ni suppression possible sur le journal d'audit
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "audit_logs" FROM fasohack_app;

-- ==========================================
-- FONCTIONS UTILITAIRES DE CONTEXTE RLS
-- ==========================================
CREATE OR REPLACE FUNCTION app_current_user_id()
RETURNS UUID AS $$
DECLARE
  v_raw TEXT;
BEGIN
  v_raw := NULLIF(current_setting('app.current_user_id', true), '');
  IF v_raw IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN v_raw::UUID;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION app_current_global_role()
RETURNS TEXT AS $$
BEGIN
  RETURN COALESCE(NULLIF(current_setting('app.current_global_role', true), ''), 'ANONYMOUS');
END;
$$ LANGUAGE plpgsql STABLE;

-- ==========================================
-- RLS SUR PROJECTS (RG38, RG42, RG53, RG82)
-- ==========================================
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "projects" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "projects_select_policy" ON "projects";
CREATE POLICY "projects_select_policy" ON "projects"
  FOR SELECT
  USING (
    "deleted_at" IS NULL
    AND (
      (
        "visibility" = 'PUBLIC'
        AND "is_hidden" = false
        AND EXISTS (
          SELECT 1
          FROM "participations" p
          JOIN "hackathons" h ON h."id" = p."hackathon_id"
          WHERE p."id" = "projects"."participation_id"
            AND h."results_published" = true
            AND h."deleted_at" IS NULL
        )
      )
      OR (
        -- RG53 : Le SUPER_ADMIN n'a jamais accès aux projets PRIVATE ou TEAM
        app_current_global_role() <> 'SUPER_ADMIN'
        AND app_current_user_id() IS NOT NULL
        AND (
          EXISTS (
            SELECT 1
            FROM "participations" p
            JOIN "team_members" tm ON tm."team_id" = p."team_id"
            WHERE p."id" = "projects"."participation_id"
              AND tm."user_id" = app_current_user_id()
              AND tm."status" = 'ACTIVE'
              AND (
                "projects"."visibility" IN ('TEAM', 'PUBLIC')
                OR (
                  "projects"."visibility" = 'PRIVATE'
                  AND (
                    tm."is_owner" = true
                    OR EXISTS (
                      SELECT 1
                      FROM "role_permissions" rp
                      JOIN "permissions" perm ON perm."id" = rp."permission_id"
                      WHERE rp."role_id" = tm."contextual_role_id"
                        AND perm."code" = 'project.view_private'
                    )
                    OR EXISTS (
                      SELECT 1
                      FROM "team_member_permissions" tmp
                      JOIN "permissions" perm ON perm."id" = tmp."permission_id"
                      WHERE tmp."member_id" = tm."id"
                        AND perm."code" = 'project.view_private'
                    )
                  )
                )
              )
          )
          OR EXISTS (
            SELECT 1
            FROM "participations" p
            JOIN "hackathons" h ON h."id" = p."hackathon_id"
            JOIN "hackathon_members" hm ON hm."hackathon_id" = h."id"
            WHERE p."id" = "projects"."participation_id"
              AND h."status" = 'EVALUATION'
              AND hm."user_id" = app_current_user_id()
              AND hm."role" = 'JURY'
              AND NOT EXISTS (
                SELECT 1
                FROM "participation_members" pm
                WHERE pm."participation_id" = p."id"
                  AND pm."user_id" = app_current_user_id()
                  AND pm."left_at" IS NULL
              )
              AND (
                h."jury_assignment_mode" = 'ALL'
                OR EXISTS (
                  SELECT 1
                  FROM "jury_assignments" ja
                  WHERE ja."hackathon_id" = h."id"
                    AND ja."jury_member_id" = hm."id"
                    AND ja."participation_id" = p."id"
                )
              )
          )
          OR EXISTS (
            -- Organisateurs (ou admin d'organisation) durant l'évaluation et jusqu'à l'archivage pour classement/quorum
            SELECT 1
            FROM "participations" p
            JOIN "hackathons" h ON h."id" = p."hackathon_id"
            WHERE p."id" = "projects"."participation_id"
              AND h."status" IN ('EVALUATION', 'CLOSED', 'RESULTS_PUBLISHED', 'ARCHIVED')
              AND (
                EXISTS (
                  SELECT 1
                  FROM "hackathon_members" hm
                  WHERE hm."hackathon_id" = h."id"
                    AND hm."user_id" = app_current_user_id()
                    AND hm."role" = 'ORGANIZER'
                )
                OR EXISTS (
                  SELECT 1
                  FROM "organization_members" om
                  JOIN "contextual_roles" cr ON cr."id" = om."contextual_role_id"
                  WHERE om."organization_id" = h."organization_id"
                    AND om."user_id" = app_current_user_id()
                    AND cr."code" = 'ORG_ADMIN'
                )
              )
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS "projects_write_policy" ON "projects";
CREATE POLICY "projects_write_policy" ON "projects"
  FOR ALL
  USING (
    app_current_global_role() <> 'SUPER_ADMIN'
    AND app_current_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM "participations" p
      JOIN "team_members" tm ON tm."team_id" = p."team_id"
      WHERE p."id" = "projects"."participation_id"
        AND tm."user_id" = app_current_user_id()
        AND tm."status" = 'ACTIVE'
    )
  )
  WITH CHECK (
    app_current_global_role() <> 'SUPER_ADMIN'
    AND app_current_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM "participations" p
      JOIN "team_members" tm ON tm."team_id" = p."team_id"
      WHERE p."id" = "projects"."participation_id"
        AND tm."user_id" = app_current_user_id()
        AND tm."status" = 'ACTIVE'
    )
  );

-- ==========================================
-- RLS SUR SUBMISSIONS & SUBMISSION_FILES
-- ==========================================
ALTER TABLE "submissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "submissions" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "submissions_rls_policy" ON "submissions";
CREATE POLICY "submissions_rls_policy" ON "submissions"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "projects" p WHERE p."id" = "submissions"."project_id"
    )
  )
  WITH CHECK (
    app_current_global_role() <> 'SUPER_ADMIN'
    AND EXISTS (
      SELECT 1 FROM "projects" p WHERE p."id" = "submissions"."project_id"
    )
  );

ALTER TABLE "submission_files" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "submission_files" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "submission_files_rls_policy" ON "submission_files";
CREATE POLICY "submission_files_rls_policy" ON "submission_files"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "submissions" s WHERE s."id" = "submission_files"."submission_id"
    )
  )
  WITH CHECK (
    app_current_global_role() <> 'SUPER_ADMIN'
    AND EXISTS (
      SELECT 1 FROM "submissions" s WHERE s."id" = "submission_files"."submission_id"
    )
  );

-- ==========================================
-- VUE MÉTADONNÉES MODÉRATION POUR SUPER_ADMIN (ADM-10 / RG53)
-- ==========================================
CREATE OR REPLACE VIEW "v_project_moderation_metadata" AS
SELECT
  p."id",
  p."participation_id",
  p."visibility",
  p."is_hidden",
  p."created_at",
  p."deleted_at",
  part."hackathon_id",
  part."team_id",
  tm."user_id" AS "owner_user_id"
FROM "projects" p
JOIN "participations" part ON part."id" = p."participation_id"
LEFT JOIN "team_members" tm
  ON tm."team_id" = part."team_id"
  AND tm."is_owner" = true
  AND tm."status" = 'ACTIVE';

GRANT SELECT ON "v_project_moderation_metadata" TO fasohack_app;

-- ==========================================
-- RLS SUR AUDIT_LOGS (RG48, ORG-07)
-- ==========================================
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_insert_policy" ON "audit_logs";
CREATE POLICY "audit_logs_insert_policy" ON "audit_logs"
  FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "audit_logs_select_policy" ON "audit_logs";
CREATE POLICY "audit_logs_select_policy" ON "audit_logs"
  FOR SELECT
  USING (
    app_current_global_role() = 'SUPER_ADMIN'
    OR (
      app_current_global_role() = 'CLIENT_ADMIN'
      AND "organization_id" IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM "organization_members" om
        WHERE om."organization_id" = "audit_logs"."organization_id"
          AND om."user_id" = app_current_user_id()
      )
    )
  );
