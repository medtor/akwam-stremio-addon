const axios = require('axios');
const cheerio = require('cheerio');
const BASE_URL = 'https://ak.sv';

// ✅ DÉCODAGE SÉCURISÉ (Compatible caractères arabes)
const decodeUrl = (id) => {
    try {
        const base64 = id.split('_')[1];
        // On décode le Base64 PUIS l'URI Component
        let path = decodeURIComponent(Buffer.from(base64, 'base64').toString('utf-8'));
        if (!path.startsWith('/')) path = '/' + path;
        // On ré-encode juste l'URL pour la requête HTTP (pour éviter les espaces/caractères invalides)
        return BASE_URL + encodeURI(path);
    } catch (e) { return null; }
};

// --- RÉSOLVEUR ---
async function resolveFinalLink(initialUrl, referer) {
    try {
        // Etape 1: Go Link
        const step1 = await axios.get(initialUrl, {
            headers: { 
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Referer': referer 
            },
            timeout: 10000, // On augmente le timeout
            maxRedirects: 10 // On tolère plus de redirections
        });

        const redirectedUrl = step1.request.res.responseUrl;
        if (redirectedUrl.includes('/download/')) {
            return await fetchDirectLink(redirectedUrl);
        }

        const $1 = cheerio.load(step1.data);
        const step2Link = $1('a.download-link').attr('href');

        if (step2Link) return await fetchDirectLink(step2Link);
        return null;

    } catch (e) { return null; }
}

// Etape 2: Page Finale
async function fetchDirectLink(url) {
    try {
        const step2 = await axios.get(url, {
            headers: { 
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Referer': url 
            }
        });

        const $2 = cheerio.load(step2.data);
        
        // VOS SÉLECTEURS PRÉCIS
        const finalLink = $2('a.link.btn.btn-light').attr('href') || 
                          $2('.btn-loader a').attr('href') ||
                          $2('a[download]').attr('href') ||
                          $2('a[href$=".mp4"]').attr('href');

        if (finalLink) {
            if (!finalLink.startsWith('http')) return BASE_URL + finalLink;
            return finalLink;
        }
        return null;

    } catch (e) { return null; }
}

async function getStreams(id) {
    const pageUrl = decodeUrl(id);
    console.log(`🎬 Stream Request: ${pageUrl}`);
    
    if (!pageUrl) return [];

    try {
        // Encodage de l'URL pour éviter l'erreur "Unicode"
        const cleanUrl = new URL(pageUrl).href;

        const { data } = await axios.get(cleanUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        const $ = cheerio.load(data);
        const streams = [];
        const promises = [];

        // Stratégie Onglets (Qualité)
        $('.tab-content.quality').each((i, el) => {
            const $tab = $(el);
            const tabId = $tab.attr('id') || ''; 
            const $dlBtn = $tab.find('a.link-download');
            const rawLink = $dlBtn.attr('href');
            
            if (rawLink) {
                const size = $dlBtn.find('.font-size-14').text().trim();
                let quality = 'SD';
                if (tabId.includes('5')) quality = '1080p';
                else if (tabId.includes('4')) quality = '720p';
                else if (tabId.includes('3')) quality = '480p';
                else if (tabId.includes('6')) quality = '4K';

                promises.push(
                    resolveFinalLink(rawLink, cleanUrl).then(mp4Url => {
                        if (mp4Url) {
                            streams.push({
                                title: `🚀 Akwam ${quality} ${size ? `(${size})` : ''}`,
                                url: mp4Url,
                                behaviorHints: { notWebReady: false, bingeGroup: `akwam-${quality}` }
                            });
                        }
                    })
                );
            }
        });

        // Stratégie Fallback
        if (promises.length === 0) {
            $('.link-download').each((i, el) => {
                const rawLink = $(el).attr('href');
                if(rawLink) {
                     promises.push(
                        resolveFinalLink(rawLink, cleanUrl).then(mp4 => {
                            if(mp4) streams.push({ title: '🚀 Akwam Stream', url: mp4 });
                        })
                    );
                }
            });
        }

        await Promise.allSettled(promises);
        
        streams.sort((a, b) => {
            if (a.title.includes('1080')) return -1;
            return 0;
        });

        console.log(`✅ ${streams.length} liens trouvés.`);
        return streams;

    } catch (error) {
        console.error('❌ Stream Error:', error.message);
        return [];
    }
}

module.exports = { getStreams };