use laravel::db::{self, Json, Transaction, col, values};

#[derive(db::FromRow)]
struct ConceptRow {
    id: i64,
    slug: String,
    simulations: Json<Vec<String>>,
}

struct BlockSeed {
    block_key: &'static str,
    label: &'static str,
    title: &'static str,
    body: &'static str,
    slots: &'static [&'static str],
}

fn page_label(slug: &str) -> String {
    let mut chars = slug.chars();
    chars
        .next()
        .map(|first| first.to_uppercase().chain(chars).collect::<String>().replace('-', " "))
        .unwrap_or_default()
}

fn initial_blocks(concept_slug: &str, page_slug: &str) -> &'static [BlockSeed] {
    match (concept_slug, page_slug) {
        ("normal-distributions-in-nature", "genetics") => GENETICS_BLOCKS,
        ("normal-distributions-in-nature", "measurement") => MEASUREMENT_BLOCKS,
        ("normal-distributions-in-nature", "diffusion") => DIFFUSION_BLOCKS,
        _ => &[],
    }
}

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    let concepts: Vec<ConceptRow> = db::table("concepts")
        .select(["id", "slug", "simulations"])
        .order_by(col("position").asc())
        .get()
        .await?;

    for concept in concepts {
        for (index, sim_slug) in concept.simulations.iter().enumerate() {
            let page_id: i64 = db::table("concept_pages")
                .insert_get_id(
                    values! {
                        concept_id: concept.id,
                        slug: sim_slug.as_str(),
                        position: index as i32,
                        label: page_label(sim_slug),
                        has_draft: false,
                        published_at: laravel::now(),
                        created_at: laravel::now(),
                        updated_at: laravel::now(),
                    },
                    "id",
                )
                .await?;

            let blocks = initial_blocks(&concept.slug, sim_slug);
            for (block_index, block) in blocks.iter().enumerate() {
                let slots: Vec<String> = block.slots.iter().map(|slot| (*slot).to_string()).collect();

                db::table("content_blocks")
                    .insert(values! {
                        concept_page_id: page_id,
                        block_key: block.block_key,
                        position: block_index as i32,
                        label: block.label,
                        title: block.title,
                        body: block.body,
                        slots: Json(slots),
                        has_draft: false,
                        created_at: laravel::now(),
                        updated_at: laravel::now(),
                    })
                    .await?;
            }
        }
    }

    Ok(())
}

const GENETICS_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "Genes and height",
        title: "Height is partially genetic",
        body: "Tall parents tend to have tall children. Twin studies find that genes account for most of the differences in height between people [@silventoinen2003]. People's DNA differs from other people's at many spots in the genome. Each of these differences is called a variant, some of which are linked to height. Each height-linked variant comes in two forms, called alleles: one associated with being taller and the other with being shorter.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-2",
        label: "Two copies",
        title: "Each person carries two copies of each variant",
        body: "One copy of each variant comes from each parent. For each variant, a person has either zero, one, or two copies of the tall-linked allele. A 2022 study of 5.4 million people found 12,111 variants linked to height [@yengo2022].\n\nHere, we simulate {{variants}} variants. With the genetic share of height spread evenly across them, each tall-linked allele adds {{perCopy}} and each short-linked allele subtracts the same amount.",
        slots: &["variants", "perCopy"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "One person",
        title: "One person's height combines variants and environment",
        body: "Person {{person}} carries {{tallerAlleles}} and {{shorterAlleles}} across {{variantCount}}. The difference of {{alleleDifference}} alleles adds {{geneticEffect}}. Their environment, such as nutrition and health in childhood, adds {{environmentEffect}}. Together that makes {{height}}. Click “Show another person” below to see someone with a different mix of variants.\n\n{{formula}}",
        slots: &[
            "person",
            "tallerAlleles",
            "shorterAlleles",
            "variantCount",
            "alleleDifference",
            "geneticEffect",
            "environmentEffect",
            "height",
            "formula",
        ],
    },
    BlockSeed {
        block_key: "step-4",
        label: "Add people",
        title: "Add people to see the distribution of heights",
        body: "Each dot below represents the height of a single person. Click “Add 1” or “Add 5” below to add several at a time. Then use the larger buttons to add more and see how the heights are distributed.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Watch heights accumulate",
        title: "Watch the heights of {{populationCount}} people accumulate",
        body: "Click “Play” below to watch the heights accumulate into a normal-shaped curve. Most people are close to the average height because their tall-linked and short-linked alleles roughly balance. A very tall or very short person needs far more alleles of one kind than the other, which is rare.",
        slots: &["populationCount"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "Fewer variants",
        title: "Height needs many variants to follow the normal curve",
        body: "Real height depends on thousands of variants. Use “Variants” below to give the model fewer. With one variant, people have either zero, one, or two tall-linked alleles, each modified slightly by the environment. With ten the distribution is still uneven. With hundreds or more it follows the normal curve. The total spread stays the same, while the shape of the curve changes.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Simplifications",
        title: "This model simplifies real human height",
        body: "The 12,111 variants found in the 2022 study account for about 40% of the variation in height among people of European ancestry [@yengo2022]. Twin studies put the genetic share higher, between 68% and 84% for women across eight countries [@silventoinen2003]. This model assumes an 80% genetic share spread evenly across its variants. It gives every variant the same effect and a 50% chance of each copy being the tall-linked or short-linked allele. Real variants differ in both effect size and how common the tall-linked allele is.\n\nAverage height also depends on living conditions. Over the century studied, women in South Korea became on average about 20 cm taller. Height changed little in some other countries [@ncdrisc2016].\n\nThis model covers one sex. In the twin study, women averaged 163 cm in Italy and 171 cm in the Netherlands. Men averaged 177 cm and 184 cm [@silventoinen2003]. A population of men and women together is a blend of two overlapping normal curves. Here the mean is {{meanHeight}} cm, as for women in Italy. The standard deviation of {{sdHeight}} cm comes from a study of twin cohorts [@jelenkovic2016]. It differs by population.\n\n{{heightByRegion}}",
        slots: &["meanHeight", "sdHeight", "heightByRegion"],
    },
];

const MEASUREMENT_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "True position",
        title: "A star has one true position",
        body: "Each star has one true east–west position in the sky. Below, we denote that position at 0, meaning a sighting there has no measurement error. Distances from it are measured in arcseconds (″). One arcsecond is 1/3600 of a degree.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-2",
        label: "One sighting",
        title: "Each sighting misses a little",
        body: "No measurement of a star's position is exact. Below, sighting #{{sightingNumber}} is {{miss}} from the true position. Click “Take another sighting” below to simulate how a sighting misses by a slightly different amount for each attempt at measurement.",
        slots: &["sightingNumber", "miss"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "Many small errors",
        title: "A measurement error is many small errors added together",
        body: "In 1837 the engineer Gotthilf Hagen proposed that every measurement error is the sum of numerous small, independent errors [@hald1998]. Here {{errorSources}} sources of measurement error each push the sighting by up to 0.5″ in either direction. Each source's contribution to the error is equally likely to be any amount in that range (i.e., it is drawn from a uniform distribution). Because some sources of error push right and others push left, the sources of error partially cancel out and measurements closer to 0 error are more common than those with more error. Click “Take another sighting” below to see a different mix of errors.\n\n{{formula}}",
        slots: &["errorSources", "formula"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "Add sightings",
        title: "Add sightings to see the distribution of errors",
        body: "Each dot below represents the measurement error in a single sighting. Click “Add 1” or “Add 5” below to add several at a time. Then use the larger buttons to add more and see how the errors accumulate.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Watch errors accumulate",
        title: "Watch the errors of {{sightingCount}} sightings accumulate",
        body: "Click “Play” below to watch how errors in each sighting accumulate into a bell shape. Most sightings are close to the star's true position, but some miss by a great deal. A large total error needs most of the errors to push in the same direction, which is rare. Use “Sightings” and “Speed” below to set how many to add and how fast to show them.",
        slots: &["sightingCount"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "More sources of error",
        title: "As sources of error increase, the total error converges to a normal distribution",
        body: "With one source of measurement error, every value between −0.5″ and +0.5″ is equally likely. The errors follow a uniform distribution. With two the errors follow a triangular distribution. By six the distribution closely follows the normal curve. More sources make the match closer still. Use “Sources of error” below to change the number of sources.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Gauss and Ceres",
        title: "The Gaussian curve",
        body: "In 1801 Giuseppe Piazzi found the dwarf planet Ceres and then lost it behind the Sun. Carl Friedrich Gauss was 24 years old at the time. He used Piazzi's few imperfect sightings to compute its orbit. Astronomers found Ceres again close to where he predicted [@teets1999].\n\nIn 1809 Gauss published the method, which connected the normal curve to measurement error. The normal curve is the error curve under which the average of many sightings is the most likely true position. That is why the normal distribution is also called the Gaussian distribution. Abraham de Moivre found the same curve in 1733 as an approximation to the number of heads in many coin flips [@hald1998].\n\n{{averageSummary}}",
        slots: &["averageSummary"],
    },
];

const DIFFUSION_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "A drop of ink",
        title: "A drop of ink spreads by itself",
        body: "A drop of ink in still water spreads without being stirred. Water molecules are always moving. When they run into ink particles, they push them in random directions.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-2",
        label: "One bump",
        title: "Each bump moves a particle a little",
        body: "When water molecules bump into an ink particle, the ink particle moves a short distance. In this simulation each bump moves an ink particle up to 1 mm left or right, with each distance in that range being equally likely. Bumps come from every direction, so ink particles do not steadily go in one direction. Instead, they go back and forth. After {{bumpCount}} this particle is {{particlePosition}} from where it started. Click “Bump once” below to move it one bump at a time.",
        slots: &["bumpCount", "particlePosition"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "One particle's path",
        title: "One particle's position is the sum of many random moves",
        body: "After {{totalBumps}} bumps, particle {{particleNumber}} is {{finalPosition}} from where it started. Its final position is the sum of many small random bumps from water molecules. A path of random moves like this is called a random walk. Click “Follow another particle” below to see a different path.\n\n{{formula}}",
        slots: &["totalBumps", "particleNumber", "finalPosition", "formula"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "Add particles",
        title: "Add particles to see the distribution of distances",
        body: "Each dot below represents how far a single particle is from where the drop started after {{totalBumps}} bumps. Click “Add 1” or “Add 5” below to add several at a time. Then use the larger buttons to add more and see how the distances are distributed.",
        slots: &["totalBumps"],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Watch particles spread",
        title: "Watch {{particleCount}} particles spread",
        body: "Click “Play” below to watch particles spread. Most particles stay near where the drop started because their left and right moves roughly cancel. A particle far from the start needs most of its moves to go the same way, which is rare.",
        slots: &["particleCount"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "Let time pass",
        title: "The cloud spreads as time passes",
        body: "Every particle has its own path. The cloud keeps spreading from where it was at one point in time, rather than starting over. The cloud maintains its normal shape as it grows wider. Click “Let time pass” below to watch it spread.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Rate of spread",
        title: "The cloud's standard deviation increases with the square root of time",
        body: "Each fourfold increase in time doubles the cloud's width, which we can measure in standard deviation units. For example, after 25 steps the standard deviation (SD) is about 2.9 mm, after 100 steps about 5.8 mm, and after 400 steps about 11.5 mm. Click the 25, 100, and 400 presets under “Time steps” below and compare the SD in the corner of the chart.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-8",
        label: "Brownian motion",
        title: "Einstein and Perrin linked Brownian motion to water molecules",
        body: "In 1827 the botanist Robert Brown watched tiny particles from pollen grains jiggle in water under a microscope. Nothing seemed to push them and the motion never stopped [@brown1828].\n\nIn 1905 Albert Einstein explained the jiggling as the result of countless collisions with water molecules. He predicted that the spread would grow with the square root of time [@einstein1905]. In 1908 Jean Perrin confirmed Einstein's explanation in experiments [@perrinNobel].",
        slots: &[],
    },
];
