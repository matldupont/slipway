# Swift test files and what Swift listed — F-13 §8

`scripts/mutation/swift-names.part.mjs` holds the reader of `ci/checks/lib/swift-tests.mjs` to these files. The gate runs
no Swift: `swift-test-list.txt` is what `swift test list` printed for them, unedited, on Swift 6.4.4.

- Each `.swift` file holds one form, or breaks one rule of §3.3 beside a plain test. The test says which.
- Each was one test target of a scratch package, so the listing names it by its module: `M_` and the file's name, with `_`
  for `-`.
- `attribute-other-module` and `attribute-raw-module` import a module that only holds `@_exported import Testing`. The
  first is named as the file imports it. The second is `Kit`, with `-module-alias my-kit=Kit`.
- `attribute-line-comment`, `attribute-space`, `objc-comment` and `objc-comment-before` compile in Swift 5 mode only.
- The files in `NOT_SWIFT` of that test do not compile, so they are in no package and not in the listing.

When a form is added, write its file, list the package again, and replace `swift-test-list.txt` and the version above.
