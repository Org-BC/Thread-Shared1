export const validateText = (raw: string, label = 'Value'): string | null =>
  raw.trim() === '' ? `${label} is required` : null;

export const validateCount = (raw: string, label = 'Value'): string | null =>
  /^\d+$/.test(raw.trim()) ? null : `${label} must be a non-negative whole number`;

export const validatePrice = (raw: string, label = 'Value'): string | null => {
  const t = raw.trim();
  return t !== '' && Number.isFinite(Number(t)) && Number(t) >= 0
    ? null
    : `${label} must be a non-negative number`;
};
