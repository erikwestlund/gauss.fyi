use laravel::config::Section;

/// Configuration for the built-in CMS editor (`/admin`) and MCP endpoint (`/mcp`).
///
/// Both surfaces share a single bearer/login token (`CMS_ADMIN_TOKEN`), intended to be
/// managed in Ansible Vault and injected into `.env` on deployment. When unset or blank,
/// both `/admin` login and `/mcp` reject every request.
#[derive(Clone, Section)]
pub struct Cms {
    #[env("CMS_ADMIN_TOKEN")]
    pub admin_token: Option<String>,
}

impl Cms {
    /// Returns the configured non-empty admin token, if any.
    pub fn token(&self) -> Option<&str> {
        self.admin_token
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
    }

    /// Constant-time comparison against the configured `CMS_ADMIN_TOKEN`.
    pub fn verify_token(&self, candidate: &str) -> bool {
        let Some(expected) = self.token() else {
            return false;
        };

        constant_time_eq(expected.as_bytes(), candidate.trim().as_bytes())
    }
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }

    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }

    diff == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unset_or_blank_token_rejects_everything() {
        let unset = Cms { admin_token: None };
        assert!(!unset.verify_token(""));
        assert!(!unset.verify_token("secret"));

        let blank = Cms {
            admin_token: Some("   ".into()),
        };
        assert!(!blank.verify_token(""));
        assert!(!blank.verify_token("   "));
    }

    #[test]
    fn configured_token_matches_exact_value_only() {
        let cms = Cms {
            admin_token: Some("vault-secret-token".into()),
        };
        assert!(cms.verify_token("vault-secret-token"));
        assert!(cms.verify_token("  vault-secret-token  "));
        assert!(!cms.verify_token("vault-secret-toke"));
        assert!(!cms.verify_token("wrong"));
    }
}
