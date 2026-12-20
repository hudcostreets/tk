/**
 * The parts of an R2 binding this package uses. Structural, so that any `R2Bucket` fits, whichever version of
 * `@cloudflare/workers-types` it comes from, and so do in-memory fakes in tests.
 */
export interface ReadBucket {
    get(key: string): Promise<{
        text(): Promise<string>;
    } | null>;
}
export interface WriteBucket {
    put(key: string, value: string, options?: {
        httpMetadata?: {
            contentType?: string;
        };
    }): Promise<unknown>;
}
export declare function getJson<T>(bucket: ReadBucket, key: string): Promise<T | null>;
export declare function putJson(bucket: WriteBucket, key: string, value: unknown): Promise<void>;
//# sourceMappingURL=bucket.d.ts.map