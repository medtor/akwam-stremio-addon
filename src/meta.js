const axios = require('axios');
const cheerio = require('cheerio');
const BASE_URL = 'https://ak.sv';

const decodeUrl = (id) => {
    try {
        const base64 = id.split('_')[1];
        // On décode le Base64, puis on décode les caractères spéciaux (arabe)
        let path = decodeURIComponent(Buffer.from(base64, 'base64').toString('utf-8'));
        if (!path.startsWith('/')) path = '/' + path;
        return BASE_URL + path;
    } catch (e) { return null; }
};

// ✅ SÉCURITÉ ARABE : On utilise encodeURIComponent
const encodeId = (url) => {
    if (!url) return '';
    let path = url.replace(BASE_URL, '');
    if (!path.startsWith('/')) path = '/' + path;
    // On encode les caractères arabes avant de mettre en Base64
    return 'akwam_' + Buffer.from(encodeURIComponent(path)).toString('base64').replace(/=/g, '');
};

async function getMeta(id) {
    const url = decodeUrl(id);
    if (!url) return null;

    try {
        const { data } = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        const $ = cheerio.load(data);

        const title = $('h1.entry-title').text().trim();
        let poster = $('.entry-image img').attr('data-src') || $('.entry-image img').attr('src');
        if (poster && !poster.startsWith('http')) poster = BASE_URL + poster;

        let description = $('p').filter((i, el) => $(el).text().trim().length > 50).first().text().trim() || 'Pas de description';

        const isSeries = id.includes('series') || url.includes('/series') || url.includes('/shows');
        
        const meta = {
            id: id,
            type: isSeries ? 'series' : 'movie',
            name: title,
            poster: poster,
            description: description,
            genres: [],
            videos: []
        };

        if (meta.type === 'series') {
            console.log(`📺 Série détectée (Scan des épisodes)...`);
            const episodes = [];
            
            $('.bg-primary2 h2 a, .bg-episode a, .episode-link').each((i, el) => {
                const epLink = $(el).attr('href');
                const epText = $(el).text().trim(); 

                if (epLink) {
                    let num = i + 1;
                    const match = epText.match(/(\d+)/);
                    if (match) num = parseInt(match[1]);

                    episodes.push({
                        id: encodeId(epLink), // Utilise le nouvel encodeur sécurisé
                        title: epText || `Episode ${num}`,
                        season: 1,
                        episode: num,
                        released: new Date().toISOString()
                    });
                }
            });
            meta.videos = episodes.sort((a, b) => a.episode - b.episode);
        }

        return meta;
    } catch (e) {
        return { id: id, type: 'movie', name: 'Error' };
    }
}

module.exports = { getMeta };