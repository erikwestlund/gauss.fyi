// Mirrors the Concept, Exploration, and CMS content serialized props.
export interface Concept {
    id: number;
    slug: string;
    title: string;
    summary: string;
    position: number;
    // The home page section the question is listed under.
    section_id: number | null;
    prerequisites: string[];
    // Slugs of the page's simulations; each has its own URL.
    simulations: string[];
    // Topic tags as kebab-case slugs, such as `regression` or `interaction-effects`.
    tags: string[];
    component: string;
}

// A home page section with its questions, in order.
export interface SectionGroup {
    slug: string;
    title: string;
    concepts: Concept[];
}

export interface TagSummary {
    slug: string;
    label: string;
    count: number;
}

export interface Exploration {
    id: string;
    concept_id: number;
    state: unknown;
    seed: number;
}

export interface ResolvedBlock {
    label: string;
    title: string;
    body: string;
}

export interface ResolvedPage {
    title: string | null;
    summary: string | null;
    has_draft: boolean;
    blocks: Record<string, ResolvedBlock>;
}

export type ConceptContent = Record<string, ResolvedPage>;

export interface ConceptPageProps {
    concept: Concept;
    // The simulation named in the URL, as in /concepts/{concept}/{simulation}.
    simulation: string | null;
    exploration: Exploration | null;
    content?: ConceptContent;
    previewingDraft?: boolean;
}
