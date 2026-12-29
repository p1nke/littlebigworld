// Words for the places in a child's world.
//   places.one.<kind>    name of a single place that has no name of its own, or the label under one that has
//   places.many.<kind>   heading of a list
//   places.count.<kind>  with a number: t('places.count.playground', { n: 2 }) → '2 playgrounds'
//   places.status.<status>, places.check.<kind>: see `Place` and `Check` in docs/CONTRACT.md
export default {
  'one.playground': 'Playground',
  'one.park': 'Park',
  'one.pitch': 'Sports pitch',
  'one.kindergarten': 'Kindergarten',
  'one.primary': 'Primary school',
  'one.school': 'School',
  'one.library': 'Library',
  'one.ice_cream': 'Ice cream',
  'one.shop': 'Shop',
  'one.water_play': 'Swimming spot',
  'one.toilets': 'Public toilet',

  'many.playground': 'Playgrounds',
  'many.park': 'Parks',
  'many.pitch': 'Sports pitches',
  'many.kindergarten': 'Kindergartens',
  'many.primary': 'Primary schools',
  'many.school': 'Other schools',
  'many.library': 'Libraries',
  'many.ice_cream': 'Ice cream',
  'many.shop': 'Shops',
  'many.water_play': 'Swimming spots',
  'many.toilets': 'Public toilets',

  'count.playground': { one: '{n} playground', other: '{n} playgrounds' },
  'count.park': { one: '{n} park', other: '{n} parks' },
  'count.pitch': { one: '{n} sports pitch', other: '{n} sports pitches' },
  'count.kindergarten': { one: '{n} kindergarten', other: '{n} kindergartens' },
  'count.primary': { one: '{n} primary school', other: '{n} primary schools' },
  'count.school': { one: '{n} other school', other: '{n} other schools' },
  'count.library': { one: '{n} library', other: '{n} libraries' },
  'count.ice_cream': { one: '{n} place for ice cream', other: '{n} places for ice cream' },
  'count.shop': { one: '{n} shop', other: '{n} shops' },
  'count.water_play': { one: '{n} swimming spot', other: '{n} swimming spots' },
  'count.toilets': { one: '{n} public toilet', other: '{n} public toilets' },

  'status.inside': 'No fast road in the way',
  'status.cut-off': 'A fast road is in the way',
  'status.far': 'Further than the longest walk',

  'check.water': 'Open water',
  'check.rail': 'Railway tracks',
  'check.tram': 'Tram tracks',
  'check.unsure-speed': 'Speed not on the map',
  'check.no-pavement': 'No pavement',
  'check.map-gap': 'Gap in the map near home',
};
