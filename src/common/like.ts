/** Builds a LIKE pattern that matches the text literally, anywhere in the value. */
export const contains = (text: string) =>
  '%' + text.replace(/[\\%_]/g, '\\$&') + '%';
