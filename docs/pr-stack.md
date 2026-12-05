# PR stack and merge order

Every PR targets the branch of the PR before it. Merge strictly in this order; never merge a PR before its base PR.

| Order | PR | Head | Base |
|---|---|---|---|
| 1 | #1 | feat/frontend-foundation | main |
| 2 | #2 | feat/book-listings | feat/frontend-foundation |
| 3 | #3 | feat/book-details | feat/book-listings |
| 4 | #4 | feat/request-form | feat/book-details |
| 5 | #5 | feat/my-requests | feat/request-form |
| 6 | #6 | feat/site-header | feat/my-requests |
| 7 | #7 | feat/create-listing | feat/site-header |
| 8 | #8 | feat/my-listings | feat/create-listing |
| 9 | #10 | feat/route-guard | feat/my-listings |
| 10 | #9 | feat/homepage-redesign | feat/route-guard |

## Rules

- Merging into main requires explicit owner approval.
- After merging a PR, retarget the next PR to main (or confirm GitHub did it) before merging it.
- Do not delete a branch until the PR that uses it as base is retargeted or merged.
- Each PR must have a passing build-and-lint check before it is merged.
