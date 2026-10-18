-- Integrity rules that Prisma's schema language cannot express.
-- MySQL 8.0.16+ enforces CHECK constraints.

ALTER TABLE `bookings`
  ADD CONSTRAINT `chk_bookings_interval` CHECK (`end_at` > `start_at`),
  ADD CONSTRAINT `chk_bookings_hours` CHECK (`billable_hours` > 0),
  ADD CONSTRAINT `chk_bookings_amounts` CHECK (
    `hourly_rate` >= 0 AND `base_amount` >= 0 AND `discount_amount` >= 0 AND `fee_amount` >= 0
    AND `total_amount` >= 0 AND `overstay_amount` >= 0 AND `refund_amount` >= 0
    AND `refund_amount` <= `total_amount`
  );

ALTER TABLE `booking_holds`
  ADD CONSTRAINT `chk_holds_interval` CHECK (`end_at` > `start_at`);

ALTER TABLE `parking_spaces`
  ADD CONSTRAINT `chk_spaces_rate` CHECK (`hourly_rate` > 0);

ALTER TABLE `parking_lots`
  ADD CONSTRAINT `chk_lots_max_stay` CHECK (`max_stay_hours` > 0),
  ADD CONSTRAINT `chk_lots_hours` CHECK (`is_24_hours` = 1 OR (`opens_at` IS NOT NULL AND `closes_at` IS NOT NULL));

ALTER TABLE `payments`
  ADD CONSTRAINT `chk_payments_amount` CHECK (`amount` >= 0);

ALTER TABLE `tickets`
  ADD CONSTRAINT `chk_tickets_window` CHECK (`valid_until` > `valid_from`);

ALTER TABLE `parking_sessions`
  ADD CONSTRAINT `chk_sessions_exit` CHECK (`exit_at` IS NULL OR `exit_at` >= `entry_at`),
  ADD CONSTRAINT `chk_sessions_charge` CHECK (`extra_charge` >= 0 AND `overstay_minutes` >= 0);

ALTER TABLE `pricing_rules`
  ADD CONSTRAINT `chk_pricing_value` CHECK (`value` >= 0);

-- Audit logs are append-only: history cannot be rewritten through the application or SQL clients.
CREATE TRIGGER `trg_audit_logs_no_update` BEFORE UPDATE ON `audit_logs`
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';

CREATE TRIGGER `trg_audit_logs_no_delete` BEFORE DELETE ON `audit_logs`
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
