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
] as const;

export type TemplateId = (typeof TEMPLATES)[number]['id'];
export const TEMPLATE_IDS = TEMPLATES.map((template) => template.id) as [TemplateId, ...TemplateId[]];

export function templateLabel(id: string): string {
  return TEMPLATES.find((template) => template.id === id)?.label ?? 'Custom';
}
