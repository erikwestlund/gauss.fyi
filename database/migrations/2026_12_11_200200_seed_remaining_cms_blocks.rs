use laravel::db::{self, Json, Transaction, col, values};

struct BlockSeed {
    block_key: &'static str,
    label: &'static str,
    title: &'static str,
    body: &'static str,
    slots: &'static [&'static str],
}

const PAGES: &[(&str, &str, &[BlockSeed])] = &[
    ("sampling-distributions", "averages", AVERAGES_BLOCKS),
    ("linear-regression", "heights", HEIGHTS_BLOCKS),
    ("interaction-effects", "blood-pressure", BLOOD_PRESSURE_BLOCKS),
    ("odds-ratio-collapsibility", "trial", TRIAL_BLOCKS),
    ("marginalization", "treatment-study", TREATMENT_STUDY_BLOCKS),
    ("logit", "log-odds", LOG_ODDS_BLOCKS),
    ("bayes-rule", "librarian-or-farmer", LIBRARIAN_OR_FARMER_BLOCKS),
];

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    for &(concept_slug, page_slug, blocks) in PAGES {
        let Some(concept_id) = db::table("concepts")
            .filter(col("slug").eq(concept_slug))
            .value::<i64>("id")
            .await?
        else {
            continue;
        };

        let Some(page_id) = db::table("concept_pages")
            .filter(col("concept_id").eq(concept_id) & col("slug").eq(page_slug))
            .value::<i64>("id")
            .await?
        else {
            continue;
        };

        for (index, block) in blocks.iter().enumerate() {
            let exists = db::table("content_blocks")
                .filter(col("concept_page_id").eq(page_id) & col("block_key").eq(block.block_key))
                .exists()
                .await?;
            if exists {
                continue;
            }

            let slots: Vec<String> = block.slots.iter().map(|slot| (*slot).to_string()).collect();

            db::table("content_blocks")
                .insert(values! {
                    concept_page_id: page_id,
                    block_key: block.block_key,
                    position: index as i32,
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

    Ok(())
}

const AVERAGES_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "The population",
        title: "The population distribution does not have to be normal",
        body: "A population is the entire group a study aims to describe, such as every worker in the United States. The chart below shows how one measurement, such as commute time, is distributed across that group. The population mean is written $\\mu$ and the population standard deviation (SD), a measure of spread around the mean, is written $\\sigma$. Both appear under the chart with the skewness. Skewness measures asymmetry. It is 0 for a symmetric distribution and positive when the tail stretches farther to the right.\n\n{{populationCaption}}\n\nClick and drag on the chart to reshape the distribution. Any shape works, including spikes, gaps, and a long tail. Click “Restore the data” below to return to the original data.",
        slots: &["populationCaption"],
    },
    BlockSeed {
        block_key: "step-2",
        label: "One sample",
        title: "A sample's mean differs from the population's mean",
        body: "A sample is a subset drawn at random from the population. The number of values in the sample is the sample size, written $n$. Their mean is the sample mean, written $\\bar{x}$. Sample {{sampleNumber}} below has {{sampleMembers}}. Each dot represents one value. Its sample mean is {{sampleMean}} and the population mean $\\mu$ is {{populationMean}}. This simulation draws each value independently from the population's distribution, so one draw does not affect the next. Click “Take another sample” below to see how $\\bar{x}$ varies across samples. Use “Sample size” below to change $n$.",
        slots: &["sampleNumber", "sampleMembers", "sampleMean", "populationMean"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "Several samples",
        title: "The sample mean varies from sample to sample",
        body: "Each row below is a separate sample of {{sampleMembers}}. The dots show its values and the bar marks $\\bar{x}$. Each sample produces its own $\\bar{x}$. The sample means vary less than individual values do because high and low values within a sample tend to offset one another. Click “Take {{rowCount}} more samples” below to see another set.",
        slots: &["sampleMembers", "rowCount"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "The mean as a sum",
        title: "A sample mean is a sum of independent values divided by n",
        body: "The values in a sample are written $X_1, X_2, \\ldots, X_n$. Each is an independent draw from the same population. The sample mean sums them and divides by $n$. Dividing a sum by a fixed number rescales the horizontal axis without changing the shape of the distribution. The first topic, [Why do normal distributions show up in nature?](/concepts/normal-distributions-in-nature), shows that adding many independent random contributions produces a distribution close to normal. Because the sample mean is a rescaled sum of independent draws, its distribution approaches a normal distribution as $n$ grows.\n\nThe sum also determines the mean and spread of $\\bar{x}$. Adding $n$ draws multiplies the expected value by $n$ and dividing by $n$ returns the mean of $\\bar{x}$ to the population mean. Spread adds in variance, which is the squared standard deviation. Adding $n$ independent draws multiplies the variance by $n$. Because variance is in squared units, dividing the sum by $n$ divides its variance by $n^2$, leaving the population variance divided by $n$. Taking the square root to return to standard deviation gives $\\sigma/\\sqrt{n}$.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Add sample means",
        title: "Add sample means to see their distribution",
        body: "Each dot below represents the mean $\\bar{x}$ of one entire sample of {{sampleMembers}}. Click “Add 1” or “Add 5” below to add one or five sample means at a time. Then use the larger buttons to add more and see how the sample means are distributed. The distribution of $\\bar{x}$ across all possible samples is called the sampling distribution of the mean.",
        slots: &["sampleMembers"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "Watch sample means accumulate",
        title: "Watch the means of {{sampleCount}} samples accumulate",
        body: "Click “Play” below to watch the sample means accumulate. Their distribution is centered on $\\mu$. It is narrower than the population distribution and closer to a normal curve even when the population is far from normal. A sample mean far from $\\mu$ requires the values in a sample to fall unusually high or unusually low together, which is rare. Use “Population” below to switch datasets or return to step 1 to draw a custom distribution.",
        slots: &["sampleCount"],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Sample size",
        title: "Larger samples make the sample means vary less and follow a normal distribution more closely",
        body: "With a sample size of 1, each sample mean is a single value. The sample means then follow the population's own distribution. As the sample size increases the distribution of the sample means narrows and its shape converges to a normal distribution. That convergence to a normal shape is the central limit theorem. Use “Sample size” below to change the number of values in each sample.\n\nThe SD of $\\bar{x}$ measures how far a typical sample mean is from $\\mu$. It equals $\\sigma/\\sqrt{n}$ and is called the standard error of the mean.\n\nThe shape converges at a known rate. The skewness of $\\bar{x}$ is the population's skewness divided by $\\sqrt{n}$. Excess kurtosis measures how often extreme values occur in the tails compared with a normal distribution, which has an excess kurtosis of 0. The excess kurtosis of $\\bar{x}$ is the population's excess kurtosis divided by $n$. Both approach 0 as $n$ increases. Skewness approaches 0 more slowly. Multiplying the sample size by 4 cuts skewness only in half. The table under the chart compares these theoretical values with the simulated sample means.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-8",
        label: "Square-root rule",
        title: "Four times the sample size halves the standard error",
        body: "The standard error $\\sigma/\\sqrt{n}$ shrinks in proportion to the square root of the sample size. A sample four times as large has half the standard error. {{quadruplingExample}} Click the 4, 16, and 64 presets under “Sample size” below and compare the SD in the corner of the chart.\n\nThe same square-root relationship holds in the [diffusion simulation](/concepts/normal-distributions-in-nature/diffusion#rate-of-spread). The SD of the ink particles' positions increases with the square root of time.",
        slots: &["quadruplingExample"],
    },
    BlockSeed {
        block_key: "step-9",
        label: "Standardized means",
        title: "Standardized sample means approach the same standard normal distribution for every population",
        body: "The sampling distribution of $\\bar{x}$ has a different center and width for each population and sample size. Standardizing puts every distribution on the same scale so they can be compared directly. Subtracting $\\mu$ from $\\bar{x}$ centers the distribution at 0 and dividing by the standard error rescales its SD to 1. The result is the standardized mean $z$, which has mean 0 and SD 1 for every population and every $n$.\n\n$$z = \\dfrac{\\bar{x} - \\mu}{\\sigma / \\sqrt{n}}$$\n\nThe first chart below shows the distribution of $z$ with the standard normal distribution, $N(0, 1)$. The second is a normal Q–Q plot. A quantile is the cutoff below which a given share of values falls, such as the median at 50%. Each point pairs a quantile of $z$ with the matching quantile of $N(0, 1)$. Points on the diagonal line mean the two distributions agree. With a small $n$ and a skewed population the points bend away from the line at the extreme low and high ends (the tails). As $n$ increases the points move closer to the line for every population. Use “Sample size” and “Population” below to compare. Both charts use at most the first {{zCap}} sample means.",
        slots: &["zCap"],
    },
    BlockSeed {
        block_key: "step-10",
        label: "One sample, μ unknown",
        title: "One sample estimates both the mean and the standard error",
        body: "The steps so far used $\\mu$ and $\\sigma$, which are known here because the full population is visible. Real studies usually observe only one sample. The sample mean $\\bar{x}$ estimates $\\mu$ and the sample standard deviation $s$ estimates $\\sigma$.\n\n$$s = \\sqrt{\\dfrac{(X_1 - \\bar{x})^2 + \\cdots + (X_n - \\bar{x})^2}{n - 1}}$$\n\nReplacing $\\sigma$ with $s$ gives the estimated standard error $s/\\sqrt{n}$. The population is hidden below. Sample {{sampleNumber}} of {{intervalMembers}} has a sample mean of {{loneMean}} and an $s$ of {{loneSd}}. Its estimated standard error is {{loneError}}. The bar marks $\\bar{x}$ plus and minus that amount. Click “Take another sample” below to see how the estimates change. A sample needs at least 2 values to compute $s$.",
        slots: &["sampleNumber", "intervalMembers", "loneMean", "loneSd", "loneError"],
    },
    BlockSeed {
        block_key: "step-11",
        label: "Confidence intervals",
        title: "For large samples about 95% of the intervals x̄ ± 1.96 s/√n contain μ",
        body: "For a large enough $n$ the sampling distribution of $\\bar{x}$ is close to normal with mean $\\mu$ and SD $\\sigma/\\sqrt{n}$. In a normal distribution 95% of values fall within {{z95}} SDs of the mean. About 95% of samples therefore have $\\bar{x}$ within {{z95}} standard errors of $\\mu$. Whenever $\\bar{x}$ lies within that distance of $\\mu$, $\\mu$ lies within that same distance of $\\bar{x}$. The interval below extends that distance on each side of $\\bar{x}$ using $s/\\sqrt{n}$. It contains $\\mu$ for about 95% of samples as long as $s$ is close to $\\sigma$.\n\n$$\\bar{x} \\pm 1.96 \\, \\dfrac{s}{\\sqrt{n}}$$\n\nThis is a 95% confidence interval. It uses only the sample. Each bar below represents the interval from one sample. Its dot marks $\\bar{x}$. A red bar is an interval that does not contain $\\mu$. The 95% describes how often this procedure succeeds across repeated samples. Once a single interval is computed, $\\mu$ is either inside it or outside it. Click “Take {{ladderCount}} more samples” below for another set. The table counts the intervals from all {{sampleCount}} samples. With a small $n$ the share containing $\\mu$ falls below 95%. It approaches 95% as $n$ increases. Use “Sample size” below to compare 10 with 100.",
        slots: &["z95", "ladderCount", "sampleCount"],
    },
    BlockSeed {
        block_key: "step-12",
        label: "Small samples",
        title: "Intervals from small samples of a skewed population contain μ less often than 95%",
        body: "The interval relies on two approximations: that the sampling distribution of $\\bar{x}$ is close to normal and that $s$ is close to $\\sigma$. Both fail for a small sample from a skewed population. Click “Household income, n = 5” below. With the multiplier {{z95}} the share of intervals containing $\\mu$ drops well below 95%.\n\nA partial fix replaces {{z95}} with a larger multiplier from Student's t distribution with $n - 1$ degrees of freedom, a symmetric distribution with wider tails than the normal distribution. For samples of {{intervalSize}} the multiplier is {{tMultiplier}}. Widening the interval accounts for the extra uncertainty from estimating $\\sigma$ with $s$. It makes the share of intervals containing $\\mu$ (the coverage) exactly 95% when the population is normal. It does not account for skewness. Use “Multiplier” below to compare the two. Increasing $n$ with “Sample size” brings the coverage of both toward 95%.",
        slots: &["z95", "intervalSize", "tMultiplier"],
    },
    BlockSeed {
        block_key: "step-13",
        label: "Polls",
        title: "A poll's margin of error is half the width of a 95% confidence interval",
        body: "A poll is a sample of respondents. Each response counts as 1 if it supports a candidate and 0 if it does not. The candidate's share in the poll is the sample mean of those 0s and 1s. The margin of sampling error measures how close a poll's result is expected to be to the share in the full population. At the 95% confidence level about 95 of 100 polls run the same way fall within the margin [@mercer2016].\n\nThe margin of error is the {{z95}} standard errors on each side of the sample mean in a 95% confidence interval. When support is near 50% every 0 and 1 lies 0.5 from the mean. The answers then have an SD close to 0.5. A poll of 1,000 people then has a standard error of 0.5 / √1,000, or {{pollSe}} percentage points. Its margin of error is {{pollMargin}} percentage points. This calculation assumes a simple random sample.",
        slots: &["z95", "pollSe", "pollMargin"],
    },
];

const HEIGHTS_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "One weight",
        title: "Adults of one weight have a range of heights",
        body: "These data come from Nancy Howell's demographic records of the !Kung San people of the Kalahari [@howell1979]. Of the {{peopleCount}} people recorded, this page uses the {{adultCount}} adults aged {{adultAge}} or older ({{womenCount}} women and {{menCount}} men). Heights are in centimeters (cm) and weights are in kilograms (kg). Richard McElreath uses these same records to introduce linear regression in his Statistical Rethinking lectures [@mcelreath2026Geocentric].\n\nEach dot below is one adult. The shaded band slices out the {{bandCount}} adults whose weight is within {{bandHalf}} of {{bandCenter}}. {{bandStats}} The bars beside the band stack those heights in {{bandBin}} cm bins. The curve over them is a kernel density estimate (a smooth estimate of the distribution built from the sample). Click or drag on the chart to slide the band to another weight. “Weight” below sets the same value.",
        slots: &[
            "peopleCount",
            "adultCount",
            "adultAge",
            "womenCount",
            "menCount",
            "bandCount",
            "bandHalf",
            "bandCenter",
            "bandStats",
            "bandBin",
        ],
    },
    BlockSeed {
        block_key: "step-2",
        label: "Every weight",
        title: "Each weight has its own distribution of heights",
        body: "Holding weight constant at a single value gives a conditional distribution: the distribution of heights at that weight. Its average is the conditional mean.\n\nEach gold dot below marks the mean height of the adults in a band {{bandWidth}} kg wide. The conditional means lie close to a straight line as weight increases. The spread stays steady from band to band. Bands with at least 20 adults have an SD between {{minBandSd}} and {{maxBandSd}}. Click or drag on the chart or use “Weight” below to compare the bars and the kernel density estimate at different weights.",
        slots: &["bandWidth", "minBandSd", "maxBandSd"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "The model",
        title: "The model puts a normal distribution around a line",
        body: "Linear regression summarizes every conditional distribution with three numbers. The conditional mean at a weight $x$ is $\\beta_0 + \\beta_1 x$, a straight line with intercept $\\beta_0$ (the value at weight 0) and slope $\\beta_1$. At every $x$ heights follow a normal distribution centered on that line with the same standard deviation $\\sigma$.\n\nThe line below is the least squares line, which chooses the intercept and slope that minimize the sum of squared vertical distances between the observed points and the line. {{weightModelText}} The slope is the difference in mean height between adults whose weights differ by 1 kg.\n\nEach curve drawn sideways is the model's normal distribution at one weight. This page calls each sideways curve a slice. The bars behind a slice show the heights of the adults in Howell's records whose weight is within {{bandHalf}} of the slice. Drag a slice along the line to move it. Focus a slice and press the left or right arrow key to move it with the keyboard. Click “Add a slice” below to inspect the distribution of heights at another weight.",
        slots: &["weightModelText", "bandHalf"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "Change the model",
        title: "The intercept, slope, and SD set every normal distribution",
        body: "The points below are simulated from the model. Each weight is drawn from a normal distribution with the mean ({{weightMean}}) and SD ({{weightSd}}) of the adults' weights in Howell's records. Each height is then drawn from the model's normal distribution at that weight.\n\nDrag the square handles on the line or use the controls below. “Slope” rotates the line around the mean weight, which also shifts the intercept. “Intercept” moves the whole line up or down. The intercept is the line's height at a weight of 0 kg. Because that point lies far to the left of the chart, small changes in slope shift the intercept substantially. “SD” widens or narrows every slice. The slices and the points change together because those three numbers define the distribution at every weight. Click “Restore the estimates” below to return to the least squares estimates.",
        slots: &["weightMean", "weightSd"],
    },
    BlockSeed {
        block_key: "step-5",
        label: "A second predictor",
        title: "A second predictor shifts the conditional mean",
        body: "A predictor (or independent variable) is a variable used to explain the conditional mean. Weight is one predictor and sex is a second. Here $x_1$ is weight and $x_2$ is an indicator for sex, set to 1 for a man and 0 for a woman. The conditional mean is then $\\beta_0 + \\beta_1 x_1 + \\beta_2 x_2$. Setting the sex indicator to 0 for women drops that term for them and adds it only for men. A sum of terms in which each predictor is multiplied by a coefficient is called a linear combination.\n\n{{bothEstimatesSummary}}\n\nEvery combination of the two predictors has its own normal distribution. Each row under “Slices” below sets one combination and shows its conditional mean. The handles and controls change the model.",
        slots: &["bothEstimatesSummary"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "The linear predictor",
        title: "Every combination of predictors has one value of the linear predictor",
        body: "The linear predictor $\\eta$ is the value of $\\beta_0 + \\beta_1 x_1 + \\beta_2 x_2$ for one adult. In linear regression $\\eta$ equals the conditional mean directly. Giving the linear combination its own name separates the predictors from the outcome distribution and carries over to models such as logistic regression, where $\\eta$ is transformed before producing a probability.\n\nThe chart below puts the linear predictor on the horizontal axis. Because the linear predictor already combines weight and sex into one predicted mean, women and men now fall on a single line where mean height equals $\\eta$. Any two combinations of predictors with the same $\\eta$ share the same normal distribution. {{equivalentWeightNote}} Each row under “Slices” below sets one combination and shows its linear predictor.",
        slots: &["equivalentWeightNote"],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Fit a line",
        title: "Least squares estimates the model from a sample",
        body: "A real study observes only one sample and the true line is unknown. Least squares estimates the line from that sample. Because the true line is known in this simulation, the estimate can be compared directly against it.\n\nThe {{sampleSize}} points below are one sample simulated from the model. Every second adult in the sample is a man. The solid lines are the true conditional means. The dashed lines are the least squares fit to this sample. The table lists the true values beside the estimates. Click “Take another sample” below to see a different sample and its fit. Use “Sample size” below to see the fit to a smaller or larger sample.",
        slots: &["sampleSize"],
    },
    BlockSeed {
        block_key: "step-8",
        label: "Sampling variation",
        title: "The estimates vary from sample to sample",
        body: "Each thin line below is the least squares line for women from a different simulated sample of {{sampleSize}} adults. The chart shows the lines of the first {{fitLines}} samples. The histogram under the chart shows the slope estimates from {{fitSamples}} samples. The estimates are centered on the true slope.\n\nThe SD of the slope estimates is called the standard error of the slope. It is approximately $\\sigma / (s_x \\sqrt{n})$, where $s_x$ is the SD of weight and $n$ is the sample size. More scatter around the line increases the standard error. A wider range of weights makes the tilt of the line easier to estimate and reduces the standard error, as does a larger sample. Like the [standard error of a mean](/concepts/sampling-distributions/averages#sample-size), it shrinks in proportion to $1/\\sqrt{n}$. Use “Sample size” below to compare small and large samples.",
        slots: &["sampleSize", "fitLines", "fitSamples"],
    },
    BlockSeed {
        block_key: "step-9",
        label: "Residuals",
        title: "Residuals are close to normal with standard deviation σ",
        body: "A residual is the vertical distance from an observed point to the fitted line, equal to the adult's actual height minus the fitted conditional mean. Each vertical segment below is one residual. The histogram under the chart shows all {{sampleSize}} of them.\n\nThe model assumes each height follows a normal distribution around the true line with standard deviation $\\sigma$. The fitted line is close to the true line in a large sample. The residuals then follow a distribution close to a normal distribution with a mean of 0 and an SD of $\\sigma$. The SD of the residuals is the estimate of $\\sigma$. {{residualSigmaNote}}",
        slots: &["sampleSize", "residualSigmaNote"],
    },
    BlockSeed {
        block_key: "step-10",
        label: "Assumptions",
        title: "The model assumes the same spread at every weight",
        body: "The model uses one $\\sigma$ for every slice. The {{adultCount}} points below are one simulated sample. Click “Grows with weight” below to simulate data that do not meet this assumption. The SD of height then doubles with every {{spreadDoubling}} of weight. A spread that changes with a predictor is called heteroscedasticity.\n\nThe solid slices show the fitted model for women, which assumes one constant SD. The dashed slices show the distributions that generated the data. When the spread grows with weight, the fitted slices are too wide at low weights and too narrow at high ones. The fitted line still estimates the conditional mean.\n\nThe model makes three more assumptions: the conditional mean is a straight line, the distribution around it is normal, and each observation is independent of the others. This simulation draws every adult independently.",
        slots: &["adultCount", "spreadDoubling"],
    },
];

const BLOOD_PRESSURE_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "No interaction",
        title: "Without an interaction effect the difference between women and men is the same at every age",
        body: "The data are the systolic blood pressures of {{peopleCount}} adults aged {{ageMin}} to {{ageMax}}. The National Health and Nutrition Examination Survey measured them from August 2021 to August 2023 [@nhanesBloodPressure2023]. Each participant's value is the mean of up to three readings in millimeters of mercury (mmHg). The survey also records each participant's age and sex [@nhanesDemographics2023].\n\nA regression model describes the conditional mean of a dependent variable (the outcome): its average among people who share the same values of the predictors. Here the outcome Y is systolic blood pressure, X is an indicator set to 1 for women and 0 for men, and Z is age in years. The model below has no interaction term.\n\n{{equation}}\n\nThe two lines are the least-squares fit. The coefficient β₁ is the slope of X: the change in the conditional mean when X increases by 1. Because X is 1 for women and 0 for men, β₁ is the difference between women's and men's conditional means. That difference is {{additiveB1}} mmHg at every age. The two lines are parallel.\n\nThe model also places a normal distribution with the same standard deviation (SD) around each conditional mean. Use “Age (Z)” below to see the two distributions at that age.\n\nWe fit the model to the participants without the survey's sample weights, which adjust for survey design to represent the US population. The estimates therefore describe these participants and do not represent national averages. Each participant was measured once. The slope of age therefore compares people of different ages and does not track individuals over time.",
        slots: &["peopleCount", "ageMin", "ageMax", "additiveB1", "equation"],
    },
    BlockSeed {
        block_key: "step-2",
        label: "Interaction effect",
        title: "An interaction effect lets the difference change with age",
        body: "An interaction term adds the product of the two predictors, XZ, to the model with its own coefficient β₃.\n\n{{equation}}\n\nFor men X is 0. Both terms containing X drop out and the conditional mean is β₀ + β₂Z. For women X is 1. The conditional mean is β₀ + β₁ + β₂Z + β₃Z, which groups into (β₀ + β₁) + (β₂ + β₃)Z. Subtracting the men's line from the women's line gives the slope of X at age Z: β₁ + β₃Z. That difference between women and men changes by β₃ with each additional year of age. Equivalently, β₃ is the difference between the age slope for women and the age slope for men. Two predictors interact when the effect of one depends on the value of the other.\n\nUse “β₃” below or drag the end of the women's line to change β₃. The other three coefficients are refit by least squares at each value. The residual SD measures how far the participants' pressures are from the fitted lines. It is smallest at the least-squares estimate, β₃ = {{fullB3}}. Click “Use the least-squares estimate” below to return to it.",
        slots: &["equation", "fullB3"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "Meaning of β₁",
        title: "β₁ is the slope of X where Z is 0",
        body: "With an interaction effect the slope of X is β₁ + β₃Z. The coefficient β₁ equals that slope only when Z is 0 (unless β₃ is 0). Here β₁ = {{fullB1}} mmHg is the difference between women's and men's conditional means at age 0. Because the youngest participant is {{ageMin}}, β₁ extrapolates {{ageMin}} years outside the data. It describes age 0 and does not give the average difference across the sample. In the same way β₂ = {{fullB2}} is the slope of age when X is 0, which is the slope of age for men.\n\nUse “Age (Z)” below to see the slope of X at that age. The dashed lines extend the fitted lines below age {{ageMin}}.\n\nCentering subtracts a constant from a predictor so that 0 corresponds to a meaningful value inside the data. The participants' mean age is {{meanAge}}. Use “Z” below to replace age with age − {{meanAge}}. Then β₁ becomes {{centeredB1}} mmHg, the difference between women and men at age {{meanAge}}. The intercept β₀ also changes. β₂, β₃, the fitted lines, and every conditional mean stay the same.",
        slots: &["fullB1", "ageMin", "fullB2", "meanAge", "centeredB1"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "Simple slopes",
        title: "The slope of X has its own confidence interval at each age",
        body: "A predictor whose value changes another predictor's slope is called a moderator. Age is the moderator here because the blood-pressure gap between women and men changes with age. The slope of X evaluated at one value of the moderator is called a simple slope [@bauer2005]. The chart below plots the simple slope β₁ + β₃Z against age.\n\nBecause β₁ and β₃ are estimated from a sample, each simple slope has a standard error. Its variance is Var(β₁) + 2Z·Cov(β₁, β₃) + Z²·Var(β₃), where Cov(β₁, β₃) is the covariance measuring how estimation errors in β₁ and β₃ move together [@bauer2005]. The Z² term makes the confidence band narrowest near the mean age and wider toward the extremes. The band shows the 95% confidence interval of the simple slope at each age. The shaded ages are those where the interval excludes zero, indicating statistical evidence of a difference between women and men at those ages. Finding the boundary ages where the band crosses zero is called the Johnson–Neyman technique [@bauer2005].\n\n{{regionSentence}} Use “Participants” below to fit the model to a random subset. Use “Age (Z)” to read the interval at one age.\n\nEach interval has 95% confidence at a single chosen age. Guaranteeing 95% confidence across every age on the line at once requires a wider band [@bauer2005]. The intervals treat the participants as a simple random sample and leave out the survey's sample weights.",
        slots: &["regionSentence"],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Precision of β₃",
        title: "A change in the difference is estimated less precisely than the difference",
        body: "Each sample gives its own estimates of the coefficients. This simulation draws each person's age and sex from the participants. It generates each systolic pressure from the model with the coefficients of the “Interaction effect” step plus random normal variation around the line. It then fits the model to the sample by least squares.\n\nThe charts below show two estimates from each sample. Both are in mmHg. The first is the difference between women and men at the mean age of {{meanAge}}. The second is the change in that difference from age {{ageLow}} to age {{ageHigh}}. Those ages are one SD of age below and above the mean. That change is β₃ × {{ageSpan}}. Click “Add 100 samples” below to see how each estimate varies between samples.\n\n{{sdRatioSentence}} A balanced experiment with two equal groups shows the same pattern. Because an interaction measures how a difference changes across subgroups, its standard error is roughly twice the standard error of the overall difference (the main effect). Estimating the interaction with the same precision as the main effect therefore requires four times the sample size [@gelman2020]. The factor is four because the SD of an estimate [decreases with the square root of the sample size](/concepts/sampling-distributions/averages#square-root-rule). Use “Sample size” below to change the number of people in each sample.",
        slots: &["meanAge", "ageLow", "ageHigh", "ageSpan", "sdRatioSentence"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "Scale",
        title: "The difference in probability can change with age when the difference in log-odds does not",
        body: "A logistic model describes the probability p of a binary outcome, here having a systolic pressure of {{highPressure}} mmHg or higher. Because probabilities stay between 0 and 1, logistic regression works on the log-odds scale instead. The odds are p / (1 − p) and the log-odds are the natural logarithm of the odds. The model forms a straight line on the log-odds scale.\n\n{{equation}}\n\nAge is centered at {{logisticCenter}}, so γ₁ is the difference in log-odds between women and men at age {{logisticCenter}}. The dots show the participants' observed proportions in ten-year age groups. We chose the starting coefficients by hand to roughly follow the dots. They are not a fitted model. Each probability curve is computed directly from the coefficients.\n\nClick “0” beside “γ₃” below to remove the interaction term. The lines on the left are then parallel: the difference in log-odds is γ₁ at every age. The difference in probability on the right still changes with age. A step in log-odds moves the probability most near 50% and least near 0% and 100%, where probabilities are compressed against the boundaries. Two predictors can therefore interact on one scale and not on the other [@vanderweele2014].\n\nWith an interaction term γ₃ is the change in the log-odds difference per year of age. The change in the probability difference per year is a different quantity that depends on age and on every coefficient in the model. It can be nonzero even when γ₃ is 0. It can also have the opposite sign from γ₃ [@aiNorton2003] [@norton2004]. Click “0.01” beside “γ₃” and set “Age (Z)” to 35 to see opposite signs in the table.\n\nA marginal effect is the change in predicted probability produced by changing one predictor while holding the others constant. The table lists the average marginal effect of X: the predicted difference in probability between women and men averaged over the participants' ages.",
        slots: &["highPressure", "logisticCenter", "equation"],
    },
];

const TRIAL_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "Odds and odds ratios",
        title: "Odds are a probability divided by its complement",
        body: "The odds of an outcome equal the probability that it occurs divided by the probability that it does not (its complement). A probability of 20% gives odds of 0.20 / 0.80 = 0.25. A probability of 80% gives odds of 0.80 / 0.20 = 4.0. Odds are close to the probability when the probability is small. They grow much faster than the probability as it approaches 100%.\n\nAn odds ratio compares two groups. It is the odds in one group divided by the odds in the other. Use “Probability in group A” and “Probability in group B” below to see how the odds and the odds ratio change.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-2",
        label: "Two subgroups",
        title: "The drug has the same odds ratio in both subgroups",
        body: "The example is a hypothetical trial from guidance by the US Food and Drug Administration (FDA) [@fda2023]. Half of the participants are positive for a biomarker (a measured biological trait) and half are negative. A baseline variable recorded for each participant besides the treatment and the outcome is called a covariate. The biomarker is the covariate here. Each participant is assigned to a new drug or a placebo at random. Both treatment groups are therefore expected to be 50% biomarker-positive. The outcome is treatment success.\n\nSuccess is more likely for biomarker-positive participants on either treatment. Within each subgroup the odds of success on the new drug are {{conditionalOr}} times the odds on the placebo. An odds ratio calculated within a subgroup is called a conditional odds ratio.\n\nEach chart below shows one subgroup. The filled part of a bar is the share of that treatment group with a successful outcome. Each table gives the expected counts in a trial of {{tableSize}} participants. Use “Odds ratio for the drug” below to change the effect of the drug in both subgroups.\n\n{{editedNotice}}",
        slots: &["conditionalOr", "tableSize", "editedNotice"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "Pooled data",
        title: "The odds ratio in the pooled data is closer to 1",
        body: "Pooling adds the counts of the two subgroups into one table that ignores the biomarker. The odds ratio in the pooled table is called the marginal odds ratio. It is {{marginalOr}}. The conditional odds ratio is {{conditionalOr}} in both subgroups.\n\nA confounder is a variable that affects the outcome and is distributed differently in the groups being compared. The biomarker is not a confounder here. Randomization gives both treatment groups the same expected share of biomarker-positive participants. The marginal and conditional odds ratios still differ. A measure whose pooled value can differ from a value shared by every subgroup without confounding is called noncollapsible [@fda2023].\n\nWithout confounding the marginal odds ratio lies closer to 1 than a conditional odds ratio shared by every subgroup. The two are equal only when the covariate is unrelated to the outcome or when the conditional odds ratio is 1 [@daniel2020].\n\n{{editedNotice}}",
        slots: &["marginalOr", "conditionalOr", "editedNotice"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "Risk difference and risk ratio",
        title: "The pooled risk difference and risk ratio are weighted averages of the subgroup values",
        body: "Two other measures compare the same probabilities. The risk difference is the probability of success on the new drug minus the probability on the placebo. The risk ratio is the first probability divided by the second. “Risk” is the conventional epidemiological term for the probability of the outcome, even when the outcome is favorable.\n\nThe pooled risk difference is the average of the subgroup risk differences weighted by the size of each subgroup. The pooled risk ratio is the average of the subgroup risk ratios weighted by each subgroup's share of the successes on the placebo. A weighted average always lies between the values it combines. When every subgroup shares the same value the pooled value equals it. Measures with this property are called collapsible [@fda2023].\n\nThe chart below marks the two subgroup values and the pooled value of each measure. The pooled odds ratio is outside the range of the subgroup odds ratios. No weighted average of them gives it.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Averaged probabilities",
        title: "The average of two logistic curves is not a logistic curve with the same slope",
        body: "On the log-odds scale multiplying the odds by a constant factor shifts a point sideways by a constant distance. Converting log-odds into probabilities produces an S-shaped logistic curve. The horizontal axis below shows that odds multiplier on a log scale, with the placebo at 1 (no change in odds) and the new drug at {{drugOr}}. The two thin curves represent the two biomarker subgroups. Because the biomarker shifts baseline log-odds by a constant amount, both subgroups follow the same logistic curve shifted sideways.\n\nThe probability of success in a whole treatment group is the average of the two subgroup probabilities. The thick curve shows that average. The two subgroups sit at different positions on the logistic curve. One rises steeply where the other is already flat. Their average therefore rises more gradually than either single logistic curve [@daniel2020]. {{curveNumbers}}\n\nUse “Odds ratio for the biomarker” below to change how strongly the biomarker affects the outcome. The gap between the conditional and marginal odds ratios increases with the biomarker's effect. A biomarker odds ratio of 1 means the biomarker has no effect. The subgroup curves coincide and the two odds ratios are equal.",
        slots: &["drugOr", "curveNumbers"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "Confounding",
        title: "Confounding changes the odds ratio separately from noncollapsibility",
        body: "Confounding by the biomarker requires the two treatment groups to differ in their share of biomarker-positive participants. That can happen when treatment is not randomized. Use “Biomarker-positive share of the new-drug group” below to set that share. The placebo group gets the remaining biomarker-positive participants.\n\nThe scale below marks three odds ratios. The conditional odds ratio is the value within each subgroup. The marginal odds ratio compares the odds of success if every participant received the new drug with the odds if every participant received the placebo. The crude odds ratio is the value in the pooled table of the two groups as treated. In a randomized trial without confounding the crude and marginal odds ratios coincide.\n\nThe change from the conditional to the marginal odds ratio is noncollapsibility. It does not depend on who receives the drug. The change from the marginal to the crude odds ratio is confounding. It is absent when both groups are 50% biomarker-positive. The two are distinct [@greenland1999]. Click “Reset to a randomized trial” below to remove the confounding.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Simulated trials",
        title: "Logistic regression with and without the biomarker estimates different quantities",
        body: "Each simulated trial assigns {{trialSize}} participants to the new drug or the placebo at random. It draws each participant's biomarker status and outcome from the probabilities in the earlier steps. Two logistic regressions are fitted to each trial. Logistic regression models the log of the odds of success. One regression includes only treatment. The other also includes the biomarker.\n\nAn estimand is the true population quantity that a statistical analysis aims to estimate. The estimand of the regression on treatment alone is the marginal odds ratio, {{marginalOr}}. The estimand of the regression with the biomarker is the conditional odds ratio, {{conditionalOr}}. Each histogram below shows one regression's estimates from {{trialCount}} trials and marks its estimand. Neither set of estimates is biased. The two regressions estimate different quantities [@daniel2020].\n\nControlling for the biomarker increases the standard error of the log odds ratio, yet still increases statistical power to detect an effect. Power rises because the conditional log odds ratio sits farther from zero than the marginal one by a larger factor than the standard error grows [@daniel2020]. Use “Participants per trial” below to change the size of each trial. Click “Simulate new trials” to repeat the simulation with new random numbers.",
        slots: &["trialSize", "marginalOr", "conditionalOr", "trialCount"],
    },
    BlockSeed {
        block_key: "step-8",
        label: "Hazard ratios",
        title: "The hazard ratio is also noncollapsible",
        body: "Trials with time-to-event outcomes such as survival time often report a hazard ratio, which compares the instantaneous rate of events between groups. The hazard ratio can also be noncollapsible [@fda2023]. Its marginal value is closer to 1 than a conditional value shared by every subgroup [@daniel2020]. This page does not simulate hazard ratios.\n\nIn 1984 Gail, Wieand, and Piantadosi showed that omitting a covariate shifts the estimated treatment effect in randomized experiments under certain nonlinear regression models. They described that shift as bias. They found no shift when the regression is linear or exponential [@gail1984]. Those two forms correspond to the risk difference and the risk ratio [@daniel2020].\n\nThe conditional and marginal odds ratios both describe the effect of treatment. Neither is confounded in a randomized trial [@daniel2020]. The FDA's guidance asks sponsors to state in advance whether a trial's analysis targets a conditional or an unconditional treatment effect [@fda2023].",
        slots: &[],
    },
];

const TREATMENT_STUDY_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "The data",
        title: "The data are simulated from a known model",
        body: "The data on this page are simulated. Each of the {{peopleCount}} people below has an age, a sex, a treatment, and an outcome: recovered or not. Treatment is assigned at random with probability 0.5. Because the data are simulated, the true value of every quantity on this page is known. Each estimate can be compared with it.\n\nEach person's probability of recovery $p$ comes from the logistic model below. The left side is the log-odds of recovery, which maps probabilities between 0 and 1 onto an unbounded scale. The treated × age interaction term lets the treatment effect vary with age.\n\n{{modelFormula}}\n\nClick a dot or a table row below to select a person. Change a true coefficient in the table to simulate the outcomes again from the new model. Click “New data” below to simulate a new set of people.",
        slots: &["peopleCount", "modelFormula"],
    },
    BlockSeed {
        block_key: "step-2",
        label: "Marginalize a table",
        title: "Marginalizing sums a joint distribution over one variable",
        body: "A joint distribution gives the probability of every combination of two or more variables. The table below is the joint distribution of recovery and {{groupingSymbol}} in the data. Each cell is the share of the {{peopleCount}} people with that combination.\n\nTo marginalize over a variable is to sum the joint distribution across every value of that variable, collapsing it out of the table. The result is the marginal distribution of the remaining variables, named after the row and column totals written in the margins of a contingency table. The totals in the table's margins below are the marginal distributions of recovery and of {{groupingSymbol}}.\n\nA conditional probability is a share within one group, such as the share of {{firstGroupLabel}} who recovered. The marginal probability of recovery is also a weighted average of the conditional probabilities. Each conditional probability is weighted by its group's share of the people. Use “Sum over” below to marginalize over a different variable. The marginal probability of recovery is the same each time.",
        slots: &["groupingSymbol", "peopleCount", "firstGroupLabel"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "The model",
        title: "A logistic regression estimates conditional quantities",
        body: "A logistic regression of recovery on treatment, age, sex, and treated × age is fit to the {{peopleCount}} people. The table below lists each estimated coefficient and its standard error beside the true value that generated the data. The estimates differ from the true values because the people are a random sample. Because logistic regression has no closed-form solution, the fit uses an iterative algorithm (iteratively reweighted least squares) and took {{iterations}} iterations.\n\nEach coefficient is a conditional quantity. It is a difference in the log-odds of recovery between people who differ in one variable and are alike in the others. The female coefficient compares a woman with a man of the same age and treatment. The effect of treatment on the log-odds is $\\beta_1 + \\beta_4 \\times \\text{age}$. It depends on the person's age.\n\nThe linear predictor $\\eta$ is the right side of the model computed for one person. The inverse logit function converts that log-odds value into a probability between 0 and 1. The curves below show the fitted probability of recovery at each age.\n\n{{inverseLogitFormula}}",
        slots: &["peopleCount", "iterations", "inverseLogitFormula"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "One person",
        title: "The model predicts one person's risk under each treatment",
        body: "{{who}} is {{description}}. Even though this person received only one treatment in the data, the fitted model can predict their probability of recovery under both counterfactual scenarios: with treatment set to 0 and with treatment set to 1, holding age and sex constant at the person's own values. The usual term for the probability of an outcome is risk, so here risk means the probability of recovery.\n\nThe difference between the two predictions is this person's predicted risk difference. It is conditional on the person's age and sex. Click “Take another person” or a table row below to see how the predictions differ by age and sex.",
        slots: &["who", "description"],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Everyone",
        title: "Averaging everyone's predictions gives the marginal risks",
        body: "The same two predictions are computed for every person. The average of the predictions with treatment set to 1 is the marginal risk if treated. The average with treatment set to 0 is the marginal risk if untreated. Averaging across everyone marginalizes over age and sex by giving each person's combination of age and sex a weight of 1/{{peopleCount}}.\n\nThe difference between the two marginal risks is the marginal risk difference. It equals the average of the individual risk differences. Each dot below represents one person's predicted risk difference. This predict-then-average procedure is called g-computation. It is equivalent to direct standardization using the sample's own distribution of age and sex [@snowden2011].\n\nAn estimand is the true population quantity an analysis aims to estimate. The estimand here is the marginal risk difference in the population the people were sampled from. In econometrics the average of individual treatment effects (or slopes) across the sample is called the average marginal effect [@arelBundock2024]. The marginal risk difference is the same kind of average for a binary treatment. The marginal risk ratio and odds ratio are computed from the two marginal risks.",
        slots: &["peopleCount"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "Marginal and conditional",
        title: "The marginal odds ratio is not the average of the individual odds ratios",
        body: "Each person has a conditional odds ratio for treatment: the odds of recovery if treated divided by the odds if untreated. In this model it is $\\exp(\\beta_1 + \\beta_4 \\times \\text{age})$. It depends only on age. {{who}}'s estimated odds ratio is {{personOdds}}. The marginal odds ratio is computed from the two marginal risks and is {{marginalOddsRatio}}.\n\nFor the risk difference the order of averaging and comparing does not matter. The average of individual differences equals the difference between the two marginal risks. For the risk ratio and the odds ratio the order matters because a simple average of ratios does not equal the ratio of averages [@arelBundock2024]. The table below compares both orders. The risk ratio is still collapsible because the marginal risk ratio is a weighted average of individual risk ratios (weighted by untreated risk). The odds ratio is noncollapsible. Even when every person has the same conditional odds ratio, the marginal odds ratio lies closer to 1. Noncollapsibility is distinct from confounding [@greenland1999]. Because treatment is assigned at random here, age and sex do not confound it.\n\n{{constantOddsParagraph}}\n\nThe page on [conditional and marginal odds ratios](/concepts/odds-ratio-collapsibility) explains why the two differ.",
        slots: &["who", "personOdds", "marginalOddsRatio", "constantOddsParagraph"],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Another population",
        title: "A marginal quantity depends on the population it averages over",
        body: "The marginal risk difference averages over the ages and sexes of the people in the data. Because the treatment effect depends on age, a population with a different age mix has a different marginal risk difference even when the same model holds for every person.\n\nStandardizing to a target population reweights those same individual predictions to match the target's distribution of variables such as age and sex [@muller2014]. Here the target population differs only in age. Each person's weight is the share of the target population at the person's age divided by the share of the simulated population at that age. The fitted coefficients and each person's predictions stay the same. Only the weights in the average change.\n\nUse “{{targetAgeLabel}}” below to change the target population. The true values for the target are computed from the true model and the target's ages.",
        slots: &["targetAgeLabel"],
    },
    BlockSeed {
        block_key: "step-8",
        label: "Uncertainty",
        title: "The marginal estimate differs from sample to sample",
        body: "The marginal risk difference is computed from estimated coefficients and from a sample of people. Both differ from sample to sample. The estimate therefore has a sampling distribution.\n\nThe bootstrap estimates that sampling distribution from the observed sample alone [@efron1979]. Each bootstrap replicate draws {{peopleCount}} people from the sample with replacement. Some people are drawn more than once and others are omitted. The model is refit to each replicate and the predictions are averaged again. The standard deviation of the replicate estimates gives the standard error. Their middle 95% forms a 95% percentile interval. Analyses that use g-computation often obtain standard errors from the bootstrap [@snowden2011].\n\nBecause the data are simulated, the sampling distribution can also be shown directly. Click “New studies” below to simulate {{replicatesTotal}} new studies from the true model and repeat the whole analysis on each one.",
        slots: &["peopleCount", "replicatesTotal"],
    },
];

const LOG_ODDS_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "Probability",
        title: "A probability is a number from 0 to 1",
        body: "A probability measures how likely an outcome is. It is 0 for an outcome that never happens and 1 for an outcome that always happens. An outcome with a probability of {{probability}} happens in about {{filled}} of every 100 trials. The grid below fills {{filled}} of its 100 dots.\n\nDrag the point on the line below to change the probability. The arrow keys move the point by 0.01.",
        slots: &["probability", "filled"],
    },
    BlockSeed {
        block_key: "step-2",
        label: "Odds",
        title: "The odds are the probability divided by its complement",
        body: "The odds of an outcome are its probability $p$ divided by the probability $1 - p$ that it does not happen. {{oddsSentence}}\n\nOdds start at 0, equal 1 at a probability of 0.5, and have no upper limit. That scale is asymmetric: probabilities below 0.5 are compressed between 0 and 1, while probabilities above 0.5 stretch from 1 to infinity. The blue point marks the complementary probability $1 - p$, whose odds are the reciprocal of the odds of $p$.\n\nDrag the point on either line below to see the same value as a probability and as odds. The gray lines join each probability from 0.1 to 0.9 to its odds.",
        slots: &["oddsSentence"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "Log-odds",
        title: "The logit is the logarithm of the odds",
        body: "The logit of a probability is the natural logarithm of its odds. The same quantity is called the log-odds. {{logitSentence}}\n\nTaking the natural logarithm removes both the lower limit and the asymmetry at once. Log-odds run from negative infinity to positive infinity, equal 0 at a probability of 0.5, and are negative below 0.5 and positive above it. They are also symmetric: the logit of $1 - p$ has the same magnitude as the logit of $p$ with the opposite sign.\n\nBerkson coined the term logit in 1944 by analogy with the probit. Bliss had introduced probit as short for “probability unit” [@cramer2003].\n\nDrag the point on any of the three lines below to see the same value as a probability, odds, and log-odds.",
        slots: &["logitSentence"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "Logistic function",
        title: "The logistic function converts log-odds back to a probability",
        body: "Two steps undo the logit and recover a probability. Taking the exponential of the log-odds gives back the odds, and dividing the odds by 1 plus the odds returns the probability. Together those two steps form the logistic function (also called the inverse logit). The Greek letter $\\eta$ (eta) below stands for a value on the log-odds scale.\n\nThe logistic function accepts any number and returns a probability between 0 and 1. Its graph is an S-shaped curve. Verhulst named the function in 1845 in a model of population growth [@cramer2003].\n\nDrag the point along the curve below to see the probability at each value of the log-odds.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-5",
        label: "A line on the log-odds scale",
        title: "Logistic regression is a straight line on the log-odds scale",
        body: "Logistic regression models how the probability of a binary outcome changes with a predictor $x$. It assumes that the log-odds follow a straight line, $\\beta_0 + \\beta_1 x$, called the linear predictor. The intercept $\\beta_0$ is the log-odds when $x = 0$, and the slope $\\beta_1$ is the change in log-odds for each one-unit increase in $x$.\n\nA straight line fit directly on the probability scale would eventually fall below 0 or rise above 1. Fitting the line on the unbounded log-odds scale avoids that problem, and the logistic function maps every point on the line back to a valid probability between 0 and 1. The straight line in the first chart below therefore becomes an S-shaped curve in the second. The logit is called the link function because it connects the outcome probability to the linear predictor.\n\nUse “Intercept” and “Slope” below to move the line. Drag the point on either chart to see the log-odds and the probability at one value of $x$.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-6",
        label: "The slope",
        title: "The slope adds to the log-odds and multiplies the odds",
        body: "A one-unit increase in $x$ acts differently on each of the three scales: it adds to the log-odds, multiplies the odds by a constant factor, and shifts the probability by an amount that depends on where you start.\n\n{{slopeBullets}}\n\nThe slope of the probability curve at any point is $\\beta_1 p(1 - p)$. Because $p(1 - p)$ reaches its maximum of 1/4 at $p = 0.5$, the curve is steepest in the middle, where its slope is {{divideByFourTex}} (known as the divide-by-4 rule for an upper bound on the probability change). The curve flattens as the probability nears 0 or 1.\n\nDrag the point on either chart below to move $x$. The table lists the three scales at $x$ and at $x + 1$. A related topic is the [collapsibility of odds ratios](/concepts/odds-ratio-collapsibility).",
        slots: &["slopeBullets", "divideByFourTex"],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Latent variable",
        title: "A latent variable with logistic noise gives the same model",
        body: "A second way to understand logistic regression uses a latent variable: an underlying continuous quantity that is never observed directly. The latent score $Y^*$ equals the linear predictor $\\eta$ plus random noise $\\varepsilon$. The observed outcome $Y$ is 1 whenever $Y^*$ crosses 0 and 0 otherwise.\n\nThe first chart below shows the distribution of $Y^*$ at one value of $\\eta$, with the shaded area to the right of 0 giving the probability that $Y = 1$. When the noise follows the standard logistic distribution, that area equals the logistic function of $\\eta$. The logistic function is the cumulative distribution function (CDF) of the standard logistic distribution, giving the probability that a random draw falls at or below a given threshold.\n\nDrag either chart below to change $\\eta$. The second chart plots the shaded area at each $\\eta$. Click “Normal” below to give the noise a standard normal distribution. The area then follows the normal cumulative distribution function. This model is called probit regression.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-8",
        label: "Probit",
        title: "The logistic and normal curves nearly coincide after rescaling",
        body: "Probit regression replaces the logistic function with the standard normal cumulative distribution function $\\Phi$. Both curves share the same S shape, but the logistic distribution has slightly wider tails, giving the two curves different widths. Dividing $\\eta$ by a scale factor $s$ before applying $\\Phi$ rescales the normal curve so you can compare them directly.\n\nThe scale factor {{probitScale}} minimizes the largest difference between the two curves [@camilli1994]. At that value the curves differ by less than 0.0095 at every $\\eta$. A probit model with coefficients {{probitB0}} and {{probitB1}} therefore gives nearly the same probabilities as a logistic regression with coefficients $\\beta_0$ and $\\beta_1$.\n\nUse “Scale” below to change $s$. The second chart shows the difference between the two curves.",
        slots: &["probitScale", "probitB0", "probitB1"],
    },
    BlockSeed {
        block_key: "step-9",
        label: "Maximum likelihood",
        title: "Maximum likelihood chooses the line that makes the data most probable",
        body: "Data for a logistic regression are outcomes of 0 and 1. The {{observationCount}} observations below are simulated from the line with intercept {{interceptValue}} and slope {{slopeValue}}. Each small dot is one observation. It is above the chart when the outcome is 1 and below the chart when the outcome is 0.\n\nThe likelihood of a candidate line is the probability it assigns to the observed outcomes. Each outcome of 1 contributes its predicted probability $p$ and each outcome of 0 contributes $1 - p$. Multiplying those probabilities across all observations gives the likelihood, and taking the logarithm turns that product of small numbers into a sum called the log-likelihood. Maximum likelihood chooses the intercept and slope that maximize the log-likelihood. Because there is no closed-form formula, the fit uses an iterative algorithm (iteratively reweighted least squares) that starts from a flat probability of 0.5 and fits a weighted least-squares line on the log-odds scale at each step until the log-likelihood stops improving.\n\nThe blue circles are the observed proportion of 1s among the observations in each tenth of the $x$ axis. A bin whose outcomes are all 0 or all 1 has no finite log-odds and is missing from the second chart. The estimates differ from the true values because the sample is random. Each standard error estimates how much its estimate varies [from sample to sample](/concepts/sampling-distributions/averages#sample-size).\n\nClick “First iteration” and then “Next iteration” below to follow the fit. Click “New sample” to simulate another data set from the same line.",
        slots: &["observationCount", "interceptValue", "slopeValue"],
    },
    BlockSeed {
        block_key: "step-10",
        label: "O-ring data",
        title: "O-ring thermal distress was more frequent on colder shuttle launches",
        body: "The space shuttle Challenger exploded on January 28, 1986, after a field joint failed on a solid rocket booster. Each of the six field joints is sealed by a primary and a secondary O-ring. The data below cover the 23 shuttle flights before Challenger [@draper1993]. Each flight record gives the launch temperature and whether at least one primary O-ring showed thermal distress (erosion or blowby), coded as 1 for distress and 0 otherwise. Each small dot is one flight.\n\n{{oRingFitSummary}}\n\nThe temperature at the Challenger launch was forecast to be {{challengerForecast}} °F. No earlier launch was below {{coldestFlight}} °F [@draper1993]. {{challengerProbSentence}} That value extrapolates {{extrapolationGap}} °F below the coldest earlier launch. It assumes that the log-odds stay on the same line there. The curve is dashed where it extrapolates.\n\nDrag the point on either chart below to see the fitted log-odds, odds, and probability at each temperature.",
        slots: &[
            "oRingFitSummary",
            "challengerForecast",
            "coldestFlight",
            "challengerProbSentence",
            "extrapolationGap",
        ],
    },
];

const LIBRARIAN_OR_FARMER_BLOCKS: &[BlockSeed] = &[
    BlockSeed {
        block_key: "step-1",
        label: "The description",
        title: "The description of Steve resembles the stereotype of a librarian",
        body: "Amos Tversky and Daniel Kahneman used the description below in a 1974 paper on how people judge probabilities [@tversky1974]. They asked how people assess the probability that Steve has a particular occupation such as librarian or farmer. Research they cite found that people rank the occupations by how closely Steve resembles the stereotype of each one.\n\nThe description resembles the stereotype of a librarian [@kahneman2011]. In this walkthrough Steve is either a librarian or a farmer. The following steps calculate the probability of each.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-2",
        label: "The prior",
        title: "The prior is the share of librarians before any evidence",
        body: "Tversky and Kahneman noted that the population has many more farmers than librarians and that this should enter any reasonable estimate of the probability [@tversky1974]. Kahneman later wrote that the United States has more than 20 male farmers for each male librarian [@kahneman2011].\n\nThe share of librarians in a population is their base rate. Before taking the description into account, the probability that a randomly chosen person is a librarian equals this base rate. This probability is the prior, written $P(L)$.\n\nThe grid below starts with 10 librarians and 200 farmers, the sample in the 3Blue1Brown lesson [@sanderson2019]. Steve is one person chosen at random from the grid. Drag the divider in the grid below to change the share of librarians. “Librarians” and “Farmers” below set the size of each group.\n\n{{priorFormula}}",
        slots: &["priorFormula"],
    },
    BlockSeed {
        block_key: "step-3",
        label: "The likelihood",
        title: "The likelihood is the share of each group who fit the description",
        body: "The description is the evidence, written $E$. In probability notation the vertical bar means “given.” The share of librarians who fit the description is therefore the probability of observing the evidence given that Steve is a librarian, $P(E \\mid L)$. This probability is the likelihood. Farmers have their own likelihood, $P(E \\mid F)$.\n\nThese shares are assumptions. The 3Blue1Brown lesson uses 40% of librarians and 10% of farmers as an illustration [@sanderson2019]. This page starts with the same numbers. The filled figures below represent the people who fit the description. Drag the handle beside each group in the grid below to change the share who fit. “Librarians who fit” and “Farmers who fit” below set the same shares.\n\n{{likelihoodFormula}}",
        slots: &["likelihoodFormula"],
    },
    BlockSeed {
        block_key: "step-4",
        label: "The evidence",
        title: "The posterior is the librarians’ share of the people who fit",
        body: "Steve fits the description. He must be one of the people represented by the filled figures. The probability that Steve is a librarian is now the librarians’ share among the people who fit. This updated probability of being a librarian given the evidence is the posterior, written $P(L \\mid E)$. The grid below fades the people who do not fit.\n\n{{fitLibrariansText}} and {{fitFarmersText}} fit the description. The posterior is {{posteriorFraction}} ({{posteriorPercent}}). {{verdictText}}\n\n{{posteriorFormula}}",
        slots: &[
            "fitLibrariansText",
            "fitFarmersText",
            "posteriorFraction",
            "posteriorPercent",
            "verdictText",
            "posteriorFormula",
        ],
    },
    BlockSeed {
        block_key: "step-5",
        label: "Bayes’ formula",
        title: "Bayes’ rule states the same calculation with probabilities",
        body: "{{countsParagraph}}\n\n{{bayesFormula}}\n\nEach prior is a width in the grid and each likelihood is a height. Each product is the area of a filled region. The 3Blue1Brown lesson calls this view “thinking with area” [@sanderson2019]. The posterior is the librarians’ filled area as a share of all the filled area. Drag the divider or either handle in the grid below to change the numbers in the formula.",
        slots: &["countsParagraph", "bayesFormula"],
    },
    BlockSeed {
        block_key: "step-6",
        label: "Change the prior",
        title: "The posterior changes with the prior and with both likelihoods",
        body: "The posterior equals the prior when both groups fit the description equally often. The evidence then favors neither group.\n\nThe curve below plots the posterior against the prior for the current likelihoods. The dashed line marks where the posterior equals the prior. The dot marks the current prior and posterior. Drag the divider in the grid below to move the dot along the curve. Drag the handle beside either group to change the curve.",
        slots: &[],
    },
    BlockSeed {
        block_key: "step-7",
        label: "Odds",
        title: "Posterior odds equal prior odds times the likelihood ratio",
        body: "The odds of Steve being a librarian compared with a farmer equal the ratio of the two probabilities. The prior odds are {{librariansCount}} to {{farmersCount}}, or {{priorOdds}}. The likelihood ratio divides the librarians’ likelihood by the farmers’ likelihood: {{fitLibrariansTenths}} ÷ {{fitFarmersTenths}} = {{likelihoodRatio}}. It measures how many times as often a librarian fits the description as a farmer does.\n\nThe odds form of Bayes’ rule multiplies the prior odds by the likelihood ratio. The posterior odds are {{priorOdds}} × {{likelihoodRatio}} = {{posteriorOdds}}. That is the same ratio as the {{fitLibrariansText}} to {{fitFarmersText}} who fit. Odds of {{posteriorOddsN}} to {{posteriorOddsD}} correspond to a probability of {{posteriorOddsN}}/({{posteriorOddsN}} + {{posteriorOddsD}}) = {{posteriorFraction}}. “Librarians who fit” and “Farmers who fit” below change the likelihood ratio.\n\n{{oddsFormula}}",
        slots: &[
            "librariansCount",
            "farmersCount",
            "priorOdds",
            "fitLibrariansTenths",
            "fitFarmersTenths",
            "likelihoodRatio",
            "posteriorOdds",
            "fitLibrariansText",
            "fitFarmersText",
            "posteriorOddsN",
            "posteriorOddsD",
            "posteriorFraction",
            "oddsFormula",
        ],
    },
    BlockSeed {
        block_key: "step-8",
        label: "A second fact",
        title: "The posterior becomes the prior for a second fact",
        body: "A second piece of evidence is that Steve works indoors. This page assumes as an illustration that {{secondLibrariansPct}} of librarians and {{secondFarmersPct}} of farmers work indoors. “Librarians who work indoors” and “Farmers who work indoors” below change these shares.\n\nThe posterior from the description becomes the prior for the second piece of evidence. Its odds of {{posteriorOdds}} are multiplied by the new likelihood ratio of {{secondRatio}}. The resulting posterior odds are {{secondOdds}}. Those odds correspond to a probability of {{secondPosterior}} ({{secondPosteriorPct}}).\n\nThis calculation assumes that librarians who fit the description are as likely to work indoors as librarians who do not. It assumes the same for farmers. This assumption is conditional independence. If the two facts tend to occur together within an occupation, multiplying both likelihood ratios counts some of the same evidence twice.\n\n{{secondFormula}}",
        slots: &[
            "secondLibrariansPct",
            "secondFarmersPct",
            "posteriorOdds",
            "secondRatio",
            "secondOdds",
            "secondPosterior",
            "secondPosteriorPct",
            "secondFormula",
        ],
    },
];
