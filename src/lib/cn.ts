/** Joins class names and drops empty values. Tailwind classes stay in className. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
