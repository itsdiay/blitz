/**
 * App-specific local fixtures. The generic seeder creates one user per role.
 * Add owner-scoped rows here so screenshots are not empty states.
 *
 * @param {{ url: string, users: Record<string, object>, config: object, dryRun: boolean }} ctx
 */
export async function seedFixtures(_ctx) {
  return { inserted: 0 };
}
