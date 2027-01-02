# Changelog

## [0.40.0](https://github.com/nakita628/hono-takibi/compare/v0.39.0...v0.40.0) (2027-01-02)


### ⚠ BREAKING CHANGES

* **hooks:** align hook names with HTTP methods and distinguish key prefixes ([#838](https://github.com/nakita628/hono-takibi/issues/838))

### Features

* **hooks:** align hook names with HTTP methods and distinguish key prefixes ([#838](https://github.com/nakita628/hono-takibi/issues/838)) ([955a282](https://github.com/nakita628/hono-takibi/commit/955a282787bc82ae1aec6dc7b1463a5dbf75ee58))

## [0.39.0](https://github.com/nakita628/hono-takibi/compare/v0.38.10...v0.39.0) (2027-01-02)


### ⚠ BREAKING CHANGES

* **hooks:** use OpenAPI path templates in SWR and TanStack Query keys ([#830](https://github.com/nakita628/hono-takibi/issues/830))

### Features

* **hooks:** use OpenAPI path templates in SWR and TanStack Query keys ([#830](https://github.com/nakita628/hono-takibi/issues/830)) ([dff1b2f](https://github.com/nakita628/hono-takibi/commit/dff1b2f28f99c16e381f92fece84bbe6fcc5ad67))

## [0.38.10](https://github.com/nakita628/hono-takibi/compare/v0.38.9...v0.38.10) (2027-01-02)


### Bug Fixes

* **hooks:** return the Hono path segment from a prefix key getter ([#826](https://github.com/nakita628/hono-takibi/issues/826)) ([03c713a](https://github.com/nakita628/hono-takibi/commit/03c713a892e053daa8f4bf00610bc95393dc47ed))

## [0.38.9](https://github.com/nakita628/hono-takibi/compare/v0.38.8...v0.38.9) (2027-01-02)


### Bug Fixes

* **mock:** return a bare null for const: null ([#814](https://github.com/nakita628/hono-takibi/issues/814)) ([48a279c](https://github.com/nakita628/hono-takibi/commit/48a279c5d0bcdd86e190e2fe3cbc105d240390a8))

## [0.38.8](https://github.com/nakita628/hono-takibi/compare/v0.38.7...v0.38.8) (2027-01-02)


### Bug Fixes

* **type:** preserve null-only type arrays in generated clients ([#817](https://github.com/nakita628/hono-takibi/issues/817)) ([bdad1f9](https://github.com/nakita628/hono-takibi/commit/bdad1f97e18d635ac6cccff32685ad1a478cd1ff))

## [0.38.7](https://github.com/nakita628/hono-takibi/compare/v0.38.6...v0.38.7) (2027-01-01)


### Bug Fixes

* **vite-plugin:** write the same app on Windows as the CLI when an output is an index.ts ([#808](https://github.com/nakita628/hono-takibi/issues/808)) ([352b6b2](https://github.com/nakita628/hono-takibi/commit/352b6b223dd28321748c9a9d31dc0872f04926e7))

## [0.38.6](https://github.com/nakita628/hono-takibi/compare/v0.38.5...v0.38.6) (2027-01-01)


### Bug Fixes

* **cli:** stop printing a deprecation warning from oxc-parser on every run ([#809](https://github.com/nakita628/hono-takibi/issues/809)) ([5bee471](https://github.com/nakita628/hono-takibi/commit/5bee471df697bb10564b54afb80d6d3f891a4720))
* **routes:** import every component a route uses when a pattern holds a quote or ends with a slash ([#807](https://github.com/nakita628/hono-takibi/issues/807)) ([a2a70d3](https://github.com/nakita628/hono-takibi/commit/a2a70d3be2939755b5cb976b8c8099fa76479e7e))

## [0.38.5](https://github.com/nakita628/hono-takibi/compare/v0.38.4...v0.38.5) (2026-12-31)


### Bug Fixes

* **mock:** honor array item restrictions and conditional lengths ([#799](https://github.com/nakita628/hono-takibi/issues/799)) ([8cae5e2](https://github.com/nakita628/hono-takibi/commit/8cae5e2cecabccfb933eed64b1a98e4384834b12))

## [0.38.4](https://github.com/nakita628/hono-takibi/compare/v0.38.3...v0.38.4) (2026-12-31)


### Bug Fixes

* **vite-plugin:** restore missing split files when the input is unchanged ([#800](https://github.com/nakita628/hono-takibi/issues/800)) ([ea71ddd](https://github.com/nakita628/hono-takibi/commit/ea71ddd808d9e0dd0a11ade239bb60bce99b4c50))

## [0.38.3](https://github.com/nakita628/hono-takibi/compare/v0.38.2...v0.38.3) (2026-12-31)


### Bug Fixes

* **mock:** honor minItems when array items are omitted or true ([#788](https://github.com/nakita628/hono-takibi/issues/788)) ([d6db7bb](https://github.com/nakita628/hono-takibi/commit/d6db7bb3840fc5b83332c7ef26084717b3354ca1))

## [0.38.2](https://github.com/nakita628/hono-takibi/compare/v0.38.1...v0.38.2) (2026-12-30)


### Bug Fixes

* **type:** group enum unions in allOf intersections ([#789](https://github.com/nakita628/hono-takibi/issues/789)) ([3ffb2af](https://github.com/nakita628/hono-takibi/commit/3ffb2afa6a29e1e34ec584c5bb4cb517be8f3872))

## [0.38.1](https://github.com/nakita628/hono-takibi/compare/v0.38.0...v0.38.1) (2026-12-30)


### Bug Fixes

* **hooks:** coalesce 204/205 query responses to null in TanStack Query hooks ([#778](https://github.com/nakita628/hono-takibi/issues/778)) ([33ac52c](https://github.com/nakita628/hono-takibi/commit/33ac52cae2672ca8dc625f44fdfe28e840871549))

## [0.38.0](https://github.com/nakita628/hono-takibi/compare/v0.37.0...v0.38.0) (2026-12-27)


### ⚠ BREAKING CHANGES

* **zod:** an int64 out of a JSON document is handed out as a number, so a response that has one is typed and `c.json()` takes it ([#769](https://github.com/nakita628/hono-takibi/issues/769))

### Bug Fixes

* **openapi:** an operation and a response keep their x-* extensions, so the served document has x-internal and x-codeSamples ([#768](https://github.com/nakita628/hono-takibi/issues/768)) ([72f1035](https://github.com/nakita628/hono-takibi/commit/72f10355a93d4e6521d33c60dff6c08a23b46807))
* **openapi:** the served document says type: integer for int32 and uint32, and keeps multipleOf and every format ([#763](https://github.com/nakita628/hono-takibi/issues/763)) ([29919b9](https://github.com/nakita628/hono-takibi/commit/29919b9468abc81e164cc1c20882c28630e2297a))
* **zod:** a pattern gets the `u` flag where it changes the match, so `𠮷` and an emoji count as one character ([#760](https://github.com/nakita628/hono-takibi/issues/760)) ([1408dac](https://github.com/nakita628/hono-takibi/commit/1408dacfded6efb3b4fed5c2dbe8403e58fd056f))
* **zod:** a pattern outside `type: string` is written as a regex literal, so `(?i)` no longer answers 500 ([#759](https://github.com/nakita628/hono-takibi/issues/759)) ([bacf2a3](https://github.com/nakita628/hono-takibi/commit/bacf2a35f40f6c8c73ba4f2eed669455e29dab9f))
* **zod:** an int64 out of a JSON document is handed out as a number, so a response that has one is typed and `c.json()` takes it ([#769](https://github.com/nakita628/hono-takibi/issues/769)) ([769bd9e](https://github.com/nakita628/hono-takibi/commit/769bd9e75c269a4dfc7b6a30049971dd792fa224))
* **zod:** const, enum and uniqueItems compare a value by its content, so the order of the keys no longer changes the answer ([#761](https://github.com/nakita628/hono-takibi/issues/761)) ([6100997](https://github.com/nakita628/hono-takibi/commit/61009979c012d37402a60116d0b5e2a8c65693f9))
* **zod:** x-error-message on a list of types is reported for a value that is of none of them ([#765](https://github.com/nakita628/hono-takibi/issues/765)) ([106f5ef](https://github.com/nakita628/hono-takibi/commit/106f5ef4c5ba7b6017d757e0b94c96538ebda9e2))
* **zod:** x-normalize is written for the four forms alone, so another value no longer answers 500 ([#766](https://github.com/nakita628/hono-takibi/issues/766)) ([819dca5](https://github.com/nakita628/hono-takibi/commit/819dca572bce16f20dc7869581917f1c4486f2a4))
* **zod:** x-properties-message is reported for a property that fails, not for a value that is no object ([#764](https://github.com/nakita628/hono-takibi/issues/764)) ([ef47c30](https://github.com/nakita628/hono-takibi/commit/ef47c309e8d845bc16ac8ef2641e66997f3fc219))

## [0.37.0](https://github.com/nakita628/hono-takibi/compare/v0.36.0...v0.37.0) (2026-12-21)


### Features

* **docs:** the docs are formatted with oxfmt, and `file` and a schema emitter module do one thing each ([#739](https://github.com/nakita628/hono-takibi/issues/739)) ([ae0379a](https://github.com/nakita628/hono-takibi/commit/ae0379a82b3a8f2a56b55ca0892b8ea4866f9892))

## [0.36.0](https://github.com/nakita628/hono-takibi/compare/v0.35.27...v0.36.0) (2026-12-14)


### ⚠ BREAKING CHANGES

* **config:** the `package` of an output says its package, and no `package.json` is looked for ([#734](https://github.com/nakita628/hono-takibi/issues/734))

### Features

* **config:** the `package` of an output says its package, and no `package.json` is looked for ([#734](https://github.com/nakita628/hono-takibi/issues/734)) ([5051718](https://github.com/nakita628/hono-takibi/commit/505171830b20dd97e3f65ee0ed0ff6306ae6b9de))

## [0.35.27](https://github.com/nakita628/hono-takibi/compare/v0.35.26...v0.35.27) (2026-12-13)


### Bug Fixes

* **type:** type a `$ref` into a component property as the routes declare it ([#729](https://github.com/nakita628/hono-takibi/issues/729)) ([12fa1f4](https://github.com/nakita628/hono-takibi/commit/12fa1f4f20edf45fe9389289adf99b6410e73ea3))

## [0.35.26](https://github.com/nakita628/hono-takibi/compare/v0.35.25...v0.35.26) (2026-12-08)


### Bug Fixes

* **client:** skip an `x-` extension of `paths`, and read a parameter `$ref` wherever it points ([#715](https://github.com/nakita628/hono-takibi/issues/715)) ([5579350](https://github.com/nakita628/hono-takibi/commit/557935048eb3f03eb8bcabe619450b54f1bdce75))
* **deps:** update dependency @effect/platform-node to v4.1.7 ([#703](https://github.com/nakita628/hono-takibi/issues/703)) ([5d44321](https://github.com/nakita628/hono-takibi/commit/5d44321ddfb019f66cd4164daf1bed787fd4d642))
* **deps:** update dependency effect to v4.1.7 ([#704](https://github.com/nakita628/hono-takibi/issues/704)) ([0a4dc81](https://github.com/nakita628/hono-takibi/commit/0a4dc810a784527830be9b3348da428f6c36ebbe))

## [0.35.25](https://github.com/nakita628/hono-takibi/compare/v0.35.24...v0.35.25) (2026-12-04)


### Bug Fixes

* **config:** accept a same-origin path such as `/api` as `client.baseUrl` ([#700](https://github.com/nakita628/hono-takibi/issues/700)) ([c753e89](https://github.com/nakita628/hono-takibi/commit/c753e8910f66d6fbd9a3886c5222796b86e6773e))

## [0.35.24](https://github.com/nakita628/hono-takibi/compare/v0.35.23...v0.35.24) (2026-11-30)


### Bug Fixes

* **lint:** make the leaf-module import rule fire ([#692](https://github.com/nakita628/hono-takibi/issues/692)) ([4695dae](https://github.com/nakita628/hono-takibi/commit/4695dae6631041d913cf95b37622c42750bdd082))
* **type:** write an optional property of a response without `| undefined` ([#695](https://github.com/nakita628/hono-takibi/issues/695)) ([bcd948b](https://github.com/nakita628/hono-takibi/commit/bcd948bab65f9da62a89e402565c54140a86afcd))

## [0.35.23](https://github.com/nakita628/hono-takibi/compare/v0.35.22...v0.35.23) (2026-11-30)


### Bug Fixes

* **hooks:** keep the method in the hook names of `GET /` ([#690](https://github.com/nakita628/hono-takibi/issues/690)) ([bcbaa2a](https://github.com/nakita628/hono-takibi/commit/bcbaa2a7e6125abedcc18eecedc8dbd2ad0bf417))

## [0.35.22](https://github.com/nakita628/hono-takibi/compare/v0.35.21...v0.35.22) (2026-11-30)


### Bug Fixes

* **hooks:** number an operation whose hook names an earlier operation declares ([#687](https://github.com/nakita628/hono-takibi/issues/687)) ([2dfc20b](https://github.com/nakita628/hono-takibi/commit/2dfc20b7fbdea88ab3373719445976b07ad2309b))

## [0.35.21](https://github.com/nakita628/hono-takibi/compare/v0.35.20...v0.35.21) (2026-11-30)


### Bug Fixes

* **openapi:** declare a path template parameter the document does not declare where the document is read ([#685](https://github.com/nakita628/hono-takibi/issues/685)) ([ee91760](https://github.com/nakita628/hono-takibi/commit/ee917605f0922360764cbc895855600aa801887f))

## [0.35.20](https://github.com/nakita628/hono-takibi/compare/v0.35.19...v0.35.20) (2026-11-30)


### Bug Fixes

* **openapi:** write out a path or webhook that is a `$ref` into `components.pathItems` where the document is read ([#682](https://github.com/nakita628/hono-takibi/issues/682)) ([a1092b9](https://github.com/nakita628/hono-takibi/commit/a1092b960b4957fb56eede97f3f5a47c5e100eed))

## [0.35.19](https://github.com/nakita628/hono-takibi/compare/v0.35.18...v0.35.19) (2026-11-30)


### Bug Fixes

* **zod:** write an int64 const / enum / default as the exact bigint, and a default on a `$ref` to an int64 as a bigint ([#680](https://github.com/nakita628/hono-takibi/issues/680)) ([e7a5823](https://github.com/nakita628/hono-takibi/commit/e7a58231b5eab2057c9d78eb09760ce3c1da17a8))

## [0.35.18](https://github.com/nakita628/hono-takibi/compare/v0.35.17...v0.35.18) (2026-11-30)


### Bug Fixes

* **zod:** ask the `not` beside `type: array` about the raw input ([#678](https://github.com/nakita628/hono-takibi/issues/678)) ([0e32ca1](https://github.com/nakita628/hono-takibi/commit/0e32ca1a2e745387547de724b149e73e7a94e993))

## [0.35.17](https://github.com/nakita628/hono-takibi/compare/v0.35.16...v0.35.17) (2026-11-30)


### Bug Fixes

* **zod:** keep `required` on an object beside `not`, and ask the `not` about the raw input ([#675](https://github.com/nakita628/hono-takibi/issues/675)) ([3786af5](https://github.com/nakita628/hono-takibi/commit/3786af5802309f9af343a27ef6a3010402a96292))

## [0.35.16](https://github.com/nakita628/hono-takibi/compare/v0.35.15...v0.35.16) (2026-11-30)


### Bug Fixes

* **mock:** check `Authorization` for every http scheme and openIdConnect ([#672](https://github.com/nakita628/hono-takibi/issues/672)) ([cad4206](https://github.com/nakita628/hono-takibi/commit/cad4206161bf51952af6cc73c42013ac07b10490))
* **zod:** let `dependentSchemas` and `if` / `then` / `else` see the keys the object does not declare ([#673](https://github.com/nakita628/hono-takibi/issues/673)) ([8bfbee2](https://github.com/nakita628/hono-takibi/commit/8bfbee29a2fd994d80f4a0f72eb163cd52c337f4))

## [0.35.15](https://github.com/nakita628/hono-takibi/compare/v0.35.14...v0.35.15) (2026-11-30)


### Bug Fixes

* **docs:** escape a pipe after a backslash, link brackets and scheme names in the aside ([#670](https://github.com/nakita628/hono-takibi/issues/670)) ([940a941](https://github.com/nakita628/hono-takibi/commit/940a941cb68082937967a5b6656157075dabf2f1))

## [0.35.14](https://github.com/nakita628/hono-takibi/compare/v0.35.13...v0.35.14) (2026-11-29)


### Bug Fixes

* **deps:** update dependency @effect/platform-node to v4.1.5 ([#659](https://github.com/nakita628/hono-takibi/issues/659)) ([cfb21d0](https://github.com/nakita628/hono-takibi/commit/cfb21d0d33510d34d21c95f48a378e127bcbb82b))
* **deps:** update dependency effect to v4.1.5 ([#660](https://github.com/nakita628/hono-takibi/issues/660)) ([dd363b9](https://github.com/nakita628/hono-takibi/commit/dd363b99cae477c17a33212d5f87f18c27cd38e1))

## [0.35.13](https://github.com/nakita628/hono-takibi/compare/v0.35.12...v0.35.13) (2026-11-25)


### Bug Fixes

* **zod:** parse arrow-function messages, await raw-input checks, keep the keywords still dropped beside a combinator, read boolean then / else ([#649](https://github.com/nakita628/hono-takibi/issues/649)) ([e8b9821](https://github.com/nakita628/hono-takibi/commit/e8b98214bea3d18bee6e8623c7a1708f1d022756))

## [0.35.12](https://github.com/nakita628/hono-takibi/compare/v0.35.11...v0.35.12) (2026-11-24)


### Bug Fixes

* **zod:** keep the keywords beside a combinator, call arrow-function messages, compare objects by value ([#643](https://github.com/nakita628/hono-takibi/issues/643)) ([c2fbdc0](https://github.com/nakita628/hono-takibi/commit/c2fbdc03a0d3673276dba81adbb711241e152c2d))

## [0.35.11](https://github.com/nakita628/hono-takibi/compare/v0.35.10...v0.35.11) (2026-11-24)


### Bug Fixes

* five generator bugs from the review ([#605](https://github.com/nakita628/hono-takibi/issues/605), [#606](https://github.com/nakita628/hono-takibi/issues/606), [#607](https://github.com/nakita628/hono-takibi/issues/607), [#610](https://github.com/nakita628/hono-takibi/issues/610), [#631](https://github.com/nakita628/hono-takibi/issues/631)) ([#641](https://github.com/nakita628/hono-takibi/issues/641)) ([5dfafff](https://github.com/nakita628/hono-takibi/commit/5dfafff2154feb426edfbb1c9e988a439c047c62))

## [0.35.10](https://github.com/nakita628/hono-takibi/compare/v0.35.9...v0.35.10) (2026-11-24)


### Bug Fixes

* **type:** write what the Zod schema outputs for allOf, any, patternProperties and untyped media types ([#639](https://github.com/nakita628/hono-takibi/issues/639)) ([354ea1e](https://github.com/nakita628/hono-takibi/commit/354ea1e0e578a65173e6556dc1814931af0d76f9))

## [0.35.9](https://github.com/nakita628/hono-takibi/compare/v0.35.8...v0.35.9) (2026-11-24)


### Bug Fixes

* accept a URL as the CLI input, encode x-dependentSchemas-message once, run the website e2e on package changes ([#637](https://github.com/nakita628/hono-takibi/issues/637)) ([f98c9a7](https://github.com/nakita628/hono-takibi/commit/f98c9a739db65d6755610caf43909ba53b88599b))

## [0.35.8](https://github.com/nakita628/hono-takibi/compare/v0.35.7...v0.35.8) (2026-11-24)


### Bug Fixes

* **template:** with split, read the group of a route from the handler file it lives in ([#628](https://github.com/nakita628/hono-takibi/issues/628)) ([dc8fd0d](https://github.com/nakita628/hono-takibi/commit/dc8fd0dd8a253d3b8bf3a8ee5a3dbe8c8972b4f9))
* **type:** write the type output with the writer the Zod output is typed with ([#630](https://github.com/nakita628/hono-takibi/issues/630)) ([111cfc0](https://github.com/nakita628/hono-takibi/commit/111cfc04a536f86c17143787aeed604b72a87662))

## [0.35.7](https://github.com/nakita628/hono-takibi/compare/v0.35.6...v0.35.7) (2026-11-24)


### Bug Fixes

* **shared:** compare resolved directories when a file is beside the client ([#626](https://github.com/nakita628/hono-takibi/issues/626)) ([7074048](https://github.com/nakita628/hono-takibi/commit/70740486f75cf483a5bd5288a2a5507e15b7784b))

## [0.35.6](https://github.com/nakita628/hono-takibi/compare/v0.35.5...v0.35.6) (2026-11-24)


### Bug Fixes

* **vite-plugin:** resolve from Vite's root, track the client output, watch .yml, generate on build ([#624](https://github.com/nakita628/hono-takibi/issues/624)) ([1a202f1](https://github.com/nakita628/hono-takibi/commit/1a202f157c05a92916768af558f09739556a9077))

## [0.35.5](https://github.com/nakita628/hono-takibi/compare/v0.35.4...v0.35.5) (2026-11-23)


### Bug Fixes

* four small generator bugs from the 0.35.3 review ([#595](https://github.com/nakita628/hono-takibi/issues/595), [#599](https://github.com/nakita628/hono-takibi/issues/599), [#602](https://github.com/nakita628/hono-takibi/issues/602), [#603](https://github.com/nakita628/hono-takibi/issues/603)) ([#620](https://github.com/nakita628/hono-takibi/issues/620)) ([6c2d9c9](https://github.com/nakita628/hono-takibi/commit/6c2d9c95b15cb074d3d94ef6e6071b6e20bdb98a))

## [0.35.4](https://github.com/nakita628/hono-takibi/compare/v0.35.3...v0.35.4) (2026-11-23)


### Bug Fixes

* **hooks:** number a prefix key getter whose name is taken ([#536](https://github.com/nakita628/hono-takibi/issues/536)) ([#561](https://github.com/nakita628/hono-takibi/issues/561)) ([62f67d2](https://github.com/nakita628/hono-takibi/commit/62f67d2ea5c05ddccf8324b9139d88665cb4f461))

## [0.35.3](https://github.com/nakita628/hono-takibi/compare/v0.35.2...v0.35.3) (2026-11-23)


### Bug Fixes

* **template:** leave operations without responses out of index.ts ([#545](https://github.com/nakita628/hono-takibi/issues/545)) ([#559](https://github.com/nakita628/hono-takibi/issues/559)) ([b3dd1eb](https://github.com/nakita628/hono-takibi/commit/b3dd1eb193b1ac5b56e5290a7729920af571de5e))

## [0.35.2](https://github.com/nakita628/hono-takibi/compare/v0.35.1...v0.35.2) (2026-11-23)


### Bug Fixes

* **template:** write the segment index to __index.ts, not over the barrel index.ts ([#557](https://github.com/nakita628/hono-takibi/issues/557)) ([dbadbd9](https://github.com/nakita628/hono-takibi/commit/dbadbd925cbf46cb69fcee9e015d722ffa408406))

## [0.35.1](https://github.com/nakita628/hono-takibi/compare/v0.35.0...v0.35.1) (2026-11-23)


### Bug Fixes

* **hooks:** escape a path that contains ' in the query keys ([#553](https://github.com/nakita628/hono-takibi/issues/553)) ([05c192c](https://github.com/nakita628/hono-takibi/commit/05c192c965c9d4cd6f9cd6a9446b22cc84951588))

## [0.35.0](https://github.com/nakita628/hono-takibi/compare/v0.34.0...v0.35.0) (2026-11-23)


### ⚠ BREAKING CHANGES

* **hooks:** generate angular-query hooks for @tanstack/angular-query ([#551](https://github.com/nakita628/hono-takibi/issues/551))

### Features

* **hooks:** generate angular-query hooks for @tanstack/angular-query ([#551](https://github.com/nakita628/hono-takibi/issues/551)) ([09bdfa5](https://github.com/nakita628/hono-takibi/commit/09bdfa5fe4d4e817bd0f355a12b97ea6c914e411))

## [0.34.0](https://github.com/nakita628/hono-takibi/compare/v0.33.7...v0.34.0) (2026-11-23)


### Features

* **template:** with a # pathAlias, write fully specified imports so the output runs on Node ([#549](https://github.com/nakita628/hono-takibi/issues/549)) ([1927c3e](https://github.com/nakita628/hono-takibi/commit/1927c3ed9447e40762ffdb829e478da5d8396c75))

## [0.33.7](https://github.com/nakita628/hono-takibi/compare/v0.33.6...v0.33.7) (2026-11-23)


### Bug Fixes

* **zod:** declare a schema pointed at inside a component schema as a component ([#538](https://github.com/nakita628/hono-takibi/issues/538)) ([c1ce9a3](https://github.com/nakita628/hono-takibi/commit/c1ce9a39af2939765cfa997feae24750fdc242f8))

## [0.33.6](https://github.com/nakita628/hono-takibi/compare/v0.33.5...v0.33.6) (2026-11-23)


### Bug Fixes

* **zod:** read a pointer through a $ref on its way ([#537](https://github.com/nakita628/hono-takibi/issues/537)) ([74340da](https://github.com/nakita628/hono-takibi/commit/74340da081b780bd73df54e03064c47d67bd1b77))

## [0.33.5](https://github.com/nakita628/hono-takibi/compare/v0.33.4...v0.33.5) (2026-11-23)


### Bug Fixes

* **zod:** do not write a sibling oneOf / anyOf, not or patternProperties into the document when it copies too much out of the components ([#533](https://github.com/nakita628/hono-takibi/issues/533)) ([e031e45](https://github.com/nakita628/hono-takibi/commit/e031e456b483d71abb488679b48c4d6e9a62cdbf))
* **zod:** resolve a $ref that points inside a component schema to the schema it names ([#535](https://github.com/nakita628/hono-takibi/issues/535)) ([a3b83a2](https://github.com/nakita628/hono-takibi/commit/a3b83a2d15370544c0fd66a36293c3923d17d1bc))

## [0.33.4](https://github.com/nakita628/hono-takibi/compare/v0.33.3...v0.33.4) (2026-11-23)


### Bug Fixes

* **type:** apply the null of a nullable allOf member to the whole intersection ([#529](https://github.com/nakita628/hono-takibi/issues/529)) ([ad4f053](https://github.com/nakita628/hono-takibi/commit/ad4f053b2038eae271896d885415a9737cd69c13))

## [0.33.3](https://github.com/nakita628/hono-takibi/compare/v0.33.2...v0.33.3) (2026-11-23)


### Bug Fixes

* type output keys, enums and status codes, schema-less response content, api export, digit-led handler names, long handler chains, repeated sibling references ([#525](https://github.com/nakita628/hono-takibi/issues/525)) ([c6b3125](https://github.com/nakita628/hono-takibi/commit/c6b3125dc0d6f1e4759cf3282814a4cdeb538019))

## [0.33.2](https://github.com/nakita628/hono-takibi/compare/v0.33.1...v0.33.2) (2026-11-23)


### Bug Fixes

* type-check contentSchema strings, in-segment path parameters, and GET hooks named like library imports ([#523](https://github.com/nakita628/hono-takibi/issues/523)) ([d3de6d1](https://github.com/nakita628/hono-takibi/commit/d3de6d1ccd0400400a8f327ebefb28548afca942))

## [0.33.1](https://github.com/nakita628/hono-takibi/compare/v0.33.0...v0.33.1) (2026-11-22)


### Bug Fixes

* **routes:** declare the path parameters a template names and the document leaves out ([#514](https://github.com/nakita628/hono-takibi/issues/514)) ([9bb41e4](https://github.com/nakita628/hono-takibi/commit/9bb41e4b70565567aa40ac2a5131de2ec43e1a66))

## [0.33.0](https://github.com/nakita628/hono-takibi/compare/v0.32.7...v0.33.0) (2026-11-22)


### Features

* **template:** name handler files in kebab case, by the first path segment ([#512](https://github.com/nakita628/hono-takibi/issues/512)) ([db5ec8f](https://github.com/nakita628/hono-takibi/commit/db5ec8f3070624f17d18f5e82ee311e09c5ea08a))

## [0.32.7](https://github.com/nakita628/hono-takibi/compare/v0.32.6...v0.32.7) (2026-11-22)


### Bug Fixes

* **zod:** apply a declared type beside allOf / anyOf / oneOf ([#495](https://github.com/nakita628/hono-takibi/issues/495)) ([29a1684](https://github.com/nakita628/hono-takibi/commit/29a1684a240bf0b0e8e04439b01f2683bbd6ccea))
* **zod:** apply sibling combinators and strict allOf members, and keep schemas in the document ([#496](https://github.com/nakita628/hono-takibi/issues/496)) ([a7330a8](https://github.com/nakita628/hono-takibi/commit/a7330a88bca0db3d43bcddca813284f499af17ba))

## [0.32.6](https://github.com/nakita628/hono-takibi/compare/v0.32.5...v0.32.6) (2026-11-22)


### Bug Fixes

* **deps:** update dependency oxfmt to ^0.78.0 ([2e0a777](https://github.com/nakita628/hono-takibi/commit/2e0a77721feedfdf6295905d2288a140dd0a36bc))
* **deps:** update dependency oxfmt to ^0.78.0 ([cbd224f](https://github.com/nakita628/hono-takibi/commit/cbd224f755d4874e85fe5595b947b4600cf23059))
* **zod:** address review round 2 — type-aware lint and knip hints ([#471](https://github.com/nakita628/hono-takibi/issues/471)) ([a90ed11](https://github.com/nakita628/hono-takibi/commit/a90ed112019235347437348aa8db30943d602576))
* **zod:** distribute sibling shape into nullable/defaulted branches ([#471](https://github.com/nakita628/hono-takibi/issues/471)) ([c6aead2](https://github.com/nakita628/hono-takibi/commit/c6aead2b0f2d623ae5830924523c2e773fa01610))
* **zod:** drop the success-gate parse in the unevaluatedProperties check ([#480](https://github.com/nakita628/hono-takibi/issues/480)) ([d6a9c73](https://github.com/nakita628/hono-takibi/commit/d6a9c7367f7efb6558096511457f1af2e8a84e6d))
* **zod:** keep check-pipe for x-catch branches; distribute allOf $ref nullable members ([#471](https://github.com/nakita628/hono-takibi/issues/471)) ([ed6757b](https://github.com/nakita628/hono-takibi/commit/ed6757bd4e6bf5d6baf9fd1ba76e2fb4f39b753c))
