export async function getJson(bucket, key) {
    const obj = await bucket.get(key);
    return obj && JSON.parse(await obj.text());
}
export async function putJson(bucket, key, value) {
    await bucket.put(key, JSON.stringify(value), { httpMetadata: { contentType: 'application/json' } });
}
//# sourceMappingURL=bucket.js.map