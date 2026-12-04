ALTER TABLE "prize" ALTER COLUMN "amount" DROP NOT NULL;--> statement-breakpoint
-- earlier sample data used "Hardware" with an amount
UPDATE "prize" SET "type" = 'Physical', "description" = coalesce("description", 'Physical prize') WHERE "type" <> 'Cash' AND "type" <> 'Qualification';--> statement-breakpoint
UPDATE "prize" SET "amount" = NULL WHERE "type" <> 'Cash';--> statement-breakpoint
ALTER TABLE "prize" ADD CONSTRAINT "prizes_type_valid" CHECK ("prize"."type" IN ('Cash','Physical','Qualification'));--> statement-breakpoint
ALTER TABLE "prize" ADD CONSTRAINT "prizes_amount_only_cash" CHECK (("prize"."type" = 'Cash') = ("prize"."amount" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "prize" ADD CONSTRAINT "prizes_description_required" CHECK ("prize"."type" = 'Cash' OR "prize"."description" IS NOT NULL);--> statement-breakpoint

-- a qualification prize needs a prerequisite link that covers its placement
CREATE OR REPLACE FUNCTION trg_qualification_prize() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM prizes_in_tournament pt JOIN prize p USING (prize_id)
              WHERE p.type = 'Qualification'
                AND NOT EXISTS (SELECT 1 FROM tournament_prerequisites r
                                 WHERE r.sub_tournament = pt.tournament_id AND r.min_placement >= pt.placement)) THEN
    RAISE EXCEPTION 'A qualification prize needs a main tournament that this placement qualifies for';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER qualification_prize_assigned AFTER INSERT OR UPDATE ON prizes_in_tournament
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_qualification_prize();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER qualification_prize_type AFTER UPDATE OF type ON prize
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_qualification_prize();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER qualification_prize_link AFTER UPDATE OR DELETE ON tournament_prerequisites
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_qualification_prize();
