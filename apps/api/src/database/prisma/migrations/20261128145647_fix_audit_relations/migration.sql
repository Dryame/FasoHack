-- DropForeignKey
ALTER TABLE "journal_audit" DROP CONSTRAINT "journal_audit_acteur_id_fkey";

-- AddForeignKey
ALTER TABLE "journal_audit" ADD CONSTRAINT "journal_audit_acteur_id_fkey" FOREIGN KEY ("acteur_id") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
