//! Populations given as a histogram, and the averages of samples drawn from them.
//!
//! A [`BinnedPopulation`] is a row of equal-width bins over `lo..hi`, each with
//! a weight. One observation picks a bin with probability proportional to its
//! weight, then a uniform point within that bin. A page can therefore hand the
//! engine any shape a reader draws, or a published table of bracket counts.
//!
//! ```text
//! average = (X₁ + … + X_n) / n
//! ```
//!
//! The average of `n` observations is the additive process of `additive` scaled
//! by `1/n`: its mean is the population's μ, its SD is σ/√n, its skewness is
//! γ/√n, and its excess kurtosis is κ/n. Cumulants of independent draws add, so
//! the r-th cumulant of the average is the population's divided by n^(r−1). By
//! the central limit theorem the average approaches a normal distribution as
//! `n` grows, whatever the population's shape.

use crate::rng::DrawRng;
use crate::shocks::Moments;
use crate::{Error, Result, finite};

pub const MAX_BINS: usize = 512;
pub const MAX_SAMPLE_SIZE: u32 = 1_000;
pub const MAX_DRAWS_PER_CALL: u32 = 1_000_000;

/// A population described by weights on equal-width bins.
#[derive(Debug, Clone, PartialEq)]
pub struct BinnedPopulation {
    lo: f64,
    width: f64,
    /// Running share of the total weight up to and including each bin. The last entry is 1.
    cumulative: Vec<f64>,
    /// The last bin with any weight, so no uniform can pick an empty bin past it.
    last: usize,
    moments: Moments,
    /// Fourth cumulant over σ⁴: 0 for a normal distribution, positive for heavier tails.
    excess_kurtosis: f64,
}

/// One sample's summary: its average and its standard deviation.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SampleStats {
    pub mean: f64,
    /// With `n − 1` in the denominator, so s² is unbiased for σ².
    pub sd: f64,
}

impl BinnedPopulation {
    /// Bins of equal width from `lo` to `hi`, one per weight. Weights need not
    /// sum to 1, but none may be negative and at least one must be positive.
    pub fn new(lo: f64, hi: f64, weights: &[f64]) -> Result<Self> {
        finite("lo", lo)?;
        finite("hi", hi)?;
        if hi <= lo {
            return Err(Error::OutOfRange {
                name: "hi",
                value: hi,
                min: lo,
                max: f64::INFINITY,
            });
        }
        if weights.is_empty() || weights.len() > MAX_BINS {
            return Err(Error::OutOfRange {
                name: "bins",
                value: weights.len() as f64,
                min: 1.0,
                max: MAX_BINS as f64,
            });
        }
        for &weight in weights {
            if finite("weight", weight)? < 0.0 {
                return Err(Error::OutOfRange {
                    name: "weight",
                    value: weight,
                    min: 0.0,
                    max: f64::INFINITY,
                });
            }
        }
        let total: f64 = weights.iter().sum();
        if finite("total weight", total)? <= 0.0 {
            return Err(Error::NotPositive {
                name: "total weight",
                value: total,
            });
        }

        let width = (hi - lo) / weights.len() as f64;
        let mut running = 0.0;
        let mut cumulative: Vec<f64> = weights
            .iter()
            .map(|weight| {
                running += weight / total;
                running
            })
            .collect();
        // Rounding can leave the last share a hair under 1, which would let a
        // uniform just below 1 fall past every bin...
        let last = weights.iter().rposition(|&weight| weight > 0.0).unwrap_or(0);
        for share in &mut cumulative[last..] {
            *share = 1.0;
        }

        Ok(BinnedPopulation {
            lo,
            width,
            moments: table_moments(lo, width, weights, total),
            excess_kurtosis: table_excess_kurtosis(lo, width, weights, total),
            cumulative,
            last,
        })
    }

    /// Mean, SD, and skewness of one observation, computed from the table.
    pub fn moments(&self) -> Moments {
        self.moments
    }

    /// Excess kurtosis of one observation, computed from the table.
    pub fn excess_kurtosis(&self) -> f64 {
        self.excess_kurtosis
    }

    /// Excess kurtosis of the average of `n` observations: κ/n.
    pub fn mean_excess_kurtosis(&self, n: u32) -> Result<f64> {
        check_sample_size(n)?;

        Ok(self.excess_kurtosis / f64::from(n))
    }

    pub fn bins(&self) -> usize {
        self.cumulative.len()
    }

    /// One observation from two uniforms on (0, 1): `u1` picks the bin and `u2`
    /// the point within it.
    pub fn from_uniforms(&self, u1: f64, u2: f64) -> f64 {
        let bin = self.cumulative.partition_point(|&share| share <= u1).min(self.last);

        self.lo + (bin as f64 + u2) * self.width
    }

    pub fn sample(&self, rng: &mut DrawRng) -> f64 {
        let u1 = rng.uniform();
        let u2 = rng.uniform();

        self.from_uniforms(u1, u2)
    }

    /// The observations of sample `draw_index`, in the order they were drawn.
    /// A sample of `n + 1` is the sample of `n` plus one more observation.
    pub fn observations(&self, n: u32, draw_index: u32, seed: u32) -> Result<Vec<f64>> {
        check_sample_size(n)?;
        let mut rng = DrawRng::new(seed, draw_index);

        Ok((0..n).map(|_| self.sample(&mut rng)).collect())
    }

    /// Moments of the average of `n` observations: μ, σ/√n, and γ/√n.
    pub fn mean_moments(&self, n: u32) -> Result<Moments> {
        check_sample_size(n)?;
        let root = f64::from(n).sqrt();

        Ok(Moments {
            mean: self.moments.mean,
            sd: self.moments.sd / root,
            skewness: self.moments.skewness / root,
        })
    }

    fn average(&self, n: u32, draw_index: u32, seed: u32) -> f64 {
        let mut rng = DrawRng::new(seed, draw_index);
        let sum: f64 = (0..n).map(|_| self.sample(&mut rng)).sum();

        sum / f64::from(n)
    }

    // The same observations as `average`, in the same order. The sum of squares
    // is taken about the first observation, which keeps it accurate when the
    // values are large and close together.
    fn stats(&self, n: u32, draw_index: u32, seed: u32) -> SampleStats {
        let mut rng = DrawRng::new(seed, draw_index);
        let first = self.sample(&mut rng);
        let (mut sum, mut squares) = (0.0, 0.0);
        for _ in 1..n {
            let offset = self.sample(&mut rng) - first;
            sum += offset;
            squares += offset * offset;
        }
        let count = f64::from(n);
        let variance = (squares - sum * sum / count) / (count - 1.0);

        SampleStats {
            mean: first + sum / count,
            sd: variance.max(0.0).sqrt(),
        }
    }
}

/// The average and standard deviation of samples `start .. start + count`, each
/// of `n` observations. A standard deviation needs at least two observations.
pub fn simulate_stats(
    population: &BinnedPopulation,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<SampleStats>> {
    check_sample_size(n)?;
    if n < 2 {
        return Err(Error::OutOfRange {
            name: "n",
            value: f64::from(n),
            min: 2.0,
            max: f64::from(MAX_SAMPLE_SIZE),
        });
    }
    let end = draw_range(start, count)?;

    Ok((start..end).map(|i| population.stats(n, i, seed)).collect())
}

/// Averages of samples `start .. start + count`, each of `n` observations.
pub fn simulate_means(population: &BinnedPopulation, n: u32, start: u32, count: u32, seed: u32) -> Result<Vec<f64>> {
    check_sample_size(n)?;
    let end = draw_range(start, count)?;

    Ok((start..end).map(|i| population.average(n, i, seed)).collect())
}

fn draw_range(start: u32, count: u32) -> Result<u32> {
    if count > MAX_DRAWS_PER_CALL {
        return Err(Error::OutOfRange {
            name: "count",
            value: f64::from(count),
            min: 0.0,
            max: f64::from(MAX_DRAWS_PER_CALL),
        });
    }

    start.checked_add(count).ok_or(Error::OutOfRange {
        name: "start + count",
        value: f64::from(start) + f64::from(count),
        min: 0.0,
        max: f64::from(u32::MAX),
    })
}

// With d = m − μ for a bin of width w and midpoint m:
//   E[(X − μ)⁴] = d⁴ + d²·w²/2 + w⁴/80
fn table_excess_kurtosis(lo: f64, width: f64, weights: &[f64], total: f64) -> f64 {
    let Moments { mean, sd, .. } = table_moments(lo, width, weights, total);
    let fourth: f64 = weights
        .iter()
        .enumerate()
        .map(|(bin, weight)| {
            let d = lo + (bin as f64 + 0.5) * width - mean;
            weight / total * (d.powi(4) + d * d * width * width / 2.0 + width.powi(4) / 80.0)
        })
        .sum();

    fourth / sd.powi(4) - 3.0
}

// A bin is uniform on its width w around its midpoint m, so about the
// population mean μ, with d = m − μ:
//   E[(X − μ)²] = d² + w²/12        E[(X − μ)³] = d³ + d·w²/4
fn table_moments(lo: f64, width: f64, weights: &[f64], total: f64) -> Moments {
    let midpoint = |bin: usize| lo + (bin as f64 + 0.5) * width;
    let shares = || weights.iter().map(|weight| weight / total).enumerate();

    let mean: f64 = shares().map(|(bin, share)| share * midpoint(bin)).sum();
    let within = width * width / 12.0;
    let variance: f64 = shares()
        .map(|(bin, share)| share * ((midpoint(bin) - mean).powi(2) + within))
        .sum();
    let third: f64 = shares()
        .map(|(bin, share)| {
            let d = midpoint(bin) - mean;
            share * (d.powi(3) + 3.0 * d * within)
        })
        .sum();
    let sd = variance.sqrt();

    Moments {
        mean,
        sd,
        skewness: third / sd.powi(3),
    }
}

fn check_sample_size(n: u32) -> Result<()> {
    if (1..=MAX_SAMPLE_SIZE).contains(&n) {
        Ok(())
    } else {
        Err(Error::OutOfRange {
            name: "n",
            value: f64::from(n),
            min: 1.0,
            max: f64::from(MAX_SAMPLE_SIZE),
        })
    }
}

#[cfg(test)]
mod tests {
    use approx::assert_relative_eq;

    use super::*;

    // A long right tail, two humps with a gap, one spike, and a flat table.
    fn shapes() -> Vec<BinnedPopulation> {
        let skewed: Vec<f64> = (0..40).map(|bin| (-f64::from(bin) / 5.0).exp()).collect();
        let mut humps = vec![0.0; 30];
        humps[2..6].fill(3.0);
        humps[24..28].fill(1.0);
        let mut spike = vec![0.0; 25];
        spike[19] = 1.0;

        vec![
            BinnedPopulation::new(0.0, 120.0, &skewed).unwrap(),
            BinnedPopulation::new(-3.0, 3.0, &humps).unwrap(),
            BinnedPopulation::new(0.0, 250_000.0, &spike).unwrap(),
            BinnedPopulation::new(10.0, 20.0, &[1.0; 8]).unwrap(),
        ]
    }

    fn sample_moments(values: &[f64]) -> Moments {
        let n = values.len() as f64;
        let mean = values.iter().sum::<f64>() / n;
        let m2 = values.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / n;
        let m3 = values.iter().map(|x| (x - mean).powi(3)).sum::<f64>() / n;

        Moments {
            mean,
            sd: m2.sqrt(),
            skewness: m3 / m2.powf(1.5),
        }
    }

    #[test]
    fn a_flat_table_has_the_uniform_distributions_moments() {
        let m = BinnedPopulation::new(10.0, 20.0, &[2.0; 8]).unwrap().moments();

        assert_relative_eq!(m.mean, 15.0, max_relative = 1e-12);
        assert_relative_eq!(m.sd, 10.0 / 12_f64.sqrt(), max_relative = 1e-12);
        assert!(m.skewness.abs() < 1e-12);
    }

    #[test]
    fn a_single_bin_is_uniform_on_that_bin() {
        let mut weights = vec![0.0; 10];
        weights[7] = 4.0;
        let population = BinnedPopulation::new(0.0, 100.0, &weights).unwrap();
        let m = population.moments();

        assert_relative_eq!(m.mean, 75.0, max_relative = 1e-12);
        assert_relative_eq!(m.sd, 10.0 / 12_f64.sqrt(), max_relative = 1e-12);

        let values = simulate_means(&population, 1, 0, 5_000, 3).unwrap();
        assert!(values.iter().all(|&x| (70.0..80.0).contains(&x)));
    }

    #[test]
    fn two_point_tables_match_the_hand_computed_moments() {
        // Shares 3/4 and 1/4 on bins of width 1 centered at 0.5 and 9.5:
        // mean 2.75, variance 0.75·0.25·81 + 1/12, third moment 0.75·0.25·(−0.5)·(−729) … by the binary formula.
        let mut weights = vec![0.0; 10];
        weights[0] = 3.0;
        weights[9] = 1.0;
        let m = BinnedPopulation::new(0.0, 10.0, &weights).unwrap().moments();
        let (p, gap) = (0.25_f64, 9.0_f64);
        let variance = p * (1.0 - p) * gap * gap + 1.0 / 12.0;
        let third = p * (1.0 - p) * (1.0 - 2.0 * p) * gap.powi(3);

        assert_relative_eq!(m.mean, 2.75, max_relative = 1e-12);
        assert_relative_eq!(m.sd, variance.sqrt(), max_relative = 1e-12);
        assert_relative_eq!(m.skewness, third / variance.powf(1.5), max_relative = 1e-12);
    }

    #[test]
    fn observations_match_the_tables_moments() {
        for population in shapes() {
            let theory = population.moments();
            let values = simulate_means(&population, 1, 0, 200_000, 2026).unwrap();
            let sample = sample_moments(&values);

            assert!(
                (sample.mean - theory.mean).abs() < 5.0 * theory.sd / 200_000_f64.sqrt(),
                "mean {} against {}",
                sample.mean,
                theory.mean
            );
            assert_relative_eq!(sample.sd, theory.sd, max_relative = 0.01);
            assert!((sample.skewness - theory.skewness).abs() < 0.05);
        }
    }

    #[test]
    fn averages_have_the_populations_mean_and_sd_over_root_n() {
        for population in shapes() {
            for n in [2, 10, 100] {
                let theory = population.mean_moments(n).unwrap();
                let values = simulate_means(&population, n, 0, 60_000, 11).unwrap();
                let sample = sample_moments(&values);

                assert_relative_eq!(
                    theory.sd,
                    population.moments().sd / f64::from(n).sqrt(),
                    max_relative = 1e-12
                );
                assert!((sample.mean - theory.mean).abs() < 5.0 * theory.sd / 60_000_f64.sqrt());
                assert_relative_eq!(sample.sd, theory.sd, max_relative = 0.02);
                assert!((sample.skewness - theory.skewness).abs() < 0.05);
            }
        }
    }

    fn sample_excess_kurtosis(values: &[f64]) -> f64 {
        let n = values.len() as f64;
        let mean = values.iter().sum::<f64>() / n;
        let m2 = values.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / n;
        let m4 = values.iter().map(|x| (x - mean).powi(4)).sum::<f64>() / n;

        m4 / (m2 * m2) - 3.0
    }

    #[test]
    fn a_flat_table_has_the_uniform_distributions_kurtosis() {
        let population = BinnedPopulation::new(10.0, 20.0, &[2.0; 8]).unwrap();

        assert_relative_eq!(population.excess_kurtosis(), -1.2, max_relative = 1e-12);
        assert_relative_eq!(population.mean_excess_kurtosis(4).unwrap(), -0.3, max_relative = 1e-12);
    }

    #[test]
    fn kurtosis_matches_simulation_and_falls_as_one_over_n() {
        for population in shapes() {
            let kappa = population.excess_kurtosis();
            let single = simulate_means(&population, 1, 0, 400_000, 17).unwrap();
            assert!(
                (sample_excess_kurtosis(&single) - kappa).abs() < 0.05 + 0.03 * kappa.abs(),
                "kurtosis {} against {kappa}",
                sample_excess_kurtosis(&single)
            );

            let averages = simulate_means(&population, 8, 0, 400_000, 17).unwrap();
            assert!((sample_excess_kurtosis(&averages) - kappa / 8.0).abs() < 0.05);
        }
    }

    #[test]
    fn sample_stats_match_the_observations() {
        for population in shapes() {
            let stats = simulate_stats(&population, 12, 40, 3, 9).unwrap();
            for (i, stat) in stats.iter().enumerate() {
                let values = population.observations(12, 40 + i as u32, 9).unwrap();
                let mean = values.iter().sum::<f64>() / 12.0;
                let variance = values.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / 11.0;

                assert_relative_eq!(stat.mean, mean, max_relative = 1e-12);
                assert_relative_eq!(stat.sd, variance.sqrt(), max_relative = 1e-9);
            }
        }
    }

    #[test]
    fn sample_stats_have_the_same_means_as_the_averages() {
        let population = &shapes()[0];
        let stats = simulate_stats(population, 10, 0, 500, 7).unwrap();
        let means = simulate_means(population, 10, 0, 500, 7).unwrap();

        for (stat, mean) in stats.iter().zip(means) {
            assert_relative_eq!(stat.mean, mean, max_relative = 1e-12);
        }
    }

    #[test]
    fn the_sample_variance_is_unbiased_for_the_populations() {
        for population in shapes() {
            let sigma2 = population.moments().sd.powi(2);
            let stats = simulate_stats(&population, 5, 0, 200_000, 3).unwrap();
            let mean_s2 = stats.iter().map(|stat| stat.sd * stat.sd).sum::<f64>() / stats.len() as f64;

            assert_relative_eq!(mean_s2, sigma2, max_relative = 0.02);
        }
    }

    #[test]
    fn chunk_size_does_not_change_the_sample_stats() {
        let population = &shapes()[1];
        let whole = simulate_stats(population, 30, 0, 4_000, 99).unwrap();
        let chunked: Vec<SampleStats> = (0..4)
            .flat_map(|chunk| simulate_stats(population, 30, chunk * 1_000, 1_000, 99).unwrap())
            .collect();

        assert_eq!(whole, chunked);
    }

    // The share of samples whose interval x̄ ± multiplier·s/√n contains μ.
    fn coverage(population: &BinnedPopulation, n: u32, multiplier: f64) -> f64 {
        let mu = population.moments().mean;
        let stats = simulate_stats(population, n, 0, 100_000, 21).unwrap();
        let hits = stats
            .iter()
            .filter(|stat| (stat.mean - mu).abs() <= multiplier * stat.sd / f64::from(n).sqrt())
            .count();

        hits as f64 / stats.len() as f64
    }

    #[test]
    fn intervals_cover_a_symmetric_populations_mean_at_close_to_the_nominal_rate() {
        // t(29) at 97.5% is 2.045. A flat population is symmetric, so 30 values are enough.
        let flat = &shapes()[3];

        assert!((coverage(flat, 30, 2.045) - 0.95).abs() < 0.006);
        assert!(coverage(flat, 30, 1.96) < coverage(flat, 30, 2.045));
    }

    #[test]
    fn small_samples_from_a_skewed_population_cover_its_mean_too_rarely() {
        // t(4) at 97.5% is 2.776: wider than 1.96, and still short of 95% under skewness.
        let skewed = &shapes()[0];
        let (z, t) = (coverage(skewed, 5, 1.96), coverage(skewed, 5, 2.776));

        assert!(z < 0.88, "z coverage {z}");
        assert!(t > z && t < 0.94, "t coverage {t}");
    }

    #[test]
    fn a_sample_of_one_has_no_standard_deviation() {
        let population = &shapes()[3];

        assert!(simulate_stats(population, 1, 0, 10, 1).is_err());
        assert!(simulate_stats(population, 2, 0, 10, 1).is_ok());
        assert!(simulate_stats(population, 5, 0, MAX_DRAWS_PER_CALL + 1, 1).is_err());
    }

    #[test]
    fn observations_fall_in_bins_in_proportion_to_their_weights() {
        let population = BinnedPopulation::new(0.0, 4.0, &[1.0, 0.0, 2.0, 5.0]).unwrap();
        let values = simulate_means(&population, 1, 0, 80_000, 5).unwrap();
        let mut counts = [0_u32; 4];
        for value in &values {
            counts[*value as usize] += 1;
        }

        assert_eq!(counts[1], 0);
        for (bin, share) in [(0, 0.125), (2, 0.25), (3, 0.625)] {
            assert_relative_eq!(f64::from(counts[bin]) / 80_000.0, share, max_relative = 0.03);
        }
    }

    #[test]
    fn the_edges_of_the_unit_interval_stay_inside_the_table() {
        let population = BinnedPopulation::new(0.0, 3.0, &[0.1, 0.2, 0.0]).unwrap();

        assert!(population.from_uniforms(f64::EPSILON, 0.5) < 1.0);
        assert!((1.0..2.0).contains(&population.from_uniforms(1.0 - f64::EPSILON, 0.5)));
        assert!((1.0..2.0).contains(&population.from_uniforms(1.0, 0.5)));
    }

    #[test]
    fn the_same_seed_gives_the_same_averages() {
        let population = &shapes()[0];

        assert_eq!(
            simulate_means(population, 10, 0, 500, 7).unwrap(),
            simulate_means(population, 10, 0, 500, 7).unwrap()
        );
        assert_ne!(
            simulate_means(population, 10, 0, 500, 7).unwrap(),
            simulate_means(population, 10, 0, 500, 8).unwrap()
        );
    }

    #[test]
    fn chunk_size_does_not_change_the_averages() {
        let population = &shapes()[1];
        let whole = simulate_means(population, 30, 0, 10_000, 99).unwrap();
        let chunked: Vec<f64> = (0..10)
            .flat_map(|chunk| simulate_means(population, 30, chunk * 1_000, 1_000, 99).unwrap())
            .collect();

        assert_eq!(whole, chunked);
    }

    #[test]
    fn a_larger_sample_extends_the_same_observations() {
        let population = &shapes()[0];
        let shorter = population.observations(10, 3, 11).unwrap();
        let longer = population.observations(11, 3, 11).unwrap();

        assert_eq!(shorter[..], longer[..10]);
    }

    #[test]
    fn an_average_is_the_mean_of_its_observations() {
        let population = &shapes()[0];
        let observations = population.observations(25, 123, 5).unwrap();

        assert_relative_eq!(
            observations.iter().sum::<f64>() / 25.0,
            simulate_means(population, 25, 123, 1, 5).unwrap()[0],
            max_relative = 1e-12
        );
    }

    #[test]
    fn invalid_tables_and_ranges_are_rejected() {
        assert!(BinnedPopulation::new(0.0, 1.0, &[]).is_err());
        assert!(BinnedPopulation::new(0.0, 1.0, &vec![1.0; MAX_BINS + 1]).is_err());
        assert!(BinnedPopulation::new(0.0, 1.0, &[0.0, 0.0]).is_err());
        assert!(BinnedPopulation::new(0.0, 1.0, &[1.0, -0.5]).is_err());
        assert!(BinnedPopulation::new(0.0, 1.0, &[1.0, f64::NAN]).is_err());
        assert!(BinnedPopulation::new(0.0, 1.0, &[1.0, f64::INFINITY]).is_err());
        assert!(BinnedPopulation::new(1.0, 1.0, &[1.0]).is_err());
        assert!(BinnedPopulation::new(0.0, f64::INFINITY, &[1.0]).is_err());

        let population = &shapes()[3];
        assert!(simulate_means(population, 0, 0, 10, 1).is_err());
        assert!(simulate_means(population, MAX_SAMPLE_SIZE + 1, 0, 10, 1).is_err());
        assert!(simulate_means(population, 5, 0, MAX_DRAWS_PER_CALL + 1, 1).is_err());
        assert!(simulate_means(population, 5, u32::MAX, 2, 1).is_err());
        assert!(population.observations(0, 0, 1).is_err());
        assert!(population.mean_moments(0).is_err());
    }
}
