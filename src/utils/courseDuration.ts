// One course must show the same length on every public page. Thresholds match the preview the admin
// sees in CourseCreatePage ("≈ N weeks on landing page").
export function formatCourseDuration(hrs: number | string | null | undefined): string {
  const h = Number(hrs);
  if (!h) return 'Self-paced';
  if (h < 5) return `${h} hrs`;
  if (h < 80) return `${Math.round(h / 3)} weeks`;
  return `${Math.round(h / 20)} months`;
}
