# Third-Party Dependency License Review

## Review method

The dependency inventory is generated in CI with `pnpm licenses list --recursive --json`. The inventory is reviewed alongside package metadata and the upstream license file when registry metadata does not declare an SPDX license. Preserve upstream copyright and license notices in source distributions and packaged dependencies.

## Metadata gaps resolved by upstream license files

The initial inventory contained three packages whose npm metadata did not declare a license:

- `eyes@0.1.8` — upstream project license is MIT.
- `valid-url@1.0.9` — upstream project license is MIT.
- `text-encoding-utf-8@1.0.2` — upstream `LICENSE.md` dedicates the software to the public domain (Unlicense).

These are metadata gaps, not evidence that the packages are proprietary. Keep the upstream license files/notices available with redistributed dependencies.

## Copyleft dependency requiring distribution review

- `rpc-websockets@9.3.5` is a transitive dependency of `@solana/web3.js` and declares `LGPL-3.0-only` in the generated inventory.
- The LGPL dependency must remain separately identifiable in the dependency distribution, with its license and notices retained. Do not bundle, statically combine, or relicense it as proprietary without reviewing the LGPL obligations for the exact distribution format.
- Before any closed-source or single-binary commercial distribution, obtain a legal review of the LGPL relinking, source-availability, and reverse-engineering terms. The repository's current source-level MIT license does not erase those obligations.

## Upstream ownership

This repository reuses the upstream Conway Automaton project. Retain the upstream MIT license and copyright notices. DigiCoda changes must be identified as modifications and must not be represented as exclusive ownership of inherited upstream code.

## Gate status

This review resolves the initial unknown-license metadata entries and records the LGPL dependency. A fresh inventory must be generated after dependency upgrades and before each release. This document is a technical inventory, not legal advice or a substitute for distribution-specific counsel.


## Latest CI inventory (2026-12-17)

- The generated inventory contains 278 dependency packages.
- Three packages still omit SPDX license metadata in the package inventory; their upstream license files were checked as listed above (MIT, MIT, and Unlicense). They are metadata gaps, not unlicensed packages.
- One transitive package, `rpc-websockets@9.3.5`, declares `LGPL-3.0-only`. It remains explicitly documented for distribution-specific review.
- The same CI run's npm advisory report contains zero known vulnerabilities at all severities.
- Preserve each dependency's own license file and notices in any redistributed package. A source-level MIT license is not a blanket relicensing of dependencies.
