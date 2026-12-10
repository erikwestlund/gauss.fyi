import type { ReactNode } from 'react';

import type { Example, PageState } from '@/lib/examples';

import type { ExampleRun } from './useExampleRun';

// What every example's walkthrough receives from the page.
export interface WalkthroughProps {
    example: Example;
    state: PageState;
    update: (change: Partial<PageState>) => void;
    run: ExampleRun;
    reducedMotion: boolean;
    speed: number;
    setSpeed: (speed: number) => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}
