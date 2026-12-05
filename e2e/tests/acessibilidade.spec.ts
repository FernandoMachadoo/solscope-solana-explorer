import { SCREENS } from './pages.js';
import { expectNoSeriousViolations, test } from './support.js';

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`axe, tema ${colorScheme === 'dark' ? 'escuro' : 'claro'}`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } });

    for (const screen of SCREENS) {
      test(`${screen.name} sem violações sérias`, async ({ page }) => {
        await screen.open(page);
        await expectNoSeriousViolations(page);
      });
    }
  });
}
