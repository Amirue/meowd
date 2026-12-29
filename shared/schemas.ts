import { z } from 'zod';
import { MOOD_IDS } from './moods.ts';
import { TEMPLATE_IDS } from './prompts.ts';

/** Reject control characters (newlines, tabs, NUL, ...) in single-line user text. */
function hasNoControlChars(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  return !/[\u0000-\u001f\u007f]/.test(value);
}

export const NAME_MAX = 24;
export const CAPTION_MAX = 60;
export const PROMPT_MAX = 100;

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Please add your name')
  .max(NAME_MAX, `Keep your name to ${NAME_MAX} characters`)
  .refine(hasNoControlChars, 'Please use plain text for your name');

export const captionSchema = z
  .string()
  .max(CAPTION_MAX, `Keep captions to ${CAPTION_MAX} characters`)
  .refine(hasNoControlChars, 'Please use plain text for your caption')
  .transform((value) => value.replace(/\s+/g, ' ').trim())
  .optional()
  .default('');

export const promptSchema = z
  .string()
  .trim()
  .min(3, 'The prompt needs at least 3 characters')
  .max(PROMPT_MAX, `Keep the prompt to ${PROMPT_MAX} characters`)
  .refine(hasNoControlChars, 'Please use plain text for the prompt');

export const moodIdSchema = z.enum(MOOD_IDS);

export const tokenSchema = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

export const previewTokenSchema = z
  .string()
  .min(8)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/);

export const createBoardSchema = z.object({
  prompt: promptSchema,
  template: z.enum(TEMPLATE_IDS),
});

export const newRoundSchema = z.object({
  prompt: promptSchema,
});

export const boardStatusSchema = z.object({
  status: z.enum(['open', 'closed']),
});

export const previewSchema = z.object({
  moodId: moodIdSchema,
  caption: captionSchema,
});

export const submitParticipantSchema = z.object({
  token: tokenSchema,
  name: nameSchema,
  moodId: moodIdSchema,
  caption: captionSchema,
  previewToken: previewTokenSchema.optional(),
});

export const boardCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,8}$/, 'That board code does not look right');

export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type PreviewInput = z.infer<typeof previewSchema>;
export type SubmitParticipantInput = z.infer<typeof submitParticipantSchema>;
