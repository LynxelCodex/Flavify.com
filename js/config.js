// ── SAFE STORAGE HELPERS ──
    const store = {
      get(k, fallback) {
        try {
          const raw = localStorage.getItem(k);
          return raw !== null ? JSON.parse(raw) : fallback;
        } catch (e) { return fallback; }
      },
      set(k, v) {
        try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
      }
    };

    const FALLBACK_ART = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23e63946'/%3E%3Cstop offset='1' stop-color='%23181828'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='200' height='200' fill='url(%23g)'/%3E%3Cpath d='M80 132V72l52-10v56' stroke='%23fff' stroke-width='10' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='68' cy='132' r='14' fill='%23fff'/%3E%3Ccircle cx='120' cy='118' r='14' fill='%23fff'/%3E%3C/svg%3E";

    function ytThumb(vid) { return `https://i.ytimg.com/vi/${encodeURIComponent(vid)}/hqdefault.jpg`; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;' }[c])); }
    function fmtTime(t) { if (!isFinite(t) || t < 0) return '0:00'; return `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`; }

    // ── CATALOG (Preserved real OPM tracks + genres + artist portraits) ──
    const ARTIST_MOOD_COLORS = {
      'Dionela': ['#e63946', '#ff758f'],
      'Zack Tabudlo': ['#f97316', '#fb923c'],
      'Cup of Joe': ['#3b82f6', '#60a5fa'],
      'SunKissed Lola': ['#eab308', '#f59e0b'],
      'Ben&Ben': ['#10b981', '#34d399'],
      'IV of Spades': ['#a855f7', '#ec4899'],
      'TJ Monterde': ['#0ea5e9', '#38bdf8'],
      'December Avenue': ['#6366f1', '#818cf8'],
      'Moira Dela Torre': ['#ec4899', '#f472b6'],
      'Rob Deniel': ['#f43f5e', '#fb7185'],
      'Maki': ['#facc15', '#fbbf24'],
      'BINI': ['#ec4899', '#f9a8d4'],
      'Arthur Nery': ['#8b5cf6', '#c084fc'],
      'Hev Abi': ['#ef4444', '#f97316'],
      'Denise Julia': ['#d946ef', '#f472b6'],
      'juan karlos': ['#06b6d4', '#38bdf8']
    };

    const ARTIST_PHOTOS = {
      'Dionela': 'https://yt3.googleusercontent.com/zrYGqqaxhNjiFB8t67sjTO17Ba_9pOXBlcPuqU8clou8AJiFYrjmpMjH-obkxLSSL-2l0DNR8zk=s240-c-k-c0x00ffffff-no-rj',
      'Zack Tabudlo': 'https://yt3.googleusercontent.com/xLBQ3Xud3fjffEvmJuVuxs-mWrQD3cRy9IBbCJ1jhImyV31L9oO-iyGLHTA8bABMyUhODZlb=s240-c-k-c0x00ffffff-no-rj',
      'Cup of Joe': 'https://yt3.googleusercontent.com/Bh9-8_9hC8UYAVih3G43dF2k4Xf0fFB4b6ydZERAURYKoIV3O6Gi3oHIIdo59xKgUbczuz4V=s240-c-k-c0x00ffffff-no-rj',
      'SunKissed Lola': 'https://yt3.googleusercontent.com/DFQM1uZWqpk9j721Vtj_sAWECXwp_cElMyn-ChTs5mhOM14SZB0QqY65OebaAYoxXiRo0i4hXQ=s240-c-k-c0x00ffffff-no-rj',
      'Ben&Ben': 'https://yt3.googleusercontent.com/MOEUUknvWyTwAAbb3uOUKaS53rhVZD0_XSvzLN-upeWsoUP8xkVZwHSG6cVpU0iMsOgVztKL=s240-c-k-c0x00ffffff-no-rj',
      'IV of Spades': 'https://yt3.googleusercontent.com/7iesqzOZEFYKLsIwlu5oYbgpFW9UdvF8mgS0nKxwzwpxqYi94phS-Mz6BgI0X6-DmNubyFt7EOI=s240-c-k-c0x00ffffff-no-rj',
      'TJ Monterde': 'https://yt3.googleusercontent.com/xTxGQH9sHIzdphMrPmm6VGAjroR2OCzyUR1euRGQT3kQtkggldpe3wh44HXvlR_N9mSmoBEM7g=s240-c-k-c0x00ffffff-no-rj',
      'December Avenue': 'https://yt3.googleusercontent.com/bs06PjCriLKo-vBchrYg9wlsun-ZaFqLnZ-n0eZLjRcUNGvSHqXNmrX51JkSsYs498Vw48bPMf4=s240-c-k-c0x00ffffff-no-rj',
      'Moira Dela Torre': 'https://yt3.googleusercontent.com/AiLBITBzXI40fZzNeu5bN2c0SA5qbW-DqW8YK9kxSgKDq4XYYihxpXQ4V8x9n2L6ibOOPYyaSw=s240-c-k-c0x00ffffff-no-rj',
      'Rob Deniel': 'https://yt3.googleusercontent.com/vb3boRfjVEa6iqn2XV2UiCAUFuSJpbKiJd5zL84e9ILEhW7TTFZq1n3RBuFZKqEXFds0i_50=s240-c-k-c0x00ffffff-no-rj'
    };

    const DEFAULT_SONGS = [
      { title: 'Sining', artist: 'Dionela feat. Jay R', genre: 'OPM R&B', vid: 'LLqDfGFMJbk' },
      { title: 'Musika', artist: 'Dionela', genre: 'OPM R&B', vid: '5Uuq9dTBXII' },
      { title: 'Oksihina', artist: 'Dionela', genre: 'OPM R&B', vid: 'zRCjgZIua_A' },
      { title: '153', artist: 'Dionela', genre: 'OPM R&B', vid: 'Htcj5HTjnLI' },
      { title: 'Sugal', artist: 'Dionela', genre: 'OPM R&B', vid: 'Iw5kg_LlGhg' },
      { title: 'Bahaghari', artist: 'Dionela', genre: 'OPM R&B', vid: 'fg_65zkb0cY' },

      { title: 'Gusto', artist: 'Zack Tabudlo & Al James', genre: 'OPM R&B', vid: 'yI8c_LYcoHI' },
      { title: 'Binibini', artist: 'Zack Tabudlo', genre: 'OPM Pop', vid: 'DhzDmhytrTI' },
      { title: 'Pano', artist: 'Zack Tabudlo', genre: 'Hugot', vid: 'xizg1-0JmiA' },
      { title: 'Give Me Your Forever', artist: 'Zack Tabudlo', genre: 'OPM Pop', vid: '5HZ9qeFjhYk' },
      { title: 'Habang Buhay', artist: 'Zack Tabudlo', genre: 'OPM Pop', vid: 'RkX3iiI317k' },

      { title: 'Tingin', artist: 'Cup of Joe & Janine Teñoso', genre: 'OPM Band', vid: 'aJakSXHZROo' },
      { title: 'Misteryoso', artist: 'Cup of Joe', genre: 'OPM Band', vid: 'GpQ63UI7mQc' },
      { title: 'Mananatili', artist: 'Cup of Joe', genre: 'OPM Band', vid: 'nL3hjXr3cFY' },
      { title: 'Multo', artist: 'Cup of Joe', genre: 'Hugot', vid: 'B33a8YkS-hU' },
      { title: 'Pahina', artist: 'Cup of Joe', genre: 'OPM Band', vid: 'QBmFohONyqg' },

      { title: 'Pasilyo', artist: 'SunKissed Lola', genre: 'OPM Band', vid: 'XToA-1dZYWA' },
      { title: 'White Toyota', artist: 'SunKissed Lola', genre: 'OPM Band', vid: 'Rif7mE3Y3vk' },
      { title: 'Paki Sabi', artist: 'SunKissed Lola', genre: 'OPM Band', vid: '6hOFULDlu6A' },
      { title: 'Makalimutan ka', artist: 'SunKissed Lola', genre: 'Hugot', vid: 'C83ksIyeAPg' },
      { title: 'Damag', artist: 'SunKissed Lola', genre: 'OPM Band', vid: 'BdpFRTbjvn4' },

      { title: 'Kathang Isip', artist: 'Ben&Ben', genre: 'Hugot', vid: 'sKa8HtWgOxk' },
      { title: 'Maybe The Night', artist: 'Ben&Ben', genre: 'OPM Band', vid: 'hJhVURhdLEg' },
      { title: 'Lifetime', artist: 'Ben&Ben', genre: 'Hugot', vid: 'Vd4E1wBRhdA' },
      { title: 'Sa Susunod Na Habang Buhay', artist: 'Ben&Ben', genre: 'Hugot', vid: 'W3CKEzGPwnc' },
      { title: 'Araw Araw', artist: 'Ben&Ben', genre: 'OPM Band', vid: 'XVhEm62Uqog' },
      { title: 'Pagtingin', artist: 'Ben&Ben', genre: 'OPM Pop', vid: 'P5ktQh3sWZk' },

      { title: 'Mundo', artist: 'IV of Spades', genre: 'OPM Band', vid: 'omFa4Yk9Fmg' },
      { title: 'Aura', artist: 'IV of Spades', genre: 'OPM Band', vid: '5yHaatld7rY' },
      { title: 'Kabisado', artist: 'IV of Spades', genre: 'OPM Band', vid: 'uyC8mS5MHkk' },
      { title: 'Come Inside Of My Heart', artist: 'IV of Spades', genre: 'OPM Pop', vid: 'HxwokFPIguU' },
      { title: 'Dulo Ng Hangganan', artist: 'IV of Spades', genre: 'OPM Band', vid: 'P7tMFlzJUMI' },

      { title: 'Palagi', artist: 'TJ Monterde', genre: 'OPM Pop', vid: 'fu9yk7gCTbc' },
      { title: 'Dating Tayo', artist: 'TJ Monterde', genre: 'Hugot', vid: 'r4f_pzRm058' },
      { title: 'Ikaw At Ako', artist: 'TJ Monterde', genre: 'OPM Pop', vid: 'mDaVK3frbSU' },
      { title: 'Tulad mo', artist: 'TJ Monterde', genre: 'OPM Pop', vid: 'DXD3eFuKR2U' },
      { title: 'Puhon', artist: 'TJ Monterde', genre: 'OPM Pop', vid: 'dwExx3Lufpk' },

      { title: "Kung 'Di Rin Lang Ikaw", artist: 'December Avenue', genre: 'Hugot', vid: 'P1pwbnzbe7g' },
      { title: 'Wala Nang Iba', artist: 'December Avenue', genre: 'Hugot', vid: 'tQ2GrVTJfQc' },
      { title: 'Huling Sandali', artist: 'December Avenue', genre: 'Hugot', vid: 'MyMmB7vnO9c' },
      { title: 'Saksi ang langit', artist: 'December Avenue', genre: 'OPM Band', vid: 'YFB_Lz7grkc' },
      { title: 'Sa Ngalan Ng Pag-Ibig', artist: 'December Avenue', genre: 'Hugot', vid: '0vhq-WblvI4' },

      { title: 'Malaya', artist: 'Moira Dela Torre', genre: 'Hugot', vid: 'UPJCS3TPQDA' },
      { title: 'PAUBAYA', artist: 'Moira Dela Torre', genre: 'Hugot', vid: 'DmVjmzOmUO4' },
      { title: 'Dito Ka Lang', artist: 'Moira Dela Torre', genre: 'Hugot', vid: 'fHjkbNW5LxA' },
      { title: 'Babalik Sayo', artist: 'Moira Dela Torre', genre: 'OPM Pop', vid: 'uPklMSpmvGs' },
      { title: 'Kumpas', artist: 'Moira Dela Torre', genre: 'OPM Pop', vid: 'c1tdyT0drGg' },
      { title: 'Before It Sinks In', artist: 'Moira Dela Torre', genre: 'Hugot', vid: 'BrXOiFAf84c' },

      { title: 'RomCom', artist: 'Rob Deniel', genre: 'OPM Pop', vid: 'wUYAUP-uPjQ' },
      { title: 'Miss miss', artist: 'Rob Deniel', genre: 'OPM Pop', vid: 'B2bnLUce6wI' },
      { title: 'Sinta', artist: 'Rob Deniel', genre: 'OPM Pop', vid: 'V5Ncu4eLJFA' },
      { title: 'Ulap', artist: 'Rob Deniel', genre: 'OPM R&B', vid: 'nXOe-p94AQI' },
      { title: 'Nandito Ako', artist: 'Rob Deniel', genre: 'Hugot', vid: 'ULBo34-UhWk' },
      { title: 'Ikaw Sana', artist: 'Rob Deniel', genre: 'Hugot', vid: 'FnG6tHuzn1M' },

      { title: 'Dilaw', artist: 'Maki', genre: 'OPM Pop', vid: 'cG_HkYeuZII' },
      { title: 'Pantropiko', artist: 'BINI', genre: 'OPM Pop', vid: 'uIt9-k3Fc5M' },
      { title: 'Pagsamo', artist: 'Arthur Nery', genre: 'OPM R&B', vid: 'KrRUxRCXpf8' },
      { title: 'Alam Mo Ba Girl', artist: 'Hev Abi', genre: 'Pinoy Hip-Hop', vid: 'zavYNAOazUs' },
      { title: 'NVMD', artist: 'Denise Julia', genre: 'OPM R&B', vid: 'VSxTJylaIok' },
      { title: 'ERE', artist: 'juan karlos', genre: 'Hugot', vid: 'K91zY5XyZLc' }
    ].map(s => ({ ...s, cover: ytThumb(s.vid) }));

    const QUOTES = [
      { text: "Sana naging exam na lang ako. Para bago mo ako i-give up, sinubukan mo man lang.", author: "Sekrett" },
      { text: "Ang sakit pala kapag yung taong ginawa mong mundo, may ibang universe na.", author: "Sekrett" },
      { text: "Minsan, kahit anong iwas mo, tatamaan at tatamaan ka pa rin. Parang pag-ibig, parang bola.", author: "Sekrett" },
      { text: "Huwag kang magalit kung nagbago ako. Alalahanin mo, tao ako, hindi rebulto.", author: "Sekrett" },
      { text: "Pinili mo siya, kaya huwag kang magtatanong kung bakit ako umalis.", author: "Sekrett" },
      { text: "Buti pa ang kalendaryo, may date. Ako, wala.", author: "Sekrett" },
      { text: "Para kang WiFi. Noong una ang lakas ng connection natin, tapos biglang nawala.", author: "Sekrett" },
      { text: "Wag kang mag-alala kung single ka. Ang mahalaga, hindi ka kabit.", author: "Sekrett" },
      { text: "Ang pag-ibig ko sa'yo ay parang holdapan. Ibibigay ko ang lahat huwag mo lang akong saktan.", author: "Sekrett" },
      { text: "Kape ka ba? Kasi kailangan kita para kabahan naman ako sa mga desisyon ko sa buhay.", author: "Sekrett" },
      { text: "Hindi naman ako humihingi ng perpektong tao. Ang gusto ko lang, yung taong kahit alam ang mga flaws ko, pipiliin pa rin ako.", author: "Sekrett" },
      { text: "Ang hirap maging option sa taong priority mo.", author: "Sekrett" },
      { text: "Nag-reply lang, in-love ka na agad? Tandaan mo, may manners lang siya, hindi feelings.", author: "Sekrett" },
      { text: "Buti pa yung kape, kaya akong ipaglaban. Eh ikaw?", author: "Sekrett" },
      { text: "Buti pa yung deadline, na-me-meet mo. Ako hindi.", author: "Sekrett" },
      { text: "Yung sahod ko parang magic. Isang kumpas lang, biglang nawawala.", author: "Sekrett" },
      { text: "Pagod na ako maging strong, gusto ko na lang maging mayaman.", author: "Sekrett" },
      { text: "Ang trabaho parang pag-ibig, kahit anong pagod mo, minsan underappreciated ka pa rin.", author: "Sekrett" },
      { text: "Hindi ka naman Google, pero nasa sa'yo ang lahat ng hinahanap ko.", author: "Sekrett" },
      { text: "Sana traffic light na lang ako. Para kahit sandali, mapatigil kita at pansinin mo ako.", author: "Sekrett" },
      { text: "Buti pa ang ATM, may balance. Ako, nawawalan na ng balance sa buhay.", author: "Sekrett" },
      { text: "Yung pagmamahal ko sa'yo parang inflation rate—pataas nang pataas.", author: "Sekrett" },
      { text: "Delete number, unfriend, unfollow. Tapos kinabukasan, i-istalk mo rin pala gamit ang dummy account.", author: "Sekrett" },
      { text: "Sana naging WiFi ka na lang. Para kahit papaano, may koneksyon pa rin tayo.", author: "Sekrett" },
      { text: "Buti pa ang gasolina, panay ang pagmamahal. Ikaw, kailan mo kaya ako mamahalin?", author: "Sekrett" },
      { text: "Yung rollback nga sa gas, sentimo lang. Ano pa kaya yung inaasahan mong pagbabago sa kanya?", author: "Sekrett" }
    ];

    const CATS = [
      { label: 'OPM R&B', query: 'OPM R&B', bg: 'linear-gradient(135deg,#8b2252,#4a102b)' },
      { label: 'Hugot & Ballad', query: 'Hugot', bg: 'linear-gradient(135deg,#4a2a8a,#231147)' },
      { label: 'OPM Band', query: 'OPM Band', bg: 'linear-gradient(135deg,#1a4a7a,#0c2440)' },
      { label: 'OPM Pop', query: 'OPM Pop', bg: 'linear-gradient(135deg,#256b45,#103823)' },
      { label: 'Acoustic Chill', query: 'OPM acoustic', bg: 'linear-gradient(135deg,#8c4a12,#472406)' },
      { label: 'Pinoy Hip-Hop', query: 'Pinoy hip hop', bg: 'linear-gradient(135deg,#0f6363,#063333)' }
    ];
