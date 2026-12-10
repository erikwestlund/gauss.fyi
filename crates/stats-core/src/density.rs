use statrs::distribution::{Continuous, Normal};

use crate::{Result, finite, positive};

/// A continuous distribution with validated parameters.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Dist {
    Normal { mean: f64, sd: f64 },
}

impl Dist {
    pub fn normal(mean: f64, sd: f64) -> Result<Self> {
        Ok(Dist::Normal {
            mean: finite("mean", mean)?,
            sd: positive("sd", sd)?,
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
    }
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
