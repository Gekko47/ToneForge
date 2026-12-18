/**
 * Type declarations for the production build artifact check.
 */

/** Every file under a directory recursively, relative to that directory. */
export declare function listFilesRecursive(directory: string): string[];

/** Test-only host smoke artifacts (including the smoke-commands stub) forbidden outside dev. */
export declare function findForbiddenTestArtifacts(fileNames: readonly string[]): string[];

/** XML ExecuteFunction names the emitted commands bundle does not expose globally. */
export declare function findUnexposedXmlFunctions(commandsSource: string, xml: string): string[];
