import { defineConfig } from 'vite-plus'

// oxlint-disable-next-line import/no-default-export -- Vite resolves the config through its default export
export default defineConfig({
  lint: {
    ignorePatterns: [
      '**/node_modules/**',
      '.vitepress/cache/**',
      '.vitepress/dist/**',
      'test-results/**',
      'playwright-report/**',
      // Ambient wildcard modules (`*.vue`, `*.css`) have to be a script file, which
      // import/unambiguous rejects.
      '.vitepress/env.d.ts',
    ],
    // Setting `plugins` replaces oxlint's default list — restate the defaults, then add
    // import and vue (Playground.vue is linted through its script block).
    // The site is browser code built and tested on Node: both runtimes are declared, so
    // `no-undef` tells `location` and `process` apart from a typo. `defineProps` is a macro
    // the Vue compiler provides in `<script setup>`.
    env: { browser: true, node: true, es2024: true },
    globals: { defineProps: 'readonly' },
    plugins: ['typescript', 'unicorn', 'oxc', 'import', 'promise', 'node', 'jsdoc', 'vue'],
    // packages/hono-takibi's convention plugin; only its comment rule is turned on here.
    jsPlugins: ['../packages/hono-takibi/lint/custom.js'],
    options: {
      typeAware: true,
      // A rule that stops firing must have its `oxlint-disable` comment deleted with it,
      // otherwise the suppression silently outlives its reason.
      reportUnusedDisableDirectives: 'deny',
      // Nothing here is configured as a warning; this keeps a rule that defaults to `warn`
      // from slipping through `vp check` unnoticed.
      denyWarnings: true,
      // typeCheck stays off: vitepress resolves vite 7 while @typespec/bundler ships vite 8
      // types, so `typespecBundle()` in .vitepress/config.ts fails TS2322 on the upstream
      // version skew alone (plain `tsc --noEmit` fails the same way). Enable once the two
      // dependencies agree on a vite major.
    },
    categories: {
      correctness: 'error',
      suspicious: 'error',
      perf: 'error',
    },
    // Strict by design: exceptions live next to the code as `oxlint-disable-next-line` with a
    // reason, never as `'off'` here.
    //
    // Rules in the correctness / suspicious / perf categories are already errors via
    // `categories` above and are not restated; this list only adds rules from the
    // pedantic / style / restriction / nursery categories, which no category enables.
    rules: {
      // Purpose: keep a comment from pointing at a Markdown file that does not exist.
      // oxlint-disable-next-line custom/no-dangling-doc-reference -- the NG example names a missing file on purpose
      // NG:      // `as OpenAPI` is allowed (CLAUDE.md type safety #1).   <- no CLAUDE.md
      // OK:      // `as OpenAPI` is the single sanctioned cast in `src`.
      'custom/no-dangling-doc-reference': 'error',
      // Vue. oxlint reads the `<script>` block of a `.vue` file, so these are the rules of a
      // component's script: its props, emits and macros, its lifecycle and what Vue 3 retired.
      // Every rule the plugin has is named, whatever category it sits in. The template is not
      // linted: oxlint has no template rules.
      'vue/component-definition-name-casing': 'error',
      'vue/define-emits-declaration': 'error',
      'vue/define-props-declaration': 'error',
      'vue/define-props-destructuring': 'error',
      'vue/max-props': 'error',
      'vue/next-tick-style': 'error',
      'vue/no-arrow-functions-in-watch': 'error',
      'vue/no-async-in-computed-properties': 'error',
      'vue/no-computed-properties-in-data': 'error',
      'vue/no-deprecated-data-object-declaration': 'error',
      'vue/no-deprecated-delete-set': 'error',
      'vue/no-deprecated-destroyed-lifecycle': 'error',
      'vue/no-deprecated-events-api': 'error',
      'vue/no-deprecated-model-definition': 'error',
      'vue/no-deprecated-props-default-this': 'error',
      'vue/no-deprecated-vue-config-keycodes': 'error',
      'vue/no-dupe-keys': 'error',
      'vue/no-export-in-script-setup': 'error',
      'vue/no-expose-after-await': 'error',
      'vue/no-import-compiler-macros': 'error',
      'vue/no-lifecycle-after-await': 'error',
      'vue/no-multiple-slot-args': 'error',
      'vue/no-required-prop-with-default': 'error',
      'vue/no-reserved-component-names': 'error',
      'vue/no-reserved-keys': 'error',
      'vue/no-reserved-props': 'error',
      'vue/no-shared-component-data': 'error',
      'vue/no-side-effects-in-computed-properties': 'error',
      'vue/no-this-in-before-route-enter': 'error',
      'vue/no-watch-after-await': 'error',
      'vue/prefer-import-from-vue': 'error',
      'vue/prop-name-casing': 'error',
      'vue/require-default-export': 'error',
      'vue/require-default-prop': 'error',
      'vue/require-direct-export': 'error',
      'vue/require-prop-type-constructor': 'error',
      'vue/require-prop-types': 'error',
      'vue/require-render-return': 'error',
      'vue/require-slots-as-functions': 'error',
      'vue/require-typed-ref': 'error',
      'vue/return-in-computed-property': 'error',
      'vue/return-in-emits-validator': 'error',
      'vue/valid-define-emits': 'error',
      'vue/valid-define-options': 'error',
      'vue/valid-define-props': 'error',
      'vue/valid-next-tick': 'error',
      // Side-effect imports are how a VitePress theme loads its CSS and how
      // vitepress-plugin-group-icons injects its virtual stylesheet.
      'import/no-unassigned-import': ['error', { allow: ['**/*.css', 'virtual:*'] }],
      'no-underscore-dangle': 'error',
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'no-param-reassign': ['error', { props: true }],
      'no-console': 'error',
      'no-plusplus': 'error',
      'typescript/no-explicit-any': 'error',
      'typescript/no-non-null-assertion': 'error',
      'typescript/consistent-type-imports': 'error',
      'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      'typescript/no-misused-promises': 'error',
      'typescript/require-await': 'error',
      'typescript/prefer-readonly': 'error',
      'typescript/prefer-nullish-coalescing': 'error',
      'typescript/switch-exhaustiveness-check': 'error',
      'typescript/no-unsafe-argument': 'error',
      'typescript/no-unsafe-assignment': 'error',
      'typescript/no-unsafe-member-access': 'error',
      'typescript/no-unsafe-call': 'error',
      'typescript/no-unsafe-return': 'error',
      'unicorn/no-array-for-each': 'error',
      'unicorn/prefer-array-some': 'error',
      'unicorn/prefer-spread': 'error',
      'unicorn/prefer-string-replace-all': 'error',
      'import/no-cycle': 'error',
      'import/no-duplicates': 'error',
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
      'import/no-default-export': 'error',
      'import/no-mutable-exports': 'error',
      'import/first': 'error',
      'jsdoc/empty-tags': 'error',
      'jsdoc/check-tag-names': 'error',
      'no-undef': 'error',
      'typescript/ban-ts-comment': 'error',
      'typescript/prefer-ts-expect-error': 'error',
      'typescript/no-unsafe-function-type': 'error',
      'typescript/no-empty-object-type': 'error',
      'typescript/no-invalid-void-type': 'error',
      'typescript/no-non-null-asserted-nullish-coalescing': 'error',
      'typescript/non-nullable-type-assertion-style': 'error',
      'typescript/no-dynamic-delete': 'error',
      'typescript/strict-void-return': 'error',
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
      'unicorn/prefer-import-meta-properties': 'error',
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
      'unicorn/prefer-native-coercion-functions': 'error',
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
      'require-unicode-regexp': 'error',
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
      'unicorn/no-lonely-if': 'error',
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
      'init-declarations': 'error',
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
      'no-script-url': 'error',
      'no-bitwise': 'error',
      'no-void': ['error', { allowAsStatement: true }],
      'no-empty': 'error',
      'no-empty-function': 'error',
      'unicode-bom': 'error',
      'new-cap': ['error', { capIsNew: false }],
      'no-warning-comments': 'error',
      'no-template-curly-in-string': 'error',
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
      'node/no-exports-assign': 'error',
      'node/no-new-require': 'error',
      'node/no-mixed-requires': 'error',
      'node/global-require': 'error',
      'node/no-path-concat': 'error',
      'node/handle-callback-err': 'error',
      'node/callback-return': 'error',
      'import/export': 'error',
      'import/unambiguous': 'error',
      'import/no-commonjs': 'error',
      'import/no-named-default': 'error',
      'import/no-namespace': ['error', { ignore: ['@effect/platform-node/*'] }],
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
      'node/no-process-env': 'error',
      'unicorn/no-process-exit': 'error',
      'node/no-sync': 'error',
      'promise/avoid-new': 'error',
      'no-promise-executor-return': 'error',
      'id-length': [
        'error',
        {
          min: 2,
          properties: 'never',
          exceptions: [
            '_',
            'k',
            'v',
            's',
            'p',
            'n',
            'm',
            'i',
            'a',
            'b',
            'z',
            'T',
            'K',
            'A',
            'E',
            'M',
          ],
        },
      ],
      'id-denylist': [
        'error',
        'data',
        'tmp',
        'temp',
        'foo',
        'bar',
        'cb',
        'err',
        'e',
        'res',
        'req',
        'obj',
        'val',
        'arr',
        'str',
        'fn',
        'ret',
        'idx',
        'cnt',
        'num',
        'buf',
        'ctx',
        'elem',
        'el',
        'cur',
        'x',
        'y',
      ],
      'func-name-matching': 'error',
      'max-depth': ['error', 4],
      'max-nested-callbacks': ['error', 4],
      'max-classes-per-file': ['error', 2],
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
        { allowNullableObject: false, allowNumber: false },
      ],
      'typescript/no-unnecessary-condition': 'error',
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
      // The list above ends with packages/hono-takibi's rule list as it stands there, where
      // each rule is explained. Left out are its custom rules (they describe the layers of its
      // `src`), the jest rules (the specs here are Playwright's), and `import/extensions`: the
      // site is resolved by Vite, which takes a relative specifier without its extension.
    },
    // Architecture rules: `.vitepress/lib` → `components` → `theme` is the browser layering
    // (lib is the leaf; theme reaches lib only through components), while `.vitepress/config.ts`,
    // `lib/typespec/vite.ts` and the Playwright files are the node side and must not pull in
    // browser-only modules. Regexes match relative specifiers only, so external packages never
    // collide with a banned directory name.
    overrides: [
      {
        // Browser leaf: everything here ships to the client, so no node builtins and no
        // reaching up into components / theme. The node-only exception is typespec/vite.ts.
        files: ['.vitepress/lib/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: '^(\\.\\./)+(components|theme)(/.*)?$',
                  message: 'lib is the leaf layer: it may not import components or theme',
                },
                {
                  regex: '^node:',
                  message:
                    'lib is browser code; node-only wiring lives in .vitepress/lib/typespec/vite.ts',
                },
              ],
            },
          ],
        },
      },
      {
        // Node-only VitePress wiring — node builtins are its job; the layering ban stays.
        files: ['.vitepress/lib/typespec/vite.ts'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: '^(\\.\\./)+(components|theme)(/.*)?$',
                  message: 'lib is the leaf layer: it may not import components or theme',
                },
              ],
            },
          ],
        },
      },
      {
        files: ['.vitepress/components/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: '^(\\.\\./)+theme(/.*)?$',
                  message: 'components may only import lib',
                },
                {
                  regex: '^node:',
                  message: 'components are browser code: no node builtins',
                },
              ],
            },
          ],
        },
      },
      {
        files: ['.vitepress/theme/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: '^(\\.\\./)+lib(/.*)?$',
                  message: 'theme composes components; reach lib through a component',
                },
                {
                  regex: '^node:',
                  message: 'theme is browser code: no node builtins',
                },
              ],
            },
          ],
        },
      },
      {
        // Node-side site config: must not import browser modules (components / theme).
        // VitePress consumes it through its default export.
        files: ['.vitepress/config.ts'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: '^\\./(components|theme)(/.*)?$',
                  message: 'config.ts runs in node: it may not import browser modules',
                },
              ],
            },
          ],
          'import/no-default-export': 'off',
        },
      },
      {
        // Framework contracts: VitePress themes, ambient module declarations and the
        // Playwright config are all consumed through default exports.
        files: ['.vitepress/theme/index.ts', '.vitepress/env.d.ts', 'playwright.config.ts'],
        rules: {
          'import/no-default-export': 'off',
        },
      },
      {
        // The monaco-editor type graph (via @guolao/vue-monaco-editor) resolves to `error`
        // under oxlint-tsgolint, while plain tsc resolves it fine — every monaco member
        // access here would be a false positive. Both modules also sit on the dynamically
        // imported bundle boundary, where values arrive untyped by construction.
        files: ['.vitepress/lib/monaco/index.ts', '.vitepress/lib/typespec/index.ts'],
        rules: {
          'typescript/no-unsafe-argument': 'off',
          'typescript/no-unsafe-assignment': 'off',
          'typescript/no-unsafe-member-access': 'off',
          'typescript/no-unsafe-call': 'off',
          'typescript/no-unsafe-return': 'off',
        },
      },
      {
        // `as OpenAPI` is the single sanctioned cast in the site's sources.
        files: ['.vitepress/lib/openapi/index.ts'],
        rules: {
          'typescript/consistent-type-assertions': 'off',
          'typescript/no-unsafe-type-assertion': 'off',
        },
      },
      {
        // e2e drives the served site over HTTP; site internals stay out of reach.
        files: ['e2e/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: '^(\\.\\./)+\\.vitepress(/.*)?$',
                  message: 'e2e tests talk to the served site, not to its internals',
                },
              ],
            },
          ],
        },
      },
    ],
  },
  // Style (printWidth / quotes / semicolons / import sorting) is inherited from the root
  // vite.config.ts, and so is htmlWhitespaceSensitivity: 'strict' (it protects
  // Playground.vue's whitespace-pre-wrap error pane and only works at the root); only the
  // paths this workspace skips are declared here.
  fmt: {
    ignorePatterns: [
      '**/node_modules/**',
      '.vitepress/cache/**',
      '.vitepress/dist/**',
      'test-results/**',
      'playwright-report/**',
    ],
  },
})
