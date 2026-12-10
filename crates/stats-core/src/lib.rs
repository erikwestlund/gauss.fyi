//! Statistics routines for gauss.fyi.
//!
//! This crate has no I/O, no framework, and no WebAssembly dependencies. The
//! browser reaches it through `stats-wasm`; the Laravel app may depend on it
//! natively for precomputation.

#![forbid(unsafe_code)]

pub mod additive;
pub mod collapsibility;
pub mod density;
pub mod interaction;
pub mod logit;
pub mod marginal;
pub mod population;
pub mod regression;
pub mod rng;
pub mod shocks;

pub use density::{Dist, kernel_density, pdf_grid, quantile_grid};
pub use population::BinnedPopulation;
pub use regression::{Fit, Regression};
pub use shocks::{Moments, ShockKind};

/// Errors for invalid parameters. Callers at a boundary turn these into their own error type.
#[derive(Debug, Clone, PartialEq, thiserror::Error)]
pub enum Error {
    #[error("{name} must be finite, got {value}")]
    NotFinite { name: &'static str, value: f64 },
    #[error("{name} must be positive, got {value}")]
    NotPositive { name: &'static str, value: f64 },
    #[error("{name} must be between {min} and {max}, got {value}")]
    OutOfRange {
        name: &'static str,
        value: f64,
        min: f64,
        max: f64,
    },
    #[error("expected {expected} values in every column, got {got}")]
    LengthMismatch { expected: usize, got: usize },
    #[error("{name} has no variation of its own, so the fit is not unique")]
    NoVariation { name: &'static str },
    #[error("the model cannot be fit: {reason}")]
    NotEstimable { reason: &'static str },
}

pub type Result<T> = std::result::Result<T, Error>;

pub(crate) fn finite(name: &'static str, value: f64) -> Result<f64> {
    if value.is_finite() {
        Ok(value)
    } else {
        Err(Error::NotFinite { name, value })
    }
}

pub(crate) fn positive(name: &'static str, value: f64) -> Result<f64> {
    if finite(name, value)? > 0.0 {
        Ok(value)
    } else {
        Err(Error::NotPositive { name, value })
    }
}
