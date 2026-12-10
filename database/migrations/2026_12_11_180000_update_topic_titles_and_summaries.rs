use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("linear-regression"))
        .update(values! {
            summary: "A regression line gives the conditional mean of a dependent variable and places a normal distribution at every point along the line. Explore those distributions with Nancy Howell's height and weight records of !Kung San adults.",
            updated_at: laravel::now(),
        })
        .await?;

    db::table("concepts")
        .filter(col("slug").eq("interaction-effects"))
        .update(values! {
            summary: "In a regression with an interaction effect the slope of one independent variable depends on the value of another. Explore what each coefficient means using blood pressure, age, and sex from a national health survey.",
            updated_at: laravel::now(),
        })
        .await?;

    db::table("concepts")
        .filter(col("slug").eq("odds-ratio-collapsibility"))
        .update(values! {
            title: "Why do conditional and marginal odds ratios differ?",
            summary: "Conditional odds ratios within subgroups differ from the marginal odds ratio in pooled data even without confounding. Explore why using exact tables and simulated trials.",
            updated_at: laravel::now(),
        })
        .await?;

    db::table("concepts")
        .filter(col("slug").eq("marginalization"))
        .update(values! {
            summary: "To marginalize is to average over variables instead of holding them constant. The simulation below predicts each person's risk with and without treatment from a logistic model and averages them into a marginal risk difference.",
            updated_at: laravel::now(),
        })
        .await?;

    db::table("concepts")
        .filter(col("slug").eq("bayes-rule"))
        .update(values! {
            summary: "Bayes' rule updates the probability of a hypothesis by combining its base rate with new evidence. Explore how using Tversky and Kahneman's librarian-or-farmer problem.",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
