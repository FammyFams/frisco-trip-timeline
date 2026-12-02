export const categories = [
  'travel',
  'stay',
  'food',
  'sights',
  'sports',
  'family',
  'shopping',
  'nightlife',
  'other',
] as const;

export type Category = (typeof categories)[number];

export const categoryLabels: Record<Category, string> = {
  travel: 'Travel',
  stay: 'Home base',
  food: 'Food',
  sights: 'Sightseeing',
  sports: 'Sports',
  family: 'Family',
  shopping: 'Shopping',
  nightlife: 'Night out',
  other: 'Stop',
};
