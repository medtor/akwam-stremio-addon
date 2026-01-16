const express = require('express');
const cors = require('cors');
const { addonBuilder, serveHTTP } = require('stremio-addon-sdk');
const NodeCache = require('node-cache');
const manifest = require('./manifest.json');

const { scrapeCatalog, searchContent } = require('./src/scraper');
const { getMeta } = require('./src/meta');
const { getStreams } = require('./src/streams');

const app = express();
// Cache de 2 heures (7200s) car on scanne beaucoup de pages
const cache = new NodeCache({ stdTTL: 7200, checkperiod: 600 });
app.use(cors());

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(async (args) => {
    // Clé de cache unique par catalogue et recherche
    const cacheKey = `cat_${args.id}_${args.extra.search || ''}`;
    const cached = cache.get(cacheKey);
    
    if (cached) {
        console.log(`⚡ Serving from Cache: ${args.id}`);
        return { metas: cached };
    }

    let metas = [];
    if (args.extra.search) {
        metas = await searchContent(args.extra.search);
    } 
    // Si l'ID commence par "akwam_", on utilise notre scraper
    else if (args.id.startsWith('akwam_')) {
        metas = await scrapeCatalog(args.id);
    }

    if (metas.length > 0) cache.set(cacheKey, metas);
    return { metas };
});

builder.defineMetaHandler(async (args) => {
    const meta = await getMeta(args.id);
    return { meta };
});

builder.defineStreamHandler(async (args) => {
    const streams = await getStreams(args.id);
    return { streams };
});

const PORT = process.env.PORT || 7000;
serveHTTP(builder.getInterface(), { port: PORT, app: app });
console.log(`🚀 Akwam Addon V2 lancé sur http://localhost:${PORT}`);