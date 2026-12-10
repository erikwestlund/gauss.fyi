use statrs::distribution::{Continuous, ContinuousCDF, Normal, StudentsT};

use crate::{Error, Result, finite, positive};

/// A continuous distribution with validated parameters.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Dist {
    Normal {
        mean: f64,
        sd: f64,
    },
    /// Student's t with `df` degrees of freedom, centered on 0 with scale 1.
    StudentT {
        df: f64,
    },
}

impl Dist {
    pub fn normal(mean: f64, sd: f64) -> Result<Self> {
        Ok(Dist::Normal {
            mean: finite("mean", mean)?,
            sd: positive("sd", sd)?,
        })
    }

    pub fn student_t(df: f64) -> Result<Self> {
        Ok(Dist::StudentT {
            df: positive("df", df)?,
        })
    }
}

/// Evaluates the density of `dist` at every point in `xs`.
pub fn pdf_grid(dist: Dist, xs: &[f64]) -> Vec<f64> {
    match dist {
        Dist::Normal { mean, sd } => {
            let normal = Normal::new(mean, sd).expect("parameters validated by Dist::normal");
            xs.iter().map(|&x| normal.pdf(x)).collect()
        }
        Dist::StudentT { df } => {
            let t = student_t(df);
            xs.iter().map(|&x| t.pdf(x)).collect()
        }
    }
}

/// The quantile of `dist` at every probability in `ps`: the value with that
/// much probability below it. Each probability must be strictly between 0 and 1.
pub fn quantile_grid(dist: Dist, ps: &[f64]) -> Result<Vec<f64>> {
    for &p in ps {
        if !(p > 0.0 && p < 1.0) {
            return Err(Error::OutOfRange {
                name: "p",
                value: p,
                min: 0.0,
                max: 1.0,
            });
        }
    }

    Ok(match dist {
        Dist::Normal { mean, sd } => {
            let normal = Normal::new(mean, sd).expect("parameters validated by Dist::normal");
            ps.iter().map(|&p| normal.inverse_cdf(p)).collect()
        }
        Dist::StudentT { df } => {
            let t = student_t(df);
            ps.iter().map(|&p| t_quantile(&t, p)).collect()
        }
    })
}

// statrs's inverse loses digits as the degrees of freedom grow (four correct
// digits at a million). Newton steps on its distribution function, which
// stays accurate, recover them...
fn t_quantile(t: &StudentsT, p: f64) -> f64 {
    let mut q = t.inverse_cdf(p);
    for _ in 0..4 {
        let step = (t.cdf(q) - p) / t.pdf(q);
        if !step.is_finite() {
            break;
        }
        q -= step;
    }

    q
}

fn student_t(df: f64) -> StudentsT {
    StudentsT::new(0.0, 1.0, df).expect("parameters validated by Dist::student_t")
}

#[cfg(test)]
mod tests {
    use approx::assert_relative_eq;

    use super::*;
    use crate::Error;

    #[test]
    fn normal_density_matches_reference_values() {
        // R: dnorm(c(-1, 0, 1.5), mean = 0.5, sd = 2)
        let expected = [
            0.150_568_716_077_402_21,
            0.193_334_058_401_424_62,
            0.176_032_663_382_149_76,
        ];

        let ys = pdf_grid(Dist::normal(0.5, 2.0).unwrap(), &[-1.0, 0.0, 1.5]);

        for (y, e) in ys.iter().zip(expected) {
            assert_relative_eq!(*y, e, max_relative = 1e-12);
        }
    }

    #[test]
    fn standard_normal_peak_is_one_over_root_two_pi() {
        let ys = pdf_grid(Dist::normal(0.0, 1.0).unwrap(), &[0.0]);

        assert_relative_eq!(ys[0], 1.0 / (2.0 * std::f64::consts::PI).sqrt(), max_relative = 1e-15);
    }

    #[test]
    fn normal_quantiles_match_reference_values() {
        // R: qnorm(c(0.025, 0.5, 0.975, 0.995))
        let expected = [
            -1.959_963_984_540_054,
            0.0,
            1.959_963_984_540_054,
            2.575_829_303_548_901,
        ];
        let qs = quantile_grid(Dist::normal(0.0, 1.0).unwrap(), &[0.025, 0.5, 0.975, 0.995]).unwrap();

        for (q, e) in qs.iter().zip(expected) {
            assert!((q - e).abs() < 1e-9, "{q} against {e}");
        }
    }

    #[test]
    fn t_quantiles_match_the_published_table() {
        // The 97.5% points of Student's t, as printed in t tables: R's qt(0.975, df).
        let table = [
            (1.0, 12.706_20),
            (2.0, 4.302_65),
            (4.0, 2.776_45),
            (9.0, 2.262_16),
            (29.0, 2.045_23),
            (99.0, 1.984_22),
        ];

        for (df, expected) in table {
            let q = quantile_grid(Dist::student_t(df).unwrap(), &[0.975]).unwrap()[0];
            assert!((q - expected).abs() < 5e-5, "df {df}: {q} against {expected}");
        }
    }

    #[test]
    fn t_quantiles_invert_the_t_distribution_function() {
        for df in [1.0, 2.0, 3.0, 4.0, 9.0, 29.0, 99.0, 399.0, 999.0] {
            for p in [0.005, 0.025, 0.2, 0.5, 0.9, 0.975, 0.995] {
                let q = quantile_grid(Dist::student_t(df).unwrap(), &[p]).unwrap()[0];
                assert!((student_t(df).cdf(q) - p).abs() < 1e-10, "df {df}, p {p}");
            }
        }
    }

    #[test]
    fn t_quantiles_are_symmetric_and_approach_the_normal() {
        let t = |df: f64, p: f64| quantile_grid(Dist::student_t(df).unwrap(), &[p]).unwrap()[0];

        assert_relative_eq!(t(7.0, 0.025), -t(7.0, 0.975), max_relative = 1e-10);
        assert!(t(4.0, 0.975) > t(40.0, 0.975));
        // The largest sample size the engine takes is 1,000.
        assert!(t(999.0, 0.975) > 1.959_964 && t(999.0, 0.975) < 1.9625);
        assert!((t(1e6, 0.975) - 1.959_966).abs() < 2e-6);
    }

    #[test]
    fn t_density_matches_reference_values() {
        // The t density with 1 degree of freedom is the Cauchy density: 1 / (π(1 + x²)).
        let ys = pdf_grid(Dist::student_t(1.0).unwrap(), &[0.0, 1.0]);

        assert_relative_eq!(ys[0], 1.0 / std::f64::consts::PI, max_relative = 1e-12);
        assert_relative_eq!(ys[1], 0.5 / std::f64::consts::PI, max_relative = 1e-12);
    }

    #[test]
    fn probabilities_outside_the_unit_interval_are_rejected() {
        let normal = Dist::normal(0.0, 1.0).unwrap();

        assert!(quantile_grid(normal, &[0.0]).is_err());
        assert!(quantile_grid(normal, &[1.0]).is_err());
        assert!(quantile_grid(normal, &[f64::NAN]).is_err());
        assert!(Dist::student_t(0.0).is_err());
    }

    #[test]
    fn invalid_parameters_are_rejected() {
        assert_eq!(
            Dist::normal(0.0, 0.0),
            Err(Error::NotPositive { name: "sd", value: 0.0 })
        );
        assert!(matches!(
            Dist::normal(f64::NAN, 1.0),
            Err(Error::NotFinite { name: "mean", .. })
        ));
    }
}
