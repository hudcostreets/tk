#!/usr/bin/env node
import { parseRenderArgs, renderMovie } from './render.js';
try {
    const movie = await renderMovie(parseRenderArgs(process.argv.slice(2)));
    console.log(JSON.stringify(movie));
}
catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
}
//# sourceMappingURL=bin.js.map