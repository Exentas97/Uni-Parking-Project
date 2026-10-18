/**
 * The one booking the home-page story is about. Every scene (phone, scanner, garage, captions)
 * reads from here, so they always agree. Zone names, free counts and the price come from the
 * live facility API; these are the story's fixed choices.
 */
export const STORY = {
  zoneCode: 'B', // Level 2 in the seed data
  levelName: 'Level 2',
  floor: 2,
  bay: 'B-04',
  bayIndex: 3,
  start: '6:50',
  end: '8:50',
  hours: 2,
  opens: '6:20', // tickets open the barrier 30 min before arrival
  plate: 'SP-0404',
} as const;
