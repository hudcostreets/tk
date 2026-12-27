#!/usr/bin/env node
import { RENDER_HELP, parseRenderArgs, renderMovie } from './render.js';
if (process.argv.includes('--help')) {
    console.log(RENDER_HELP);
    process.exit(0);
}
try {
    const movie = await renderMovie(parseRenderArgs(process.argv.slice(2)));
    console.log(JSON.stringify(movie));
}
catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
}
//# sourceMappingURL=bin.js.map