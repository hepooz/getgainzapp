/** The efforts offered on the RPE keypad, easiest first. */
export const RPE_VALUES = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10] as const;

/** What an RPE means in plain words. RPE counts down from 10 by the reps you had left. */
export function describeRpe(rpe: number, seconds = false): string {
  if (rpe >= 10) return "Nothing left";
  if (seconds) return rpe >= 9 ? "Nearly at your limit" : rpe >= 7.5 ? "Hard, with a little left" : "Plenty left";
  if (rpe === 9.5) return "Maybe 1 rep left";
  const left = 10 - rpe;
  if (Number.isInteger(left)) return `${left} ${left === 1 ? "rep" : "reps"} left`;
  return `${Math.floor(left)} to ${Math.ceil(left)} reps left`;
}
