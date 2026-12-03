#!/bin/sh
set -eu

oxlint="node_modules/.bin/oxlint"
fixture_id=$$
frontend_dir="apps/frontend/src/.workers-compat-test-$fixture_id"
bff_dir="apps/bff/src/.workers-compat-test-$fixture_id"
backend_dir="apps/backend/src/.workers-compat-test-$fixture_id"
contracts_dir="packages/contracts/src/.workers-compat-test-$fixture_id"
tooling_file="apps/frontend/.workers-compat-test-$fixture_id.ts"
default_fixture="apps/frontend/src/workers-compat-default-test-$fixture_id.ts"

cleanup() {
  rm -rf "$frontend_dir" "$bff_dir" "$backend_dir" "$contracts_dir"
  rm -f "$tooling_file" "$default_fixture"
}
trap cleanup EXIT HUP INT TERM
mkdir -p "$frontend_dir" "$bff_dir" "$backend_dir" "$contracts_dir"

rejects() {
  label=$1
  directory=$2
  rule=$3
  source=$4
  file="$directory/fixture.ts"
  output="$directory/output.txt"

  printf '%s\n' "$source" > "$file"
  if "$oxlint" "$file" > "$output" 2>&1; then
    printf 'FAIL: %s unexpectedly passed\n' "$label" >&2
    cat "$output" >&2
    exit 1
  fi
  if ! grep -q "$rule" "$output"; then
    printf 'FAIL: %s failed without expected %s diagnostic\n' "$label" "$rule" >&2
    cat "$output" >&2
    exit 1
  fi
  printf 'PASS: %s rejected by %s\n' "$label" "$rule"
}

accepts() {
  label=$1
  file=$2
  source=$3
  printf '%s\n' "$source" > "$file"
  if ! "$oxlint" "$file"; then
    printf 'FAIL: %s unexpectedly failed\n' "$label" >&2
    exit 1
  fi
  printf 'PASS: %s allowed\n' "$label"
}

rejects 'node:fs import' "$frontend_dir" no-restricted-imports 'import "node:fs";'
rejects 'bare fs subpath import' "$bff_dir" no-restricted-imports 'import "fs/promises";'
rejects 'child_process import' "$backend_dir" no-restricted-imports 'import "node:child_process";'
rejects 'literal dynamic Node import' "$contracts_dir" no-restricted-imports 'void import("node:fs/promises");'
rejects 'Bun module import' "$frontend_dir" no-restricted-imports 'import "bun:test";'
rejects 'Bun global' "$frontend_dir" no-restricted-globals 'Bun.file("x");'
rejects 'Node process global' "$backend_dir" no-restricted-globals 'process.cwd();'
rejects 'Node Buffer global' "$contracts_dir" no-restricted-globals 'Buffer.from("x");'

accepts 'Workers fetch, Web Crypto, console, and URL APIs' "$frontend_dir/positive.ts" 'void fetch(new Request("https://example.test")); void crypto.subtle; console.log(new URL("https://example.test"));'
accepts 'Node-based Vite tooling outside source scope' "$tooling_file" 'import "node:fs"; process.cwd();'

printf '%s\n' 'import "node:fs";' > "$default_fixture"
if "$oxlint" > "$contracts_dir/default-output.txt" 2>&1; then
  printf 'FAIL: default lint unexpectedly passed visible source fixture\n' >&2
  cat "$contracts_dir/default-output.txt" >&2
  exit 1
fi
if ! grep -q "workers-compat-default-test-$fixture_id.ts" "$contracts_dir/default-output.txt" || ! grep -q 'no-restricted-imports' "$contracts_dir/default-output.txt"; then
  printf 'FAIL: default lint did not report the visible source fixture\n' >&2
  cat "$contracts_dir/default-output.txt" >&2
  exit 1
fi
printf 'PASS: default lint catches non-hidden source files\n'

printf 'All Workers compatibility lint fixtures passed.\n'
