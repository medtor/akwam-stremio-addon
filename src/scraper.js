const axios = require('axios');
const cheerio = require('cheerio');
const BASE_URL = 'https://ak.sv';

const URL_MAP = {
    'akwam_movies_ar': 'https://ak.sv/movies?section=29&category=0&rating=0&year=0&language=0&formats=0&quality=0&page=1',
    'akwam_movies_en': 'https://ak.sv/movies?section=30&category=0&rating=0&year=0&language=0&formats=0&quality=0&page=1',
    'akwam_movies_asia': 'https://ak.sv/movies?section=33&category=0&rating=0&year=0&language=0&formats=0&quality=0&page=1',
    'akwam_series_en': 'https://ak.sv/series?section=30&category=0&rating=0&year=0&language=0&formats=0&quality=0&page=1',
    'akwam_series_asia': 'https://ak.sv/series?section=33&category=0&rating=0&year=0&language=0&formats=0&quality=0&page=1',
    'akwam_shows': 'https://ak.sv/shows?section=45&category=0&rating=0&year=0&formats=0&quality=0&page=1'
};

const axiosInstance = axios.create({
    timeout: 15000,
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
});

// ✅ SÉCURITÉ ARABE
const encodeId = (url) => {
    if(!url) return '';
    let path = url.replace(BASE_URL, '');
    if (!path.startsWith('/')) path = '/' + path;
    // Ajout de encodeURIComponent
    return 'akwam_' + Buffer.from(encodeURIComponent(path)).toString('base64').replace(/=/g, '');
};

async function fetchPage(urlTemplate, pageNum, type) {
    try {
        const url = urlTemplate.replace('page=1', `page=${pageNum}`);
        console.log(`📚 Scraping: ${url}`);
        const { data } = await axiosInstance.get(url);
        const $ = cheerio.load(data);
        const pageItems = [];

        $('.entry-box, .widget-body .col-lg-auto, .movie-box').each((i, el) => {
            const $el = $(el);
            const link = $el.find('a').attr('href');
            const title = $el.find('.entry-title, h3, .card-title').text().trim();
            let poster = $el.find('img').attr('data-src') || $el.find('img').attr('src');

            if (link && title) {
                if (poster && !poster.startsWith('http')) poster = BASE_URL + poster;
                let itemType = type;
                if(link.includes('/series') || link.includes('/show')) itemType = 'series';
                else if(link.includes('/movie')) itemType = 'movie';

                pageItems.push({
                    id: encodeId(link),
                    type: itemType,
                    name: title,
                    poster: poster || '',
                    description: title
                });
            }
        });
        return pageItems;
    } catch (e) { return []; }
}

async function scrapeCatalog(catalogId) {
    const baseUrl = URL_MAP[catalogId];
    if (!baseUrl) return [];
    const defaultType = (catalogId.includes('series') || catalogId.includes('shows')) ? 'series' : 'movie';

    const promises = [];
    for (let i = 1; i <= 5; i++) promises.push(fetchPage(baseUrl, i, defaultType));

    const results = await Promise.allSettled(promises);
    let allMetas = [];
    results.forEach(res => { if (res.status === 'fulfilled') allMetas = allMetas.concat(res.value); });

    return Array.from(new Map(allMetas.map(item => [item.id, item])).values());
}

async function searchContent(query) {
    const url = `${BASE_URL}/search?q=${encodeURIComponent(query)}`;
    console.log(`🔍 Recherche: ${query}`);
    try {
        const { data } = await axiosInstance.get(url);
        const $ = cheerio.load(data);
        const metas = [];
        $('.entry-box, .movie-box').each((i, el) => {
            const link = $(el).find('a').attr('href');
            const title = $(el).find('.entry-title').text().trim();
            const poster = $(el).find('img').attr('data-src');
            if (link && title) {
                const type = (link.includes('/series') || link.includes('/show')) ? 'series' : 'movie';
                const p = poster && poster.startsWith('http') ? poster : BASE_URL + poster;
                metas.push({ id: encodeId(link), type: type, name: title, poster: p });
            }
        });
        return metas;
    } catch (e) { return []; }
}

module.exports = { scrapeCatalog, searchContent };