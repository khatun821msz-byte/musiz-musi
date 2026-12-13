/* Musiz Musi — Credits (website version only): a little note, a password, and a letter */
const Credits = (() => {
  const A = App;
  // The letter is stored encrypted; only the right password can open it.
  const SEALED = { salt: '7W+DwMSWLgPozR86WKTZnQ==', iv: 'gCAcGhv2v+VLDQ37', data: 'IK9bSqMDumDwZLvAG9+/uyGl2nsfIuxYAzJHvP9EQQa/hi8KKGd8my+YqIyPpWNekqcjWD5oKmmr9dpqK+BMCxwNoHD2Z/BTrM2xLyb9DQ6pxYBWXJ4J3oZ4hWd9ycQFQhho6ojImLAbdzQzFU9uQJY8KtViaKOw7ziO9cBRLafsMgh65TVUWjfWEj8UFCP1Pa8WQVTTWOFY9dgbcOmcVVQ8nrJQhK7LuCo7pX9lgiVMm7KBSlKFBGgOPHY79ItiSmx0dPhdveHi9P4PQ88N8+83rn6azCQTnJMNVaiQ07GyFjzSSRmgT5jkClnOmkIBTuC9snd/AZXCaydh/OpMwjypRGTi9bboqRDX83pzlNrxAEQ6F5cKUSUtxHcGFQFFkNrCMyovo5HCWbsoBJIu9qfiG5QjIyrUQmqAihs7wGREbKe2qgAPyKcZlsaEgf0BchHDFkgy88PhCCrmAdjOiGnx88d2C+YtW3hleZwSgsahgkdZsASJE9vkWsHNWvgltC1YMO7qEIwIa4bpaanKdQ5Bx1RtK5Wp2EZdm3YsWU1HYlkYMd/fNc3/ERRq+XFvm7kRGgbopkkhK/6yo+fQmZEq2np2/gH+hOrfUVnBohwjGCzBl/W+QrehT7w7tmI7lO0/xx7g4N/aWMfc34A+GlXbha55Gk0FPxN3jRGbkQcJSn3TjTwBFONwWoOGJ2eFDOCw/MEeXm2pm3cXFqwhgKZLp5/s4QZezdwIWoCXzZwy7lHbXwndmUQRSWevhxioZ8Ps6UNi/OHRPp9mDUKB91FmmK641xtFnpnPA3urhDziyZGeMUMGN6RoRXQSPT6w4Upcsg+r/P5AbD1hcrDTJ87yz04CQUyBfIKN8dID0BZTodGRgBTL5FItzII/tKayucy/4xU+MhIESjRRw+zyhZuV+m53q/qgQqyNPtMa0ljH2UnAN1Xj7nFLtgVDpGR9RpYtOKWk5SxHQoXj3EwmJjgBzLHQSlrD77SEk1P8BQudeiTFWyEAFsTHI4ENSN+bv4pFymugVuPyaYjjTokTcaRzp+wbjpMD5m1TnbaMVKEDm0ZRZWRnfCWloeIH3leIS9r+bVOeSNHROAmfCMOWlVj9FMAXuzr3BXTWRkS445wHrpCJ/TURvEHn2aqVhIJyUYAgtozC7EhznOSTbCh9FodfJe51rdzsd15QiknmxTlqp4WNVSuN9QbRBNRBD9F2fCcHWnvLqUE7zEJYUkMoIOJOj1tRIMI/OA3nZobAsSntdtUwksLXNt8sjCrwoYd1dkcBshB3B5HxdGTG45NDZ9mNRggkRwxodCKsJ4zcxHa0kxa+0BABjsBvFR2A3J4/NL1wGyxBQHlPcGUEIXvSwUZuUF3A69w27Z8vLpbvJ8iHcuPZQfHsxGiW7EEkCc9BexFnGqja98EFDbQvLDkL19t9J9loanNuQGKlTojb1zQa2LtNYETc/v9N+OkcmsYMDIR5/cr+bdTp1PILQO1z8xrv5trXK717d21wsCRzg40rBIyGeQzQYdcHmhFbUK02re8Rx8+0X2TiKTB+5djXPomjgMiQaP/D9sbRC9ow6hS9DuO/SjFrqJ/boqIfthBmxuhYXZbIczBWY0UeZlsSORAGt2l69NJ+90NZNG/PJ8rJugLNQwvPy0bHylmlSht9PpBbnxl4BbbkXymhZqR2qZMym4W4bKwSfRc7WFMb/x450UbWjUrLWVdvRj2IcfoTqujMO5iFNg7WzfyXN2Lxrab6coklGO4e1DkXNx5mvXLEKJF0DIxGFFvtN+I8ALdOns1MrM8B8gfxmdEFFQWJUQOjl5k504JpmR+vAMnLVEtT3j3mE4jYuFjCRV13va/Capp82eiEF2kewSMZ1Ljv69Q/w8ON0F78gyw/+s68QUnv+KnXLP+4v1reW/iZQH9c4KNjWrvq2xYCwl6wli2fk5ZGU3iR9GSXoJc9vYxzLE0uFsu3potDwDO+fovQ8iyeAKfzNfj8lE43xGAxQx8x1MUvK6n8c04GP2NGoS63p1Kp1RqwH0mDbeieGPbghLJE8RVmOxxC3+tuPdaR2Gaeq5dJ+KWhqfRbncXW+3rTgpi6PcysAiczrcLUWpqB4dQGk4+14LlhneEHdqFL9uzYl9oXfXBhKsouXCyymhEpAaISS0l/aJq+Zny0fHhwqlbQwyh9Mj8mibCf9+jr8SYU/Du9l6JSLUCeiCWFBwTnbTzknZfHT7rH/CiVBWrpLWh929qrr9X8H2/ILWBFqovDDYyCkeCFDBzutK57Rgk1uFJqk1bQn/rc2fYw9faUmpfi8zJ0c+yKNvm2B1groyS6QnjUVjxo/55vpdhIncexenP6cF/2RDS6f8jkQRdhVrAB+m9Ibb3T/E7+88m4yJ7YG9i0Uv7BUbIvLe1KMhwqY2S5RLyZ/p+Rpofq9h3MYAc/BpgVDhua8oV9SMJ+P4dAMNPjhBpPr2aRRP+M9pNSvCNl9T+PnWxxdZKMr4dWzHi1CU6K7h+eLYzMMLvgwMzgB06kYhXgYwuruKZbS0oYdSTSnDWk+LyFcLp+QZsf7N0RPO58wmbBChSniRsThRAvIrOBRgIk1/lUByHbWCq6/NuDiuGP5KzbJWvBO7hWsPdU+SG7glPMZLDvoVWqMeuy6JT+4ikWx7r0lvxNZgJp9RGsAVuwn8kHXbJD', iter: 250000 };

  /* ---------- illustrations (hand-made SVG, soft storybook style) ---------- */
  const tulip = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 Q-2 -14 0 -26" stroke="#5a9e4b" stroke-width="2.2" fill="none"/><path d="M0 -8 Q-9 -14 -10 -22 Q-3 -18 0 -12" fill="#6cb85a"/><path d="M-6 -26 Q-7 -36 -3 -38 L0 -33 L3 -38 Q7 -36 6 -26 Q0 -21 -6 -26Z" fill="${c}"/><path d="M-2 -33 Q0 -36 2 -33" stroke="#fff" stroke-opacity=".5" fill="none"/></g>`;
  const daisy = (x, y, s = 1, c = '#fff') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 V-20" stroke="#5a9e4b" stroke-width="2"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<ellipse cx="0" cy="-27" rx="2.6" ry="6" fill="${c}" transform="rotate(${a} 0 -20)"/>`).join('')}<circle cx="0" cy="-20" r="3.6" fill="#ffcf4d"/></g>`;
  const cloud = (x, y, s = 1, o = .95) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}"><ellipse cx="0" cy="0" rx="26" ry="11"/><circle cx="-10" cy="-6" r="11"/><circle cx="7" cy="-10" r="14"/><circle cx="20" cy="-3" r="9"/></g>`;
  const star = (x, y, r, d) => `<path class="cr-tw" style="animation-delay:${d}s" d="M${x} ${y - r}L${x + r * .3} ${y - r * .3}L${x + r} ${y}L${x + r * .3} ${y + r * .3}L${x} ${y + r}L${x - r * .3} ${y + r * .3}L${x - r} ${y}L${x - r * .3} ${y - r * .3}Z" fill="#fff8d6"/>`;
  const heart = (x, y, s, c = '#ff6f91', cls = '') => `<path class="${cls}" transform="translate(${x} ${y}) scale(${s})" d="M0 4 C-6 -2 -12 2 -8 8 L0 15 L8 8 C12 2 6 -2 0 4Z" fill="${c}"/>`;
  const fly = (x, y, s, c1, c2, d = 0) => `<g class="cr-fly" style="animation-delay:${d}s" transform="translate(${x} ${y}) scale(${s})"><g class="cr-flap" style="animation-delay:${d}s"><path d="M0 0 C-14 -16 -24 -4 -14 4 C-22 10 -12 18 0 4Z" fill="${c1}"/><path d="M0 0 C14 -16 24 -4 14 4 C22 10 12 18 0 4Z" fill="${c2}"/></g><rect x="-1.2" y="-6" width="2.4" height="14" rx="1.2" fill="#5b3d5e"/><path d="M0 -6 Q-3 -11 -5 -12M0 -6 Q3 -11 5 -12" stroke="#5b3d5e" stroke-width=".9" fill="none"/></g>`;

  const ART = {
    meadow: `<svg viewBox="0 0 320 180" role="img" aria-label="Sunny meadow with tulips"><defs>
      <linearGradient id="mSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd8f7"/><stop offset=".75" stop-color="#ffe3ea"/></linearGradient>
      <radialGradient id="mSun"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffe082" stop-opacity=".9"/><stop offset="1" stop-color="#ffe082" stop-opacity="0"/></radialGradient>
      <linearGradient id="mH1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8efa5"/><stop offset="1" stop-color="#8fd17a"/></linearGradient>
      <linearGradient id="mH2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9edc7e"/><stop offset="1" stop-color="#5fae57"/></linearGradient></defs>
      <rect width="320" height="180" fill="url(#mSky)"/><circle cx="248" cy="48" r="46" fill="url(#mSun)"/><circle cx="248" cy="48" r="15" fill="#fff5c4"/>
      <g class="cr-drift">${cloud(70, 42, 1)}${cloud(170, 28, .7, .85)}</g>
      <path d="M0 118 Q70 86 160 112 T320 100 V180 H0Z" fill="url(#mH1)"/><path d="M0 146 Q110 112 210 140 T320 132 V180 H0Z" fill="url(#mH2)"/>
      ${[[22, 168, '#ff8fab'], [44, 162, '#ffc2d1'], [70, 170, '#ff6f91'], [250, 166, '#ffb3c6'], [274, 160, '#ff8fab'], [298, 168, '#ffd6e0']].map(([x, y, c]) => tulip(x, y, c)).join('')}
      ${daisy(110, 172, .8)}${daisy(200, 170, .7)}${daisy(226, 176, .8)}${fly(150, 70, .8, '#ffb3c6', '#ff8fab', .4)}</svg>`,
    two: `<svg viewBox="0 0 320 190" role="img" aria-label="Two friends sitting under a blossom tree at sunset"><defs>
      <linearGradient id="tSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb4a2"/><stop offset=".55" stop-color="#ffd6c2"/><stop offset="1" stop-color="#ffe9d9"/></linearGradient>
      <linearGradient id="tHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7d98b"/><stop offset="1" stop-color="#6fb56a"/></linearGradient></defs>
      <rect width="320" height="190" fill="url(#tSky)"/><circle cx="60" cy="70" r="26" fill="#fff1c9" opacity=".9"/>${cloud(250, 40, .8, .8)}
      <path d="M0 140 Q160 104 320 140 V190 H0Z" fill="url(#tHill)"/>
      <path d="M232 140 Q236 100 230 70 M231 98 Q246 88 252 76 M230 84 Q216 74 212 62" stroke="#8a5a44" stroke-width="7" stroke-linecap="round" fill="none"/>
      <g>${[[230, 52, 30, '#f7b7c8'], [205, 64, 22, '#f9c9d6'], [255, 62, 24, '#f4a7bd'], [230, 30, 20, '#fbd3df'], [272, 78, 15, '#f7b7c8'], [192, 80, 14, '#f4a7bd']].map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')}
      ${[[214, 48], [246, 40], [258, 70], [222, 74], [238, 58], [200, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#fff" opacity=".85"/>`).join('')}</g>
      <g class="cr-petal-fall">${[[190, 100], [262, 110], [210, 120]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="1.8" fill="#f4a7bd" style="animation-delay:${i * 1.3}s"/>`).join('')}</g>
      <!-- girl -->
      <g transform="translate(140 112)">
        <path d="M-15 -2 Q-18 26 -12 32 L12 32 Q18 26 13 -2Z" fill="#3b2a3f"/>
        <path d="M-11 12 L11 12 L15 34 L-15 34Z" fill="#ff9eb5"/><path d="M-11 12 Q0 18 11 12" stroke="#fff" stroke-opacity=".5" fill="none"/>
        <rect x="-9" y="33" width="7" height="8" rx="3" fill="#ffe0c7"/><rect x="2" y="33" width="7" height="8" rx="3" fill="#ffe0c7"/>
        <circle cx="0" cy="0" r="13" fill="#ffe0c7"/>
        <path d="M-13 1 Q-14 -15 0 -15 Q14 -15 13 1 Q8 -8 0 -9 Q-7 -8 -13 1Z" fill="#3b2a3f"/>
        <path d="M-6 2 Q-4 4 -2 2 M2 2 Q4 4 6 2" stroke="#3b2a3f" stroke-width="1.4" fill="none" stroke-linecap="round"/>
        <circle cx="-7" cy="6" r="2.4" fill="#ff9eb5" opacity=".7"/><circle cx="7" cy="6" r="2.4" fill="#ff9eb5" opacity=".7"/>
        <path d="M-2 8 Q0 10 2 8" stroke="#c75b7a" stroke-width="1.2" fill="none" stroke-linecap="round"/>
        <circle cx="9" cy="-11" r="3" fill="#ff6f91"/></g>
      <!-- boy -->
      <g transform="translate(172 110)">
        <path d="M-12 12 L12 12 L15 36 L-15 36Z" fill="#7fb3e8"/>
        <rect x="-9" y="35" width="7" height="8" rx="3" fill="#5a6c8a"/><rect x="2" y="35" width="7" height="8" rx="3" fill="#5a6c8a"/>
        <circle cx="0" cy="0" r="13.5" fill="#f6d2b5"/>
        <path d="M-14 -1 Q-15 -16 0 -16 Q15 -16 14 -1 Q10 -9 4 -8 Q2 -12 -3 -8 Q-9 -9 -14 -1Z" fill="#4a3428"/>
        <path d="M-6 2 Q-4 4 -2 2 M2 2 Q4 4 6 2" stroke="#4a3428" stroke-width="1.4" fill="none" stroke-linecap="round"/>
        <circle cx="-7" cy="6" r="2.2" fill="#ff9eb5" opacity=".55"/><circle cx="7" cy="6" r="2.2" fill="#ff9eb5" opacity=".55"/>
        <path d="M-3 8 Q0 11 3 8" stroke="#a0524f" stroke-width="1.2" fill="none" stroke-linecap="round"/></g>
      ${heart(156, 74, 1, '#ff6f91', 'cr-bob')}${tulip(40, 178, '#ff8fab')}${tulip(58, 184, '#ffc2d1')}${daisy(92, 182, .7)}</svg>`,
    phone: `<svg viewBox="0 0 320 180" role="img" aria-label="A phone with a heart message"><defs>
      <linearGradient id="pBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe4ec"/><stop offset="1" stop-color="#e9ddff"/></linearGradient>
      <linearGradient id="pScr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd1dc"/><stop offset="1" stop-color="#c9b6ff"/></linearGradient></defs>
      <rect width="320" height="180" rx="0" fill="url(#pBg)"/><circle cx="60" cy="140" r="50" fill="#fff" opacity=".35"/><circle cx="270" cy="40" r="40" fill="#fff" opacity=".35"/>
      <g transform="rotate(-8 160 95)"><rect x="122" y="22" width="76" height="140" rx="16" fill="#3d2c46"/><rect x="128" y="30" width="64" height="124" rx="11" fill="url(#pScr)"/><rect x="150" y="25" width="20" height="4" rx="2" fill="#2a1e31"/>
      <rect x="133" y="54" width="54" height="22" rx="8" fill="#fff" opacity=".9"/>${heart(143, 59, .65)}<rect x="153" y="60" width="28" height="3.5" rx="1.75" fill="#d9a3b8"/><rect x="153" y="67" width="18" height="3.5" rx="1.75" fill="#e8c3d1"/>
      <rect x="133" y="82" width="46" height="18" rx="8" fill="#fff" opacity=".7"/><rect x="139" y="89" width="30" height="3.5" rx="1.75" fill="#c8b2e8"/></g>
      <g class="cr-bob"><rect x="196" y="34" width="86" height="30" rx="15" fill="#fff" stroke="#ffb3c6" stroke-width="2"/>${heart(208, 41, .8)}<text x="226" y="54" font-size="11" font-weight="700" fill="#c75b7a" font-family="system-ui">new message</text></g>
      ${star(92, 44, 7, 0)}${star(250, 120, 6, .8)}${star(70, 92, 4, 1.4)}${heart(262, 140, 1.1, '#ffb3c6', 'cr-bob')}${heart(48, 50, .9, '#c9b6ff', 'cr-bob')}
      ${daisy(30, 178, .8, '#ffd6e0')}${daisy(292, 178, .8, '#fff')}</svg>`,
    butterfly: `<svg viewBox="0 0 320 170" role="img" aria-label="Butterflies over flowers"><defs>
      <linearGradient id="bSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3f4ff"/><stop offset="1" stop-color="#fff0f5"/></linearGradient></defs>
      <rect width="320" height="170" fill="url(#bSky)"/>${cloud(250, 36, .7, .9)}${cloud(60, 30, .55, .8)}
      <path d="M40 120 C90 40 150 140 200 70 S280 60 300 30" stroke="#d9b3e6" stroke-width="1.6" stroke-dasharray="3 6" fill="none"/>
      ${fly(118, 84, 1.25, '#c9b6ff', '#a98bff', 0)}${fly(206, 66, 1, '#ffb3c6', '#ff8fab', .6)}${fly(282, 34, .8, '#ffe082', '#ffcf4d', 1.2)}
      <path d="M0 148 Q160 128 320 148 V170 H0Z" fill="#9edc7e"/>
      ${[[24, '#ff8fab'], [60, '#ffc2d1'], [96, '#c9b6ff'], [228, '#ffb3c6'], [262, '#ff6f91'], [298, '#c9b6ff']].map(([x, c], i) => tulip(x, 164 + (i % 2) * 4, c)).join('')}${daisy(140, 166, .8)}${daisy(176, 168, .9)}</svg>`,
    moon: `<svg viewBox="0 0 320 170" role="img" aria-label="Sleepy moon and stars"><defs>
      <linearGradient id="nSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2350"/><stop offset="1" stop-color="#6b4f8f"/></linearGradient>
      <radialGradient id="nGlow"><stop offset="0" stop-color="#fff6c8" stop-opacity=".55"/><stop offset="1" stop-color="#fff6c8" stop-opacity="0"/></radialGradient></defs>
      <rect width="320" height="170" fill="url(#nSky)"/><circle cx="160" cy="76" r="70" fill="url(#nGlow)"/>
      <path d="M176 36 A44 44 0 1 0 192 112 A36 36 0 1 1 176 36Z" fill="#ffeaa0"/>
      <path d="M150 74 Q154 78 158 74" stroke="#8a6a3c" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="146" cy="84" r="4" fill="#ffb3a7" opacity=".6"/><path d="M152 92 Q156 95 160 92" stroke="#8a6a3c" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      <text x="196" y="56" font-size="12" fill="#fff6c8" font-family="system-ui" class="cr-bob">z z</text>
      ${[[40, 30, 5, 0], [80, 70, 3.5, .5], [30, 120, 4, 1], [262, 36, 5, .3], [290, 92, 3.5, 1.2], [240, 130, 4, .8], [110, 24, 3, 1.6], [214, 22, 3, .2]].map(a => star(...a)).join('')}
      ${cloud(118, 122, .9, .9)}${cloud(218, 136, .7, .75)}${heart(256, 100, 1, '#ff8fab', 'cr-bob')}</svg>`,
    envelope: `<svg viewBox="0 0 240 180" role="img" aria-label="A sealed love letter"><defs>
      <linearGradient id="eBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe4ec"/><stop offset="1" stop-color="#ffc9d9"/></linearGradient></defs>
      <g class="cr-bob"><rect x="40" y="58" width="160" height="104" rx="12" fill="url(#eBody)" stroke="#f4a7bd" stroke-width="2"/>
      <path d="M40 160 L104 112 M200 160 L136 112" stroke="#f4a7bd" stroke-width="2" fill="none"/>
      <path d="M42 62 L120 118 L198 62" fill="#ffd6e2" stroke="#f4a7bd" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="120" cy="114" r="16" fill="#e8577e"/>${heart(120, 105, 1.05, '#fff')}</g>
      ${heart(52, 34, 1.1, '#ff8fab', 'cr-rise')}${heart(184, 26, .9, '#c9b6ff', 'cr-rise')}${heart(204, 60, .7, '#ffb3c6', 'cr-rise')}${star(30, 80, 5, .4)}${star(214, 108, 4, 1)}</svg>`,
  };

  /* ---------- the screens ---------- */
  const INTRO = [
    'Some people enter our lives so quietly that we don\'t even realise when they become a part of our everyday thoughts. 🌷 It\'s beautiful how one person can make you smile without even being around, how a simple notification can brighten your entire day, and how a small conversation can make ordinary moments feel special. 🥹❤️',
    'Sometimes, you find yourself waiting for their messages, remembering little things they said, and smiling for no particular reason. ✨ The best part is, they don\'t even have to do anything special. Just being themselves is enough to make someone\'s world a little brighter. 🦋',
  ];
  let root = null;
  function petals(n = 16) {
    const e = ['🌸', '💗', '🌷', '✨', '🤍', '🦋'];
    return `<div class="cr-petals" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<span style="left:${(i * 61) % 100}%;animation-delay:${(i * 1.7) % 12}s;animation-duration:${10 + (i * 7) % 9}s;font-size:${14 + (i * 5) % 12}px">${e[i % e.length]}</span>`).join('')}</div>`;
  }
  function open() {
    if (root) return;
    if (!document.getElementById('crFont')) { const l = document.createElement('link'); l.id = 'crFont'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Quicksand:wght@500;600;700&display=swap'; document.head.appendChild(l); }
    root = document.createElement('section'); root.className = 'cr'; root.setAttribute('aria-label', 'Credits');
    document.body.appendChild(root);
    A.pushOverlay('credits', () => { root?.remove(); root = null; });
    intro();
  }
  const close = () => A.popOverlay('credits');
  const top = (extra = '') => `<div class="cr-top"><button class="cr-x" data-cr="close" aria-label="Close">✕</button>${extra}</div>`;
  function show(html) { root.innerHTML = petals() + html; root.scrollTop = 0; root.onclick = onClick; }
  function intro() {
    show(`${top()}<div class="cr-page"><div class="cr-art">${ART.meadow}</div>
      <div class="cr-card cr-glow">${INTRO.map(p => `<p>${p}</p>`).join('')}</div>
      <div class="cr-ask"><h2>wanna know more? 🥺</h2><div class="cr-btns"><button class="cr-btn yes" data-cr="yes">Yes 💖</button><button class="cr-btn no" data-cr="no">No</button></div></div></div>`);
  }
  function gate() {
    show(`${top('<button class="cr-accept" data-cr="accept">Accept 💌</button>')}<div class="cr-page cr-center"><div class="cr-art small">${ART.envelope}</div>
      <h2 class="cr-hand">Something special is waiting for you</h2><p class="cr-soft">Tap <b>Accept</b> in the corner to open it 🌷</p>
      <div class="cr-pass" id="crPass" hidden><label for="crPw">Enter the password 🔐</label>
        <div class="cr-pw"><input id="crPw" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Password"><button class="cr-eye" data-cr="eye" aria-label="Show password">👁</button></div>
        <button class="cr-btn yes" data-cr="unlock">Open 💌</button><p class="cr-err" id="crErr" aria-live="polite"></p></div></div>`);
  }
  async function unlock() {
    const pw = root.querySelector('#crPw').value, err = root.querySelector('#crErr');
    if (!pw) { err.textContent = 'Type the password first 🙈'; return; }
    err.textContent = 'Opening… 💗';
    try {
      const b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
      const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b(SEALED.salt), iterations: SEALED.iter, hash: 'SHA-256' },
        await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const html = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b(SEALED.iv) }, key, b(SEALED.data)));
      letter(html);
    } catch (e) {
      err.textContent = 'Not quite… try again 🙈';
      const box = root.querySelector('#crPass'); box.classList.remove('cr-shake'); void box.offsetWidth; box.classList.add('cr-shake');
    }
  }
  function letter(html) {
    const body = html.replace(/\[\[(\w+)\]\]/g, (_, k) => ART[k] ? `<div class="cr-art in">${ART[k]}</div>` : '');
    show(`${top()}<div class="cr-page"><article class="cr-letter">${body}</article><p class="cr-end">🤍</p></div>`);
    root.querySelectorAll('.cr-letter > *').forEach((el, i) => { el.style.animationDelay = (i * 0.12) + 's'; el.classList.add('cr-in'); });
  }
  function onClick(e) {
    const b = e.target.closest('[data-cr]'); if (!b) return;
    const k = b.dataset.cr;
    if (k === 'close') close();
    if (k === 'yes') gate();
    if (k === 'no') { const a = root.querySelector('.cr-ask'); a.innerHTML = '<h2>Okay… maybe another day 🌷</h2>'; setTimeout(close, 1600); }
    if (k === 'accept') { const p = root.querySelector('#crPass'); p.hidden = false; b.hidden = true; setTimeout(() => root.querySelector('#crPw').focus(), 60); root.querySelector('#crPw').onkeydown = ev => { if (ev.key === 'Enter') unlock(); }; }
    if (k === 'eye') { const i = root.querySelector('#crPw'); i.type = i.type === 'password' ? 'text' : 'password'; }
    if (k === 'unlock') unlock();
  }
  return { open };
})();
