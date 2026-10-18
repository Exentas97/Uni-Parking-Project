-- Coordinates are all-or-nothing and must be valid WGS84 values.
ALTER TABLE `parking_lots`
  ADD CONSTRAINT `chk_lots_coordinates` CHECK (
    (`latitude` IS NULL AND `longitude` IS NULL)
    OR (`latitude` BETWEEN -90 AND 90 AND `longitude` BETWEEN -180 AND 180)
  );
