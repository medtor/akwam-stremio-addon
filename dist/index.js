const express = require('express');
const cors = require('cors');
const { addonBuilder, serveHTTP } = require('stremio-addon-sdk');
const NodeCache = require('node-cache'); // [NOUVEAU] Import du cache
const manifest = require('./manifest.json');

// Importations des modules de scraping
const { scrapeMovies, scrapeSeries, scrapeAnime, searchContent } = require('./src/scraper');
const { getMeta } = require('./src/meta');
const { getStreams } = require('./src/streams');

const PORT = process.env.PORT || 7000;
const app = express();

// [NOUVEAU] Configuration du Cache
// stdTTL: 3600 secondes = 1 heure (Les catalogues restent en mémoire 1h)
// checkperiod: 600 secondes (Vérifie toutes les 10 min si des données sont périmées)
const cache = new NodeCache({ stdTTL: 3600, checkperiod: 600 });

app.use(cors());
app.use(express.json());

const builder = new addonBuilder(manifest);

// ============================================
// CATALOG HANDLER (AVEC CACHE)
// ============================================
builder.defineCatalogHandler(async (args) => {
  console.log('📚 Catalog Request:', args);
  
  // 1. Création d'une clé unique pour le cache
  // Exemple de clé : "movie_taxi_movies" ou "movie_taxi_movies_search_batman"
  const searchPart = args.extra.search ? `_search_${args.extra.search}` : '';
  const cacheKey = `${args.type}_${args.id}${searchPart}`;

  // 2. Vérification du cache
  const cachedData = cache.get(cacheKey);
  if (cachedData) {
      console.log(`🚀 Serving from CACHE: ${cacheKey}`);
      return { metas: cachedData };
  }

  try {
    let metas = [];

    // Logique de récupération (Scraping)
    if (args.type === 'movie' && args.id === 'taxi_movies') {
      metas = args.extra.search 
        ? await searchContent('film', args.extra.search) 
        : await scrapeMovies();
    } else if (args.type === 'series' && args.id === 'taxi_series') {
      metas = args.extra.search 
        ? await searchContent('serie', args.extra.search) 
        : await scrapeSeries();
    } else if (args.type === 'anime' && args.id === 'taxi_anime') {
      metas = args.extra.search 
        ? await searchContent('anime', args.extra.search) 
        : await scrapeAnime();
    }

    // 3. Sauvegarde dans le cache si on a des résultats
    if (metas.length > 0) {
        // Si c'est une recherche, on cache moins longtemps (ex: 30 minutes = 1800s)
        const ttl = args.extra.search ? 1800 : 3600; 
        cache.set(cacheKey, metas, ttl);
        console.log(`💾 Saved to CACHE: ${cacheKey} (${metas.length} items)`);
    }

    return { metas };

  } catch (error) {
    console.error('❌ Catalog Error:', error.message);
    return { metas: [] };
  }
});

// ============================================
// META HANDLER (CACHE LÉGER RECOMMANDÉ)
// ============================================
builder.defineMetaHandler(async (args) => {
  // On cache aussi les détails (Meta) car ils changent rarement
  const cacheKey = `meta_${args.id}`;
  const cachedMeta = cache.get(cacheKey);

  if (cachedMeta) {
      return { meta: cachedMeta };
  }

  try {
    const meta = await getMeta(args.id);
    if (meta) {
        // Cache des détails pour 24 heures (86400s)
        cache.set(cacheKey, meta, 86400); 
    }
    return { meta };
  } catch (error) {
    console.error('❌ Meta Error:', error.message);
    return { meta: null };
  }
});

// ============================================
// STREAM HANDLER (PAS DE CACHE OU TRÈS COURT)
// ============================================
builder.defineStreamHandler(async (args) => {
  // Ne PAS mettre en cache les streams longtemps, car les liens expirent souvent
  console.log('🎬 Stream Request:', args.id);
  try {
    const streams = await getStreams(args.id);
    return { streams };
  } catch (error) {
    console.error('❌ Stream Error:', error.message);
    return { streams: [] };
  }
});

app.get('/', (req, res) => {
  res.json({ status: 'online', addon: manifest.name, version: manifest.version });
});

app.get('/manifest.json', (req, res) => {
  res.json(manifest);
});

serveHTTP(builder.getInterface(), { port: PORT, app: app });

console.log(`\n🚀 Addon Taxi Cinema lancé sur http://localhost:${PORT}`);