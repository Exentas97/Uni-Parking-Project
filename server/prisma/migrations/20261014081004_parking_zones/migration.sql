-- CreateTable
CREATE TABLE `parking_zones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lot_id` INTEGER NOT NULL,
    `code` VARCHAR(8) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `level` INTEGER NOT NULL DEFAULT 0,
    `kind` ENUM('GENERAL', 'EXPRESS', 'EV', 'MOTORCYCLE', 'LARGE', 'ROOFTOP') NOT NULL DEFAULT 'GENERAL',
    `description` VARCHAR(255) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `parking_zones_lot_id_sort_order_idx`(`lot_id`, `sort_order`),
    UNIQUE INDEX `parking_zones_lot_id_code_key`(`lot_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `parking_zones` ADD CONSTRAINT `parking_zones_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `parking_lots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: every zone code already used by a space becomes a zone row,
-- so the foreign key below can be added to a database that already has spaces.
INSERT INTO `parking_zones` (`lot_id`, `code`, `name`, `level`, `sort_order`, `updated_at`)
SELECT DISTINCT `lot_id`, `zone`, CONCAT('Zone ', `zone`), 0, 0, CURRENT_TIMESTAMP(3)
FROM `parking_spaces`;

-- AddForeignKey
ALTER TABLE `parking_spaces` ADD CONSTRAINT `parking_spaces_lot_id_zone_fkey` FOREIGN KEY (`lot_id`, `zone`) REFERENCES `parking_zones`(`lot_id`, `code`) ON DELETE RESTRICT ON UPDATE CASCADE;
