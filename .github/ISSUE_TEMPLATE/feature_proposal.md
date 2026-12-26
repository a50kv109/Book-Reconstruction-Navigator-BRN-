---
name: Feature or Architecture Proposal
about: Propose an improvement aligned with BRN Dual Representation and BookPackage contracts
title: "[Proposal]: "
labels: enhancement
---

## Problem Statement
What user or reconstruction need does this address?

## Proposed Approach
Describe the change and which BRN subsystem it affects (`Book Processing Pipeline`, `BookPackage`, `Navigation & Search`, `Desktop Runtime`, `BOOK-TO-APP Factory`).

## Compatibility & Invariants Check
- [ ] Preserves original `source.pdf` immutability
- [ ] Preserves M0.2 JSON Schema compatibility (or specifies an explicit schema RFC)
- [ ] Works offline on CPU without mandatory cloud AI
- [ ] Keeps user data separated from `.bpkg`
