-- RG16 : Bornes de taille d'équipe cohérentes
ALTER TABLE "hackathons"
  ADD CONSTRAINT "chk_hackathons_team_size"
  CHECK (
    ("team_size_min" IS NULL OR "team_size_min" >= 1)
    AND ("team_size_max" IS NULL OR "team_size_max" >= 1)
    AND ("team_size_min" IS NULL OR "team_size_max" IS NULL OR "team_size_min" <= "team_size_max")
  );

-- RG86 : Chaîne de 7 dates (toutes NULL autorisées uniquement en brouillon)
ALTER TABLE "hackathons"
  ADD CONSTRAINT "chk_hackathons_dates_chain"
  CHECK (
    (
      "status" = 'DRAFT'
      AND "registration_opens_at" IS NULL
      AND "registration_closes_at" IS NULL
      AND "starts_at" IS NULL
      AND "submission_deadline" IS NULL
      AND "ends_at" IS NULL
      AND "evaluation_starts_at" IS NULL
      AND "evaluation_ends_at" IS NULL
    )
    OR (
      "registration_opens_at" IS NOT NULL
      AND "registration_closes_at" IS NOT NULL
      AND "starts_at" IS NOT NULL
      AND "submission_deadline" IS NOT NULL
      AND "ends_at" IS NOT NULL
      AND "evaluation_starts_at" IS NOT NULL
      AND "evaluation_ends_at" IS NOT NULL
      AND "registration_opens_at" < "registration_closes_at"
      AND "registration_closes_at" <= "starts_at"
      AND "starts_at" <= "submission_deadline"
      AND "submission_deadline" <= "ends_at"
      AND "ends_at" <= "evaluation_starts_at"
      AND "evaluation_starts_at" < "evaluation_ends_at"
    )
  );

-- RG52 : Niveau (b) jamais publié avant le niveau (a)
ALTER TABLE "hackathons"
  ADD CONSTRAINT "chk_hackathons_results_publication_order"
  CHECK ("detailed_scores_published" = false OR "results_published" = true);

-- RG56 : Plafond d'utilisation d'invitation
ALTER TABLE "invitations"
  ADD CONSTRAINT "chk_invitations_usage"
  CHECK ("max_uses" >= 1 AND "current_uses" >= 0 AND "current_uses" <= "max_uses");

-- RG75 : Note entière stricte de 0 à 10
ALTER TABLE "evaluations"
  ADD CONSTRAINT "chk_evaluations_score_range"
  CHECK ("score" >= 0 AND "score" <= 10);

-- RG80 : Bornes de rang des prix
ALTER TABLE "prizes"
  ADD CONSTRAINT "chk_prizes_rank_range"
  CHECK ("rank_min" IS NULL OR "rank_max" IS NULL OR "rank_min" <= "rank_max");

-- RG32 : Un utilisateur actif dans au plus une équipe par hackathon
CREATE UNIQUE INDEX "participation_members_active_hackathon_user_key"
  ON "participation_members" ("hackathon_id", "user_id")
  WHERE "left_at" IS NULL;

-- RG20 : Une équipe non supprimée a toujours au moins un propriétaire actif
CREATE OR REPLACE FUNCTION check_team_has_owner()
RETURNS TRIGGER AS $$
DECLARE
  v_team_id UUID;
  v_deleted_at TIMESTAMP;
BEGIN
  v_team_id := COALESCE(NEW.team_id, OLD.team_id);

  SELECT "deleted_at" INTO v_deleted_at
  FROM "teams"
  WHERE "id" = v_team_id;

  IF NOT FOUND OR v_deleted_at IS NOT NULL THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM "team_members"
    WHERE "team_id" = v_team_id
      AND "is_owner" = true
      AND "status" = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'RG20: Une équipe doit toujours conserver au moins un propriétaire actif';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_team_must_have_owner
  AFTER INSERT OR UPDATE OR DELETE ON "team_members"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_team_has_owner();

-- RG33 : Exclusion mutuelle entre staff d'un hackathon et participant du même hackathon
CREATE OR REPLACE FUNCTION check_rg33_on_hackathon_member()
RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "participation_members"
    WHERE "hackathon_id" = NEW.hackathon_id
      AND "user_id" = NEW.user_id
      AND "left_at" IS NULL
  ) THEN
    RAISE EXCEPTION 'RG33: Un participant du hackathon ne peut pas devenir organisateur, jury ou mentor';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rg33_hackathon_member
  BEFORE INSERT OR UPDATE ON "hackathon_members"
  FOR EACH ROW
  EXECUTE FUNCTION check_rg33_on_hackathon_member();

CREATE OR REPLACE FUNCTION check_rg33_on_participation_member()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.left_at IS NULL AND EXISTS (
    SELECT 1 FROM "hackathon_members"
    WHERE "hackathon_id" = NEW.hackathon_id
      AND "user_id" = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'RG33: Un organisateur, jury ou mentor ne peut pas participer au même hackathon';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rg33_participation_member
  BEFORE INSERT OR UPDATE ON "participation_members"
  FOR EACH ROW
  EXECUTE FUNCTION check_rg33_on_participation_member();

-- RG85 : Au moins une traduction obligatoire hors état brouillon
CREATE OR REPLACE FUNCTION check_hackathon_has_translation()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status <> 'DRAFT' AND NEW.deleted_at IS NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM "hackathon_translations"
      WHERE "hackathon_id" = NEW.id
    ) THEN
      RAISE EXCEPTION 'RG85: Au moins une traduction est requise pour publier un hackathon';
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_hackathon_requires_translation
  AFTER INSERT OR UPDATE ON "hackathons"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_hackathon_has_translation();

-- RG48 : Journal d'audit immuable (ajout seul)
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'RG48: Le journal d''audit est strictement en ajout seul';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();
