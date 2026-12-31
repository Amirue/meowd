/** Ready-made prompts for facilitators who want to open a board in one click. */
export const TEMPLATES = [
  {
    id: 'checkin',
    label: 'Check-in',
    emoji: '☀️',
    prompt: 'How are you arriving today?',
    description: 'Open a workshop, lecture or team meeting.',
  },
  {
    id: 'retro',
    label: 'Retro',
    emoji: '🌀',
    prompt: 'How did this sprint feel?',
    description: 'Start a retrospective with how the sprint really felt.',
  },
  {
    id: 'pulse',
    label: 'Session pulse',
    emoji: '✨',
    prompt: 'How was today’s session?',
    description: 'Close a session and see how people are leaving.',
  },
  {
    id: 'custom',
    label: 'Custom',
    emoji: '✏️',
    prompt: '',
    description: 'Write your own question.',
  },
  {
    id: 'beforeafter',
    label: 'Before → After',
    emoji: '🔁',
    prompt: 'How are you arriving today?',
    description: 'Run an opening and a closing check-in, and compare each person’s two cats.',
  },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]['id'];
export const TEMPLATE_IDS = TEMPLATES.map((template) => template.id) as [TemplateId, ...TemplateId[]];

/** Template that runs an opening round (Before) and a closing round (After). */
export const BEFORE_AFTER_TEMPLATE = 'beforeafter';
export const AFTER_PROMPT_IDEA = 'How are you leaving today?';

export function templateLabel(id: string): string {
  return TEMPLATES.find((template) => template.id === id)?.label ?? 'Custom';
}

export function isBeforeAfter(template: string): boolean {
  return template === BEFORE_AFTER_TEMPLATE;
}

/**
 * Round 1 on a Before → After board is the opening check-in; every later round
 * is a closing check-in compared against it. Other boards just use round numbers.
 */
export function roundLabel(template: string, round: number): string {
  if (!isBeforeAfter(template)) return `Round ${round}`;
  return round === 1 ? 'Before' : 'After';
}
