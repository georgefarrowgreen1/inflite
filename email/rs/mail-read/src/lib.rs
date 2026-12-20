//! InFlite Mail's reading of incoming mail (email/src/read.js) in Rust, with mail-parser, for WebAssembly
//! (email/src/read-rs.js). No `unsafe` here, and nothing in it panics on what a message holds: no unwrap, expect or
//! indexing (the lints in Cargo.toml hold it to that).

pub mod charset;
mod entities;
pub mod js;
pub mod read;
pub mod text;

pub use read::{Input, Read, ReadError, read};

#[cfg(target_arch = "wasm32")]
mod wasm;
