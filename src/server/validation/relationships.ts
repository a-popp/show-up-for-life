import { z } from 'zod';

export const GROUP_NAME_MIN_LENGTH = 1;
export const GROUP_NAME_MAX_LENGTH = 80;
export const GROUP_DESCRIPTION_MAX_LENGTH = 2000;
export const FRIEND_CODE_LENGTH = 8;
export const FRIEND_CODE_VALIDITY_HOURS = 48;
export const INVITE_LINK_VALIDITY_HOURS = 72;

/** Crockford base32 without ambiguous characters (0/O, 1/I/L excluded). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

export const friendCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    new RegExp(`^[${CODE_ALPHABET}]{${FRIEND_CODE_LENGTH}}$`),
    'Please enter the 8-character friend code.',
  );

export const groupNameSchema = z
  .string()
  .trim()
  .min(GROUP_NAME_MIN_LENGTH, 'Please enter a group name.')
  .max(
    GROUP_NAME_MAX_LENGTH,
    `Group names can be at most ${GROUP_NAME_MAX_LENGTH} characters.`,
  );

export const groupDescriptionSchema = z
  .string()
  .trim()
  .max(
    GROUP_DESCRIPTION_MAX_LENGTH,
    `Descriptions can be at most ${GROUP_DESCRIPTION_MAX_LENGTH} characters.`,
  );

export const groupVisibilitySchema = z.enum([
  'invite_only',
  'private_searchable',
  'public',
]);

export const inviteLinkMinRoleSchema = z.enum(['owner', 'admin', 'member']);

export const createGroupSchema = z.object({
  name: groupNameSchema,
  description: groupDescriptionSchema,
  visibility: groupVisibilitySchema.default('invite_only'),
});

export const updateGroupSchema = z.object({
  name: groupNameSchema.optional(),
  description: groupDescriptionSchema.optional(),
  visibility: groupVisibilitySchema.optional(),
  inviteLinksEnabled: z.boolean().optional(),
  inviteLinkMinRole: inviteLinkMinRoleSchema.optional(),
});

export const userIdParamSchema = z.string().min(1).max(128);
export const groupIdParamSchema = z.guid();

export const discoveryEmailSchema = z.object({
  email: z.email('Please enter a valid email address.'),
});

export const transferOwnershipSchema = z.object({
  newOwnerId: userIdParamSchema,
});

export const designateSuccessorSchema = z.object({
  successorAdminId: userIdParamSchema,
});

export const inviteMemberSchema = z.object({
  inviteeId: userIdParamSchema,
});

export const changeRoleSchema = z.object({
  role: z.enum(['admin', 'member']),
});

export const inviteLinkCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z2-9]{8,32}$/, 'Invalid invite link code.');

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
