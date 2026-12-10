// Short names and footer groups for topics, by slug. Titles are full questions,
// which are too long for the footer. A topic missing here falls back to its title
// and is listed under the last group.
export const TOPIC_GROUPS: { title: string; tone: string; slugs: string[] }[] = [
    {
        title: 'Distributions',
        tone: 'text-series-1',
        slugs: ['normal-distributions-in-nature', 'sampling-distributions', 'bayes-rule'],
    },
    {
        title: 'Models',
        tone: 'text-series-2',
        slugs: ['linear-regression', 'interaction-effects', 'logit', 'odds-ratio-collapsibility', 'marginalization'],
    },
];

export const SHORT_NAMES: Record<string, string> = {
    'normal-distributions-in-nature': 'Normal distributions in nature',
    'sampling-distributions': 'Sampling distributions',
    'bayes-rule': "Bayes' rule",
    'linear-regression': 'Linear regression',
    'interaction-effects': 'Interaction effects',
    logit: 'Logits',
    'odds-ratio-collapsibility': 'Odds-ratio collapsibility',
    marginalization: 'Marginalization',
};
