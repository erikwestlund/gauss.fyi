//! Seeded random numbers, one independent generator per simulated draw.
//!
//! Keying each draw's generator by `(seed, draw_index)` instead of running one
//! long stream gives the simulations three properties the pages rely on:
//!
//! - Chunk invariance: draws 0..10_000 are identical whether computed in one
//!   call or ten, so streaming chunk size never changes results.
//! - Inspectable draws: any single draw can be recomputed on its own.
//! - Nesting: a draw consumes its generator in order, so extending a draw
//!   (one more shock) keeps every earlier value.

use rand::distr::Open01;
use rand::{Rng, RngExt, SeedableRng};
use rand_pcg::Pcg64Mcg;

/// The generator for one draw of a seeded simulation.
pub struct DrawRng(Pcg64Mcg);

impl DrawRng {
    pub fn new(seed: u32, draw_index: u32) -> Self {
        let key = (u64::from(seed) << 32) | u64::from(draw_index);

        DrawRng(Pcg64Mcg::seed_from_u64(splitmix64(key)))
    }

    /// A uniform number strictly between 0 and 1, safe for inverse CDFs and logarithms.
    pub fn uniform(&mut self) -> f64 {
        self.0.sample(Open01)
    }

    /// 64 independent fair coin flips, one per bit.
    pub fn coins(&mut self) -> u64 {
        self.0.next_u64()
    }
}

// SplitMix64 spreads nearby keys (draw 7, draw 8) far apart before seeding...
fn splitmix64(mut x: u64) -> u64 {
    x = x.wrapping_add(0x9E37_79B9_7F4A_7C15);
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    x ^ (x >> 31)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn first(seed: u32, draw_index: u32, n: usize) -> Vec<f64> {
        let mut rng = DrawRng::new(seed, draw_index);
        (0..n).map(|_| rng.uniform()).collect()
    }

    #[test]
    fn the_same_key_gives_the_same_numbers() {
        assert_eq!(first(42, 7, 5), first(42, 7, 5));
    }

    #[test]
    fn different_draws_and_seeds_differ() {
        assert_ne!(first(42, 7, 5), first(42, 8, 5));
        assert_ne!(first(42, 7, 5), first(43, 7, 5));
    }

    #[test]
    fn uniforms_are_strictly_inside_the_unit_interval() {
        let values = first(1, 0, 100_000);

        assert!(values.iter().all(|&u| u > 0.0 && u < 1.0));
    }
}
