/**
 * The curated mood catalogue.
 *
 * Cataas has an open, community-tagged library: some tags have no cats, and the
 * full tag list contains NSFW and offensive labels. So we never accept a tag
 * from the browser. The browser sends a mood id, and the server maps it to one
 * of the allowlisted tags below (with a tested fallback).
 *
 * Counts checked live against /api/cats?tags=<tag>&limit=100 on 29 Dec 2026.
 */
export const MOODS = [
  {
    id: 'happy',
    label: 'Happy',
    emoji: '😸',
    tag: 'happy', // 8 cats
    fallbackTag: 'cute', // 100+ cats
    tint: '#FFD66B',
    hint: 'Good vibes',
  },
  {
    id: 'excited',
    label: 'Excited',
    emoji: '🤩',
    tag: 'excited', // 2 cats
    fallbackTag: 'silly', // 31 cats
    tint: '#FFB4A2',
    hint: "Let's go",
  },
  {
    id: 'curious',
    label: 'Curious',
    emoji: '🧐',
    tag: 'curious', // 3 cats
    fallbackTag: 'thinking', // 3 cats
    tint: '#B8E0D2',
    hint: 'Tell me more',
  },
  {
    id: 'chill',
    label: 'Chill',
    emoji: '😌',
    tag: 'chill', // 4 cats
    fallbackTag: 'relaxed', // 2 cats
    tint: '#CDE7BE',
    hint: 'All good',
  },
  {
    id: 'sleepy',
    label: 'Sleepy',
    emoji: '😴',
    tag: 'sleepy', // 56 cats
    fallbackTag: 'tired', // 10 cats
    tint: '#C7CEEA',
    hint: 'Need coffee',
  },
  {
    id: 'confused',
    label: 'Confused',
    emoji: '🙀',
    tag: 'confused', // 11 cats
    fallbackTag: 'derp', // 5 cats
    tint: '#E2D1F9',
    hint: 'Wait, what?',
  },
  {
    id: 'grumpy',
    label: 'Grumpy',
    emoji: '😾',
    tag: 'grumpy', // 5 cats
    fallbackTag: 'angry', // 25 cats
    tint: '#F7C8C8',
    hint: 'Not today',
  },
  {
    id: 'overwhelmed',
    label: 'Overwhelmed',
    emoji: '😵‍💫',
    tag: 'screaming', // 3 cats
    fallbackTag: 'shocked', // 7 cats
    tint: '#FFD1DC',
    hint: 'Too much',
  },
] as const;

export type Mood = (typeof MOODS)[number];
export type MoodId = Mood['id'];

export const MOOD_IDS = MOODS.map((mood) => mood.id) as [MoodId, ...MoodId[]];

export function getMood(id: string): Mood | undefined {
  return MOODS.find((mood) => mood.id === id);
}

export function moodLabel(id: string): string {
  return getMood(id)?.label ?? 'Mood';
}
