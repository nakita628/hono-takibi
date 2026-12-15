import { defineConfig } from 'vite-plus'

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    include: [
      // Self-contained concern directories: `<name>/<name>.test.ts` beside its own
      // document, config, host and generated output.
      '*/*.test.ts',
      '*/*.test.tsx',
      'runtime/**/*.test.ts',
      'runtime/**/*.test.tsx',
      // Test code generation is deprecated: hono-takibi no longer generates test files.
      // '__generated__/mock/**/*.test.ts',
      // '__generated__/template/**/*.test.ts',
    ],
    exclude: ['**/node_modules/**'],
    // Regenerates __generated__ from specs before the suite runs (needs hono-takibi built).
    globalSetup: ['./scripts/global-setup.ts'],
    pool: 'forks',
  },
  lint: {
    ignorePatterns: [
      '**/node_modules/**',
      '**/__generated__/**',
      // Overlay sources are copy templates completed inside __generated__/<case>
      // after generation; they only resolve (aliases, relative routes) in that
      // destination, where the per-case tsc checks them.
      'cases/*/overlay/**',
    ],
    // Setting `plugins` replaces oxlint's default list — restate the defaults, then add
    // import, promise, node, jsdoc and vitest (every source here is test code or its harness),
    // and jest for the rules vitest's plugin has no counterpart of.
    // The suite runs on Node: declaring the runtime is what lets `no-undef` tell `process`
    // and `Buffer` apart from a typo.
    env: { node: true, es2024: true },
    plugins: [
      'typescript',
      'unicorn',
      'oxc',
      'import',
      'promise',
      'node',
      'jsdoc',
      'vitest',
      'jest',
    ],
    // packages/hono-takibi's convention plugin; only its test rule is turned on here.
    jsPlugins: ['../packages/hono-takibi/lint/custom.js'],
    options: {
      typeAware: true,
      typeCheck: true,
      // A rule that stops firing must have its `oxlint-disable` comment deleted with it,
      // otherwise the suppression silently outlives its reason.
      reportUnusedDisableDirectives: 'deny',
      // Nothing here is configured as a warning; this keeps a rule that defaults to `warn`
      // from slipping through `vp check` unnoticed.
      denyWarnings: true,
    },
    categories: {
      correctness: 'error',
      suspicious: 'error',
      perf: 'error',
    },
    // Strict by design: exceptions live next to the code as `oxlint-disable-next-line` with a
    // reason, never as `'off'` here. Everything under test/ is test code or its harness, so the
    // cast/`any` allowances that `*.test.ts` gets in packages/hono-takibi apply to the whole
    // project.
    //
    // Rules in the correctness / suspicious / perf categories (including every vitest rule this
    // suite relies on) are already errors via `categories` above and are not restated; this list
    // only adds rules from the pedantic / style / restriction / nursery categories, which no
    // category enables.
    rules: {
      'typescript/consistent-type-assertions': 'off',
      'typescript/no-unsafe-type-assertion': 'off',
      eqeqeq: 'error',
      'no-new-func': 'error',
      'no-return-assign': 'error',
      'no-else-return': 'error',
      'no-lonely-if': 'error',
      'prefer-object-spread': 'error',
      'symbol-description': 'error',
      'typescript/no-deprecated': 'error',
      // Purpose: keep `+` between two numbers or two strings: a value that may be missing is
      //          never added, so `undefined` is not written into a string.
      // NG:      out += source[i]              // string | undefined
      // OK:      out += source[i] ?? ''
      'typescript/restrict-plus-operands': [
        'error',
        { allowNumberAndString: false, allowBoolean: false, allowNullish: false },
      ],
      // Purpose: say what a value is turned into, and what "there" means, in place of `!!x`.
      // NG:      const hasFormat = !!schema.format
      // OK:      const hasFormat = schema.format !== undefined
      'no-implicit-coercion': 'error',
      'typescript/no-confusing-void-expression': 'error',
      'typescript/only-throw-error': 'error',
      'typescript/prefer-promise-reject-errors': 'error',
      'typescript/prefer-reduce-type-parameter': 'error',
      'typescript/prefer-includes': 'error',
      'typescript/prefer-string-starts-ends-with': 'error',
      'typescript/prefer-optional-chain': 'error',
      'typescript/use-unknown-in-catch-callback-variable': 'error',
      'typescript/return-await': 'error',
      'unicorn/no-await-expression-member': 'error',
      'unicorn/prefer-node-protocol': 'error',
      'unicorn/prefer-string-slice': 'error',
      'unicorn/prefer-at': 'error',
      'unicorn/explicit-length-check': 'error',
      'unicorn/throw-new-error': 'error',
      // `import/no-default-export` stays off here: every `hosts/*.ts` fixture is imported
      // as a Hono app through its default export, which is the shape the runtime tests need.
      'import/no-mutable-exports': 'error',
      'import/first': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'no-param-reassign': ['error', { props: true }],
      'no-console': 'error',
      'no-plusplus': 'error',
      'typescript/no-non-null-assertion': 'error',
      'typescript/consistent-type-imports': 'error',
      'typescript/no-misused-promises': 'error',
      'typescript/require-await': 'error',
      'typescript/prefer-readonly': 'error',
      'typescript/prefer-nullish-coalescing': 'error',
      'typescript/switch-exhaustiveness-check': 'error',
      'unicorn/no-array-for-each': 'error',
      // Runtime tests are type-checked per case with lib ES2022, which predates `toSorted`.
      'unicorn/no-array-sort': 'off',
      'unicorn/prefer-array-some': 'error',
      'unicorn/prefer-spread': 'error',
      'unicorn/prefer-string-replace-all': 'error',
      'import/no-cycle': 'error',
      'import/no-duplicates': 'error',
      // The tests (jest plugin, which reads `describe` / `it` / `expect` by name, as they are
      // called through `vite-plus/test`). Equality is strict, a primitive is compared with
      // toBe, and nothing is a snapshot: the expected value is in the test, where a reviewer
      // reads it. A test runs, is named once, and asserts unconditionally.
      'jest/valid-expect': ['error', { maxArgs: 2 }],
      'jest/no-identical-title': 'error',
      'jest/no-disabled-tests': 'error',
      'jest/no-focused-tests': 'error',
      'jest/no-duplicate-hooks': 'error',
      'jest/no-test-return-statement': 'error',
      'jest/no-standalone-expect': [
        'error',
        { additionalTestBlockFunctions: ['beforeAll', 'beforeEach', 'afterAll', 'afterEach'] },
      ],
      'jest/no-done-callback': 'error',
      'jest/no-export': 'error',
      'jest/no-alias-methods': 'error',
      'jest/prefer-to-be': 'error',
      'jest/prefer-strict-equal': 'error',
      'jest/prefer-to-have-length': 'error',
      'jest/prefer-equality-matcher': 'error',
      'jest/prefer-comparison-matcher': 'error',
      'jest/prefer-todo': 'error',
      'jest/no-restricted-matchers': [
        'error',
        {
          toMatchSnapshot: 'Write the expected value out with toBe / toStrictEqual.',
          toMatchInlineSnapshot: 'Write the expected value out with toBe / toStrictEqual.',
          toThrowErrorMatchingSnapshot: 'Name the error the call throws.',
          toThrowErrorMatchingInlineSnapshot: 'Name the error the call throws.',
          toEqual: 'Use toStrictEqual: toEqual passes on undefined properties and other classes.',
          // A matcher that checks part of a value lets a regression in the rest of it pass. The
          // rule matches the start of the chain, so `expect(x).not.toContain()` is
          // `not.toContain`: each matcher is restricted behind every modifier too.
          ...Object.fromEntries(
            Object.entries({
              toContain: 'Compare the whole value with toBe / toStrictEqual.',
              toContainEqual: 'Compare the whole value with toStrictEqual.',
              toMatch: 'Compare the whole string with toBe.',
              toMatchObject: 'Compare the whole object with toStrictEqual.',
              toHaveProperty: 'Compare the whole object with toStrictEqual.',
              toBeDefined: 'Compare with the value itself.',
              toBeTruthy: 'Compare with the value itself.',
              toBeFalsy: 'Compare with the value itself.',
            }).flatMap(([matcher, message]) =>
              ['', 'not.', 'resolves.', 'rejects.', 'resolves.not.', 'rejects.not.'].map(
                (modifier) => [`${modifier}${matcher}`, message],
              ),
            ),
          ),
        },
      ],
      // Purpose: make a test compare the whole value, so a regression in the rest cannot pass.
      // NG:      expect(code.includes('z.string()')).toBe(true)
      // NG:      expect(result).toStrictEqual(expect.objectContaining({ ok: true }))
      // OK:      expect(code).toBe("export const NameSchema = z.string()")
      'custom/no-partial-assertion': 'error',
      // Purpose: keep a comment from pointing at a Markdown file that does not exist.
      // oxlint-disable-next-line custom/no-dangling-doc-reference -- the NG example names a missing file on purpose
      // NG:      // `as OpenAPI` is allowed (CLAUDE.md type safety #1).   <- no CLAUDE.md
      // OK:      // `as OpenAPI` is the single sanctioned cast in `src`.
      'custom/no-dangling-doc-reference': 'error',
      // Purpose: catch a condition that is always true, which hides the assertion behind it.
      //          `any` stays allowed as a condition, as `any` is allowed here.
      // NG:      if (result) expect(result.data).toBe('x')   // a safeParse result is an object
      // OK:      if (result.success) expect(result.data).toBe('x')
      // Purpose: a condition is a boolean. What may be missing is asked by name, so the reader
      //          sees whether `undefined`, `null` or `''` is the case that is meant.
      // NG:      if (!record) { ... }              // record: Record | undefined
      // OK:      if (record === undefined) { ... }
      // NG:      if (!url) return ''               // url: string | null
      // OK:      if (url === null || url === '') return ''
      // NG:      if (env.isSsrBuild) { ... }       // isSsrBuild?: boolean
      // OK:      if (env.isSsrBuild === true) { ... }
      'typescript/strict-boolean-expressions': [
        'error',
        {
          allowAny: true,
          allowNullableObject: false,
          allowNumber: false,
        },
      ],
      // `typescript/no-explicit-any` and the `no-unsafe-*` family are deliberately absent, as
      // they are off for `*.test.ts` in packages/hono-takibi: a test reads a response body and
      // a handler's `c.req.valid()` as they come, and asserts on what it finds.
      'typescript/strict-void-return': 'error',
      'unicorn/prefer-native-coercion-functions': 'error',
      'unicorn/prefer-import-meta-properties': 'error',
      'unicorn/no-lonely-if': 'error',
      'require-unicode-regexp': 'error',
      // promise / node rules sit outside the enabled categories, so the ones that matter for
      // async test code and its Node scripts are named explicitly.
      'promise/param-names': 'error',
      'promise/valid-params': 'error',
      'promise/spec-only': 'error',
      'promise/no-new-statics': 'error',
      'promise/no-multiple-resolved': 'error',
      'promise/no-return-wrap': 'error',
      'promise/no-return-in-finally': 'error',
      'promise/no-nesting': 'error',
      'promise/no-promise-in-callback': 'error',
      'promise/no-callback-in-promise': 'error',
      'promise/catch-or-return': 'error',
      'promise/always-return': 'error',
      'promise/prefer-catch': 'error',
      'promise/prefer-await-to-then': 'error',
      'node/no-exports-assign': 'error',
      'node/no-new-require': 'error',
      'node/no-mixed-requires': 'error',
      'node/global-require': 'error',
      'node/no-path-concat': 'error',
      // `node/no-top-level-await` is deliberately absent: scripts/*.mjs are entry points run
      // by `node`, where a top-level `await` is the plain way to wait for the work.
      'node/handle-callback-err': 'error',
      'node/callback-return': 'error',
      // --- The rest of packages/hono-takibi's rule list --------------------------------
      // What follows is that list as it stands there, where each rule is explained: the test
      // code is held to the same style as the code it tests. Left out are the custom rules
      // (they describe the layers of `src`), the rules its `*.test.ts` override turns off, and
      // six that do not fit what this workspace is:
      //   - `import/extensions`: the hosts and tests are resolved by the bundler, which takes
      //     a relative specifier without its extension; nothing here is published.
      //   - `import/no-default-export`: every `hosts/*.ts` fixture is imported as a Hono app
      //     through its default export, which is the shape the runtime tests need.
      //   - `import/no-namespace`: a test takes every export of a generated module
      //     (`import * as routes`) to hold each one to the document.
      //   - `no-script-url`: a `javascript:` URL is a value the parameter tests send.
      //   - `node/no-process-env`, `unicorn/no-process-exit`: scripts/*.mjs are entry points
      //     run by `node`; they read the environment and set the exit code themselves.
      'jsdoc/empty-tags': 'error',
      'jsdoc/check-tag-names': 'error',
      'no-underscore-dangle': ['error', { allow: ['_tag'] }],
      'no-undef': 'error',
      'typescript/ban-ts-comment': 'error',
      'typescript/prefer-ts-expect-error': 'error',
      'typescript/no-empty-object-type': 'error',
      'typescript/no-invalid-void-type': 'error',
      'typescript/no-non-null-asserted-nullish-coalescing': 'error',
      'typescript/non-nullable-type-assertion-style': 'error',
      'typescript/no-dynamic-delete': 'error',
      'typescript/consistent-type-definitions': ['error', 'type'],
      'typescript/consistent-type-exports': 'error',
      'typescript/consistent-generic-constructors': 'error',
      'typescript/array-type': 'error',
      'typescript/method-signature-style': 'error',
      'typescript/no-inferrable-types': 'error',
      'typescript/dot-notation': 'error',
      'typescript/prefer-for-of': 'error',
      'typescript/prefer-find': 'error',
      'typescript/prefer-function-type': 'error',
      'typescript/no-require-imports': 'error',
      'typescript/no-import-type-side-effects': 'error',
      'no-throw-literal': 'error',
      'unicorn/error-message': 'error',
      'unicorn/prefer-type-error': 'error',
      'unicorn/prefer-module': 'error',
      'unicorn/prefer-global-this': 'error',
      'unicorn/require-module-specifiers': 'error',
      'unicorn/prefer-export-from': 'error',
      'unicorn/no-abusive-eslint-disable': 'error',
      'unicorn/no-anonymous-default-export': 'error',
      'prefer-template': 'error',
      'no-useless-concat': 'error',
      'no-multi-str': 'error',
      'unicorn/consistent-template-literal-escape': 'error',
      'unicorn/consistent-existence-index-check': 'error',
      'unicorn/require-array-join-separator': 'error',
      'unicorn/prefer-negative-index': 'error',
      'unicorn/prefer-array-index-of': 'error',
      'unicorn/prefer-array-flat': 'error',
      'unicorn/prefer-object-from-entries': 'error',
      'unicorn/prefer-string-trim-start-end': 'error',
      'unicorn/consistent-empty-array-spread': 'error',
      'unicorn/prefer-single-call': 'error',
      'unicorn/no-useless-collection-argument': 'error',
      'unicorn/no-useless-fallback-in-spread': 'error',
      'unicorn/no-unnecessary-array-flat-depth': 'error',
      'unicorn/no-magic-array-flat-depth': 'error',
      'unicorn/no-unnecessary-slice-end': 'error',
      'unicorn/no-length-as-slice-end': 'error',
      'unicorn/no-unreadable-array-destructuring': 'error',
      'unicorn/no-immediate-mutation': 'error',
      'unicorn/prefer-regexp-test': 'error',
      'prefer-regex-literals': 'error',
      'no-div-regex': 'error',
      'no-regex-spaces': 'error',
      'unicorn/prefer-number-properties': 'error',
      'unicorn/prefer-math-min-max': 'error',
      'unicorn/prefer-math-trunc': 'error',
      'unicorn/prefer-modern-math-apis': 'error',
      'unicorn/numeric-separators-style': 'error',
      'unicorn/no-zero-fractions': 'error',
      'unicorn/escape-case': 'error',
      'unicorn/no-hex-escape': 'error',
      radix: 'error',
      'prefer-numeric-literals': 'error',
      'prefer-exponentiation-operator': 'error',
      'unicorn/no-typeof-undefined': 'error',
      curly: ['error', 'multi-line'],
      'no-useless-return': 'error',
      'unicorn/prefer-logical-operator-over-ternary': 'error',
      'unicorn/prefer-default-parameters': 'error',
      'unicorn/no-object-as-default-parameter': 'error',
      'unicorn/no-unreadable-iife': 'error',
      'unicorn/no-useless-switch-case': 'error',
      'default-case-last': 'error',
      'default-param-last': 'error',
      'no-fallthrough': 'error',
      'no-case-declarations': 'error',
      'array-callback-return': 'error',
      'no-loop-func': 'error',
      'no-inner-declarations': 'error',
      'block-scoped-var': 'error',
      'no-redeclare': 'error',
      'no-multi-assign': 'error',
      'no-sequences': 'error',
      'no-useless-assignment': 'error',
      'no-unreachable-loop': 'error',
      'no-use-before-define': ['error', { functions: false }],
      'func-style': ['error', 'declaration', { allowArrowFunctions: true }],
      'arrow-body-style': 'error',
      'prefer-arrow-callback': 'error',
      'guard-for-in': 'error',
      'no-labels': 'error',
      'no-label-var': 'error',
      'no-extra-label': 'error',
      'no-lone-blocks': 'error',
      yoda: 'error',
      'no-self-compare': 'error',
      'object-shorthand': 'error',
      'operator-assignment': 'error',
      'prefer-object-has-own': 'error',
      'no-prototype-builtins': 'error',
      'no-object-constructor': 'error',
      'no-array-constructor': 'error',
      'no-new-wrappers': 'error',
      'unicorn/new-for-builtins': 'error',
      'prefer-rest-params': 'error',
      'no-implicit-globals': 'error',
      'no-extra-bind': 'error',
      'no-useless-computed-key': 'error',
      'unicorn/no-useless-promise-resolve-reject': 'error',
      'unicorn/prefer-structured-clone': 'error',
      'unicorn/prefer-optional-catch-binding': 'error',
      'unicorn/catch-error-name': ['error', { name: 'error' }],
      'no-bitwise': 'error',
      'no-void': ['error', { allowAsStatement: true }],
      'no-empty': 'error',
      'unicode-bom': 'error',
      'new-cap': ['error', { capIsNew: false }],
      'no-warning-comments': 'error',
      'import/export': 'error',
      'import/unambiguous': 'error',
      'import/no-commonjs': 'error',
      'import/no-named-default': 'error',
      'import/no-unassigned-import': 'error',
      'import/no-named-as-default': 'error',
      'import/no-anonymous-default-export': 'error',
      'import/consistent-type-specifier-style': 'error',
      'import/no-self-import': 'error',
      'import/no-absolute-path': 'error',
      'import/no-empty-named-blocks': 'error',
      'no-shadow-restricted-names': 'error',
      'no-delete-var': 'error',
      'import/named': 'error',
      'import/newline-after-import': 'error',
      'import/no-amd': 'error',
      'import/no-dynamic-require': 'error',
      'import/no-webpack-loader-syntax': 'error',
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      'import/max-dependencies': ['error', { max: 13 }],
      'func-name-matching': 'error',
      'max-depth': ['error', 4],
      'max-classes-per-file': ['error', 2],
      'typescript/consistent-indexed-object-style': ['error', 'index-signature'],
      'typescript/adjacent-overload-signatures': 'error',
      'typescript/unified-signatures': 'error',
      'typescript/ban-tslint-comment': 'error',
      'typescript/no-unnecessary-qualifier': 'error',
      'typescript/no-namespace': 'error',
      'typescript/no-mixed-enums': 'error',
      'typescript/prefer-enum-initializers': 'error',
      'typescript/prefer-literal-enum-member': 'error',
      'oxc/no-const-enum': 'error',
      'typescript/parameter-properties': 'error',
      'typescript/no-empty-interface': 'error',
      'typescript/class-literal-property-style': 'error',
      'typescript/prefer-return-this-type': 'error',
      'typescript/related-getter-setter-pairs': 'error',
      'accessor-pairs': 'error',
      'grouped-accessor-pairs': 'error',
      'class-methods-use-this': 'error',
      'no-constructor-return': 'error',
      'unicorn/no-static-only-class': 'error',
      'unicorn/no-this-assignment': 'error',
      'unicorn/prefer-class-fields': 'error',
      'unicorn/custom-error-definition': 'error',
      'typescript/prefer-regexp-exec': 'error',
      'unicorn/no-console-spaces': 'error',
      'unicorn/require-number-to-fixed-digits-argument': 'error',
      'default-case': 'error',
      'unicorn/switch-case-braces': ['error', 'avoid'],
      'unicorn/switch-case-break-position': 'error',
      'unicorn/prefer-ternary': 'error',
      'unicorn/no-negation-in-equality-check': 'error',
      'logical-assignment-operators': 'error',
      'no-eq-null': 'error',
      'sort-vars': 'error',
      'vars-on-top': 'error',
      'oxc/branches-sharing-code': 'error',
      'oxc/bad-bitwise-operator': 'error',
      'no-proto': 'error',
      'no-alert': 'error',
      'unicorn/no-instanceof-array': 'error',
      'unicorn/no-new-buffer': 'error',
      'unicorn/no-unnecessary-array-splice-count': 'error',
      'unicorn/no-useless-iterator-to-array': 'error',
      'unicorn/prefer-prototype-methods': 'error',
      'unicorn/prefer-reflect-apply': 'error',
      'unicorn/prefer-date-now': 'error',
      'unicorn/consistent-date-clone': 'error',
      'unicorn/prefer-event-target': 'error',
      'unicorn/prefer-bigint-literals': 'error',
      'unicorn/text-encoding-identifier-case': 'error',
      'unicorn/explicit-timer-delay': 'error',
      'unicorn/consistent-assert': 'error',
      'unicorn/prefer-top-level-await': 'error',
      'unicorn/require-module-attributes': 'error',
      'jsdoc/check-access': 'error',
      'jsdoc/no-blank-blocks': 'error',
      'jsdoc/require-param-name': 'error',
      'jsdoc/require-param-description': 'error',
      'jsdoc/require-returns-description': 'error',
      'jsdoc/check-property-names': 'error',
      'jsdoc/implements-on-classes': 'error',
      'jsdoc/no-defaults': 'error',
      'jsdoc/require-property': 'error',
      'jsdoc/require-property-description': 'error',
      'jsdoc/require-property-name': 'error',
      'jsdoc/require-throws-description': 'error',
      'jsdoc/require-yields-description': 'error',
    },
  },
  // Style (printWidth / quotes / semicolons / import sorting) is inherited from the root
  // vite.config.ts; only the paths this workspace skips are declared here.
  fmt: {
    ignorePatterns: ['**/node_modules/**', '**/__generated__/**'],
  },
})
