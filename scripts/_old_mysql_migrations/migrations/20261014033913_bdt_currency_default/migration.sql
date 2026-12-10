-- AlterTable
ALTER TABLE `bookings` MODIFY `currency` CHAR(3) NOT NULL DEFAULT 'BDT';

-- AlterTable
ALTER TABLE `payments` MODIFY `currency` CHAR(3) NOT NULL DEFAULT 'BDT';
