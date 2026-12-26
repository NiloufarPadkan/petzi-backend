/**
 * Demo data never lands in a real database by accident: with
 * NODE_ENV=production the seeds run only when DEMO_DATA=true says so.
 */
export function assertDemoDataAllowed(script: string): void {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.DEMO_DATA !== 'true'
  ) {
    console.error(
      `${script}: refusing to run with NODE_ENV=production (set DEMO_DATA=true on a demo server)`,
    );
    process.exit(1);
  }
}
