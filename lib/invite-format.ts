/** Shows a stored code (A-Z, 0-9) in groups of four, e.g. 3F9A-0C21-B7E4. */
export function formatInviteCode(code: string): string {
  return code.match(/.{1,4}/g)?.join("-") ?? code;
}
