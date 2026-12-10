// Mirrors the Concept and Exploration models' serialized props.
export interface Concept {
    id: number;
    slug: string;
    title: string;
    summary: string;
    position: number;
    prerequisites: string[];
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
    exploration: Exploration | null;
}
