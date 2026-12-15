export const publicId = (value: string | null) =>
  value && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : null;

export const invitationToken = (value: string | null) =>
  value && /^[a-zA-Z0-9_-]{43}$/.test(value) ? value : null;

export const inviteHours = [1, 24, 72, 168] as const;
export const scheduleHours = [6, 12, 24] as const;
