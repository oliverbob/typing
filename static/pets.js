/* Realistic-style SVG pet sprites — no emoji.
   window.petSpriteSvg(speciesId, stage) -> inline SVG string.
   stage 0 = egg, 1-4 = baby/juvenile forms, 5 = adult form. */
(function () {
    function eyes(x1, x2, y, r, pupil) {
        return '<circle cx="' + x1 + '" cy="' + y + '" r="' + r0(r) + '" fill="' + (pupil || '#2d2a26') + '"/>' +
               '<circle cx="' + x2 + '" cy="' + y + '" r="' + r0(r) + '" fill="' + (pupil || '#2d2a26') + '"/>' +
               '<circle cx="' + (x1 + r * 0.35) + '" cy="' + (y - r * 0.35) + '" r="' + (r * 0.3) + '" fill="#fff" opacity=".85"/>' +
               '<circle cx="' + (x2 + r * 0.35) + '" cy="' + (y - r * 0.35) + '" r="' + (r * 0.3) + '" fill="#fff" opacity=".85"/>';
    }
    function r0(r) { return r; }
    function nose(x, y, color) {
        return '<path d="M ' + (x - 4) + ' ' + y + ' L ' + (x + 4) + ' ' + y + ' L ' + x + ' ' + (y + 4) + ' Z" fill="' + (color || '#3b3330') + '"/>';
    }
    function mouth(x, y, color) {
        return '<path d="M' + (x - 4) + ' ' + y + ' Q' + x + ' ' + (y + 3) + ' ' + (x + 4) + ' ' + y + '" stroke="' + (color || '#3b3330') + '" stroke-width="1.5" fill="none" stroke-linecap="round"/>';
    }

    var SPRITES = {
        penguin: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="pgbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#4a5568"/><stop offset="100%" stop-color="#2d3748"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="58" rx="22" ry="26" fill="url(#pgbf)"/>' +
                '<ellipse cx="50" cy="64" rx="14" ry="18" fill="#f7f4ec"/>' +
                '<circle cx="50" cy="34" r="16" fill="#2d3748"/>' +
                '<ellipse cx="50" cy="38" rx="10" ry="8" fill="#f7f4ec"/>' +
                eyes(44, 56, 33, 3) + '<path d="M46 41 L50 46 L54 41 Z" fill="#f6ad3a"/>' +
                '<path d="M28 62 Q24 72 30 78 Z" fill="#2d3748"/><path d="M72 62 Q76 72 70 78 Z" fill="#2d3748"/>' +
                '<ellipse cx="42" cy="86" rx="7" ry="3.5" fill="#f6ad3a"/><ellipse cx="58" cy="86" rx="7" ry="3.5" fill="#f6ad3a"/>' +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<ellipse cx="52" cy="60" rx="26" ry="30" fill="#232b38"/>' +
                '<ellipse cx="52" cy="66" rx="16" ry="21" fill="#fdf8ee"/>' +
                '<circle cx="52" cy="28" r="17" fill="#232b38"/>' +
                '<ellipse cx="52" cy="32" rx="11" ry="9" fill="#fdf8ee"/>' +
                eyes(46, 58, 27, 3.2) + '<path d="M47 36 L52 42 L57 36 Z" fill="#f6ad3a"/>' +
                '<path d="M26 64 Q20 76 28 84 Z" fill="#232b38"/><path d="M78 64 Q84 76 76 84 Z" fill="#232b38"/>' +
                '<ellipse cx="43" cy="90" rx="8" ry="4" fill="#f6ad3a"/><ellipse cx="61" cy="90" rx="8" ry="4" fill="#f6ad3a"/>' +
                '</svg>'
        },
        owl: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="owlbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#a58258"/><stop offset="100%" stop-color="#7a5c38"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="56" rx="23" ry="27" fill="url(#owlbf)"/>' +
                '<path d="M32 30 L28 16 L42 24 Z" fill="#7a5c38"/><path d="M68 30 L72 16 L58 24 Z" fill="#7a5c38"/>' +
                '<ellipse cx="50" cy="66" rx="14" ry="15" fill="#e8d8b8"/>' +
                '<circle cx="41" cy="40" r="9" fill="#f7ecd8"/><circle cx="59" cy="40" r="9" fill="#f7ecd8"/>' +
                eyes(41, 59, 40, 4.5, '#3a2a18') + '<path d="M47 48 L50 53 L53 48 Z" fill="#e8a23a"/>' +
                '<path d="M30 58 Q24 68 30 76 M70 58 Q76 68 70 76" stroke="#8a6a44" stroke-width="4" fill="none" stroke-linecap="round"/>' +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<ellipse cx="52" cy="58" rx="27" ry="31" fill="#5a4630"/>' +
                '<ellipse cx="52" cy="68" rx="17" ry="19" fill="#d8c49a"/>' +
                '<path d="M31 30 L26 14 L43 23 Z" fill="#5a4630"/><path d="M73 30 L78 14 L61 23 Z" fill="#5a4630"/>' +
                '<circle cx="41" cy="38" r="10" fill="#efe0c0"/><circle cx="63" cy="38" r="10" fill="#efe0c0"/>' +
                eyes(41, 63, 38, 5, '#2a1c0c') + '<path d="M48 46 L52 52 L56 46 Z" fill="#d88a2a"/>' +
                '<path d="M30 60 Q22 72 30 82 M74 60 Q82 72 74 82" stroke="#6a5438" stroke-width="5" fill="none" stroke-linecap="round"/>' +
                '</svg>'
        },
        monkey: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="mkbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#a8794a"/><stop offset="100%" stop-color="#7a5230"/></radialGradient></defs>' +
                '<path d="M28 52 Q10 44 16 62" stroke="#7a5230" stroke-width="5" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="50" cy="64" rx="20" ry="20" fill="url(#mkbf)"/>' +
                '<circle cx="50" cy="38" r="20" fill="#8a6238"/>' +
                '<circle cx="30" cy="36" r="7" fill="#8a6238"/><circle cx="70" cy="36" r="7" fill="#8a6238"/>' +
                '<circle cx="30" cy="36" r="4" fill="#e8c8a0"/><circle cx="70" cy="36" r="4" fill="#e8c8a0"/>' +
                '<ellipse cx="50" cy="45" rx="13" ry="10" fill="#f0d8b0"/>' +
                eyes(43, 57, 37, 3.5) + nose(50, 45, '#5a3a1a') + mouth(50, 50) +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<path d="M26 54 Q6 46 12 66 Q14 72 22 68" stroke="#6a4826" stroke-width="6" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="54" cy="64" rx="22" ry="22" fill="#7a5430"/>' +
                '<circle cx="54" cy="36" r="21" fill="#8a6238"/>' +
                '<circle cx="32" cy="34" r="8" fill="#8a6238"/><circle cx="76" cy="34" r="8" fill="#8a6238"/>' +
                '<circle cx="32" cy="34" r="4.5" fill="#e8c8a0"/><circle cx="76" cy="34" r="4.5" fill="#e8c8a0"/>' +
                '<ellipse cx="54" cy="44" rx="14" ry="11" fill="#f0d8b0"/>' +
                eyes(47, 61, 35, 3.8) + nose(54, 43, '#5a3a1a') + mouth(54, 49) +
                '</svg>'
        },
        lion: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="lionbf" cx="50%" cy="40%" r="70%"><stop offset="0%" stop-color="#f5c86a"/><stop offset="100%" stop-color="#d89a3a"/></radialGradient></defs>' +
                '<circle cx="50" cy="46" r="26" fill="#c87a2a" opacity=".55"/>' +
                '<circle cx="50" cy="46" r="21" fill="url(#lionbf)"/>' +
                '<circle cx="36" cy="30" r="6" fill="#e8b05a"/><circle cx="64" cy="30" r="6" fill="#e8b05a"/>' +
                '<ellipse cx="50" cy="54" rx="12" ry="9" fill="#f8e8c8"/>' +
                eyes(43, 57, 43, 3.6) + nose(50, 50, '#8a5a2a') + mouth(50, 56) +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<ellipse cx="55" cy="70" rx="28" ry="17" fill="#d89a3a"/>' +
                '<path d="M30 58 Q44 40 55 42 Q66 40 80 58 Q70 66 55 66 Q40 66 30 58 Z" fill="#b86a1a"/>' +
                '<circle cx="55" cy="38" r="23" fill="#d89a3a"/>' +
                '<path d="M55 12 Q40 14 34 28 Q30 40 36 50 Q44 42 55 42 Q66 42 74 50 Q80 40 76 28 Q70 14 55 12 Z" fill="#c87a2a"/>' +
                '<ellipse cx="55" cy="47" rx="11" ry="8" fill="#f8e8c8"/>' +
                eyes(47, 63, 36, 3.8) + nose(55, 44, '#8a4a2a') + mouth(55, 51) +
                '</svg>'
        },
        tiger: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="tgf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#f5a03a"/><stop offset="100%" stop-color="#d87818"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="70" rx="22" ry="18" fill="#e08a24"/>' +
                '<path d="M30 28 L34 14 L44 26 Z" fill="#d87818"/><path d="M70 28 L66 14 L56 26 Z" fill="#d87818"/>' +
                '<circle cx="50" cy="44" r="22" fill="url(#tgf)"/>' +
                '<path d="M34 32 Q38 36 36 42 M66 32 Q62 36 64 42 M44 24 Q46 29 44 33 M56 24 Q54 29 56 33" stroke="#3a2a1a" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="50" cy="53" rx="12" ry="8" fill="#f8f0e0"/>' +
                eyes(43, 57, 41, 3.8) + nose(50, 48, '#5a2a1a') + mouth(50, 55) +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<ellipse cx="55" cy="68" rx="30" ry="18" fill="#e08a24"/>' +
                '<path d="M36 60 Q40 64 38 72 M52 58 Q54 63 52 70 M68 60 Q66 65 68 72" stroke="#3a2a1a" stroke-width="3" fill="none" stroke-linecap="round"/>' +
                '<path d="M25 58 Q44 42 55 44 Q66 42 85 58" stroke="#3a2a1a" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>' +
                '<circle cx="55" cy="38" r="22" fill="#f09a30"/>' +
                '<path d="M38 24 Q42 30 40 36 M72 24 Q68 30 70 36 M50 18 Q52 24 50 28 M60 18 Q58 24 60 28" stroke="#3a2a1a" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="55" cy="47" rx="11" ry="8" fill="#f8f0e0"/>' +
                eyes(47, 63, 36, 3.8) + nose(55, 44, '#5a2a1a') + mouth(55, 51) +
                '</svg>'
        },
        wolf: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="wlfb" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#9aa4ae"/><stop offset="100%" stop-color="#6e7a85"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="72" rx="22" ry="17" fill="#7a8692"/>' +
                '<path d="M32 30 L26 12 L44 24 Z" fill="#6e7a85"/><path d="M68 30 L74 12 L56 24 Z" fill="#6e7a85"/>' +
                '<path d="M33 27 L29 15 L41 23 Z" fill="#3a4048"/><path d="M67 27 L71 15 L59 23 Z" fill="#3a4048"/>' +
                '<circle cx="50" cy="44" r="22" fill="url(#wlfb)"/>' +
                '<ellipse cx="50" cy="54" rx="12" ry="9" fill="#d8dce0"/>' +
                eyes(43, 57, 40, 3.8, '#e8c840') + nose(50, 49, '#2a2e34') + mouth(50, 56) +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<ellipse cx="55" cy="70" rx="30" ry="18" fill="#6e7a85"/>' +
                '<path d="M25 60 Q12 52 14 40 Q22 46 30 52 Z" fill="#5a6672"/>' +
                '<path d="M34 26 L26 8 L46 20 Z" fill="#5a6672"/><path d="M76 26 L84 8 L64 20 Z" fill="#5a6672"/>' +
                '<circle cx="55" cy="38" r="22" fill="#7a8692"/>' +
                '<ellipse cx="55" cy="48" rx="12" ry="9" fill="#e0e4e8"/>' +
                eyes(47, 63, 36, 3.8, '#f0d040') + nose(55, 44, '#22262c') + mouth(55, 52) +
                '</svg>'
        },

        cat: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="catbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#f7b267"/><stop offset="100%" stop-color="#e08e3c"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="76" rx="25" ry="18" fill="#e89a4a"/>' +
                '<path d="M28 30 L34 12 L44 26 Z" fill="#e08e3c"/><path d="M30 27 L34 16 L41 25 Z" fill="#f7c8c8"/>' +
                '<path d="M72 30 L66 12 L56 26 Z" fill="#e89a4a"/><path d="M70 27 L66 16 L59 25 Z" fill="#f7c8c8"/>' +
                '<circle cx="50" cy="42" r="24" fill="#e89a4a"/>' +
                '<ellipse cx="50" cy="52" rx="12" ry="8" fill="#fbe3c4"/>' +
                eyes(41, 59, 38, 4) + mouth(50, 48) + nose(50, 43) +
                '<path d="M20 46 L36 48 M20 54 L36 53 M80 46 L64 48 M80 54 L64 53" stroke="#d9c9b8" stroke-width="1.2" stroke-linecap="round"/>' +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><linearGradient id="cattg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f39c3d"/><stop offset="100%" stop-color="#d97716"/></linearGradient></defs>' +
                '<ellipse cx="55" cy="70" rx="30" ry="20" fill="#d97716"/>' +
                '<path d="M25 60 Q10 48 18 36" stroke="#d97716" stroke-width="7" fill="none" stroke-linecap="round"/>' +
                '<path d="M32 28 L38 12 L47 24 Z" fill="#d97716"/><path d="M78 28 L72 12 L63 24 Z" fill="#d97716"/>' +
                '<circle cx="55" cy="40" r="23" fill="#d97716"/>' +
                '<path d="M42 21 L45 30 M55 17 L55 26 M68 21 L65 30" stroke="#7a4a12" stroke-width="3" stroke-linecap="round"/>' +
                '<path d="M33 42 L42 45 M77 42 L68 45 M32 51 L42 50 M78 51 L68 50" stroke="#7a4a12" stroke-width="2.5" stroke-linecap="round"/>' +
                '<ellipse cx="55" cy="49" rx="11" ry="7" fill="#fbe3c4"/>' +
                eyes(47, 63, 37, 4, '#3d6b2f') + mouth(55, 47) + nose(55, 44, '#8a5a2a') +
                '</svg>'
        },
        bunny: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="bunbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#fdfdfd"/><stop offset="100%" stop-color="#d9d4ce"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="76" rx="23" ry="17" fill="#e0dbd4"/>' +
                '<ellipse cx="40" cy="26" rx="8" ry="20" fill="#e0dbd4" transform="rotate(-8 40 26)"/><ellipse cx="40" cy="27" rx="4" ry="14" fill="#f7c8c8" transform="rotate(-8 40 27)"/>' +
                '<ellipse cx="60" cy="26" rx="8" ry="20" fill="#e0dbd4" transform="rotate(8 60 26)"/><ellipse cx="60" cy="27" rx="4" ry="14" fill="#f7c8c8" transform="rotate(8 60 27)"/>' +
                '<circle cx="50" cy="52" r="21" fill="#e8e4de"/>' +
                eyes(42, 58, 49, 3.6) + mouth(50, 60) + nose(50, 55, '#e08a8a') +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="bunaf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#e8e4f5"/><stop offset="100%" stop-color="#b8b0d8"/></radialGradient></defs>' +
                '<ellipse cx="52" cy="70" rx="27" ry="18" fill="#c8bce0"/>' +
                '<ellipse cx="42" cy="24" rx="7" ry="22" fill="#c8bce0" transform="rotate(-10 42 24)"/><ellipse cx="42" cy="25" rx="3.5" ry="15" fill="#d8c8e8" transform="rotate(-10 42 25)"/>' +
                '<ellipse cx="62" cy="24" rx="7" ry="22" fill="#c8bce0" transform="rotate(10 62 24)"/><ellipse cx="62" cy="25" rx="3.5" ry="15" fill="#d8c8e8" transform="rotate(10 62 25)"/>' +
                '<circle cx="52" cy="50" r="20" fill="#d0c4e8"/>' +
                eyes(44, 60, 47, 3.8, '#5a4a7a') + mouth(52, 58) + nose(52, 53, '#b08ab0') +
                '<path d="M30 14 L33 20 L27 20 Z" fill="#ffd75e" opacity=".9"/>' +
                '</svg>'
        },
        dog: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="dgbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#e8c49a"/><stop offset="100%" stop-color="#c49a6c"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="76" rx="24" ry="17" fill="#c49a6c"/>' +
                '<path d="M28 32 Q20 52 30 56 Q36 50 34 36 Z" fill="#8a6242"/>' +
                '<path d="M72 32 Q80 52 70 56 Q64 50 66 36 Z" fill="#8a6242"/>' +
                '<circle cx="50" cy="44" r="22" fill="#c49a6c"/>' +
                '<ellipse cx="50" cy="53" rx="12" ry="9" fill="#f2e0c8"/>' +
                eyes(42, 58, 40, 4) + nose(50, 49) + mouth(50, 57) +
                '<ellipse cx="50" cy="61" rx="3.5" ry="4.5" fill="#e88a8a"/>' +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><linearGradient id="wfg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#9aa4ae"/><stop offset="100%" stop-color="#6e7a85"/></linearGradient></defs>' +
                '<ellipse cx="55" cy="70" rx="30" ry="18" fill="#7a8692"/>' +
                '<path d="M25 58 Q12 48 16 38" stroke="#6e7a85" stroke-width="6" fill="none" stroke-linecap="round"/>' +
                '<path d="M34 24 L30 10 L44 18 Z" fill="#5a6672"/><path d="M76 24 L80 10 L66 18 Z" fill="#5a6672"/>' +
                '<circle cx="55" cy="38" r="22" fill="#7a8692"/>' +
                '<path d="M55 14 L60 22 L50 22 Z" fill="#e8ecef"/>' +
                '<ellipse cx="55" cy="48" rx="10" ry="8" fill="#e8ecef"/>' +
                eyes(47, 63, 36, 3.8, '#7a5a2a') + nose(55, 44) + mouth(55, 52) +
                '</svg>'
        },
        fox: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="fxbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#f78e3d"/><stop offset="100%" stop-color="#d96a1a"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="76" rx="24" ry="17" fill="#d96a1a"/>' +
                '<path d="M28 30 L24 12 L42 24 Z" fill="#d96a1a"/><path d="M29 27 L27 16 L38 24 Z" fill="#3b2a20"/>' +
                '<path d="M72 30 L76 12 L58 24 Z" fill="#d96a1a"/><path d="M71 27 L73 16 L62 24 Z" fill="#3b2a20"/>' +
                '<circle cx="50" cy="44" r="22" fill="#e07a2a"/>' +
                '<ellipse cx="50" cy="53" rx="11" ry="8" fill="#fff5ea"/>' +
                eyes(42, 58, 40, 4, '#5a3a1a') + mouth(50, 55) + nose(50, 49, '#3b2a20') +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><linearGradient id="arxg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5f5f5"/><stop offset="100%" stop-color="#c8ccd2"/></linearGradient></defs>' +
                '<ellipse cx="55" cy="70" rx="30" ry="17" fill="#dde0e5"/>' +
                '<path d="M24 58 Q6 50 12 34" stroke="#d8dce0" stroke-width="9" fill="none" stroke-linecap="round"/>' +
                '<path d="M34 26 L30 12 L46 20 Z" fill="#c8ccd2"/><path d="M76 26 L80 12 L64 20 Z" fill="#c8ccd2"/>' +
                '<circle cx="55" cy="38" r="22" fill="#e8eaee"/>' +
                '<ellipse cx="55" cy="48" rx="10" ry="8" fill="#ffffff"/>' +
                eyes(47, 63, 36, 3.8, '#3a5a8a') + nose(55, 44, '#3b3330') + mouth(55, 52) +
                '</svg>'
        },
        panda: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<ellipse cx="50" cy="76" rx="24" ry="17" fill="#f0f0f0"/>' +
                '<circle cx="30" cy="30" r="10" fill="#2a2a2a"/><circle cx="70" cy="30" r="10" fill="#2a2a2a"/>' +
                '<circle cx="50" cy="46" r="21" fill="#f5f5f5" stroke="#2a2a2a" stroke-width="2"/>' +
                '<ellipse cx="42" cy="43" rx="6" ry="7" fill="#2a2a2a"/><ellipse cx="58" cy="43" rx="6" ry="7" fill="#2a2a2a"/>' +
                '<circle cx="43" cy="42" r="2.4" fill="#fff"/><circle cx="57" cy="42" r="2.4" fill="#fff"/>' +
                nose(50, 50) + mouth(50, 57) +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><linearGradient id="gpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffd970"/><stop offset="100%" stop-color="#e0a828"/></linearGradient></defs>' +
                '<ellipse cx="55" cy="70" rx="30" ry="19" fill="#e0a828"/>' +
                '<circle cx="34" cy="26" r="9" fill="#8a5a1a"/><circle cx="76" cy="26" r="9" fill="#8a5a1a"/>' +
                '<circle cx="55" cy="40" r="23" fill="#e8b838"/>' +
                '<ellipse cx="46" cy="37" rx="7" ry="8" fill="#8a5a1a"/><ellipse cx="64" cy="37" rx="7" ry="8" fill="#8a5a1a"/>' +
                '<circle cx="47" cy="36" r="2.6" fill="#fff"/><circle cx="63" cy="36" r="2.6" fill="#fff"/>' +
                nose(55, 44, '#3b2a1a') + mouth(55, 51) +
                '</svg>'
        },
        unicorn: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="unbf" cx="50%" cy="35%" r="80%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#e8d8f5"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="76" rx="24" ry="17" fill="#efe6f8"/>' +
                '<path d="M50 8 L56 30 L44 30 Z" fill="#ffd75e"/>' +
                '<path d="M32 26 Q28 14 38 18 Z" fill="#f5b8d8"/><path d="M68 26 Q72 14 62 18 Z" fill="#f5b8d8"/>' +
                '<circle cx="50" cy="44" r="22" fill="#f5eefa"/>' +
                '<path d="M30 34 Q34 22 46 24 Q38 30 36 38 Z" fill="#f5b8d8"/><path d="M70 34 Q66 22 54 24 Q62 30 64 38 Z" fill="#b8d8f5"/>' +
                eyes(42, 58, 41, 4, '#6a4a9a') + mouth(50, 52) +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><linearGradient id="mg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="50%" stop-color="#e0d0ff"/><stop offset="100%" stop-color="#c8e8ff"/></linearGradient></defs>' +
                '<ellipse cx="55" cy="70" rx="30" ry="18" fill="#e0d4f8"/>' +
                '<path d="M25 58 Q40 42 20 32" stroke="#c8a8f0" stroke-width="8" fill="none" stroke-linecap="round"/>' +
                '<path d="M55 6 L61 28 L49 28 Z" fill="#ffd75e"/>' +
                '<path d="M36 22 Q32 10 44 16 Z" fill="#f5b8d8"/><path d="M74 22 Q78 10 66 16 Z" fill="#f5b8d8"/>' +
                '<circle cx="55" cy="38" r="22" fill="#ece2fa"/>' +
                '<path d="M35 28 Q40 16 52 20 Q42 26 41 34 Z" fill="#b8a8f0"/>' +
                eyes(47, 63, 36, 4, '#7a4ab8') + mouth(55, 47) +
                '</svg>'
        },
        dragon: {
            baby: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><radialGradient id="drbf" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#ff8a5c"/><stop offset="100%" stop-color="#d94a2a"/></radialGradient></defs>' +
                '<ellipse cx="50" cy="76" rx="24" ry="17" fill="#d94a2a"/>' +
                '<path d="M30 26 L24 12 L38 20 Z" fill="#ffd75e"/><path d="M70 26 L76 12 L62 20 Z" fill="#ffd75e"/>' +
                '<path d="M18 58 Q6 50 10 40 L22 50 Z" fill="#b83a1a"/>' +
                '<circle cx="50" cy="44" r="22" fill="#e05a32"/>' +
                '<ellipse cx="50" cy="52" rx="11" ry="8" fill="#ffe0b8"/>' +
                eyes(42, 58, 40, 4, '#8a4a1a') + mouth(50, 54) +
                '<path d="M44 62 Q46 66 44 68 M56 62 Q58 66 56 68" stroke="#ffb03a" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>' +
                '</svg>',
            adult: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
                '<defs><linearGradient id="drg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e04a2a"/><stop offset="100%" stop-color="#8a1a0a"/></linearGradient></defs>' +
                '<ellipse cx="55" cy="70" rx="32" ry="19" fill="#b83a1a"/>' +
                '<path d="M40 54 Q30 34 44 28 L52 46 Z" fill="#8a2a10"/>' +
                '<path d="M70 54 Q80 34 66 28 L58 46 Z" fill="#8a2a10"/>' +
                '<path d="M23 60 Q8 52 12 40" stroke="#8a1a0a" stroke-width="7" fill="none" stroke-linecap="round"/>' +
                '<path d="M38 20 L32 6 L48 16 Z" fill="#ffd75e"/><path d="M72 20 L78 6 L62 16 Z" fill="#ffd75e"/>' +
                '<circle cx="55" cy="36" r="20" fill="#c84a24"/>' +
                '<ellipse cx="55" cy="45" rx="10" ry="7" fill="#ffd8b0"/>' +
                eyes(48, 62, 33, 3.8, '#ffd75e') + mouth(55, 49) +
                '<path d="M48 52 Q50 58 48 61 M62 52 Q60 58 62 61" stroke="#ff9a3a" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".85"/>' +
                '</svg>'
        }
    };

    var EGG = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="egg" cx="40%" cy="30%" r="80%"><stop offset="0%" stop-color="#fff8ea"/><stop offset="100%" stop-color="#e0d4b4"/></radialGradient></defs>' +
        '<path d="M50 14 Q76 44 76 66 A26 24 0 1 1 24 66 Q24 44 50 14 Z" fill="url(#egg)"/>' +
        '<path d="M36 58 L42 62 L48 56 L54 62 L54 62 L60 56 L66 60" stroke="#c8a878" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
        '<circle cx="42" cy="42" r="3" fill="#e0c8a0"/><circle cx="58" cy="36" r="2.5" fill="#e0c8a0"/><circle cx="52" cy="50" r="2" fill="#e0c8a0"/>' +
        '</svg>';

    window.petSpriteSvg = function (speciesId, stage) {
        var set = SPRITES[speciesId];
        if (!set) return '';
        if (stage <= 0) return EGG;
        return stage >= 5 ? set.adult : set.baby;
    };
})();
