export function movieClient(base = '/__movies', fetcher = (...args) => fetch(...args)) {
    const call = async (path, init) => {
        const response = await fetcher(base + path, { credentials: 'same-origin', ...init });
        const body = await response.json().catch(() => null);
        // A job the renderer turned down comes back as a failed job, with a 503
        if (!response.ok && typeof body?.id !== 'string')
            throw new Error(body?.error ?? `Movie export: HTTP ${response.status}`);
        return body;
    };
    const job = (id) => `/jobs/${encodeURIComponent(id)}`;
    return {
        capabilities: () => call('/capabilities'),
        submit: body => call('/jobs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
        status: id => call(job(id)),
        cancel: id => call(job(id), { method: 'DELETE' }),
        fileUrl: (id, download = true, name) => {
            const query = new URLSearchParams({ ...download ? { download: '1' } : {}, ...name ? { name } : {} }).toString();
            return `${base}${job(id)}/file${query ? `?${query}` : ''}`;
        },
    };
}
//# sourceMappingURL=client.js.map