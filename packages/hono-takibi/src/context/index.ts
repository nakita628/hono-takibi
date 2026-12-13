import { Context } from 'effect'
import type { FormatConfig } from 'oxfmt'

/**
 * How the files of a run are written: the `format` of the config, and the import style its
 * `pathAlias` asks for. One value is provided for a run and read where a file is written;
 * with none provided, a file is formatted with the defaults and written as it is.
 *
 * With a `#` `pathAlias` (package.json `imports`, which Node resolves), every specifier that
 * names a generated file is fully specified — `#/handlers/index.ts`, `./users.ts` — because
 * Node, tsc and esbuild neither search for extensions nor resolve a directory to its
 * `index.ts`. `written` collects the files of the run, which are respecified once every one
 * of them exists.
 */
export const WriteOptions = Context.Reference<{
  readonly format?: FormatConfig
  readonly importStyle?: {
    readonly fullySpecified: boolean
    readonly alias?: { readonly prefix: string; readonly directory: string }
    readonly written?: Set<string>
  }
}>('hono-takibi/WriteOptions', { defaultValue: () => ({}) })
