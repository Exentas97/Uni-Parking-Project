-- Update parking lot name and slug from SmartPark to ParkEase
UPDATE `parking_lots`
SET `name` = 'ParkEase Central', `slug` = 'parkease-central'
WHERE `slug` = 'smartpark-central' OR `name` = 'SmartPark Central';
