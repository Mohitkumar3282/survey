/** react-hook-form rules that mirror the server validators. */
export const passwordRules = {
  required: 'Required',
  minLength: { value: 8, message: 'At least 8 characters' },
  validate: (v) => (/[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v)) || 'Needs upper case, lower case and a number',
};
export const phonePattern = { value: /^[6-9]\d{9}$/, message: 'Enter a 10 digit mobile number' };
export const pinPattern = { value: /^[1-9]\d{5}$/, message: 'Enter a 6 digit PIN code' };
export const emailPattern = { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' };
