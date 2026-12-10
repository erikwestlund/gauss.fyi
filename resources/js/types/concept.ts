// Mirrors the Concept and Exploration models' serialized props.
export interface Concept {
    id: number;
    slug: string;
    title: string;
    summary: string;
    position: number;
    prerequisites: string[];
    // Slugs of the page's simulations; each has its own URL.
    simulations: string[];
    component: string;
}

export interface Exploration {
    id: string;
    concept_id: number;
    state: unknown;
    seed: number;
}

export interface ConceptPageProps {
    concept: Concept;
    // The simulation named in the URL, as in /concepts/{concept}/{simulation}.
    simulation: string | null;
    exploration: Exploration | null;
}
