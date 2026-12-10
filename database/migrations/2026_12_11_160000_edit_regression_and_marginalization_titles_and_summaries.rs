use laravel::db::{self, Transaction, col, values};

// Erik's edited titles and summaries for two pages.
pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("linear-regression"))
        .update(values! {
            title: "What is a regression line, really?",
            summary: "A regression line gives the mean of a dependent variable for given values of one or more independent variables (its conditional mean). A linear regression model also specifies how dispersed observed values are expected to be around that mean, placing a normal distribution on every point along the line. Below, you can explore those distributions using Nancy Howell's records of the heights and weights of !Kung San adults.",
            updated_at: laravel::now(),
        })
        .await?;

    db::table("concepts")
        .filter(col("slug").eq("marginalization"))
        .update(values! {
            summary: "To marginalize is to average over the variables you are not holding fixed. The simulation below fits a logistic regression to simulated people, predicts each person's risk with and without treatment, and averages the predictions into a marginal risk difference.",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
