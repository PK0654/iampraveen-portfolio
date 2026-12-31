import type { WeatherId } from './taxonomy';

/** Regions, only as fine as clothes need: what the weather usually does and which festivals people dress for. */
export type Region = '' | 'north' | 'west' | 'south' | 'east' | 'northeast' | 'hills' | 'abroad';
export const REGIONS: { id: Region; label: string }[] = [
  { id: 'north', label: 'North and central' }, { id: 'west', label: 'West' }, { id: 'south', label: 'South' }, { id: 'east', label: 'East' }, { id: 'northeast', label: 'Northeast' }, { id: 'hills', label: 'Hills' }, { id: 'abroad', label: 'Outside India' },
];
/** Usual daytime weather, January to December. A typical year, not a forecast. */
const USUAL: Record<Exclude<Region, '' | 'abroad'>, WeatherId[]> = {
  north: ['cool', 'mild', 'warm', 'hot', 'hot', 'hot', 'monsoon', 'monsoon', 'warm', 'warm', 'mild', 'cool'],
  west: ['warm', 'warm', 'hot', 'hot', 'hot', 'monsoon', 'monsoon', 'monsoon', 'monsoon', 'hot', 'warm', 'warm'],
  south: ['warm', 'warm', 'hot', 'hot', 'hot', 'monsoon', 'monsoon', 'monsoon', 'warm', 'monsoon', 'monsoon', 'warm'],
  east: ['mild', 'warm', 'hot', 'hot', 'hot', 'monsoon', 'monsoon', 'monsoon', 'monsoon', 'warm', 'warm', 'mild'],
  northeast: ['mild', 'mild', 'warm', 'warm', 'monsoon', 'monsoon', 'monsoon', 'monsoon', 'monsoon', 'warm', 'mild', 'mild'],
  hills: ['cold', 'cold', 'cool', 'cool', 'mild', 'mild', 'monsoon', 'monsoon', 'mild', 'cool', 'cool', 'cold'],
};
export const usualWeather = (r: Region, d = new Date()): WeatherId | null => (r === '' || r === 'abroad' ? null : USUAL[r][d.getMonth()]);
export const seasonName = (d = new Date()) => ['Winter', 'Winter', 'Summer', 'Summer', 'Summer', 'Monsoon', 'Monsoon', 'Monsoon', 'Monsoon', 'Festive season', 'Festive season', 'Winter'][d.getMonth()];

export type Festival = { name: string; where?: Region[]; /** a day people put on ethnic or festive clothes for */ dress?: boolean };
/** Same date every year. */
const FIXED: Record<string, Festival> = { '01-26': { name: 'Republic Day' }, '08-15': { name: 'Independence Day' }, '12-25': { name: 'Christmas' }, '01-13': { name: 'Lohri', where: ['north'], dress: true }, '04-14': { name: 'Baisakhi and regional new year', dress: true } };
/** Dates that move with the moon. Regions and moon sightings can shift them by a day, which the app says next to them. */
const MOVES: Record<string, Festival> = {
  '2027-01-15': { name: 'Pongal and Sankranti', dress: true }, '2027-03-10': { name: 'Eid al-Fitr', dress: true }, '2027-03-22': { name: 'Holi', dress: true }, '2027-05-17': { name: 'Eid al-Adha', dress: true }, '2027-08-17': { name: 'Raksha Bandhan', dress: true }, '2027-08-25': { name: 'Janmashtami', dress: true },
  '2027-09-04': { name: 'Ganesh Chaturthi', dress: true }, '2027-09-12': { name: 'Onam', where: ['south'], dress: true }, '2027-10-07': { name: 'Durga Puja', where: ['east', 'northeast'], dress: true }, '2027-10-09': { name: 'Dussehra', dress: true }, '2027-10-29': { name: 'Diwali', dress: true },
};
export const festivalOn = (key: string, r: Region): Festival | null => { if (r === 'abroad') return null; const f = MOVES[key] ?? FIXED[key.slice(5)]; return f && (!f.where || !r || f.where.includes(r)) ? f : null; };
