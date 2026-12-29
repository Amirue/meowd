/** Ready-made prompts for facilitators who want to open a board in one click. */
export const TEMPLATES = [
  {
    id: 'checkin',
    label: 'Check-in',
    emoji: '☀️',
    prompt: 'How are you arriving today?',
    description: 'Warm up a workshop, stand-up or meeting.',
  },
  {
    id: 'retro',
    label: 'Retro',
    emoji: '🌀',
    prompt: 'How did this sprint feel?',
    description: 'Open a retrospective with the room’s real mood.',
  },
  {
    id: 'pulse',
    label: 'Session pulse',
    emoji: '✨',
    prompt: 'How was today’s session?',
    description: 'Close a workshop or interview on a high.',
  },
  {
    id: 'custom',
    label: 'Custom',
    emoji: '✏️',
    prompt: '',
    description: 'Write your own question.',
  },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]['id'];
export const TEMPLATE_IDS = TEMPLATES.map((template) => template.id) as [TemplateId, ...TemplateId[]];

export function templateLabel(id: string): string {
  return TEMPLATES.find((template) => template.id === id)?.label ?? 'Custom';
}
