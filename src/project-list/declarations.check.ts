import type * as Declared from '../../project-list'
import type * as Source from './index'

/**
 * Keeps `project-list.d.ts` honest (SIGN-2048), in the same way as
 * `src/floor-plan/declarations.check.ts`. The declaration file is written by
 * hand and is where the apps get their types from, but nothing reads it when
 * the package is built.
 *
 * So the type check compares the two, in both directions: every value
 * `src/project-list/index.ts` exports must be declared with the same type,
 * and nothing may be declared that is not exported. The error names the
 * export that differs. Types and interfaces are compared through the
 * signatures that use them.
 *
 * Nothing imports this file, so it is never part of the build.
 */
declare const source: typeof Source
declare const declared: typeof Declared

export const declaredMatchesSource: typeof Declared = source
export const sourceMatchesDeclared: typeof Source = declared
