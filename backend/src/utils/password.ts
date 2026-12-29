export const MIN_PASSWORD_LENGTH = 6;

/** Every place that sets a password asks this; the forms check it too. */
export const isAcceptablePassword = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= MIN_PASSWORD_LENGTH;

export const WEAK_PASSWORD = {
  error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
  code: 'WEAK_PASSWORD',
};
