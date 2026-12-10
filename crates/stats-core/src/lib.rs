//! Statistics routines for gauss.fyi.
//!
//! This crate has no I/O, no framework, and no WebAssembly dependencies. The
//! browser reaches it through `stats-wasm`; the Laravel app may depend on it
//! natively for precomputation.

#![forbid(unsafe_code)]

pub mod density;

pub use density::{Dist, pdf_grid};

/// Errors for invalid parameters. Callers at a boundary turn these into their own error type.
#[derive(Debug, Clone, PartialEq, thiserror::Error)]
pub enum Error {
    #[error("{name} must be finite, got {value}")]
    NotFinite { name: &'static str, value: f64 },
    #[error("{name} must be positive, got {value}")]
    NotPositive { name: &'static str, value: f64 },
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
