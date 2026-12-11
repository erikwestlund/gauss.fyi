// Renders the 1200×630 sharing images into public/og/, one per simulation in
// the sitemap plus the site's own card. Run it against the local server after
// changing a title, summary, or illustration, and commit the images:
//
//   npm run og:images                      (uses http://127.0.0.1:8100)
//   npm run og:images -- http://localhost:8000
//
// The cards are the local-only /og-cards pages, captured with headless Chrome.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const base = (process.argv[2] ?? 'http://127.0.0.1:8100').replace(/\/$/, '');
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
const simulations = [...sitemap.matchAll(/<loc>[^<]*\/concepts\/([^/<]+)\/([^/<]+)<\/loc>/g)].map(
    ([, concept, simulation]) => ({
        card: `/og-cards/${concept}/${simulation}`,
        image: `og/${concept}/${simulation}.png`,
    }),
);
const cards = [{ card: '/og-cards', image: 'og/home.png' }, ...simulations];

for (const { card, image } of cards) {
    const out = join('public', image);
    mkdirSync(dirname(out), { recursive: true });
    execFileSync(
        chrome,
        [
            '--headless=new',
            '--disable-gpu',
            '--hide-scrollbars',
            '--force-device-scale-factor=1',
            '--window-size=1200,630',
            '--virtual-time-budget=4000',
            // The cards are always light, whatever this machine's appearance.
            '--blink-settings=preferredColorScheme=1',
            `--screenshot=${out}`,
            `${base}${card}`,
        ],
        { stdio: 'ignore' },
    );
    console.log(`${out}  ←  ${card}`);
}
