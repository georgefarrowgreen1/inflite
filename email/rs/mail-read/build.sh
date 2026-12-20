#!/bin/sh
# Builds the Wasm reader into pkg/ (what email/src/read-rs.js imports). From email/rs/mail-read: ./build.sh
# (--ignore-rust-version: mail-parser 1.x declares Rust 1.98 and builds with 1.97. FEATURES=swb adds read_message_swb,
# for bench.mjs's comparison of the two ways across the boundary: FEATURES=swb OUT=pkg-swb ./build.sh, then
# node bench.mjs --swb. pkg-swb/ isn't checked in; pkg/ is, as the Worker imports it.)
set -e
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown --lib --ignore-rust-version -j "${JOBS:-2}" ${FEATURES:+--features $FEATURES}
wasm-bindgen --target web --out-dir "${OUT:-pkg}" --no-typescript --remove-name-section --experimental-reset-state-function \
  target/wasm32-unknown-unknown/release/mail_read.wasm
ls -l "${OUT:-pkg}"
