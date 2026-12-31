/**
 * The curated mood catalogue.
 *
 * Cataas has an open, community-tagged library: some tags have no cats, the
 * full tag list contains NSFW and offensive labels, and a tag's cats don't
 * always look like the mood they're tagged with. So we never accept a tag
 * from the browser. Each mood instead maps to:
 *
 *   1. `catIds` — hand-picked Cataas cats that visibly look like the mood
 *      (server-side allowlist; tried first, shuffled so "Shuffle cat" varies).
 *   2. `tag` / `fallbackTag` — allowlisted tag pools used only if the pinned
 *      cats are unavailable.
 *
 * Every pinned cat was checked live against `/cat/{id}/says/{text}?json=true`
 * on 1 Jan 2027, and every tag count against `/api/cats?tags=<tag>&limit=100`
 * on 29 Dec 2026.
 */
export const MOODS = [
  {
    id: 'happy',
    label: 'Happy',
    emoji: '😸',
    tag: 'happy', // 8 cats
    fallbackTag: 'cute', // 100+ cats
    catIds: [
      '0DVs2d6bIVIt3ehk', // party hat + birthday cake
      '5w3BlQo4wqJTLDJk', // grey cat, eyes closed, being petted
      'P8EJ6pT54XZPkEyN', // tuxedo cat, bright-eyed open-mouth smile
      'u6ioYMUtOv4yLjRo', // tabby asleep with a smile
      'O4W1FFzc6kU3TW6K', // grey tabby, mouth-open laugh
      'ac5e2f6d-472e-4efc-b0c7-3debe5e5e486', // fluffy cat mid-yawn / "singing"
      '6wBAE65NYucO0oxr', // black-and-white cat relaxed on the sofa
      'Gcip5bmpURqUjzR8', // two smol orange kittens
    ],
    tint: '#FFD66B',
    hint: 'Good vibes',
  },
  {
    id: 'excited',
    label: 'Excited',
    emoji: '🤩',
    tag: 'excited', // 2 cats
    fallbackTag: 'silly', // 31 cats
    catIds: [
      '208b30ae-0d12-427a-aba8-c05acca49145', // tabby playing on a blanket
      '4zJgFagrJcsYIDks', // two cats, tongues out
      'aaecdcab-e0b1-4dac-a984-4758d2f5780a', // kitten mid-play, big eyes
      'dBaJIho0PvGiwVsm', // kitten popping out of a box
      '7GdrxsA3zKWA4BqG', // black cat climbing the wall
      '5qmyjwK04hQx5MtY', // two black cats, wide-eyed
      '22jBEKTpeQ6lJ5Tz', // orange cat playing with a toy
      'c6e27014-10c7-43e4-90bc-5b3c7be3474d', // silly tongue-out close-up
    ],
    tint: '#FFB4A2',
    hint: "Let's go",
  },
  {
    id: 'curious',
    label: 'Curious',
    emoji: '🧐',
    tag: 'curious', // 3 cats
    fallbackTag: 'thinking', // 3 cats
    catIds: [
      'frkgcYXWwgvydeRX', // white kitten peeking, huge eyes
      'NKeOpRP8H27fyhSO', // wide-eyed cat looking up at the camera
      'uVCinrsFnEch7Yen', // orange tabby, wide-eyed close-up
      'xNJhZQhujNTX5DcX', // tabby with a paw on its chin, thinking
      '2b91b148-3b04-4c18-ac8e-c4f7b61393b1', // orange cat, head tilt
      '1lRTakFWluHo5xmu', // cream kitten approaching the camera
      'SaAecHM6ltvNJrAa', // alert black cat staring
      'GSectWVNRGOVZhDC', // grey cat giving a sideways look
    ],
    tint: '#B8E0D2',
    hint: 'Tell me more',
  },
  {
    id: 'chill',
    label: 'Chill',
    emoji: '😌',
    tag: 'chill', // 4 cats
    fallbackTag: 'relaxed', // 2 cats
    catIds: [
      'DVdfDJqiPEZPomPE', // grey-and-white cat loafing on a blanket
      'u0RWhF7RB5CjdXKt', // tabby tucked into bed
      'I0SYNuBH7I707Q1q', // black cat stretched out in the sun
      'eM4V1ft6sMLCRsUF', // white cat lounging on its back
      'bvONXVrjtmIep6c8', // tuxedo cat, eyes closed
      'uhJ4HGpGe8NvyF5B', // two kittens cuddling
      'iHrsQHbmG7rkJU3F', // cat relaxing on a cushion
      'bnbpign10j2cQhmN', // tabby resting on a windowsill
    ],
    tint: '#CDE7BE',
    hint: 'All good',
  },
  {
    id: 'sleepy',
    label: 'Sleepy',
    emoji: '😴',
    tag: 'sleepy', // 56 cats
    fallbackTag: 'tired', // 10 cats
    catIds: [
      'hKHCzTzJo6cuNz2p', // orange cat, eyes closed, dozing
      'NuiseZrxD2yP5sst', // grey-and-white cat fast asleep
      'AuJJH4ix0xUZZb3s', // cats in watermelon hats, asleep
      'K2tkCwJsYodPFVyq', // ginger cat stretched out asleep
      'sRqxQMNKI6Hpj7mA', // black cat asleep on a pillow
      'dJw3zzfxxDir6ABl', // white cat curled up
      '6NqaocCuq3ty0ojQ', // two cats cuddling in their sleep
      'OVa5yTjWlorr8cpN', // cat asleep at a computer screen
    ],
    tint: '#C7CEEA',
    hint: 'Need coffee',
  },
  {
    id: 'confused',
    label: 'Confused',
    emoji: '🙀',
    tag: 'confused', // 11 cats
    fallbackTag: 'derp', // 5 cats
    catIds: [
      'TunDCA1NOifav0F0', // grey kitten, head tilt
      'BYtyLnxQbP3N2jyc', // ginger cat, wide-eyed derp
      'g1jbYlcEug4haO9Q', // small orange kitten, puzzled
      'cZyIaYA7oMAdXgiy', // tabby with a "wait, why?" face
      'fceaGtYDvo5mEBDl', // tabby, startled wide eyes
      'aAZvpzuvIspNZB3H', // white cat nose-to-camera, mouth open
      '7kAJ3Huta4I97pm2', // cat with a blep
      '3TIat1ABdwhO9lJl', // dark cat sitting in a box
    ],
    tint: '#E2D1F9',
    hint: 'Wait, what?',
  },
  {
    id: 'grumpy',
    label: 'Grumpy',
    emoji: '😾',
    tag: 'grumpy', // 5 cats
    fallbackTag: 'angry', // 25 cats
    catIds: [
      'KF6aJ1ofTsWh2AiZ', // Grumpy Cat in a tinsel crown
      'fiOdyUoC4eu2AIf1', // white cat glaring
      'CETKLqeZF56H4liq', // fluffy grey cat hissing
      'iaQ7TgfKYQXIubuW', // white cat glaring down at the camera
      'Ap64LsV1pS6lzlL2', // grey cat looking thoroughly unimpressed
      '6axx1t3gUOFejDkz', // black-and-white cat, unimpressed on gravel
      'Ic2f1nyK5vY9ZHeu', // calico glaring in the grass
      'FEqFw9hF0tK6YQ7i', // angry cat mid-yowl
    ],
    tint: '#F7C8C8',
    hint: 'Not today',
  },
  {
    id: 'overwhelmed',
    label: 'Overwhelmed',
    emoji: '😵‍💫',
    tag: 'screaming', // 3 cats
    fallbackTag: 'shocked', // 7 cats
    catIds: [
      '4a0f5958-b887-447c-858c-bd80986233b3', // "screaming goober", mouth wide open
      '1345cbda-b3d0-422b-8c43-2db6286c529b', // white cat mid-scream
      'AhKA6isXTzPms8Id', // tuxedo kitten, mouth open
      'bgOtqq1YmQ3fxTeH', // shocked nose-to-camera close-up
      'd9p2AdRYplbYTcvH', // cat yowling on a bed
      'jA2Ur6xXfJC5TGhO', // tuxedo cat yowling in the grass
      'VBuWqadTPoheDaw5', // white cat, wide-mouthed shock
      'xhVCW4QjAMgLMhTz', // spooked cat hiding in a bag
    ],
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
