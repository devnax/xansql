const XANSQL_LOGO_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAABQPSURBVHhe7VsJdFRVmk5P9/Rod09qyUIWEgLIIqLZKgtJ2BdRFqXBlRa6PT0t06enW51p5jg9c1pFIElVpVKpJFWpfUlCEkBQhJCtKntAUIFUNpIQFqNDTzvaivYMbXPn/++799WrEJsEbUc93HO+c/d37/fd/977v1enQm6FW+FWuBW+jEAI+c4oId9r+O9hWfU7ZyMcl/1RBedPRCMw7X53KPK1C2cUp9599/vYlnX76geY7N/mnj02ddvZVzI39+3ftLG3+pl1fZXae/1uz0q/8/CyHmfHEr/Dv7jbOrzYbxtd5Lf+bpHf9sGiHttHC7utVxBLeuwfLem2/WFRt+2/lvjto4u77cPL/c5uQPtKv/vQar/bvba3QrOxf+8zW/oObnpq4FC69mJn7P+LUOp33pi2dfjVjev7qnJX9ZTXLYHJZp8xf5LZbyMZIy6SftFDVBfdJOWCi6SOOEjyOTtJHLKRlEELSRkwk+T+MpLUV0aSASmA1F6GPjNJ7TcTVb+FqM5aiWrQRlTnHCTtvIukwfPSLrlJ5iUPyRrxkOx+O8nptn4MIg6t6vUc3dBfvevHg688UDh6Mp5N84sNvx3xzd00sO/fV/S7O7P91j9mnXeTdJhMKkwwacBCEnuM5J7uUpJ4ppQknykhyadLSRJNB+IUCXg+tdsYBNUZiBHQH+MUeCbtcxrSmGd9k/1GktxrIilnQazzDpL5djnJhjnl9Ng+WTlQ3vHw4L7ndr3dOptN/+bD9tOH714zVFWT0++4mjlaTpKHbSSpFwZnBDhBDilRnufg7Xl9EKRCQF4QINA3FQSggmBbqOP9UqlArNwPbcGiVCN2kj1aSRb2Oa6uGaqu2d5TexejM7mwtbvm0aVnPX9MfdtNEhnpYFKw0iyNKyWWY1rMozWUSETCdAmdcHD/6wXgq0/FkJDmoP2kkDyDzgcsJH3UQ5YNeT7e4q/exGhNLPxm8Ggc7LFPk2DFORlOQpz0GCBRWgftA4QF4NYQge2AkPgcShSJC+TxWaIVcGBbJgjvR/sChH7MCjDPRFB1mwAQwxmU0237n19fqI9h9G4cnu0/Ojdr0EXuwYOKKsotQBhIOgGEVBhKGCadBESRrCgClGGexqyM95eCkkdAu5RTJUEiYD0KnYJgedoO0xCjsCiGQB5wBs4Jv4lkDTrIPwwczGD0JhYe9FfuXDhaRZKGrEGTHgtOemzMydJ22J+B5hlwwpw0J8H3uEicg7ehQGsTRBAFYGkVnBd4mKowjwvWAwLArfGzvoMqRm3i4YmefU8sPus5l3GpnKTAlZYI+0owYwlgIty8kTxOBGMsl5Kl5NnKYT3dMmKerSi0QQQRZxDFAWA/FFhoCyRpObMWIC0VKxUFGLhJATD4/Zd/sHno5a2rBzxHF/TaPkm/AHcy3vOwt+idDlcg3Z+4VXBQPDPYOcCtYSxwBQXiQpoKAuCmT2NpXgLshwepKMApLgCksT3MIwiwaNkowNAkBNjQaE9Z2mLOK21rU7AiGna/25WweeDlx9b3lRtW9Dg7waO7nN1tIdnDLrIA/IIMQDo4LGngBKWA84PXUhIKIlqDkVoKpqW3AAddMUpEQoCtKIIKDMC23JooeYzZIkjJp4C/gE4WCvDkZCxgtc+cGXfCQGa06C5ldVl+s+31g3NYVVA49vvfhz53vnHeT/pfvm9TX81T63r37AC31bja7zqw7Iz9rRy/7X08gBa87aGCJMIkuQCcDLcGDnHlKXEAW1l+EGMb4SCEciaW2HeMABTUAqyT2wLrfS5VtDePyFvzSOQxHYmrz7s6t1nfmNVufvaxE9Xply9f/gFr+heDDV56tg0fWgjvB/+xvM99MhPEoNYB+5JPWpy8ZKW5uSMCKxwgKvZBB4mKEGhznQA9pVSASVnA+naXKsabSxT1LxJF7YtEXv8SUbTlk/CuAhLtzSfTG9Wj8xoLGlMai4pymo0/X9VqW/twZ1XKL469Mt1y0a/8rJeUn517bdEDA3vKcwacJOU8nCFIQjpZ6apzUHICeSoOmjotY3naRug/ngjJIMCC/psQIKopl8jrdhDF0ReJEhAOQmBaVr+DyJp2EmVLHgnv0JApHVoS3aohsQ25JK5299VptbnvzazXDM3z6etT20ryHzhW8WC1369kj6Zh23DtwpWD5cezwIfHU1qYuABKigHL+flAbw1WJjhPAng7mmbPSAZBKECAJHh+5oBtcgKsbbanRTMLQPKIMBAgDGIUQY5iAJS1LwCENLUUrGvYQeReEKgtj0R0aklMq5bM9Govp7aXlmw9XpPEhgghNeTbD5+tfinnvIckwW0ingWMHPdAKWkkDystisHqOHF6PgAE8rxOKMOrO3Oy1+DaDnsabgElCBB29AVKPKx2hyCCSPgFIT4CIhx5HoBiCILQGPJhRzANbcBiIo4VkPjG/GuqVqPFcLwhjA0V8lh/zU+zB2FLwKsyJcoICFerhCQAbxQ8QClBECRYAEmelSWhAGgBk3WE1nQ602N8KAAQQQGABAUQEkhhmUBSDjECBUGy2E55GNIA2p5bD6QVR3fQc2RWa+G5B9ocS9hwIVt69j6cAyIkwWpxvyCIDCMkrLxgDYFyybaBNtJybJ8IV2HGZF3hRzsqk2N8+URZ93wQgbBayAOUHLDyuB1kAEEAtuqHGahVBPorGRQtuSS+WfPpfS32R9iQIQ+dqfwlfvBIhtfaVLodpNfj2BWWbBcqADs4IcZy0e/AbTNoJVl+65+2n/VNZUPdOGg7O2+f06h9M+yEllqAYNYAEEMwcxCCmjjbBrReEIQKRYlCOwnEcioG9INtASKQ+73WNWzYkHXdLnsGvH4nny4OkKUkkRjucXbaQxkeclgvrDqUY5q3hzgRypMuOEnOkPva4/6aH7MhJh6efGPftDtb9W9MOaYlCu8uoqiDiYMJ09WkJHiak4OY56lIrEwqAJTxcwLz8qZdJMGnubKlrZJ+tBgZIbct7bEPoJstCgCgW4ISF0BPdyCNMZ78KAK++lL/YtBCMsDxyhlykRVDFV5w0nIooZsJxDdyW067cfvM1oKhmM4CEtauhpXbBVsDCODWoBaBqy2Qkx6UFEwAKgITRjg7eD1YD/gXc7xa/8jIyG045lP9r2TnDDnpBw1htYOBpOmJj24u3B6p8LaafslFskcrCJ4ji/qcw2sHq0p/OXzk5omPDeDY3HZvl+uHd/v0rhlNmsG4pjwSDYLgNRcGBJTNcGCClSgbXgJxBBHQb+CWQUWiEKyBWgTWM0Qc1xFVfWERGy5kfbe7KOs/95BUuBlUsIfThu0k/byTrix+mltw0UOyB+1kcY/tw+V9Lv+9A56qR4b3Pfurc3UZMNfvssf8dQJ+Bv/Rqf3zV3Q4nkhpKs4Dj3D/rEb1iRn1+Zem1edemdoA4oBzFN6aT099TpJbCr0hRIsQ6hQgWmyLlqxvcS7CMepOnfr+fX7X60v7HBeWddu6V5yxta/2Ow6u6ysv2TCw598eH9r3OH6GL758PIpO6qsQrl28dvtLvS3Rj4Ozs7TZvGW+t/DVWLAUhW83CaOkgSgKQCHk6VaAs4TWwc0wp0HbhwLj8yD+m2vXrv0dffjXNfzwePmiWd6CASVuEy4C3QZ4YyB5AWgdeJPgi1d6Q1Eu6/7NCPo3WyPm+nSnlfBmSVedHYKUNDsPuA+BW2GqT002trizWPdvRth+7MjU6V717+RwUPLzAElzL1LOfI0wsAxF8258dzivOekLZ92/GWF9s3N9bBs6VrDngSx9ceJggnDIO/LJnT7962g9rPvXN8Bh9m2WDElpKrSEdWkp4WDyGAuWQIHXZJuazPLqBtd0ue5n3b+aYWdra8SamorUhRXWjcku07Pz7MW6uTZDzUyLrjneXHB6pr14YG2VJwXb6t7yyWc05b8T6gPPkpIOnAWiCJjnZXCDRDeDEA3aEyqvcffSVstPlrU6HlwDL1Jbuvbek+8/HgUCf3m/EMO1dPval6sXpJVb/nmOVV81zaQ9HWNUvz/FrCURjiKiBCgAcnshkdt0RGbREpnbQGaYdW/itYbPWN1sfSgKnCgZrD53isSzgIogFYKVe3eT8I4CEtWuI1HgL0R71SQG/I24uryPEurVQ3PqdQ2JvqLC5Z3Wzf/UfWQmnewXGdYc2LNkvrPUHF9WcH6KBVxil4GSDDVriMyYR2QluURWvJvIJVCUIHKJHOJwdzFROUueY48LSWzUVyrhHQNNXdgKLBbJByD1Hvk1im1l4I6HNuwgofBSJYMbRgFeaSQIG1Ofe3WWr7Azs9PyTL7f9/kcpbV7HMtnOYo7pjj0sLJ6EloKZA27iBygQKKcpJQ8LQMU59I2CJkpn8RYdH/adKD8bnxu2cmTsjuaNCOhrdAGSQOhwBYQIGMxvSYZpPV8C9E8PztQGBSlLZeEv64jcc2a97Jay7ZTMpMNWRWWf4x1GsCMwVyRsAHIjAcpeSmgjgLSVARbAbnDonuDb4WH2zyZcc3qq/h9kTpEQEYQQyCPoH4COFDXCUDTweTxUx263vSTHVgH4u+9O0nkWwaS1FxshHG/RYlNJGw9sCch1qgmoSZ4++NEiwKkpAJwkrgFZDwNggmWAm0gz8tw6yTaDXo2TMjK5rKHpsLVKG/cSc1b8A/wA0uAKCcvnhfQThSCQujDyUsFQMcqtHEHiWkvID/qqJrPhr1xWFZhSY8sg/3NSCqKAhbABaDEoRy3A98WAeKAYgRrh0ARAJF2Pcm2G59iQ4Ws8po3g/d3TdayWxAACVDywUQDVjCmnAtA+0Ie+zMRUABZh5ok1OV+9GR75cR/Hl9V40yNNIEAMGGB7PhbQCRPiULMBAkQF/K0LXtWKJwZ0RYdWeYxb2DDhaxrtq+c2aY7F3GikO5hJI8vTuMditcDiQeA3yrQGnBrhcNr9swOw6U1XYHvjxMKKyqtKqkA1IwZGXFFeZ6RFQQJlNN+YwFWoYA6GWytaHPBnxe6zeKnqoozbQpVu8kQ15T/v/gFWQlvh/i7hHQ70Bj3PCvDVaerDUDhZL6dRNGhIVHH9SShWftuekupVt1RF8mGmHjgFiCsmtT8mZkDEYRAVkKQtRlbJpQDuKAAWUkemWLTk2SPaRc/GDH84uSrczO6LDtntxb2xjTCad6ugSsO5tIONxCc7hzK9nwSBuURXQVkSruWxDbm/nm6VzN0T7OhcvnrrkcOjIzI2SPRG/3uz301E/o5j4ZVFc7UKVQAuKbYhEUSlKAUQpm03cQAIsJ2CHcVkztshuNrqlwr2PA0oCibO6tSFrZYfprYYtDM8+qq5zZqamfXq+vubCw4NL9eV5HkLdJlthqfWdlpX7ft9ME50Oc6r3BRpW3Dnbai00vdZRN/w1xVYQEB1NcJMNYahJWeDHloS7cBHHjMT6DPKQPvzqwjc52lry7e61oLROj3wZsNj76y965Up+lfp1v0b0Q6DCTCVkiWAidWfePALUAGkxRXGg84dhvwPF6NwQSDoRynjAMFUEq2hBysQQHeZaS1kMSXaEbm20rMWRXWzQ8cKE/C9w0QhX4p4gHz2s5O5WOHKmbdu9exJM1l2jbfarBOt+hORZs019AtD4WbDA9d5IKLyrreOIzdAnxP8zgIEhLXlfFYKtR47SXlMhBWVppPlHA+TLEXkehSNYkrUX+QYNKOzDBq/dON2rdmmLS98WWakfhS9XuxJfmfRsGtgu8iKKAc3ktQTH4440H++QTAidHJjWPqtI61EfMszfMQK4EU4jMFlPaRgG8zORyYcnDMFDAnBfonADluUXDNcY70cKUQFoyCzQvFiJq0AHALCAKwh30GJmoRXACaZhDrx2nPt50SLCcMgLES8mH4DN6eWxXmKSQLIS0H8aJAsM+1BTjkbNBxif8FUAH0AEyPqRsLuuLU2oItjgqI43NBYG4cnDxPj627GQHSp5gLhAfzScAE+MpIJzYRiALwVUOw1RLFHDNWUFsAJc2AVkHLGEkKg9A/uAyfDwIAl9VV9jRG78Zha01NVLxRc0UO14eCPZi+DyDEtGRyLA4CN0FIc5JhANqW1Yn9JG2l7bFeCiROAWmhX4AoChBEnkFu1ZH4Us2H2+r2T84jXFphvz/eYfiAfuWBB/HB6cC4QnQCLD8O+ATEPAAnLgKeFQ6gz2EQV5eOE9gyvBwhjosCsjFoG56HQw9jPCCV8Dof5yx+P6fSsprRmlx4rMI+a7692BVn1X0c6S4hCvw2gPc1HZARZJPhJGga29B6aIcTx/YAjMMZOCHel+fHAwol5qEtF4HPAUnTLWTE6xN8CU8JmWotvHKXs9j5yB7n5/9EtrX2QIKq0vz0HZZCb6xR82GUswhcWAP97ifHKwnUFgnjRBDMJMNYjBOmAkBMgaRpnVAuJYwEBaHAVYY8FQDyvC3d7+Ar4JWotIMP4DYQnNNUk/YPs2z6pow91l89+dq+aWz6X2x4uqU2elGV/f5kt/HF2ZbC1xLKCgammjQfR4N1RMG7fgSYXThACWkFniFQjs4JTlYBd7eSAiYPq0VXrASRR8LQ+cEyjOEGUoJ7HA6HVzh4huHwrHDYiujs4BixUB5fVnBlZpluYI5Vfyi5ouz5xdWO1f/ie+3L/7EUX1p+3V4fc/9ed0ZWRdnGFFfp04n2Es08u8Ez26o/PMOi65ph1vVMK9MOJ5i178SZNJfjTOr3IX8lHjDNpL2SYNJcSTCq34835V+G9Og0o2bojrJC/2xzQedcs/4wPMuV6ChVqxylTy90l21cu9+ThmPC2OJvDl/5gL47/iVOf+xYqMbnCy9oaYl+CfBbIIIx/hTmgbpRMvo9aPv1+dvcrXAr3Apf4xAS8n9gQEOPvwIYZgAAAABJRU5ErkJggg==";

export type StudioHtmlOptions = {
  dbName: string;
  token: string;
  defaultShard: string | null;
};

export function renderStudioHtml(options: StudioHtmlOptions): string {
  const safeToken = JSON.stringify(options.token);
  const safeDefaultShard = JSON.stringify(options.defaultShard);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Xansql Studio — ${options.dbName}</title>
  <link rel="icon" type="image/png" href="${XANSQL_LOGO_DATA_URI}" />
  <style>
    :root {
      color-scheme: dark;
      --bg: #1e1e1e;
      --bg-alt: #1a1a1a;
      --sidebar: #252526;
      --bar: #252526;
      --surface: #2d2d30;
      --hover: #2a2d2e;
      --active-row: #37373d;
      --sel-bg: rgba(9, 71, 113, 0.45);
      --border: #333333;
      --cell-border: #2a2a2a;
      --input-bg: #181818;
      --input-border: #3c3c3c;
      --text: #cccccc;
      --text-bright: #f0f0f0;
      --muted: #8a8a8a;
      --accent: #3794ff;
      --play: #73c991;
      --yellow: #e5c07b;
      --red: #e06c75;
      --kw: #c586c0;
      --num: #b5cea8;
      --str: #ce9178;
      --scroll-track: transparent;
      --scroll-thumb: rgba(138, 138, 138, 0.28);
      --scroll-thumb-hover: rgba(175, 175, 175, 0.5);
      --mono: "Cascadia Code", Consolas, "JetBrains Mono", ui-monospace, Menlo, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    }
    [data-theme="light"] {
      color-scheme: light;
      --bg: #ffffff;
      --bg-alt: #f8fafc;
      --sidebar: #f3f4f6;
      --bar: #f3f4f6;
      --surface: #e5e7eb;
      --hover: #edf2f7;
      --active-row: #dbeafe;
      --sel-bg: rgba(59, 130, 246, 0.14);
      --border: #d1d5db;
      --cell-border: #e5e7eb;
      --input-bg: #ffffff;
      --input-border: #cbd5e1;
      --text: #334155;
      --text-bright: #0f172a;
      --muted: #64748b;
      --accent: #2563eb;
      --play: #16a34a;
      --yellow: #b45309;
      --red: #dc2626;
      --kw: #9333ea;
      --num: #047857;
      --str: #c2410c;
      --scroll-track: transparent;
      --scroll-thumb: rgba(100, 116, 139, 0.28);
      --scroll-thumb-hover: rgba(71, 85, 105, 0.48);
    }
    * {
      box-sizing: border-box;
      scrollbar-width: thin;
      scrollbar-color: var(--scroll-thumb) var(--scroll-track);
    }
    *::-webkit-scrollbar {
      width: 7px;
      height: 7px;
    }
    *::-webkit-scrollbar-track {
      background: var(--scroll-track);
    }
    *::-webkit-scrollbar-thumb {
      background: var(--scroll-thumb);
      border-radius: 999px;
      border: 1px solid transparent;
      background-clip: content-box;
    }
    *::-webkit-scrollbar-thumb:hover {
      background: var(--scroll-thumb-hover);
      border-radius: 999px;
      border: 1px solid transparent;
      background-clip: content-box;
    }
    *::-webkit-scrollbar-corner {
      background: transparent;
    }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      font-size: 14px;
      overflow: hidden;
    }
    button, input, select, textarea { font: inherit; color: inherit; }
    button {
      cursor: pointer;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text);
      border-radius: 5px;
      padding: 6px 10px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      line-height: 1.1;
      transition: background 0.12s, border-color 0.12s, color 0.12s;
    }
    button:hover:not(:disabled) { background: var(--surface); color: var(--text-bright); }
    button:disabled { opacity: 0.35; cursor: not-allowed; }
    button.btn-solid {
      background: #0e639c;
      border-color: #1177bb;
      color: #ffffff;
      padding: 7px 14px;
      font-weight: 500;
    }
    button.btn-solid:hover:not(:disabled) { background: #1177bb; }
    button.btn-outline {
      background: var(--surface);
      border-color: var(--input-border);
      padding: 6px 12px;
    }
    button.btn-danger {
      background: rgba(224, 108, 117, 0.14);
      border-color: rgba(224, 108, 117, 0.4);
      color: var(--red);
      padding: 6px 12px;
    }
    input, select, textarea {
      background: var(--input-bg);
      border: 1px solid var(--input-border);
      border-radius: 4px;
      padding: 7px 10px;
      outline: none;
      color: var(--text-bright);
      font-size: 13.5px;
    }
    input[type="checkbox"] {
      appearance: none;
      -webkit-appearance: none;
      width: 15px;
      height: 15px;
      padding: 0;
      margin: 0;
      flex-shrink: 0;
      display: inline-grid;
      place-content: center;
      vertical-align: middle;
      background: var(--input-bg);
      border: 1.5px solid var(--input-border);
      border-radius: 4px;
      cursor: pointer;
      transition: background 0.12s ease, border-color 0.12s ease;
    }
    input[type="checkbox"]:hover {
      border-color: var(--accent);
    }
    input[type="checkbox"]::after {
      content: "";
      width: 9px;
      height: 9px;
      transform: scale(0);
      transition: transform 0.1s ease-in-out;
      box-shadow: inset 1em 1em #ffffff;
      clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
    }
    input[type="checkbox"]:checked {
      background: var(--accent);
      border-color: var(--accent);
    }
    input[type="checkbox"]:checked::after {
      transform: scale(1);
    }
    input:focus, select:focus, textarea:focus { border-color: var(--accent); }

    /* IDE 2-pane Shell */
    .ide {
      display: grid;
      grid-template-columns: 280px 1fr;
      height: 100vh;
      width: 100vw;
    }

    /* Left Explorer Sidebar */
    .explorer {
      background: var(--sidebar);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      user-select: none;
    }
    .exp-header {
      height: 44px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 14px;
      border-bottom: 1px solid var(--border);
      font-size: 13.5px;
      color: var(--text-bright);
      gap: 8px;
    }
    .exp-conn {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      overflow: hidden;
    }
    .exp-conn span {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: 600;
    }
    .engine-chip {
      font-size: 11px;
      font-family: var(--mono);
      padding: 2px 7px;
      border-radius: 4px;
      background: rgba(55, 148, 255, 0.16);
      color: var(--accent);
      flex-shrink: 0;
    }
    .exp-tree {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 8px 0;
    }
    .exp-footer {
      border-top: 1px solid var(--border);
      padding: 6px 0;
      flex-shrink: 0;
      background: var(--sidebar);
    }
    .nav-section-lbl {
      padding: 10px 14px 4px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
    }
    .nav-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 14px;
      cursor: pointer;
      gap: 8px;
      color: var(--text);
      font-size: 13.5px;
      border-left: 2px solid transparent;
    }
    .nav-item:hover { background: var(--hover); color: var(--text-bright); }
    .nav-item.active {
      background: var(--active-row);
      color: var(--text-bright);
      border-left-color: var(--accent);
    }
    .nav-item-left {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
    }
    .nav-badge {
      font-size: 11px;
      font-family: var(--mono);
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--bg);
      border: 1px solid var(--border);
      color: var(--muted);
    }
    .nav-badge.ok { color: var(--play); border-color: rgba(115, 201, 145, 0.35); }
    .nav-badge.warn { color: var(--yellow); border-color: rgba(229, 192, 123, 0.35); }
    .tree-group-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 12px;
      color: var(--text);
      font-size: 13.5px;
      cursor: pointer;
    }
    .tree-group-hdr:hover { background: var(--hover); }
    .tree-group-left { display: flex; align-items: center; gap: 8px; }
    .tree-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 10px 4px 28px;
      cursor: pointer;
      height: 32px;
      gap: 8px;
      border-left: 2px solid transparent;
    }
    .tree-row:hover { background: var(--hover); }
    .tree-row.active {
      background: var(--active-row);
      color: var(--text-bright);
      border-left-color: var(--accent);
    }
    .tree-row-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }
    .tree-row-name {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 13.5px;
    }
    .tree-row-cnt {
      font-size: 12px;
      color: var(--muted);
      font-family: var(--mono);
      flex-shrink: 0;
    }
    .tree-row-actions {
      display: none;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .tree-row.active .tree-row-actions,
    .tree-row:hover .tree-row-actions { display: inline-flex; }
    .tree-row.active .tree-row-cnt,
    .tree-row:hover .tree-row-cnt { display: none; }
    .tree-row-actions button { padding: 3px 4px; color: var(--muted); }
    .tree-row-actions button:hover { color: var(--text-bright); background: var(--surface); }

    /* Right Workspace */
    .workspace {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--bg);
      min-width: 0;
    }

    /* Row 1: Top Tabs Bar */
    .top-tabs {
      height: 44px;
      background: var(--bar);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 14px 0 8px;
      gap: 10px;
      flex-shrink: 0;
    }
    .tab-strip {
      display: flex;
      align-items: center;
      height: 100%;
      gap: 4px;
    }
    .tab-btn {
      height: 100%;
      border-radius: 0;
      padding: 0 14px;
      color: var(--muted);
      border-bottom: 2px solid transparent;
      font-size: 13px;
      font-weight: 500;
    }
    .tab-btn:hover { background: var(--hover); color: var(--text-bright); }
    .tab-btn.active {
      color: var(--text-bright);
      background: var(--bg);
      border-bottom-color: var(--accent);
    }
    .top-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--muted);
      font-size: 13px;
    }
    .top-meta-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--text);
    }
    .kbd-pill {
      font-family: var(--mono);
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--bg);
      border: 1px solid var(--input-border);
      color: var(--muted);
    }
    .shard-select {
      background: var(--input-bg);
      border: 1px solid var(--input-border);
      color: var(--accent);
      font-family: var(--mono);
      font-size: 12.5px;
      padding: 4px 8px;
      border-radius: 4px;
    }

    /* Row 2: Smooth Unified Query & Code Bar */
    .sql-ribbon {
      background: var(--bg-alt);
      border-bottom: 1px solid var(--border);
      padding: 0;
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }
    .query-shell {
      width: 100%;
      min-width: 0;
      display: flex;
      flex-direction: column;
      background: var(--input-bg);
      border: none;
      border-radius: 0;
      overflow: hidden;
      transition: background 0.16s ease;
    }
    .query-shell:focus-within {
      background: var(--bg);
    }
    .query-shell-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 12px;
      background: var(--bg-alt);
      border-bottom: 1px solid var(--border);
    }
    .query-shell-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .mode-switch {
      display: inline-flex;
      background: var(--sidebar);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 2px;
      gap: 2px;
      flex-shrink: 0;
    }
    .mode-switch button {
      padding: 3px 10px;
      font-size: 12px;
      font-family: var(--mono);
      border-radius: 3px;
      color: var(--muted);
    }
    .mode-switch button.active {
      background: var(--surface);
      color: var(--text-bright);
    }
    .sql-hl-wrap {
      position: relative;
      width: 100%;
      min-width: 0;
      padding: 0;
    }
    .sql-hl-preview {
      width: 100%;
      padding: 8px 14px;
      font-family: var(--mono);
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      cursor: text;
      user-select: text;
      border-radius: 0;
    }
    .sql-hl-preview.multiline {
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.5;
      max-height: 150px;
      overflow-y: auto;
      overflow-x: auto;
    }
    .sql-kw { color: var(--kw); font-weight: 600; }
    .sql-num { color: var(--num); }
    .sql-str { color: var(--str); }
    .sql-cmt { color: #6a9955; font-style: italic; }
    .sql-fn { color: #dcdcaa; }
    [data-theme="light"] .sql-fn { color: #b45309; }
    [data-theme="light"] .sql-cmt { color: #64748b; }

    /* Live Syntax-Highlighted SQL Code Editor */
    .sql-ce {
      display: flex;
      align-items: stretch;
      width: 100%;
      min-height: 76px;
      max-height: 210px;
      background: transparent;
      border-radius: 4px;
      overflow: hidden;
    }
    .sql-ce-lines {
      width: 38px;
      padding: 8px 8px 8px 4px;
      font-family: var(--mono);
      font-size: 13px;
      line-height: 1.55;
      text-align: right;
      color: var(--muted);
      background: var(--bg-alt);
      border-right: 1px solid var(--border);
      user-select: none;
      overflow: hidden;
      flex-shrink: 0;
      white-space: pre;
    }
    .sql-ce-body {
      position: relative;
      flex: 1;
      min-width: 0;
      min-height: 76px;
    }
    .sql-ce-hl,
    .sql-ce-input {
      margin: 0;
      padding: 8px 10px;
      border: 0;
      font-family: var(--mono);
      font-size: 13px;
      line-height: 1.55;
      letter-spacing: 0;
      tab-size: 2;
      white-space: pre-wrap;
      word-wrap: break-word;
      overflow-wrap: anywhere;
      box-sizing: border-box;
    }
    .sql-ce-hl {
      position: absolute;
      inset: 0;
      overflow: auto;
      pointer-events: none;
      color: var(--text-bright);
      scrollbar-width: none;
    }
    .sql-ce-hl::-webkit-scrollbar { display: none; }
    .sql-ce-input,
    .sql-ce-input:focus {
      position: relative;
      width: 100%;
      height: 100%;
      min-height: 76px;
      max-height: 210px;
      background: transparent;
      color: transparent;
      -webkit-text-fill-color: transparent;
      caret-color: var(--text-bright);
      outline: none;
      box-shadow: none;
      resize: vertical;
      overflow: auto;
      display: block;
    }
    .sql-ce-input::placeholder {
      color: var(--muted);
      -webkit-text-fill-color: var(--muted);
    }

    /* Interactive Visual ER Diagram */
    .er-canvas-wrap {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      background-color: var(--bg);
      background-image: radial-gradient(var(--border) 1px, transparent 1px);
      background-size: 20px 20px;
      cursor: grab;
      user-select: none;
    }
    .er-canvas-wrap.panning { cursor: grabbing; }
    .er-stage {
      position: absolute;
      left: 0;
      top: 0;
      width: 3200px;
      height: 2400px;
      transform-origin: 0 0;
    }
    .er-svg {
      position: absolute;
      left: 0;
      top: 0;
      width: 3200px;
      height: 2400px;
      pointer-events: none;
      overflow: visible;
    }
    .er-edge {
      fill: none;
      stroke: #52525b;
      stroke-width: 1.8;
      transition: stroke 0.15s, stroke-width 0.15s, opacity 0.15s;
    }
    .er-edge.active {
      stroke: var(--accent);
      stroke-width: 2.6;
    }
    .er-edge.dim { opacity: 0.22; }
    .er-edge-lbl {
      font-family: var(--mono);
      font-size: 11px;
      fill: var(--muted);
    }
    .er-edge-lbl.active { fill: var(--accent); font-weight: 600; }
    .er-node {
      position: absolute;
      width: 256px;
      background: var(--sidebar);
      border: 1px solid var(--input-border);
      border-radius: 7px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      overflow: hidden;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .er-node.selected {
      border-color: var(--accent);
      box-shadow: 0 0 0 1px var(--accent), 0 12px 30px rgba(0, 0, 0, 0.45);
      z-index: 6;
    }
    .er-node-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      background: var(--bar);
      border-bottom: 1px solid var(--border);
      cursor: move;
    }
    .er-node-title {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .er-node-title strong {
      font-size: 13.5px;
      color: var(--text-bright);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .er-node-title span {
      font-size: 11px;
      font-family: var(--mono);
      color: var(--muted);
    }
    .er-node-cols { padding: 4px 0; }
    .er-col-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 10px;
      font-size: 12px;
      border-bottom: 1px solid var(--cell-border);
    }
    .er-col-row:last-child { border-bottom: none; }
    .er-col-row.rel-src { background: rgba(55, 148, 255, 0.06); }

    /* Split Migrations Pane */
    .mig-split {
      display: grid;
      grid-template-columns: 340px 1fr;
      gap: 14px;
      height: 100%;
      min-height: 0;
    }
    .mig-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow-y: auto;
      min-height: 0;
    }
    .mig-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 11px;
      border-radius: 5px;
      background: var(--sidebar);
      border: 1px solid var(--border);
      cursor: pointer;
      text-align: left;
    }
    .mig-item:hover { border-color: var(--input-border); background: var(--hover); }
    .mig-item.active { border-color: var(--accent); background: var(--active-row); }
    .code-card {
      border: 1px solid var(--border);
      background: var(--input-bg);
      border-radius: 6px;
      overflow: hidden;
      flex-shrink: 0;
    }
    .code-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 10px;
      background: var(--bg-alt);
      border-bottom: 1px solid var(--border);
      font-size: 12px;
      color: var(--muted);
      font-family: var(--mono);
    }
    .code-card pre {
      padding: 10px 12px;
      font-size: 12.5px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
    }

    /* Row 3: Action Toolbar */
    .action-bar {
      min-height: 44px;
      background: var(--bar);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 12px;
      gap: 10px;
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .action-left, .action-right {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .search-box {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      background: var(--input-bg);
      border: 1px solid var(--input-border);
      border-radius: 4px;
      padding: 4px 10px;
      width: 230px;
      margin-right: 4px;
    }
    .search-box input {
      border: none;
      background: transparent;
      padding: 1px 0;
      width: 100%;
      font-size: 13px;
    }
    .divider {
      width: 1px;
      height: 18px;
      background: var(--border);
      margin: 0 4px;
    }
    .pager {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: var(--text);
    }
    .pager .cost { color: var(--muted); font-family: var(--mono); font-size: 12.5px; margin-right: 6px; }
    .pager .page-num {
      padding: 3px 9px;
      background: var(--input-bg);
      border: 1px solid var(--input-border);
      border-radius: 4px;
      font-family: var(--mono);
      font-size: 12.5px;
      color: var(--text-bright);
    }

    /* Filter Chips Bar */
    .filter-chips {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      background: var(--bg-alt);
      border-bottom: 1px solid var(--border);
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .f-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(55, 148, 255, 0.14);
      border: 1px solid rgba(55, 148, 255, 0.35);
      color: var(--text-bright);
      font-family: var(--mono);
      font-size: 12px;
    }
    .f-chip button { padding: 0 2px; font-size: 12px; color: var(--muted); }

    /* Data Grid */
    .grid-area {
      flex: 1;
      min-height: 0;
      overflow: auto;
      background: var(--bg);
      position: relative;
    }
    table.ide-grid {
      border-collapse: collapse;
      width: max-content;
      min-width: 100%;
      font-size: 13.5px;
    }
    table.ide-grid thead th {
      position: sticky;
      top: 0;
      background: var(--bar);
      border-bottom: 1px solid var(--input-border);
      border-right: 1px solid var(--border);
      padding: 8px 14px 7px;
      text-align: left;
      vertical-align: top;
      z-index: 3;
      user-select: none;
      white-space: nowrap;
      font-weight: 500;
    }
    table.ide-grid thead th.util-col {
      width: 40px;
      min-width: 40px;
      text-align: center;
      vertical-align: middle;
      padding: 6px;
    }
    .th-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      color: var(--text-bright);
    }
    .th-title {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .req-star { color: var(--red); font-weight: 700; }
    .th-type {
      font-size: 12px;
      color: var(--muted);
      font-family: var(--mono);
      margin-top: 2px;
    }
    .funnel-btn {
      padding: 2px 3px;
      color: var(--muted);
      border-radius: 3px;
    }
    .funnel-btn.active { color: var(--accent); background: rgba(55, 148, 255, 0.16); }
    table.ide-grid tbody tr {
      height: 37px;
      border-bottom: 1px solid var(--cell-border);
    }
    table.ide-grid tbody tr:hover { background: var(--hover); }
    table.ide-grid tbody tr.selected { background: var(--sel-bg); }
    table.ide-grid tbody td {
      border-right: 1px solid var(--cell-border);
      padding: 0 14px;
      max-width: 340px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--mono);
      font-size: 13.5px;
      position: relative;
      height: 37px;
      color: var(--text);
    }
    table.ide-grid tbody td.util-col {
      text-align: center;
      padding: 0 6px;
      width: 40px;
      color: var(--muted);
    }
    .cell-inner {
      display: flex;
      align-items: center;
      width: 100%;
    }
    .cell-val {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .inline-cell-edit {
      width: 100%;
      padding: 3px 6px;
      font-family: var(--mono);
      font-size: 13px;
    }

    /* Colored Cell Value Pills */
    .null-txt {
      color: var(--muted);
      font-size: 12px;
      font-style: italic;
    }
    .val-pill {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 500;
      line-height: 1.25;
      border: 1px solid transparent;
    }
    .pill-true { background: rgba(34, 197, 94, 0.14); color: #4ade80; border-color: rgba(34, 197, 94, 0.35); }
    .pill-false { background: rgba(148, 163, 184, 0.14); color: var(--muted); border-color: rgba(148, 163, 184, 0.3); }
    .pill-json { background: rgba(55, 148, 255, 0.12); color: var(--accent); border-color: rgba(55, 148, 255, 0.3); cursor: pointer; }
    .pill-enum-0 { background: rgba(197, 134, 192, 0.16); color: #d8a0df; border-color: rgba(197, 134, 192, 0.35); }
    .pill-enum-1 { background: rgba(229, 192, 123, 0.15); color: var(--yellow); border-color: rgba(229, 192, 123, 0.35); }
    .pill-enum-2 { background: rgba(78, 201, 176, 0.15); color: #4ec9b0; border-color: rgba(78, 201, 176, 0.35); }
    [data-theme="light"] .pill-true { color: #15803d; }
    [data-theme="light"] .pill-enum-0 { color: #7e22ce; }
    [data-theme="light"] .pill-enum-2 { color: #0f766e; }

    .fk-chip {
      color: var(--accent);
      cursor: pointer;
      text-decoration: underline dotted;
    }
    .copy-cell-btn {
      position: absolute;
      right: 6px;
      top: 50%;
      transform: translateY(-50%);
      display: inline-flex;
      opacity: 0;
      pointer-events: none;
      padding: 3px 5px;
      color: var(--text);
      background: var(--sidebar);
      border: 1px solid var(--input-border);
      border-radius: 4px;
      box-shadow: -6px 0 10px rgba(0, 0, 0, 0.35);
      z-index: 2;
    }
    table.ide-grid tbody td:hover .copy-cell-btn {
      opacity: 1;
      pointer-events: auto;
    }

    /* Non-grid Views */
    .panel-pad {
      padding: 16px;
      overflow: auto;
      flex: 1;
      min-height: 0;
    }
    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 14px;
    }
    .card {
      background: var(--sidebar);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 14px;
    }
    .card-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 10px;
      margin-bottom: 8px;
      border-bottom: 1px solid var(--border);
      font-weight: 600;
      color: var(--text-bright);
    }
    .kv-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 0;
      border-bottom: 1px solid var(--cell-border);
      font-family: var(--mono);
      font-size: 13px;
      gap: 10px;
    }
    .kv-row:last-child { border-bottom: none; }
    .badge {
      font-size: 11.5px;
      padding: 2px 7px;
      border-radius: 4px;
      background: var(--surface);
      border: 1px solid var(--input-border);
      color: var(--text);
      font-family: var(--mono);
    }
    .badge.pk { color: var(--yellow); border-color: rgba(229,192,123,0.4); }
    .badge.fk { color: var(--accent); border-color: rgba(55,148,255,0.4); }
    .badge.ok { color: var(--play); border-color: rgba(115,201,145,0.4); }
    .badge.warn { color: var(--red); border-color: rgba(224,108,117,0.4); }

    .sql-editor-full {
      width: 100%;
      min-height: 150px;
      font-family: var(--mono);
      font-size: 13.5px;
      padding: 12px;
      background: var(--input-bg);
      border: 1px solid var(--input-border);
      color: var(--text-bright);
      resize: vertical;
      margin-bottom: 10px;
      border-radius: 5px;
    }
    .history-bar {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .hist-chip {
      font-family: var(--mono);
      font-size: 11.5px;
      padding: 3px 8px;
      border-radius: 4px;
      background: var(--sidebar);
      border: 1px solid var(--border);
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Slide-over Inspector Drawer */
    .drawer-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.45);
      display: none;
      justify-content: flex-end;
      z-index: 55;
    }
    .drawer-backdrop.open { display: flex; }
    .drawer {
      width: 480px;
      max-width: 95vw;
      height: 100vh;
      background: var(--sidebar);
      border-left: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: -12px 0 36px rgba(0, 0, 0, 0.45);
    }
    .drawer-head {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-weight: 600;
      color: var(--text-bright);
      flex-shrink: 0;
    }
    .drawer-actions {
      padding: 8px 14px;
      border-bottom: 1px solid var(--border);
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      background: var(--bg-alt);
      flex-shrink: 0;
    }
    .drawer-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .drawer-body > * {
      flex-shrink: 0;
    }
    .drawer-foot {
      padding: 12px 16px;
      border-top: 1px solid var(--border);
      display: none;
      justify-content: flex-end;
      gap: 8px;
      background: var(--bg-alt);
      flex-shrink: 0;
    }
    .drawer-foot.open { display: flex; }
    .d-field {
      border: 1px solid var(--border);
      background: var(--bg);
      border-radius: 5px;
      padding: 8px 10px;
    }
    .d-field-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
      font-size: 12px;
      color: var(--muted);
    }
    .d-field-val {
      font-family: var(--mono);
      font-size: 13px;
      color: var(--text-bright);
      word-break: break-word;
      white-space: pre-wrap;
    }

    /* Searchable Relation Combobox */
    .rel-picker {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .rel-selected {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 9px;
      border-radius: 4px;
      background: rgba(55, 148, 255, 0.14);
      border: 1px solid rgba(55, 148, 255, 0.35);
      color: var(--text-bright);
      font-family: var(--mono);
      font-size: 12.5px;
    }
    .rel-dropdown {
      position: absolute;
      left: 0;
      right: 0;
      top: 100%;
      margin-top: 3px;
      background: var(--sidebar);
      border: 1px solid var(--input-border);
      border-radius: 5px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      max-height: 210px;
      overflow-y: auto;
      z-index: 80;
      display: none;
      flex-direction: column;
    }
    .rel-dropdown.open { display: flex; }
    .rel-opt {
      width: 100%;
      text-align: left;
      justify-content: flex-start;
      padding: 7px 10px;
      border-radius: 0;
      border-bottom: 1px solid var(--cell-border);
      font-family: var(--mono);
      font-size: 12.5px;
    }
    .rel-opt:last-child { border-bottom: none; }
    .rel-opt:hover { background: var(--hover); }
    .rel-opt.active { background: var(--active-row); color: var(--text-bright); }
    .file-upload-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: var(--input-bg);
      border: 1px dashed var(--input-border);
      border-radius: 5px;
      padding: 8px 10px;
    }
    .file-upload-box input[type="file"] {
      border: none;
      background: transparent;
      padding: 2px 0;
      font-size: 12.5px;
    }
    .file-picked {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 8px;
      border-radius: 4px;
      background: rgba(55, 148, 255, 0.12);
      border: 1px solid rgba(55, 148, 255, 0.3);
      font-family: var(--mono);
      font-size: 12px;
      color: var(--text-bright);
    }
    .file-hint {
      font-size: 11.5px;
      color: var(--muted);
    }

    /* Popovers & Modals */
    .popover {
      position: fixed;
      z-index: 70;
      background: var(--sidebar);
      border: 1px solid var(--input-border);
      border-radius: 6px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      padding: 10px;
      min-width: 240px;
      display: none;
      flex-direction: column;
      gap: 8px;
    }
    .popover.open { display: flex; }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.58);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 75;
      padding: 16px;
    }
    .modal-backdrop.open { display: flex; }
    .modal {
      width: 100%;
      max-width: 560px;
      max-height: 88vh;
      display: flex;
      flex-direction: column;
      background: var(--sidebar);
      border: 1px solid var(--input-border);
      border-radius: 6px;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.65);
    }
    .modal-head {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-weight: 600;
      color: var(--text-bright);
    }
    .modal-body {
      padding: 16px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .modal-foot {
      padding: 12px 16px;
      border-top: 1px solid var(--border);
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .fg { display: flex; flex-direction: column; gap: 5px; }
    .fg-lbl { display: flex; justify-content: space-between; font-size: 12.5px; color: var(--muted); }
    .fg-lbl strong { color: var(--text-bright); }

    .palette-item {
      width: 100%;
      justify-content: space-between;
      padding: 8px 10px;
      border-radius: 4px;
      text-align: left;
    }
    .palette-item:hover { background: var(--hover); }

    .empty-box { padding: 48px 20px; text-align: center; color: var(--muted); }
    .toast {
      position: fixed;
      right: 16px;
      bottom: 16px;
      padding: 9px 14px;
      border-radius: 5px;
      background: var(--sidebar);
      border: 1px solid var(--input-border);
      color: var(--text-bright);
      box-shadow: 0 8px 24px rgba(0,0,0,0.45);
      z-index: 95;
      display: none;
      max-width: 420px;
      font-size: 13px;
    }
    .toast.show { display: block; }
    .toast.err { border-color: var(--red); background: #2d1b1e; color: #f48771; }
    .toast.ok { border-color: var(--play); background: #182b20; color: #89d185; }
    pre { margin: 0; font-family: var(--mono); font-size: 12.5px; overflow: auto; color: var(--text-bright); }
  </style>
</head>
<body>
  <div class="ide">
    <aside class="explorer">
      <div class="exp-header">
        <div class="exp-conn">
          <img src="${XANSQL_LOGO_DATA_URI}" alt="Xansql" width="20" height="20" style="display:block;flex-shrink:0;" />
          <span>Xansql Studio</span>
        </div>
        <span class="engine-chip" id="sidebarEngine">...</span>
      </div>
      <div class="exp-tree" id="explorerTree"></div>
      <div class="exp-footer" id="sidebarFooter"></div>
    </aside>

    <section class="workspace">
      <div class="top-tabs">
        <div class="tab-strip" id="topTabs">
          <button class="tab-btn active" data-tab="data">DATA</button>
          <button class="tab-btn" data-tab="properties">Schema</button>
        </div>
        <div class="top-meta">
          <button id="cmdPaletteBtn" title="Command Palette (Ctrl+K)"><span class="kbd-pill">Ctrl+K</span></button>
          <button id="themeToggleBtn" title="Toggle Light / Dark Theme"></button>
          <span class="top-meta-item" title="Database">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><ellipse cx="8" cy="3.5" rx="5.5" ry="2"/><path d="M2.5 3.5v9c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2v-9"/></svg>
            <span id="topDbName">${options.dbName}</span>
          </span>
          <label class="top-meta-item" title="Active Shard">
            <select id="shardSelect" class="shard-select"><option value="">default</option></select>
          </label>
        </div>
      </div>

      <div id="workspaceContent" style="display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden;"></div>
    </section>
  </div>

  <!-- Right Slide-over Row Inspector Drawer -->
  <div class="drawer-backdrop" id="drawerBackdrop">
    <div class="drawer">
      <div class="drawer-head">
        <span id="drawerTitle">Row Inspector</span>
        <button id="drawerCloseBtn">✕</button>
      </div>
      <div class="drawer-actions" id="drawerActions"></div>
      <div class="drawer-body" id="drawerBody"></div>
      <div class="drawer-foot" id="drawerFoot"></div>
    </div>
  </div>

  <!-- Floating Popover (Column Filter / Column Visibility) -->
  <div class="popover" id="floatingPopover"></div>

  <!-- Center Modal -->
  <div class="modal-backdrop" id="modalBackdrop">
    <div class="modal">
      <div class="modal-head">
        <span id="modalTitle">Dialog</span>
        <button id="modalCloseBtn">✕</button>
      </div>
      <div class="modal-body" id="modalBody"></div>
      <div class="modal-foot" id="modalFoot"></div>
    </div>
  </div>

  <div class="toast" id="toast"></div>

  <script>
    const STUDIO_TOKEN = ${safeToken};
    const INITIAL_SHARD = ${safeDefaultShard};

    if (window.location.search.includes("token=")) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const ICONS = {
      chevDown: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 6l4 4 4-4"/></svg>',
      chevRight: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 4l4 4-4 4"/></svg>',
      table: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="2.5" width="12" height="11" rx="1"/><path d="M2 6h12M6 6v7.5"/></svg>',
      query: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#e5c07b" stroke-width="1.3"><path d="M3 4h10v8H3z"/><path d="M6 7l1.5 1.5L6 10M9 10h2"/></svg>',
      key: '<svg width="14" height="14" viewBox="0 0 16 16" fill="#e5c07b"><path d="M10.5 2a3.5 3.5 0 0 0-3.34 4.54L2 11.7V14h2.3l1.2-1.2V11.5h1.3V10.2l.84-.84A3.5 3.5 0 1 0 10.5 2zm0 2a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>',
      funnel: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2 3h12l-4.5 5v4.5l-3-1.5V8z"/></svg>',
      plus: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#73c991" stroke-width="1.8"><path d="M8 3v10M3 8h10"/></svg>',
      edit: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M11.5 2.5l2 2L5 13H3v-2z"/></svg>',
      trash: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#e06c75" stroke-width="1.4"><path d="M3 4.5h10M6 4.5V3h4v1.5M5 4.5l.6 8.5h4.8l.6-8.5"/></svg>',
      refresh: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.5 2.5v3h-3"/></svg>',
      exportIcon: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#4fc1ff" stroke-width="1.5"><path d="M8 2.5v8M5 7.5l3 3 3-3M3 12.5h10"/></svg>',
      importIcon: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#4ec9b0" stroke-width="1.5"><path d="M8 10.5v-8M5 5.5l3-3 3 3M3 12.5h10"/></svg>',
      play: '<svg width="16" height="16" viewBox="0 0 16 16" fill="#73c991"><path d="M4 2.5l9 5.5-9 5.5z"/></svg>',
      seed: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#c586c0" stroke-width="1.4"><path d="M6 2h4M7 2v4l-3.5 6.2A1 1 0 0 0 4.4 13.5h7.2a1 1 0 0 0 .9-1.3L9 6V2"/></svg>',
      copy: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="5" y="5" width="8" height="9" rx="1"/><path d="M11 3H4a1 1 0 0 0-1 1v7"/></svg>',
      search: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>',
      cols: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2" y="3" width="3.5" height="10" rx="0.5"/><rect x="6.5" y="3" width="3.5" height="10" rx="0.5"/><rect x="11" y="3" width="3" height="10" rx="0.5"/></svg>',
      code: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#4fc1ff" stroke-width="1.5"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5M9 3l-2 10"/></svg>',
      jsonIcon: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#e5c07b" stroke-width="1.4"><path d="M5 3.5C4 3.5 3.5 4 3.5 5v2c0 .6-.5 1-1 1 .5 0 1 .4 1 1v2c0 1 .5 1.5 1.5 1.5M11 3.5c1 0 1.5.5 1.5 1.5v2c0 .6.5 1 1 1-.5 0-1 .4-1 1v2c0 1-.5 1.5-1.5 1.5"/></svg>',
      er: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#4fc1ff" stroke-width="1.3"><rect x="1.5" y="2.5" width="5" height="4" rx="1"/><rect x="9.5" y="9.5" width="5" height="4" rx="1"/><path d="M6.5 4.5h2v7h1"/></svg>',
      mig: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#e5c07b" stroke-width="1.3"><path d="M3 3h7l3 3v7H3z"/><path d="M9.5 3v3H13M5.5 8.5h5M5.5 11h3.5"/></svg>',
      cache: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#73c991" stroke-width="1.3"><path d="M9 1.5L3.5 9h4l-.5 5.5L12.5 7h-4z"/></svg>',
      log: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#c586c0" stroke-width="1.3"><path d="M3 4h10M3 8h7M3 12h9"/><circle cx="12.5" cy="8" r="1.5" fill="#c586c0" stroke="none"/></svg>',
      cfg: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/></svg>',
      sun: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1"/></svg>',
      moon: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z"/></svg>',
    };

    const state = {
      meta: null,
      tab: "data", // "data" | "properties" | "er" | "migrations" | "caches" | "logs" | "configs"
      table: null,
      shard: INITIAL_SHARD || "",
      page: 1,
      perpage: 100,
      search: "",
      orders: [], // [{ col, dir }]
      transform: false,
      rowsData: null,
      selectedPks: new Set(),
      filters: [], // { col, op, val }
      hiddenCols: {}, // { [table]: Set<string> }
      tablesOpen: true,
      dataViewMode: "table", // "table" | "json"
      sqlText: "",
      customSqlResult: null,
      codeLog: [], // { ts, action, table, durationMs, code, sql }
      selectedLogIdx: 0,
      logExecResult: null,
      logViewMode: "table",
      erPositions: {}, // { [table]: { x, y } }
      erZoom: 1,
      erPan: { x: 0, y: 0 },
      erSelected: null,
      selectedMigration: null,
      theme: localStorage.getItem("xansql_studio_theme") || "dark",
    };
    let searchDebounceTimer = null;

    function applyTheme() {
      document.documentElement.setAttribute("data-theme", state.theme);
      document.getElementById("themeToggleBtn").innerHTML = state.theme === "dark" ? ICONS.sun : ICONS.moon;
    }
    applyTheme();
    document.getElementById("themeToggleBtn").onclick = () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      localStorage.setItem("xansql_studio_theme", state.theme);
      applyTheme();
    };

    function esc(v) {
      return String(v)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function highlightSql(sql) {
      return esc(sql).replace(
        /(--[^\\n]*)|(&#39;(?:[^&]|&(?!#39;))*&#39;|&quot;(?:[^&]|&(?!quot;))*&quot;|\`[^\`]*\`)|\\b(COUNT|SUM|AVG|MIN|MAX|COALESCE|LOWER|UPPER|LENGTH|DATE|NOW|IFNULL|CAST|ROUND)(?=\\s*\\()|\\b(await|const|let|SELECT|FROM|WHERE|JOIN|INNER|LEFT|RIGHT|FULL|CROSS|OUTER|ON|AND|OR|NOT|LIKE|ILIKE|BETWEEN|CASE|WHEN|THEN|ELSE|END|ORDER|GROUP|BY|HAVING|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|ALTER|DROP|TABLE|COLUMN|INDEX|PRAGMA|FOREIGN|KEY|REFERENCES|PRIMARY|UNIQUE|DEFAULT|CONSTRAINT|IF|EXISTS|BEGIN|COMMIT|ROLLBACK|UNION|ALL|DISTINCT|ASC|DESC|AS|IN|IS|NULL|TRUE|FALSE|find|findById|create|update|delete|export|seed|purgeCache|query)\\b|(?<!&#)\\b(\\d+(?:\\.\\d+)?)\\b/gi,
        (m, cmt, str, fn, kw, num) => {
          if (cmt) return '<span class="sql-cmt">' + cmt + '</span>';
          if (str) return '<span class="sql-str">' + str + '</span>';
          if (fn) return '<span class="sql-fn">' + fn + '</span>';
          if (kw) return '<span class="sql-kw">' + kw + '</span>';
          if (num) return '<span class="sql-num">' + num + '</span>';
          return m;
        }
      );
    }

    function displayModelName(model) {
      if (!model) return "Model";
      const clean = model.modelName.replace(/(Schema|Model)$/, "");
      return clean || model.modelName;
    }

    function highlightJson(val) {
      const jsonStr = typeof val === "string" ? val : JSON.stringify(val, null, 2);
      return esc(jsonStr).replace(
        /(&quot;(?:[^&]|&(?!quot;))*&quot;)(\\s*:)?|\\b(true|false|null)\\b|(?<!&#)-?\\b(\\d+(?:\\.\\d+)?)\\b/g,
        (m, str, colon, kw, num) => {
          if (str) return colon ? '<span class="sql-fn">' + str + '</span>' + colon : '<span class="sql-str">' + str + '</span>';
          if (kw) return '<span class="sql-kw">' + kw + '</span>';
          if (num) return '<span class="sql-num">' + num + '</span>';
          return m;
        }
      );
    }

    function modelVarName(model) {
      if (!model) return "Model";
      const base = model.modelName.replace(/Schema$/, "");
      return base.endsWith("Model") ? base : base + "Model";
    }

    function formatBytes(bytes) {
      if (bytes === undefined || bytes === null) return "";
      if (bytes < 1024) return bytes + " B";
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
      return (bytes / (1024 * 1024)).toFixed(2) + " MB";
    }

    function formatTsObj(val, indent) {
      if (val === null) return "null";
      if (val === undefined) return "undefined";
      if (typeof File !== "undefined" && val instanceof File) {
        return "file /* " + JSON.stringify(val.name) + " (" + formatBytes(val.size) + ") */";
      }
      if (typeof val === "string") return JSON.stringify(val);
      if (typeof val === "number" || typeof val === "boolean") return String(val);
      if (Array.isArray(val)) {
        return "[" + val.map((v) => formatTsObj(v, indent)).join(", ") + "]";
      }
      const entries = Object.entries(val).filter(([, v]) => v !== undefined);
      if (entries.length === 0) return "{}";
      const hasNested = entries.some(([, v]) => v && typeof v === "object" && !Array.isArray(v));
      if (indent === undefined || (indent > 0 && entries.length <= 2 && !hasNested)) {
        return "{ " + entries.map(([k, v]) => (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)) + ": " + formatTsObj(v)).join(", ") + " }";
      }
      const pad = "  ".repeat(indent + 1);
      const closePad = "  ".repeat(indent);
      return "{\\n" + entries.map(([k, v]) => pad + (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)) + ": " + formatTsObj(v, indent + 1) + ",").join("\\n") + "\\n" + closePad + "}";
    }

    function buildEffectiveWhere(model) {
      const baseWhere = buildWhereFromFilters(model);
      const q = (state.search || "").trim();
      if (!q) return baseWhere;
      const orParts = [];
      for (const c of model.columns) {
        if (c.kind === "string") orParts.push({ [c.name]: { contains: q, mode: "insensitive" } });
        else if ((c.kind === "id" || c.kind === "number") && /^-?\\d+(\\.\\d+)?$/.test(q)) orParts.push({ [c.name]: Number(q) });
      }
      if (!orParts.length) return baseWhere;
      const searchClause = orParts.length === 1 ? orParts[0] : { OR: orParts };
      if (baseWhere) return { AND: [baseWhere, searchClause] };
      return searchClause;
    }

    function buildOrderObj() {
      if (!state.orders || state.orders.length === 0) return undefined;
      const out = {};
      state.orders.forEach((o) => { out[o.col] = o.dir; });
      return out;
    }

    function sqlToXansqlCode(sql, fallbackModel) {
      const trimmed = (sql || "").trim().replace(/;+\\s*$/, "");
      const fallback = () => {
        const sqlOpts = state.shard ? ", [], { shard: " + JSON.stringify(state.shard) + " }" : "";
        return "await db.query(" + JSON.stringify(trimmed) + sqlOpts + ");";
      };
      if (!trimmed) return fallback();

      const match = trimmed.match(
        /^SELECT\\s+([\\s\\S]+?)\\s+FROM\\s+([a-zA-Z0-9_"\\x60\\[\\].]+)(?:\\s+WHERE\\s+([\\s\\S]+?))?(?:\\s+ORDER\\s+BY\\s+([\\s\\S]+?))?(?:\\s+LIMIT\\s+(\\d+(?:\\s*,\\s*\\d+)?))?(?:\\s+OFFSET\\s+(\\d+))?$/i,
      );
      if (!match) return fallback();

      const [, selRaw, tblRaw, whereRaw, orderRaw, limitRaw, offsetRaw] = match;
      const checkRest = [selRaw, whereRaw || ""].join(" ");
      if (/\\b(JOIN|GROUP\\s+BY|HAVING|UNION)\\b|\\(\\s*SELECT\\b/i.test(checkRest)) {
        return fallback();
      }

      const cleanId = (id) => {
        const s = id.trim().replace(/^[\\x60"\\[]|[\\x60"\\]]$/g, "");
        const dot = s.lastIndexOf(".");
        return dot >= 0 ? s.slice(dot + 1).replace(/^[\\x60"\\[]|[\\x60"\\]]$/g, "") : s;
      };
      const tblName = cleanId(tblRaw);
      const targetModel =
        (state.meta && state.meta.models ? state.meta.models.find((m) => m.table.toLowerCase() === tblName.toLowerCase()) : null) ||
        fallbackModel;
      const varName = modelVarName(targetModel);

      const splitTop = (str, sepRegex) => {
        const out = [];
        let cur = "";
        let quote = null;
        let depth = 0;
        for (let i = 0; i < str.length; i++) {
          const ch = str[i];
          if (quote) {
            cur += ch;
            if (ch === quote && str[i + 1] === quote) { cur += str[++i]; }
            else if (ch === quote) { quote = null; }
            continue;
          }
          if (ch === "'" || ch === '"') { quote = ch; cur += ch; continue; }
          if (ch === "(") { depth++; cur += ch; continue; }
          if (ch === ")") { depth = Math.max(0, depth - 1); cur += ch; continue; }
          if (depth === 0) {
            const sub = str.slice(i);
            const m = sub.match(sepRegex);
            if (m && m.index === 0) {
              out.push(cur.trim());
              cur = "";
              i += m[0].length - 1;
              continue;
            }
          }
          cur += ch;
        }
        if (cur.trim()) out.push(cur.trim());
        return out;
      };

      const parseLit = (raw) => {
        const t = raw.trim();
        if (/^NULL$/i.test(t)) return null;
        if (/^TRUE$/i.test(t)) return true;
        if (/^FALSE$/i.test(t)) return false;
        if (/^-?\\d+(\\.\\d+)?$/.test(t)) return Number(t);
        if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
          const inner = t.slice(1, -1);
          return t[0] === "'" ? inner.replace(/''/g, "'") : inner.replace(/""/g, '"');
        }
        return undefined;
      };

      const parseWhere = (expr) => {
        let s = expr.trim();
        while (s.startsWith("(") && s.endsWith(")")) {
          let depth = 0, wrapsAll = true, q = null;
          for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (q) { if (c === q && s[i + 1] !== q) q = null; else if (c === q) i++; continue; }
            if (c === "'" || c === '"') { q = c; continue; }
            if (c === "(") depth++;
            else if (c === ")") { depth--; if (depth === 0 && i < s.length - 1) { wrapsAll = false; break; } }
          }
          if (wrapsAll) s = s.slice(1, -1).trim();
          else break;
        }
        const orParts = splitTop(s, /^\\s+OR\\s+/i);
        if (orParts.length > 1) {
          const parsedOr = orParts.map(parseWhere);
          if (parsedOr.some((x) => !x)) return null;
          return { OR: parsedOr };
        }
        const andParts = splitTop(s, /^\\s+AND\\s+/i);
        if (andParts.length > 1) {
          const parsedAnd = andParts.map(parseWhere);
          if (parsedAnd.some((x) => !x)) return null;
          return { AND: parsedAnd };
        }

        let pm;
        if ((pm = s.match(/^([a-zA-Z0-9_"\\x60\\[\\].]+)\\s+IS\\s+NOT\\s+NULL$/i))) {
          return { [cleanId(pm[1])]: { not: null } };
        }
        if ((pm = s.match(/^([a-zA-Z0-9_"\\x60\\[\\].]+)\\s+IS\\s+NULL$/i))) {
          return { [cleanId(pm[1])]: null };
        }
        if ((pm = s.match(/^([a-zA-Z0-9_"\\x60\\[\\].]+)\\s+(NOT\\s+)?IN\\s*\\(([\\s\\S]+)\\)$/i))) {
          const vals = splitTop(pm[3], /^\\s*,\\s*/).map(parseLit);
          if (vals.some((v) => v === undefined)) return null;
          return { [cleanId(pm[1])]: { [pm[2] ? "notIn" : "in"]: vals } };
        }
        if ((pm = s.match(/^([a-zA-Z0-9_"\\x60\\[\\].]+)\\s+LIKE\\s+([\\s\\S]+)$/i))) {
          const pat = parseLit(pm[2]);
          if (typeof pat !== "string") return null;
          const col = cleanId(pm[1]);
          if (pat.startsWith("%") && pat.endsWith("%")) return { [col]: { contains: pat.slice(1, -1) } };
          if (pat.endsWith("%")) return { [col]: { startsWith: pat.slice(0, -1) } };
          if (pat.startsWith("%")) return { [col]: { endsWith: pat.slice(1) } };
          return { [col]: pat };
        }
        if ((pm = s.match(/^([a-zA-Z0-9_"\\x60\\[\\].]+)\\s*(!=|<>|>=|<=|=|>|<)\\s*([\\s\\S]+)$/))) {
          const col = cleanId(pm[1]);
          const op = pm[2];
          const val = parseLit(pm[3]);
          if (val === undefined) return null;
          if (op === "=") return { [col]: val };
          if (op === "!=" || op === "<>") return { [col]: { not: val } };
          if (op === ">") return { [col]: { gt: val } };
          if (op === ">=") return { [col]: { gte: val } };
          if (op === "<") return { [col]: { lt: val } };
          if (op === "<=") return { [col]: { lte: val } };
        }
        return null;
      };

      let whereObj;
      if (whereRaw) {
        const parsedW = parseWhere(whereRaw);
        if (!parsedW) return fallback();
        whereObj = parsedW;
      }

      const selTrim = selRaw.trim();
      if (/^COUNT\\s*\\(\\s*\\*\\s*\\)$/i.test(selTrim) && !orderRaw && !limitRaw && !offsetRaw) {
        const cntArgs = [];
        if (whereObj) cntArgs.push(formatTsObj(whereObj));
        if (state.shard) cntArgs.push(formatTsObj({ shard: state.shard }));
        return "await " + varName + ".count(" + cntArgs.join(", ") + ");";
      }

      const args = {};
      if (selTrim !== "*") {
        const cols = splitTop(selTrim, /^\\s*,\\s*/);
        const selObj = {};
        for (const c of cols) {
          const id = cleanId(c);
          if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(id)) return fallback();
          selObj[id] = true;
        }
        args.select = selObj;
      }
      if (whereObj) args.where = whereObj;
      if (orderRaw) {
        const ordObj = {};
        for (const part of splitTop(orderRaw, /^\\s*,\\s*/)) {
          const om = part.match(/^([a-zA-Z0-9_"\\x60\\[\\].]+)(?:\\s+(ASC|DESC))?$/i);
          if (!om) return fallback();
          ordObj[cleanId(om[1])] = (om[2] || "ASC").toLowerCase();
        }
        args.order = ordObj;
      }
      if (limitRaw || offsetRaw) {
        const limObj = {};
        if (limitRaw && limitRaw.includes(",")) {
          const [a, b] = limitRaw.split(",").map((n) => Number(n.trim()));
          limObj.take = b;
          if (a > 0) limObj.skip = a;
        } else {
          if (limitRaw) limObj.take = Number(limitRaw);
          if (offsetRaw && Number(offsetRaw) > 0) limObj.skip = Number(offsetRaw);
        }
        args.limit = limObj;
      }
      if (state.shard) args.shard = state.shard;
      return "await " + varName + ".find(" + formatTsObj(args, 0) + ");";
    }

    function buildXansqlFindCode(model, multiline) {
      const varName = modelVarName(model);
      const args = {};
      const where = buildEffectiveWhere(model);
      if (where) args.where = where;
      const order = buildOrderObj();
      if (order) args.order = order;
      args.limit = { take: state.perpage, skip: (state.page - 1) * state.perpage };
      if (state.shard) args.shard = state.shard;
      if (!state.transform) args.transform = false;
      const serialized = multiline ? formatTsObj(args, 0) : formatTsObj(args);
      return "await " + varName + ".find(" + serialized + ");";
    }

    function buildLiveSqlPreview(model) {
      const engine = state.meta ? state.meta.engine : "sqlite";
      const qId = (id) => engine === "mysql" ? "\`" + id + "\`" : '"' + id + '"';
      const escLit = (v) => v === null ? "NULL" : (typeof v === "number" || typeof v === "boolean" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");
      const sqlOps = [];
      for (const f of state.filters) {
        const colSql = qId(f.col);
        if (f.op === "eq") sqlOps.push(colSql + " = " + escLit(f.val));
        else if (f.op === "ne") sqlOps.push(colSql + " != " + escLit(f.val));
        else if (f.op === "contains") sqlOps.push(colSql + " LIKE " + escLit("%" + f.val + "%"));
        else if (f.op === "startsWith") sqlOps.push(colSql + " LIKE " + escLit(f.val + "%"));
        else if (f.op === "gt") sqlOps.push(colSql + " > " + escLit(f.val));
        else if (f.op === "gte") sqlOps.push(colSql + " >= " + escLit(f.val));
        else if (f.op === "lt") sqlOps.push(colSql + " < " + escLit(f.val));
        else if (f.op === "lte") sqlOps.push(colSql + " <= " + escLit(f.val));
        else if (f.op === "isNull") sqlOps.push(colSql + " IS NULL");
        else if (f.op === "notNull") sqlOps.push(colSql + " IS NOT NULL");
      }
      const sq = (state.search || "").trim();
      if (sq) {
        const parts = [];
        for (const c of model.columns) {
          if (c.kind === "string") parts.push(qId(c.name) + " LIKE " + escLit("%" + sq + "%"));
          else if ((c.kind === "id" || c.kind === "number") && /^-?\\d+(\\.\\d+)?$/.test(sq)) parts.push(qId(c.name) + " = " + sq);
        }
        if (parts.length) sqlOps.push("(" + parts.join(" OR ") + ")");
      }
      const whereClause = sqlOps.length ? " WHERE " + sqlOps.join(" AND ") : "";
      const orderClause = state.orders.length > 0
        ? " ORDER BY " + state.orders.map((o) => qId(o.col) + " " + o.dir.toUpperCase()).join(", ")
        : " ORDER BY " + qId(model.pkColumn) + " ASC";
      const skip = (state.page - 1) * state.perpage;
      return "SELECT * FROM " + qId(model.table) + whereClause + orderClause + " LIMIT " + state.perpage + (skip > 0 ? " OFFSET " + skip : "") + ";";
    }

    function logCode(action, table, code, durationMs, sql) {
      state.codeLog.unshift({
        ts: new Date().toLocaleTimeString(),
        action,
        table,
        durationMs: durationMs ?? null,
        code,
        sql: sql || null,
      });
      if (state.codeLog.length > 50) state.codeLog.pop();
      state.selectedLogIdx = 0;
      const badge = document.getElementById("navLogsBadge");
      if (badge) badge.textContent = String(state.codeLog.length);
    }

    function showToast(msg, isError) {
      const el = document.getElementById("toast");
      el.textContent = msg;
      el.className = "toast show " + (isError ? "err" : "ok");
      clearTimeout(el._timer);
      el._timer = setTimeout(() => { el.className = "toast"; }, 3500);
    }

    async function api(path, body) {
      const opts = body === undefined
        ? { method: "GET", headers: { "x-studio-token": STUDIO_TOKEN } }
        : {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-studio-token": STUDIO_TOKEN,
            },
            body: JSON.stringify({ ...body, shard: state.shard || undefined }),
          };
      const res = await fetch(path, opts);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      return data;
    }

    function currentModel() {
      if (!state.meta || !state.table) return null;
      return state.meta.models.find((m) => m.table === state.table) || null;
    }

    function defaultSqlForTable(table) {
      return "SELECT * FROM " + table + " LIMIT " + state.perpage;
    }

    function buildWhereFromFilters(model) {
      if (!state.filters.length) return undefined;
      const parts = state.filters.map((f) => {
        const colMeta = model.columns.find((c) => c.name === f.col);
        let parsedVal = f.val;
        if (colMeta && (colMeta.kind === "number" || colMeta.kind === "id" || colMeta.kind === "one") && f.val !== "") {
          const n = Number(f.val);
          if (!Number.isNaN(n)) parsedVal = n;
        } else if (colMeta && colMeta.kind === "boolean") {
          parsedVal = f.val === "true" || f.val === "1";
        }
        if (f.op === "eq") return { [f.col]: parsedVal };
        if (f.op === "ne") return { [f.col]: { not: parsedVal } };
        if (f.op === "contains") return { [f.col]: { contains: String(f.val), mode: "insensitive" } };
        if (f.op === "startsWith") return { [f.col]: { startsWith: String(f.val), mode: "insensitive" } };
        if (f.op === "gt") return { [f.col]: { gt: parsedVal } };
        if (f.op === "gte") return { [f.col]: { gte: parsedVal } };
        if (f.op === "lt") return { [f.col]: { lt: parsedVal } };
        if (f.op === "lte") return { [f.col]: { lte: parsedVal } };
        if (f.op === "isNull") return { [f.col]: null };
        if (f.op === "notNull") return { [f.col]: { not: null } };
        return { [f.col]: parsedVal };
      });
      return parts.length === 1 ? parts[0] : { AND: parts };
    }

    function closePopover() {
      document.getElementById("floatingPopover").classList.remove("open");
    }
    document.addEventListener("click", (e) => {
      const pop = document.getElementById("floatingPopover");
      if (pop.classList.contains("open") && !pop.contains(e.target) && !e.target.closest("[data-keep-pop]")) {
        closePopover();
      }
    });

    function openModal(title, bodyHtml, footHtml) {
      closePopover();
      document.getElementById("modalTitle").textContent = title;
      document.getElementById("modalBody").innerHTML = bodyHtml;
      document.getElementById("modalFoot").innerHTML = footHtml;
      document.getElementById("modalBackdrop").classList.add("open");
    }
    function closeModal() {
      document.getElementById("modalBackdrop").classList.remove("open");
    }
    document.getElementById("modalCloseBtn").onclick = closeModal;
    document.getElementById("modalBackdrop").onclick = (e) => { if (e.target.id === "modalBackdrop") closeModal(); };

    function closeDrawer() {
      document.getElementById("drawerBackdrop").classList.remove("open");
    }
    document.getElementById("drawerCloseBtn").onclick = closeDrawer;
    document.getElementById("drawerBackdrop").onclick = (e) => { if (e.target.id === "drawerBackdrop") closeDrawer(); };

    async function loadMeta() {
      const q = state.shard ? "?shard=" + encodeURIComponent(state.shard) : "";
      state.meta = await api("/api/meta" + q);
      document.getElementById("topDbName").textContent = state.meta.dbName;
      document.getElementById("sidebarEngine").textContent = state.meta.engine;

      const shardSel = document.getElementById("shardSelect");
      const shards = state.meta.shards || [];
      shardSel.innerHTML = '<option value="">default</option>' +
        shards.map((s) => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join("");
      shardSel.value = state.shard || "";

      if (!state.table && state.meta.models.length > 0) {
        state.table = state.meta.models[0].table;
        state.sqlText = "";
      } else if (state.table && !currentModel() && state.meta.models.length > 0) {
        state.table = state.meta.models[0].table;
        state.sqlText = "";
      }
      syncTabs();
      await loadActiveTab();
    }

    function renderExplorer() {
      const tree = document.getElementById("explorerTree");
      const footer = document.getElementById("sidebarFooter");
      if (!state.meta) return;
      const models = state.meta.models || [];
      const isModelTab = state.tab === "data" || state.tab === "properties";
      const pendingMigs = (state.meta.migrations || []).filter((g) => !g.applied).length;
      const relCount = models.reduce((acc, m) => acc + m.columns.filter((c) => c.relation && c.relation.type === "one").length, 0);

      const modelsHdr = '<div class="tree-group-hdr" id="treeTablesToggle">' +
        '<div class="tree-group-left">' + (state.tablesOpen ? ICONS.chevDown : ICONS.chevRight) +
        '<span>Models <span style="color:var(--muted);">(' + models.length + ')</span></span></div></div>';

      const modelRows = state.tablesOpen
        ? models.map((m) => {
            const active = isModelTab && m.table === state.table ? " active" : "";
            const cnt = m.rowCount === null ? "-" : (m.rowCount > 0 ? String(m.rowCount) : "0");
            const mLabel = displayModelName(m);
            return '<div class="tree-row' + active + '" data-table="' + esc(m.table) + '" title="' + esc(m.modelName + " (" + m.table + ")") + '">' +
              '<div class="tree-row-left">' + ICONS.table + '<span class="tree-row-name">' + esc(mLabel) + '</span></div>' +
              '<span class="tree-row-cnt">' + esc(cnt) + '</span>' +
              '<div class="tree-row-actions">' +
                '<button data-act="props" title="Schema">' + ICONS.edit + '</button>' +
                '<button data-act="data" title="Browse Data">' + ICONS.table + '</button>' +
              '</div></div>';
          }).join("")
        : "";

      const navGroup =
        '<div class="nav-section-lbl">Workspace</div>' +
        '<div class="nav-item' + (state.tab === "er" ? " active" : "") + '" data-nav="er">' +
          '<div class="nav-item-left">' + ICONS.er + '<span>ER Diagram</span></div>' +
          (relCount > 0 ? '<span class="nav-badge">' + relCount + ' rel</span>' : "") +
        '</div>' +
        '<div class="nav-item' + (state.tab === "migrations" ? " active" : "") + '" data-nav="migrations">' +
          '<div class="nav-item-left">' + ICONS.mig + '<span>Migrations</span></div>' +
          (pendingMigs > 0
            ? '<span class="nav-badge warn">' + pendingMigs + ' pending</span>'
            : ((state.meta.migrations || []).length ? '<span class="nav-badge ok">' + state.meta.migrations.length + '</span>' : "")) +
        '</div>' +
        '<div class="nav-item' + (state.tab === "caches" ? " active" : "") + '" data-nav="caches">' +
          '<div class="nav-item-left">' + ICONS.cache + '<span>Caches</span></div>' +
          '<span class="nav-badge ' + (state.meta.features.cache ? "ok" : "") + '">' + (state.meta.features.cache ? "on" : "off") + '</span>' +
        '</div>' +
        '<div class="nav-item' + (state.tab === "logs" ? " active" : "") + '" data-nav="logs">' +
          '<div class="nav-item-left">' + ICONS.log + '<span>Logs</span></div>' +
          '<span class="nav-badge" id="navLogsBadge">' + state.codeLog.length + '</span>' +
        '</div>';

      tree.innerHTML = modelsHdr + modelRows + navGroup;

      footer.innerHTML =
        '<div class="nav-item' + (state.tab === "configs" ? " active" : "") + '" data-nav="configs">' +
          '<div class="nav-item-left">' + ICONS.cfg + '<span>Configs</span></div>' +
          '<span class="nav-badge">' + esc(state.meta.engine) + '</span>' +
        '</div>';

      document.getElementById("treeTablesToggle").onclick = () => {
        state.tablesOpen = !state.tablesOpen;
        renderExplorer();
      };

      tree.querySelectorAll("[data-table]").forEach((rowEl) => {
        rowEl.onclick = async (e) => {
          const actBtn = e.target.closest("[data-act]");
          const tbl = rowEl.getAttribute("data-table");
          state.table = tbl;
          state.page = 1;
          state.orders = [];
          state.search = "";
          state.filters = [];
          state.selectedPks.clear();
          state.sqlText = "";
          state.customSqlResult = null;
          if (actBtn && actBtn.getAttribute("data-act") === "props") {
            state.tab = "properties";
          } else if (state.tab !== "data" && state.tab !== "properties") {
            state.tab = "data";
          }
          syncTabs();
          renderExplorer();
          await loadActiveTab();
        };
      });

      document.querySelectorAll("[data-nav]").forEach((navEl) => {
        navEl.onclick = async () => {
          await switchTab(navEl.getAttribute("data-nav"));
        };
      });
    }

    function syncTabs() {
      const strip = document.getElementById("topTabs");
      const m = currentModel();
      if (state.tab === "data" || state.tab === "properties") {
        strip.innerHTML =
          '<button class="tab-btn' + (state.tab === "data" ? " active" : "") + '" data-tab="data">DATA</button>' +
          '<button class="tab-btn' + (state.tab === "properties" ? " active" : "") + '" data-tab="properties">Schema</button>' +
          (m ? '<span style="margin-left:10px;font-size:12px;color:var(--muted);font-family:var(--mono);">' + esc(displayModelName(m)) + ' <span style="opacity:0.65;">(' + esc(m.table) + ')</span></span>' : "");
        strip.querySelectorAll("[data-tab]").forEach((btn) => {
          btn.onclick = () => switchTab(btn.getAttribute("data-tab"));
        });
      } else {
        const titles = {
          er: "ER Diagram · Visual Schema Map",
          migrations: "Migrations & Schema Push",
          caches: "Cache Management",
          logs: "SQL & Xansql Query Logs",
          configs: "Database Configuration & Diagnostics",
        };
        strip.innerHTML = '<button class="tab-btn active">' + esc(titles[state.tab] || state.tab) + '</button>';
      }
      renderExplorer();
    }

    async function switchTab(tab) {
      state.tab = tab;
      syncTabs();
      await loadActiveTab();
    }

    async function loadActiveTab() {
      if (state.tab === "data") await loadDataView();
      else if (state.tab === "properties") renderPropertiesView();
      else if (state.tab === "er") renderErView();
      else if (state.tab === "migrations") await renderMigrationsView();
      else if (state.tab === "caches") renderCachesView();
      else if (state.tab === "logs") renderLogsView();
      else if (state.tab === "configs") renderConfigsView();
    }

    async function loadDataView() {
      const model = currentModel();
      const wrap = document.getElementById("workspaceContent");
      if (!model) {
        wrap.innerHTML = '<div class="empty-box">No models registered on this database.</div>';
        return;
      }
      if (model.rowCount === null) {
        wrap.innerHTML = '<div class="empty-box"><p>Table <strong>' + esc(model.table) + '</strong> does not exist in DB yet.</p><button class="btn-solid" onclick="openPushPreviewModal()">Push Schema</button></div>';
        return;
      }

      state.customSqlResult = null;
      state.sqlText = "";
      const order = buildOrderObj();
      const where = buildWhereFromFilters(model);
      try {
        state.rowsData = await api("/api/rows/paginate", {
          table: model.table,
          page: state.page,
          perpage: state.perpage,
          search: state.search || undefined,
          where,
          order,
          transform: state.transform,
        });
        logCode("find", model.table, buildXansqlFindCode(model, true), state.rowsData.durationMs, buildLiveSqlPreview(model));
        renderDataView(model);
      } catch (err) {
        wrap.innerHTML = '<div class="empty-box"><p style="color:var(--red);">' + esc(err.message) + '</p><button class="btn-solid" onclick="openPushPreviewModal()">Push Schema</button></div>';
      }
    }

    function formatGridCell(col, rawVal) {
      if (rawVal === null || rawVal === undefined) {
        return '<span class="null-txt">(NULL)</span>';
      }
      if (col.relation && col.relation.type === "one") {
        const display = typeof rawVal === "object" ? rawVal[col.relation.targetPk] : rawVal;
        return '<span class="fk-chip" data-jump="' + esc(col.relation.targetTable) + '">' + esc(display) + '</span>';
      }
      if (col.kind === "boolean" || typeof rawVal === "boolean") {
        const truthy = rawVal === true || rawVal === 1 || rawVal === "true";
        return '<span class="val-pill ' + (truthy ? "pill-true" : "pill-false") + '">' + esc(truthy) + '</span>';
      }
      if (col.enumValues && col.enumValues.length) {
        const idx = Math.max(0, col.enumValues.indexOf(String(rawVal))) % 3;
        return '<span class="val-pill pill-enum-' + idx + '">' + esc(rawVal) + '</span>';
      }
      if (typeof rawVal === "object") {
        const label = Array.isArray(rawVal)
          ? "[" + rawVal.length + " items]"
          : "{" + Object.keys(rawVal).length + " keys}";
        return '<span class="val-pill pill-json">' + esc(label) + '</span>';
      }
      return esc(String(rawVal));
    }

    function renderDataView(model) {
      const wrap = document.getElementById("workspaceContent");
      const activeEl = document.activeElement;
      const restoreSearchFocus = Boolean(activeEl && activeEl.id === "searchInput");
      const searchSelStart = restoreSearchFocus && typeof activeEl.selectionStart === "number" ? activeEl.selectionStart : null;
      const searchSelEnd = restoreSearchFocus && typeof activeEl.selectionEnd === "number" ? activeEl.selectionEnd : null;

      const hidden = state.hiddenCols[model.table] || new Set();
      const allCols = model.columns.filter((c) => c.kind !== "many");
      const dataCols = allCols.filter((c) => !hidden.has(c.name));
      const res = state.rowsData || { total: 0, page: 1, perpage: state.perpage, pages: 1, results: [], durationMs: 0 };
      const rows = res.results || [];
      const pkCol = model.pkColumn;

      const allChecked = rows.length > 0 && rows.every((r) => state.selectedPks.has(r[pkCol]));
      const selCount = state.selectedPks.size;
      const activeFilterCols = new Set(state.filters.map((f) => f.col));

      const liveSql = buildLiveSqlPreview(model);
      const customSqlActive = Boolean(state.customSqlResult);
      const sqlValue = state.sqlText ? state.sqlText : liveSql;
      const isSqlEdited = Boolean(state.sqlText && state.sqlText.trim() !== liveSql.trim());
      const lineNums = sqlValue.split("\\n").map((_, i) => i + 1).join("\\n");

      const sqlEditorHtml =
        '<div class="sql-ce">' +
          '<div class="sql-ce-lines" id="sqlCeLines">' + lineNums + '</div>' +
          '<div class="sql-ce-body">' +
            '<pre class="sql-ce-hl" id="sqlCeBackdrop" aria-hidden="true">' + highlightSql(sqlValue + (sqlValue.endsWith("\\n") ? " " : "")) + '</pre>' +
            '<textarea class="sql-ce-input" id="inlineSqlInput" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="SELECT * FROM ... (Ctrl+Enter to run)">' + esc(sqlValue) + '</textarea>' +
          '</div>' +
        '</div>';

      const chipsHtml = !state.customSqlResult && (state.filters.length > 0 || state.orders.length > 0)
        ? '<div class="filter-chips">' +
            (state.filters.length > 0
              ? '<span style="font-size:12px;color:var(--muted);">Filters:</span>' +
                state.filters.map((f, idx) =>
                  '<span class="f-chip">' + esc(f.col + " " + f.op + (f.val !== "" ? " " + f.val : "")) +
                  '<button data-rm-filter="' + idx + '">✕</button></span>'
                ).join("") +
                '<button id="clearFiltersBtn" style="font-size:12px;padding:2px 6px;">Clear filters</button>'
              : "") +
            (state.orders.length > 0
              ? '<span style="font-size:12px;color:var(--muted);' + (state.filters.length > 0 ? "margin-left:8px;" : "") + '">Sort:</span>' +
                state.orders.map((o, idx) =>
                  '<span class="f-chip">' + esc(o.col + (o.dir === "asc" ? " ↑" : " ↓")) +
                  '<button data-rm-order="' + idx + '">✕</button></span>'
                ).join("") +
                '<button id="clearOrdersBtn" style="font-size:12px;padding:2px 6px;">Clear sort</button>'
              : "") +
          '</div>'
        : "";

      const thead = '<thead><tr>' +
        '<th class="util-col"><input type="checkbox" id="selAllChk"' + (allChecked ? " checked" : "") + ' /></th>' +
        '<th class="util-col" title="Inspect row"></th>' +
        dataCols.map((c) => {
          const ordIdx = state.orders.findIndex((o) => o.col === c.name);
          const ordEntry = ordIdx >= 0 ? state.orders[ordIdx] : null;
          const sortIcon = ordEntry
            ? (ordEntry.dir === "asc" ? " ↑" : " ↓") + (state.orders.length > 1 ? String(ordIdx + 1) : "")
            : "";
          const reqStar = !c.nullable && !c.primary && !c.hasDefault ? '<span class="req-star">*</span>' : "";
          const pkIcon = c.primary ? ICONS.key + " " : "";
          const fActive = activeFilterCols.has(c.name) ? " active" : "";
          return '<th>' +
            '<div class="th-top">' +
              '<div class="th-title" data-sort="' + esc(c.name) + '">' + pkIcon + reqStar + '<span>' + esc(c.name) + sortIcon + '</span></div>' +
              '<button type="button" class="funnel-btn' + fActive + '" data-filter-col="' + esc(c.name) + '" data-keep-pop="1" title="Filter ' + esc(c.name) + '">' + ICONS.funnel + '</button>' +
            '</div>' +
            '<div class="th-type">' + esc(c.kind) + '</div>' +
          '</th>';
        }).join("") +
      '</tr></thead>';

      const tbody = rows.length === 0
        ? '<tbody><tr><td colspan="' + (dataCols.length + 2) + '" style="text-align:center;color:var(--muted);padding:24px;">No rows found.</td></tr></tbody>'
        : '<tbody>' + rows.map((row, rIdx) => {
            const pkVal = row[pkCol];
            const checked = state.selectedPks.has(pkVal);
            const cells = dataCols.map((c) => {
              const rawVal = row[c.name];
              const copyStr = rawVal === null || rawVal === undefined ? "" : (typeof rawVal === "object" ? JSON.stringify(rawVal) : String(rawVal));
              const cellHtml = '<div class="cell-inner"><span class="cell-val">' + formatGridCell(c, rawVal) + '</span>' +
                (rawVal !== null && rawVal !== undefined
                  ? '<button type="button" class="copy-cell-btn" data-copy="' + esc(copyStr) + '" title="Copy value">' + ICONS.copy + '</button>'
                  : "") +
                '</div>';
              return '<td data-row="' + rIdx + '" data-col="' + esc(c.name) + '">' + cellHtml + '</td>';
            }).join("");
            return '<tr class="' + (checked ? "selected" : "") + '">' +
              '<td class="util-col"><input type="checkbox" class="row-chk" data-pk="' + esc(pkVal) + '"' + (checked ? " checked" : "") + ' /></td>' +
              '<td class="util-col"><button type="button" data-inspect="' + rIdx + '" title="Inspect row">' + ICONS.chevRight + '</button></td>' +
              cells +
            '</tr>';
          }).join("") + '</tbody>';

      let gridSectionHtml = "";
      const activeRows = state.customSqlResult ? (state.customSqlResult.results || []) : rows;
      if (state.dataViewMode === "json") {
        const jsonPayload = state.customSqlResult && (!state.customSqlResult.results || state.customSqlResult.results.length === 0)
          ? state.customSqlResult
          : activeRows;
        gridSectionHtml =
          '<div class="panel-pad" style="display:flex;flex-direction:column;gap:10px;">' +
            '<div class="code-card">' +
              '<div class="code-card-head">' +
                '<span>JSON Output · ' + (Array.isArray(jsonPayload) ? jsonPayload.length + " row(s)" : "Query Result") + '</span>' +
                '<button type="button" id="copyJsonViewBtn" style="padding:2px 8px;font-size:12px;">' + ICONS.copy + ' Copy JSON</button>' +
              '</div>' +
              '<pre>' + highlightJson(jsonPayload) + '</pre>' +
            '</div>' +
          '</div>';
      } else if (state.customSqlResult) {
        const cres = state.customSqlResult;
        const cRows = cres.results || [];
        if (cRows.length === 0) {
          gridSectionHtml = '<div class="panel-pad"><pre>' + highlightJson(cres) + '</pre></div>';
        } else {
          const cKeys = Object.keys(cRows[0]);
          gridSectionHtml = '<table class="ide-grid"><thead><tr>' +
            cKeys.map((k) => '<th><div class="th-title"><span>' + esc(k) + '</span></div></th>').join("") +
            '</tr></thead><tbody>' +
            cRows.map((r) => '<tr>' + cKeys.map((k) => '<td>' + (r[k] === null || r[k] === undefined ? '<span class="null-txt">(NULL)</span>' : esc(typeof r[k] === "object" ? JSON.stringify(r[k]) : String(r[k]))) + '</td>').join("") + '</tr>').join("") +
            '</tbody></table>';
        }
      } else {
        gridSectionHtml = '<table class="ide-grid">' + thead + tbody + '</table>';
      }

      wrap.innerHTML =
        '<div class="sql-ribbon">' +
          '<div class="query-shell">' +
            '<div class="query-shell-head">' +
              '<div style="display:flex;align-items:center;gap:8px;">' +
                '<span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-family:var(--mono);color:var(--text-bright);">' + ICONS.query + ' SQL Editor</span>' +
                (isSqlEdited || customSqlActive ? '<span class="badge ok">edited</span>' : "") +
              '</div>' +
              '<div class="query-shell-actions">' +
                '<span style="font-size:11px;color:var(--muted);margin-right:4px;">Ctrl+Enter to run · Tab</span>' +
                (isSqlEdited || customSqlActive ? '<button type="button" id="resetSqlBtn" title="Reset SQL to table query" style="padding:3px 9px;font-size:12px;">Reset</button>' : "") +
                '<button type="button" id="copyBarCodeBtn" title="Copy SQL" style="padding:3px 9px;font-size:12px;">' + ICONS.copy + '<span>Copy</span></button>' +
                '<button type="button" id="inlineRunSqlBtn" class="btn-outline" style="padding:3px 10px;font-size:12px;" title="Execute SQL query">' + ICONS.play + '<span>Run</span></button>' +
              '</div>' +
            '</div>' +
            '<div class="sql-hl-wrap">' + sqlEditorHtml + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="action-bar">' +
          '<div class="action-left">' +
            (state.customSqlResult
              ? '<button class="btn-outline" id="backToTableBtn" title="Return to table browser">← Table</button>'
              : "") +
            '<div class="search-box">' + ICONS.search + '<input id="searchInput" placeholder="Search Results" value="' + esc(state.search) + '" /></div>' +
            '<button id="seedBtn" title="Generate Fake Rows (Faker)">' + ICONS.seed + '<span>Mock</span></button>' +
            '<button id="addRowBtn" title="Insert New Row">' + ICONS.plus + '</button>' +
            '<button id="editSelBtn" title="Edit Selected Row"' + (selCount === 1 ? "" : " disabled") + '>' + ICONS.edit + '</button>' +
            '<button id="delSelBtn" title="Delete Selected Row(s)"' + (selCount > 0 ? "" : " disabled") + '>' + ICONS.trash + '</button>' +
            '<button id="refreshGridBtn" title="Refresh">' + ICONS.refresh + '</button>' +
            '<span class="divider"></span>' +
            '<button id="colsBtn" data-keep-pop="1" title="Show/Hide Columns">' + ICONS.cols + '<span>Columns</span></button>' +
            '<button id="importBtn" title="Import CSV / JSON">' + ICONS.importIcon + '<span>Import</span></button>' +
            '<button id="exportBtn" title="Export CSV / JSON / SQL">' + ICONS.exportIcon + '<span>Export</span></button>' +
            '<label style="display:inline-flex;align-items:center;gap:5px;margin-left:4px;color:var(--muted);font-size:12.5px;cursor:pointer;">' +
              '<input id="transformToggle" type="checkbox"' + (state.transform ? " checked" : "") + ' /> Transforms' +
            '</label>' +
            '<span class="divider"></span>' +
            '<div class="mode-switch" title="Switch Table / JSON View">' +
              '<button type="button" id="viewTableBtn" class="' + (state.dataViewMode === "table" ? "active" : "") + '">Table</button>' +
              '<button type="button" id="viewJsonBtn" class="' + (state.dataViewMode === "json" ? "active" : "") + '">JSON</button>' +
            '</div>' +
            '<button type="button" id="xansqlCodeBtn" title="View Xansql ORM Code in Right Drawer">' + ICONS.code + '<span>Code</span></button>' +
          '</div>' +
          '<div class="action-right">' +
            (state.customSqlResult
              ? '<div class="pager"><span class="badge ok">Custom SQL</span><span class="cost">Cost: ' + state.customSqlResult.durationMs + 'ms</span><span style="color:var(--muted);">Rows ' + (state.customSqlResult.results ? state.customSqlResult.results.length : 0) + '</span></div>'
              : '<div class="pager">' +
                  '<span class="cost">Cost: ' + (res.durationMs ?? 0) + 'ms</span>' +
                  '<button id="prevPage"' + (res.page <= 1 ? " disabled" : "") + '>' + ICONS.chevRight.replace("6 4l4 4-4 4", "10 4l-4 4 4 4") + '</button>' +
                  '<span class="page-num">' + res.page + '</span>' +
                  '<button id="nextPage"' + (res.page >= res.pages ? " disabled" : "") + '>' + ICONS.chevRight + '</button>' +
                  '<span style="color:var(--muted);margin-left:4px;">Total ' + res.total + '</span>' +
                '</div>') +
          '</div>' +
        '</div>' +
        chipsHtml +
        '<div class="grid-area">' + gridSectionHtml + '</div>';

      // Wire Live SQL Code Editor
      const inlineSql = document.getElementById("inlineSqlInput");
      const backdrop = document.getElementById("sqlCeBackdrop");
      const linesEl = document.getElementById("sqlCeLines");
      const syncSqlHighlight = () => {
        const v = inlineSql.value;
        state.sqlText = v;
        if (backdrop) backdrop.innerHTML = highlightSql(v + (v.endsWith("\\n") ? " " : ""));
        if (linesEl) linesEl.textContent = v.split("\\n").map((_, i) => i + 1).join("\\n");
      };
      const syncSqlScroll = () => {
        if (backdrop) {
          backdrop.scrollTop = inlineSql.scrollTop;
          backdrop.scrollLeft = inlineSql.scrollLeft;
        }
        if (linesEl) linesEl.scrollTop = inlineSql.scrollTop;
      };
      inlineSql.oninput = () => {
        syncSqlHighlight();
        syncSqlScroll();
      };
      inlineSql.onscroll = syncSqlScroll;
      inlineSql.onkeydown = async (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          state.sqlText = inlineSql.value;
          await runInlineSql(state.sqlText, model);
        } else if (e.key === "Tab") {
          e.preventDefault();
          const start = inlineSql.selectionStart;
          const end = inlineSql.selectionEnd;
          const val = inlineSql.value;
          inlineSql.value = val.slice(0, start) + "  " + val.slice(end);
          inlineSql.selectionStart = inlineSql.selectionEnd = start + 2;
          syncSqlHighlight();
        }
      };

      document.getElementById("copyBarCodeBtn").onclick = async () => {
        await navigator.clipboard.writeText(inlineSql.value || liveSql);
        showToast("Copied SQL");
      };
      const resetSqlBtn = document.getElementById("resetSqlBtn");
      if (resetSqlBtn) {
        resetSqlBtn.onclick = () => {
          state.sqlText = "";
          if (state.customSqlResult) {
            state.customSqlResult = null;
            loadDataView();
          } else {
            renderDataView(model);
          }
        };
      }
      document.getElementById("inlineRunSqlBtn").onclick = () => {
        runInlineSql(inlineSql.value || liveSql, model);
      };

      // Wire Table / JSON Switch & Xansql Code Drawer
      document.getElementById("viewTableBtn").onclick = () => {
        if (state.dataViewMode !== "table") {
          state.dataViewMode = "table";
          renderDataView(model);
        }
      };
      document.getElementById("viewJsonBtn").onclick = () => {
        if (state.dataViewMode !== "json") {
          state.dataViewMode = "json";
          renderDataView(model);
        }
      };
      const copyJsonBtn = document.getElementById("copyJsonViewBtn");
      if (copyJsonBtn) {
        copyJsonBtn.onclick = async () => {
          const payload = state.customSqlResult && (!state.customSqlResult.results || state.customSqlResult.results.length === 0)
            ? state.customSqlResult
            : activeRows;
          await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
          showToast("Copied JSON");
        };
      }
      document.getElementById("xansqlCodeBtn").onclick = () => {
        openXansqlCodeDrawer(model);
      };

      const backBtn = document.getElementById("backToTableBtn");
      if (backBtn) {
        backBtn.onclick = () => {
          state.customSqlResult = null;
          state.sqlText = "";
          loadDataView();
        };
      }

      // Search
      const searchEl = document.getElementById("searchInput");
      if (restoreSearchFocus && searchEl) {
        searchEl.focus({ preventScroll: true });
        if (searchSelStart !== null && searchSelEnd !== null) {
          try { searchEl.setSelectionRange(searchSelStart, searchSelEnd); } catch {}
        }
      }
      searchEl.oninput = () => {
        state.search = searchEl.value;
        state.page = 1;
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
          loadDataView();
        }, 240);
      };

      document.getElementById("transformToggle").onchange = (e) => { state.transform = e.target.checked; loadDataView(); };
      document.getElementById("refreshGridBtn").onclick = () => {
        if (state.customSqlResult && state.sqlText) runInlineSql(state.sqlText, model);
        else loadMeta();
      };
      document.getElementById("addRowBtn").onclick = () => openRowFormDrawer(model, null);
      document.getElementById("seedBtn").onclick = () => openSeedModal(model);
      document.getElementById("exportBtn").onclick = () => openExportModal(model);
      document.getElementById("importBtn").onclick = () => openImportModal(model);
      document.getElementById("colsBtn").onclick = (e) => openColumnsPopover(model, allCols, e.currentTarget);

      const prevBtn = document.getElementById("prevPage");
      if (prevBtn) prevBtn.onclick = () => { if (state.page > 1) { state.page--; loadDataView(); } };
      const nextBtn = document.getElementById("nextPage");
      if (nextBtn) nextBtn.onclick = () => { if (state.page < res.pages) { state.page++; loadDataView(); } };

      // Filter chips remove
      wrap.querySelectorAll("[data-rm-filter]").forEach((b) => {
        b.onclick = () => {
          state.filters.splice(Number(b.getAttribute("data-rm-filter")), 1);
          state.page = 1;
          loadDataView();
        };
      });
      const clrF = document.getElementById("clearFiltersBtn");
      if (clrF) clrF.onclick = () => { state.filters = []; state.page = 1; loadDataView(); };
      wrap.querySelectorAll("[data-rm-order]").forEach((b) => {
        b.onclick = () => {
          state.orders.splice(Number(b.getAttribute("data-rm-order")), 1);
          state.page = 1;
          loadDataView();
        };
      });
      const clrO = document.getElementById("clearOrdersBtn");
      if (clrO) clrO.onclick = () => { state.orders = []; state.page = 1; loadDataView(); };

      // Funnel popover
      wrap.querySelectorAll("[data-filter-col]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const colName = btn.getAttribute("data-filter-col");
          openFilterPopover(model, colName, btn);
        };
      });

      const selAllChk = document.getElementById("selAllChk");
      if (selAllChk) {
        selAllChk.onchange = (e) => {
          if (e.target.checked) rows.forEach((r) => state.selectedPks.add(r[pkCol]));
          else state.selectedPks.clear();
          renderDataView(model);
        };
      }

      wrap.querySelectorAll(".row-chk").forEach((chk) => {
        chk.onchange = () => {
          const val = rows.find((r) => String(r[pkCol]) === chk.getAttribute("data-pk"))?.[pkCol];
          if (chk.checked && val !== undefined) state.selectedPks.add(val);
          else if (val !== undefined) state.selectedPks.delete(val);
          renderDataView(model);
        };
      });

      document.getElementById("editSelBtn").onclick = () => {
        const pk = [...state.selectedPks][0];
        const row = rows.find((r) => r[pkCol] === pk);
        if (row) openRowFormDrawer(model, row);
      };

      document.getElementById("delSelBtn").onclick = async () => {
        const pks = [...state.selectedPks];
        if (!pks.length || !confirm("Delete " + pks.length + " selected row(s) from " + model.table + "?")) return;
        try {
          await api("/api/rows/mutate", { action: "delete", table: model.table, pkValues: pks });
          const delCode = "await " + modelVarName(model) + ".delete(" + formatTsObj({ where: { [pkCol]: pks.length === 1 ? pks[0] : { in: pks } } }, 0) + ");";
          logCode("delete", model.table, delCode);
          state.selectedPks.clear();
          showToast("Deleted " + pks.length + " row(s)");
          await loadMeta();
        } catch (err) { showToast(err.message, true); }
      };

      wrap.querySelectorAll("[data-sort]").forEach((el) => {
        el.onclick = () => {
          const col = el.getAttribute("data-sort");
          const idx = state.orders.findIndex((o) => o.col === col);
          if (idx === -1) {
            state.orders.push({ col, dir: "asc" });
          } else if (state.orders[idx].dir === "asc") {
            state.orders[idx].dir = "desc";
          } else {
            state.orders.splice(idx, 1);
          }
          state.page = 1;
          loadDataView();
        };
      });

      // Row Inspector Drawer
      wrap.querySelectorAll("[data-inspect]").forEach((btn) => {
        btn.onclick = () => openRowDrawer(model, rows[Number(btn.getAttribute("data-inspect"))]);
      });

      // Inline Cell Editing on Double-Click (for scalar non-PK columns)
      wrap.querySelectorAll("td[data-row]").forEach((td) => {
        td.ondblclick = () => startInlineCellEdit(model, td, rows[Number(td.getAttribute("data-row"))]);
      });

      wrap.querySelectorAll("[data-copy]").forEach((btn) => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          try {
            await navigator.clipboard.writeText(btn.getAttribute("data-copy"));
            showToast("Copied to clipboard");
          } catch { showToast("Clipboard unavailable", true); }
        };
      });

      wrap.querySelectorAll("[data-jump]").forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          state.table = el.getAttribute("data-jump");
          state.page = 1;
          state.orders = [];
          state.filters = [];
          state.selectedPks.clear();
          state.customSqlResult = null;
          state.sqlText = "";
          renderExplorer();
          loadDataView();
        };
      });
    }

    function startInlineCellEdit(model, td, row) {
      const colName = td.getAttribute("data-col");
      const colMeta = model.columns.find((c) => c.name === colName);
      if (!colMeta || colMeta.primary || colMeta.kind === "file" || colMeta.kind === "binary") {
        openRowDrawer(model, row);
        return;
      }
      const pkVal = row[model.pkColumn];
      const curVal = row[colName];

      let editorHtml = "";
      if (colMeta.enumValues && colMeta.enumValues.length) {
        editorHtml = '<select class="inline-cell-edit">' +
          (colMeta.nullable ? '<option value="">(NULL)</option>' : "") +
          colMeta.enumValues.map((ev) => '<option value="' + esc(ev) + '"' + (curVal === ev ? " selected" : "") + '>' + esc(ev) + '</option>').join("") +
          '</select>';
      } else if (colMeta.kind === "boolean") {
        editorHtml = '<select class="inline-cell-edit">' +
          '<option value="true"' + (curVal === true ? " selected" : "") + '>true</option>' +
          '<option value="false"' + (curVal === false ? " selected" : "") + '>false</option>' +
          '</select>';
      } else {
        const strVal = curVal === null || curVal === undefined ? "" : (typeof curVal === "object" ? JSON.stringify(curVal) : String(curVal));
        editorHtml = '<input class="inline-cell-edit" value="' + esc(strVal) + '" />';
      }

      td.innerHTML = editorHtml;
      const inputEl = td.firstElementChild;
      inputEl.focus();

      let done = false;
      const save = async () => {
        if (done) return;
        done = true;
        const nextRaw = inputEl.value;
        const nextVal = nextRaw === "" && colMeta.nullable ? null : nextRaw;
        try {
          await api("/api/rows/mutate", {
            action: "update",
            table: model.table,
            pkValue: pkVal,
            data: { [colName]: nextVal },
          });
          logCode("update", model.table, "await " + modelVarName(model) + ".update(" + formatTsObj({ where: { [model.pkColumn]: pkVal }, data: { [colName]: nextVal } }, 0) + ");");
          showToast("Updated " + colName);
          await loadDataView();
        } catch (err) {
          showToast(err.message, true);
          renderDataView(model);
        }
      };

      inputEl.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); save(); }
        else if (e.key === "Escape") { done = true; renderDataView(model); }
      };
      if (inputEl.tagName === "SELECT") {
        inputEl.onchange = save;
      }
      inputEl.onblur = () => { if (!done) renderDataView(model); };
    }

    function openFilterPopover(model, colName, anchorEl) {
      const pop = document.getElementById("floatingPopover");
      const rect = anchorEl.getBoundingClientRect();
      pop.style.left = Math.min(window.innerWidth - 260, rect.left) + "px";
      pop.style.top = (rect.bottom + 4) + "px";
      const existing = state.filters.find((f) => f.col === colName);

      pop.innerHTML =
        '<strong style="color:var(--text-bright);">Filter: ' + esc(colName) + '</strong>' +
        '<select id="fltOp">' +
          '<option value="eq">= Equals</option>' +
          '<option value="ne">!= Not Equals</option>' +
          '<option value="contains">Contains</option>' +
          '<option value="startsWith">Starts With</option>' +
          '<option value="gt">&gt; Greater Than</option>' +
          '<option value="gte">&gt;= Greater or Equal</option>' +
          '<option value="lt">&lt; Less Than</option>' +
          '<option value="lte">&lt;= Less or Equal</option>' +
          '<option value="isNull">Is NULL</option>' +
          '<option value="notNull">Is NOT NULL</option>' +
        '</select>' +
        '<input id="fltVal" placeholder="Value..." value="' + esc(existing ? existing.val : "") + '" />' +
        '<div style="display:flex;justify-content:flex-end;gap:6px;">' +
          '<button class="btn-outline" id="fltCancel">Cancel</button>' +
          '<button class="btn-solid" id="fltApply">Apply</button>' +
        '</div>';

      if (existing) document.getElementById("fltOp").value = existing.op;
      pop.classList.add("open");

      const applyFn = () => {
        const op = document.getElementById("fltOp").value;
        const val = document.getElementById("fltVal").value;
        state.filters = state.filters.filter((f) => f.col !== colName);
        if (op === "isNull" || op === "notNull" || val !== "") {
          state.filters.push({ col: colName, op, val: op === "isNull" || op === "notNull" ? "" : val });
        }
        state.page = 1;
        closePopover();
        loadDataView();
      };
      document.getElementById("fltApply").onclick = applyFn;
      document.getElementById("fltCancel").onclick = closePopover;
      document.getElementById("fltVal").onkeydown = (e) => { if (e.key === "Enter") applyFn(); };
    }

    function openColumnsPopover(model, allCols, anchorEl) {
      const pop = document.getElementById("floatingPopover");
      const rect = anchorEl.getBoundingClientRect();
      pop.style.left = Math.min(window.innerWidth - 260, rect.left) + "px";
      pop.style.top = (rect.bottom + 4) + "px";
      if (!state.hiddenCols[model.table]) state.hiddenCols[model.table] = new Set();
      const hidden = state.hiddenCols[model.table];

      pop.innerHTML =
        '<strong style="color:var(--text-bright);">Visible Columns</strong>' +
        '<div style="max-height:240px;overflow:auto;display:flex;flex-direction:column;gap:5px;">' +
          allCols.map((c) =>
            '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;">' +
              '<input type="checkbox" data-col-vis="' + esc(c.name) + '"' + (!hidden.has(c.name) ? " checked" : "") + ' /> ' +
              esc(c.name) +
            '</label>'
          ).join("") +
        '</div>';
      pop.classList.add("open");

      pop.querySelectorAll("[data-col-vis]").forEach((chk) => {
        chk.onchange = () => {
          const name = chk.getAttribute("data-col-vis");
          if (chk.checked) hidden.delete(name);
          else hidden.add(name);
          renderDataView(model);
        };
      });
    }

    function rowToSqlInsert(model, row) {
      const cols = [];
      const vals = [];
      for (const [k, v] of Object.entries(row)) {
        if (v === undefined) continue;
        cols.push('"' + k.replace(/"/g, '""') + '"');
        if (v === null) vals.push("NULL");
        else if (typeof v === "number") vals.push(String(v));
        else if (typeof v === "boolean") vals.push(v ? "TRUE" : "FALSE");
        else if (typeof v === "object") vals.push("'" + JSON.stringify(v).replace(/'/g, "''") + "'");
        else vals.push("'" + String(v).replace(/'/g, "''") + "'");
      }
      return 'INSERT INTO "' + model.table + '" (' + cols.join(", ") + ') VALUES (' + vals.join(", ") + ');';
    }

    async function openRowDrawer(model, row) {
      const pkVal = row[model.pkColumn];
      const footEl = document.getElementById("drawerFoot");
      footEl.classList.remove("open");
      footEl.innerHTML = "";
      document.getElementById("drawerTitle").textContent = model.table + " #" + pkVal;
      document.getElementById("drawerActions").innerHTML =
        '<button class="btn-outline" id="drwEdit">' + ICONS.edit + ' Edit</button>' +
        '<button class="btn-outline" id="drwDup">' + ICONS.plus + ' Duplicate</button>' +
        '<button class="btn-outline" id="drwJson">' + ICONS.copy + ' Copy JSON</button>' +
        '<button class="btn-outline" id="drwSql">' + ICONS.copy + ' Copy SQL</button>' +
        '<button class="btn-danger" id="drwDel">' + ICONS.trash + ' Delete</button>';

      const renderFields = (detailRow, children) => {
        const srcRow = detailRow || row;
        const fieldsHtml = Object.entries(srcRow).map(([k, v]) => {
          const formatted = v === null || v === undefined ? "(NULL)" : (typeof v === "object" ? JSON.stringify(v, null, 2) : String(v));
          return '<div class="d-field"><div class="d-field-top"><strong>' + esc(k) + '</strong>' +
            '<button data-dcopy="' + esc(formatted) + '" style="padding:2px 5px;">' + ICONS.copy + '</button></div>' +
            '<div class="d-field-val">' + esc(formatted) + '</div></div>';
        }).join("");

        const childrenHtml = (children || []).map((ch) =>
          '<div class="card"><div class="card-hdr"><span>Child: ' + esc(ch.relation) + ' (' + esc(ch.targetTable) + ')</span>' +
            '<span class="badge">' + ch.count + ' rows</span></div>' +
            (ch.rows.length === 0
              ? '<span style="color:var(--muted);font-size:12px;">No related records.</span>'
              : '<pre>' + esc(JSON.stringify(ch.rows.slice(0, 5), null, 2)) + '</pre>') +
            '<button class="btn-outline" style="margin-top:8px;" data-jump-child="' + esc(ch.targetTable) + '">Open ' + esc(ch.targetTable) + ' →</button>' +
          '</div>'
        ).join("");

        const bodyEl = document.getElementById("drawerBody");
        const findByIdCode = "await " + modelVarName(model) + ".findById(" + formatTsObj(pkVal) + (state.shard ? ", " + formatTsObj({ shard: state.shard }) : "") + ");";
        const codeCardHtml =
          '<div class="code-card">' +
            '<div class="code-card-head"><span>Xansql Code</span><button type="button" id="drwCopyCodeBtn" style="padding:2px 6px;">' + ICONS.copy + ' Copy</button></div>' +
            '<pre>' + highlightSql(findByIdCode) + '</pre>' +
          '</div>';
        bodyEl.innerHTML = codeCardHtml + fieldsHtml + childrenHtml;
        document.getElementById("drwCopyCodeBtn").onclick = async () => {
          await navigator.clipboard.writeText(findByIdCode);
          showToast("Copied Xansql code");
        };
        bodyEl.querySelectorAll("[data-dcopy]").forEach((b) => {
          b.onclick = async () => {
            await navigator.clipboard.writeText(b.getAttribute("data-dcopy"));
            showToast("Copied field value");
          };
        });
        bodyEl.querySelectorAll("[data-jump-child]").forEach((b) => {
          b.onclick = () => {
            closeDrawer();
            state.table = b.getAttribute("data-jump-child");
            state.page = 1;
            state.orders = [];
            state.filters = [];
            syncTabs();
            loadDataView();
          };
        });
      };

      renderFields(row, []);
      document.getElementById("drawerBackdrop").classList.add("open");

      document.getElementById("drwEdit").onclick = () => { openRowFormDrawer(model, row, null, () => openRowDrawer(model, row)); };
      document.getElementById("drwDup").onclick = () => {
        const clone = { ...row };
        delete clone[model.pkColumn];
        openRowFormDrawer(model, null, clone, () => openRowDrawer(model, row));
      };
      document.getElementById("drwJson").onclick = async () => {
        await navigator.clipboard.writeText(JSON.stringify(row, null, 2));
        showToast("Copied row as JSON");
      };
      document.getElementById("drwSql").onclick = async () => {
        await navigator.clipboard.writeText(rowToSqlInsert(model, row));
        showToast("Copied SQL INSERT");
      };
      document.getElementById("drwDel").onclick = async () => {
        if (!confirm("Delete row #" + pkVal + " from " + model.table + "?")) return;
        try {
          await api("/api/rows/mutate", { action: "delete", table: model.table, pkValue: pkVal });
          logCode("delete", model.table, "await " + modelVarName(model) + ".delete(" + formatTsObj({ where: { [model.pkColumn]: pkVal } }, 0) + ");");
          closeDrawer();
          showToast("Deleted row #" + pkVal);
          await loadMeta();
        } catch (err) { showToast(err.message, true); }
      };

      try {
        const detail = await api("/api/rows/detail", { table: model.table, pkValue: pkVal, transform: state.transform });
        renderFields(detail.row || row, detail.children || []);
      } catch { /* keep immediate row view */ }
    }

    async function openRowFormDrawer(model, existingRow, prefillObj, onBackToInspect) {
      const isEdit = Boolean(existingRow);
      const cols = model.columns.filter((c) => c.kind !== "many" && c.kind !== "binary");
      const srcObj = existingRow || prefillObj || null;
      const relInitial = {};
      const selectedFiles = {};
      const clearedFiles = new Set();

      for (const c of cols) {
        if (c.relation && c.relation.type === "one") {
          const val = srcObj ? srcObj[c.name] : undefined;
          const curVal = val && typeof val === "object" ? val[c.relation.targetPk] : val;
          try {
            const res = await api("/api/relation-options", {
              table: model.table,
              column: c.name,
              limit: 20,
              ...(curVal !== undefined && curVal !== null && curVal !== "" ? { value: curVal } : {}),
            });
            relInitial[c.name] = {
              options: res.options || [],
              selected: res.selected || null,
            };
          } catch {
            relInitial[c.name] = { options: [], selected: null };
          }
        }
      }

      const fieldsHtml = cols.map((c) => {
        if (c.primary && !isEdit && c.kind === "id") return "";
        if (c.primary && isEdit) {
          return '<div class="fg"><div class="fg-lbl"><strong>' + esc(c.name) + ' (PK)</strong><span>' + esc(c.kind) + '</span></div>' +
            '<input disabled value="' + esc(existingRow[c.name] ?? "") + '" /></div>';
        }
        const val = srcObj ? srcObj[c.name] : undefined;
        const reqTxt = c.nullable || c.hasDefault ? "nullable/default" : "required";
        let inputHtml = "";

        if (c.enumValues && c.enumValues.length) {
          const opts = (c.nullable ? ['<option value="">(NULL)</option>'] : [])
            .concat(c.enumValues.map((ev) => '<option value="' + esc(ev) + '"' + (val === ev ? " selected" : "") + '>' + esc(ev) + '</option>'));
          inputHtml = '<select data-field="' + esc(c.name) + '">' + opts.join("") + '</select>';
        } else if (c.kind === "boolean") {
          inputHtml = '<select data-field="' + esc(c.name) + '">' +
            (c.nullable ? '<option value="">(NULL)</option>' : "") +
            '<option value="true"' + (val === true ? " selected" : "") + '>true</option>' +
            '<option value="false"' + (val === false || (!srcObj && !c.nullable && !c.hasDefault) ? " selected" : "") + '>false</option>' +
            '</select>';
        } else if (c.relation && c.relation.type === "one") {
          const curVal = val && typeof val === "object" ? val[c.relation.targetPk] : val;
          const initInfo = relInitial[c.name] || { options: [], selected: null };
          const selLabel = initInfo.selected ? initInfo.selected.label : (curVal !== undefined && curVal !== null && curVal !== "" ? "#" + curVal : "");
          inputHtml =
            '<div class="rel-picker" data-rel-picker="' + esc(c.name) + '">' +
              '<input type="hidden" data-field="' + esc(c.name) + '" value="' + esc(curVal ?? "") + '" />' +
              '<div class="rel-selected" style="' + (selLabel ? "" : "display:none;") + '">' +
                '<span data-rel-label>' + esc(selLabel) + '</span>' +
                '<button type="button" data-rel-clear title="Clear selection" style="padding:1px 5px;">✕</button>' +
              '</div>' +
              '<input type="search" data-rel-search placeholder="Search ' + esc(c.relation.targetTable) + ' by name, email, id..." autocomplete="off" />' +
              '<div class="rel-dropdown" data-rel-list></div>' +
            '</div>';
        } else if (c.kind === "file") {
          const acceptAttr = c.mimeTypes && c.mimeTypes.length ? ' accept="' + esc(c.mimeTypes.join(",")) + '"' : "";
          const hints = [];
          if (c.mimeTypes && c.mimeTypes.length) hints.push("MIME: " + c.mimeTypes.join(", "));
          if (c.maxFileSize !== undefined) hints.push("Max: " + formatBytes(c.maxFileSize));
          if (state.meta && !state.meta.features.file) hints.push("Configure 'file' in config.ts to store uploads");
          const curFileHtml = isEdit && val
            ? '<div class="kv-row" style="padding:2px 0;border:none;font-size:12px;">' +
                '<span>Current: <span class="badge">' + esc(String(val)) + '</span></span>' +
                (c.nullable ? '<label style="display:inline-flex;align-items:center;gap:4px;color:var(--muted);"><input type="checkbox" data-file-clear="' + esc(c.name) + '" /> Clear</label>' : "") +
              '</div>'
            : "";
          inputHtml =
            '<div class="file-upload-box" data-file-box="' + esc(c.name) + '">' +
              curFileHtml +
              '<input type="file" data-file-field="' + esc(c.name) + '"' + acceptAttr + ' />' +
              '<div class="file-picked" data-file-picked="' + esc(c.name) + '" style="display:none;">' +
                '<span data-file-name style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>' +
                '<button type="button" data-file-remove="' + esc(c.name) + '" style="padding:1px 6px;">✕</button>' +
              '</div>' +
              (hints.length ? '<div class="file-hint">' + esc(hints.join(" · ")) + '</div>' : "") +
            '</div>';
        } else if (c.kind === "json" || c.kind === "object" || c.kind === "record" || c.kind === "array" || c.kind === "tuple" || c.kind === "union") {
          const textVal = val === null || val === undefined ? "" : (typeof val === "string" ? val : JSON.stringify(val, null, 2));
          inputHtml = '<textarea rows="3" data-field="' + esc(c.name) + '">' + esc(textVal) + '</textarea>';
        } else if (c.kind === "date") {
          const iso = val ? new Date(val).toISOString() : "";
          inputHtml = '<input data-field="' + esc(c.name) + '" placeholder="ISO Date (blank = default)" value="' + esc(iso) + '" />';
        } else {
          inputHtml = '<input data-field="' + esc(c.name) + '" value="' + esc(val ?? "") + '" />';
        }

        return '<div class="fg"><div class="fg-lbl"><strong>' + esc(c.name) + '</strong><span>' + esc(c.kind) + ' · ' + reqTxt + '</span></div>' + inputHtml + '</div>';
      }).join("");

      document.getElementById("drawerTitle").textContent = isEdit
        ? "Edit " + model.table + " #" + existingRow[model.pkColumn]
        : "Insert into " + model.table;
      document.getElementById("drawerActions").innerHTML = onBackToInspect
        ? '<button class="btn-outline" id="drwBackBtn">← Back to Preview</button>'
        : '<span style="font-size:12px;color:var(--muted);">Fill fields and click ' + (isEdit ? "Save Changes" : "Insert Row") + '</span>';
      document.getElementById("drawerBody").innerHTML = fieldsHtml +
        '<div class="code-card">' +
          '<div class="code-card-head"><span>Xansql Code</span><button type="button" id="drwFormCopyCode" style="padding:2px 6px;">' + ICONS.copy + ' Copy</button></div>' +
          '<pre id="drwFormCodePre"></pre>' +
        '</div>';

      const collectFormData = (includeFiles) => {
        const data = {};
        document.querySelectorAll("#drawerBody [data-field]").forEach((el) => {
          const name = el.getAttribute("data-field");
          const colMeta = cols.find((c) => c.name === name);
          const v = el.value;
          if (v === "") {
            if (isEdit && colMeta && colMeta.nullable) data[name] = null;
            return;
          }
          if (colMeta && (colMeta.kind === "number" || colMeta.kind === "one" || colMeta.kind === "id") && /^-?\\d+(\\.\\d+)?$/.test(v.trim())) {
            data[name] = Number(v.trim());
          } else if (colMeta && colMeta.kind === "boolean") {
            data[name] = v === "true";
          } else {
            data[name] = v;
          }
        });
        for (const c of cols) {
          if (c.kind !== "file") continue;
          if (selectedFiles[c.name]) {
            if (includeFiles) data[c.name] = selectedFiles[c.name];
          } else if (isEdit && clearedFiles.has(c.name)) {
            data[c.name] = null;
          }
        }
        return data;
      };

      const buildDrawerFormCode = () => {
        const payloadData = collectFormData(true);
        const varName = modelVarName(model);
        if (isEdit) {
          const updArgs = { where: { [model.pkColumn]: existingRow[model.pkColumn] }, data: payloadData };
          if (state.shard) updArgs.shard = state.shard;
          return "await " + varName + ".update(" + formatTsObj(updArgs, 0) + ");";
        }
        const crtArgs = { data: payloadData };
        if (state.shard) crtArgs.shard = state.shard;
        return "await " + varName + ".create(" + formatTsObj(crtArgs, 0) + ");";
      };

      const refreshFormCode = () => {
        const pre = document.getElementById("drwFormCodePre");
        if (pre) pre.innerHTML = highlightSql(buildDrawerFormCode());
      };
      refreshFormCode();
      document.getElementById("drwFormCopyCode").onclick = async () => {
        await navigator.clipboard.writeText(buildDrawerFormCode());
        showToast("Copied Xansql code");
      };
      document.querySelectorAll("#drawerBody [data-field]").forEach((el) => {
        el.addEventListener("input", refreshFormCode);
        el.addEventListener("change", refreshFormCode);
      });
      document.querySelectorAll("#drawerBody [data-file-field]").forEach((inp) => {
        const colName = inp.getAttribute("data-file-field");
        const box = document.querySelector('#drawerBody [data-file-box="' + colName + '"]');
        const pickedEl = box.querySelector('[data-file-picked="' + colName + '"]');
        const pickedName = pickedEl.querySelector("[data-file-name]");
        const clearChk = box.querySelector('[data-file-clear="' + colName + '"]');
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          if (f) {
            selectedFiles[colName] = f;
            clearedFiles.delete(colName);
            if (clearChk) clearChk.checked = false;
            pickedName.textContent = f.name + " (" + formatBytes(f.size) + ")";
            pickedEl.style.display = "flex";
          } else {
            delete selectedFiles[colName];
            pickedEl.style.display = "none";
          }
          refreshFormCode();
        };
        const rmBtn = box.querySelector('[data-file-remove="' + colName + '"]');
        if (rmBtn) {
          rmBtn.onclick = () => {
            inp.value = "";
            delete selectedFiles[colName];
            pickedEl.style.display = "none";
            refreshFormCode();
          };
        }
        if (clearChk) {
          clearChk.onchange = () => {
            if (clearChk.checked) {
              clearedFiles.add(colName);
              inp.value = "";
              delete selectedFiles[colName];
              pickedEl.style.display = "none";
            } else {
              clearedFiles.delete(colName);
            }
            refreshFormCode();
          };
        }
      });

      const footEl = document.getElementById("drawerFoot");
      footEl.innerHTML =
        '<button class="btn-outline" id="drwCancelBtn">Cancel</button>' +
        '<button class="btn-solid" id="saveMutateBtn">' + (isEdit ? "Save Changes" : "Insert Row") + '</button>';
      footEl.classList.add("open");
      document.getElementById("drawerBackdrop").classList.add("open");

      // Wire searchable relation pickers inside #drawerBody
      document.querySelectorAll("#drawerBody [data-rel-picker]").forEach((picker) => {
        const colName = picker.getAttribute("data-rel-picker");
        const hiddenInput = picker.querySelector('input[type="hidden"]');
        const selectedBox = picker.querySelector(".rel-selected");
        const selectedLabel = picker.querySelector("[data-rel-label]");
        const clearBtn = picker.querySelector("[data-rel-clear]");
        const searchInput = picker.querySelector("[data-rel-search]");
        const dropdown = picker.querySelector("[data-rel-list]");

        const renderOptions = (list) => {
          if (!list || list.length === 0) {
            dropdown.innerHTML = '<div style="padding:8px 10px;color:var(--muted);font-size:12px;">No matching records.</div>';
          } else {
            dropdown.innerHTML = list.map((opt) => {
              const isAct = String(hiddenInput.value) === String(opt.value) ? " active" : "";
              return '<button type="button" class="rel-opt' + isAct + '" data-opt-val="' + esc(opt.value) + '" data-opt-lbl="' + esc(opt.label) + '">' + esc(opt.label) + '</button>';
            }).join("");
            dropdown.querySelectorAll("[data-opt-val]").forEach((btn) => {
              btn.onmousedown = (e) => {
                e.preventDefault();
                hiddenInput.value = btn.getAttribute("data-opt-val");
                selectedLabel.textContent = btn.getAttribute("data-opt-lbl");
                selectedBox.style.display = "flex";
                dropdown.classList.remove("open");
                refreshFormCode();
              };
            });
          }
          dropdown.classList.add("open");
        };

        let relTimer;
        const fetchOpts = async (q) => {
          try {
            const res = await api("/api/relation-options", {
              table: model.table,
              column: colName,
              search: q || undefined,
              limit: 20,
            });
            renderOptions(res.options || []);
          } catch {
            renderOptions([]);
          }
        };

        searchInput.onfocus = () => {
          if (!searchInput.value && relInitial[colName]?.options?.length) {
            renderOptions(relInitial[colName].options);
          } else {
            fetchOpts(searchInput.value);
          }
        };
        searchInput.oninput = () => {
          clearTimeout(relTimer);
          relTimer = setTimeout(() => fetchOpts(searchInput.value), 200);
        };
        searchInput.onblur = () => {
          setTimeout(() => dropdown.classList.remove("open"), 150);
        };
        clearBtn.onclick = () => {
          hiddenInput.value = "";
          selectedLabel.textContent = "";
          selectedBox.style.display = "none";
          searchInput.value = "";
          searchInput.focus();
          refreshFormCode();
        };
      });

      const backBtn = document.getElementById("drwBackBtn");
      if (backBtn && onBackToInspect) backBtn.onclick = onBackToInspect;
      document.getElementById("drwCancelBtn").onclick = () => {
        if (onBackToInspect) onBackToInspect();
        else closeDrawer();
      };

      document.getElementById("saveMutateBtn").onclick = async () => {
        const saveBtn = document.getElementById("saveMutateBtn");
        const data = collectFormData(false);
        const fileEntries = Object.entries(selectedFiles);

        saveBtn.disabled = true;
        saveBtn.textContent = fileEntries.length > 0 ? "Uploading..." : "Saving...";
        try {
          const execCode = buildDrawerFormCode();
          let res;
          if (fileEntries.length > 0) {
            const fd = new FormData();
            fd.append("payload", JSON.stringify({
              action: isEdit ? "update" : "create",
              table: model.table,
              data,
              shard: state.shard || undefined,
              ...(isEdit ? { pkValue: existingRow[model.pkColumn] } : {}),
            }));
            for (const [colName, fileObj] of fileEntries) {
              fd.append("file:" + colName, fileObj);
            }
            const rawRes = await fetch("/api/rows/mutate", {
              method: "POST",
              headers: { "x-studio-token": STUDIO_TOKEN },
              body: fd,
            });
            res = await rawRes.json();
            if (!rawRes.ok) throw new Error(res.error || "File upload failed");
          } else {
            res = await api("/api/rows/mutate", {
              action: isEdit ? "update" : "create",
              table: model.table,
              data,
              ...(isEdit ? { pkValue: existingRow[model.pkColumn] } : {}),
            });
          }
          logCode(isEdit ? "update" : "create", model.table, execCode);
          showToast((isEdit ? "Updated " : "Inserted ") + "row in " + model.table);
          await loadMeta();
          const savedRow = res.rows && res.rows[0];
          if (onBackToInspect && savedRow) {
            await openRowDrawer(model, savedRow);
          } else {
            closeDrawer();
          }
        } catch (err) {
          showToast(err.message, true);
          saveBtn.disabled = false;
          saveBtn.textContent = isEdit ? "Save Changes" : "Insert Row";
        }
      };
    }

    function openImportModal(model) {
      const impCols = model.columns.filter(
        (c) => c.kind !== "many" && c.kind !== "binary" && c.kind !== "file" && !(c.primary && c.kind === "id") && !c.defaultNow && !c.onUpdate,
      );
      const colsForSample = impCols.length > 0 ? impCols : model.columns.filter((c) => c.kind !== "many");
      const sampleVal = (c) => {
        if (c.enumValues && c.enumValues.length) return c.enumValues[0];
        if (c.kind === "boolean") return true;
        if (c.kind === "number" || c.kind === "one" || c.kind === "id") return 1;
        if (c.kind === "date") return "2026-01-01T00:00:00.000Z";
        if (c.kind === "array" || c.kind === "tuple") return [];
        if (c.kind === "json" || c.kind === "object" || c.kind === "record") return {};
        if (c.name.toLowerCase().includes("email")) return "user@example.com";
        return "sample_" + c.name;
      };
      const csvHeader = colsForSample.map((c) => c.name).join(",");
      const csvRow = colsForSample.map((c) => {
        const v = sampleVal(c);
        const s = typeof v === "object" ? JSON.stringify(v) : String(v);
        return s.includes(",") || s.includes('"') ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
      const csvPlaceholder = csvHeader + "\\n" + csvRow;
      const jsonObj = {};
      colsForSample.forEach((c) => { jsonObj[c.name] = sampleVal(c); });
      const jsonPlaceholder = JSON.stringify([jsonObj], null, 2);

      openModal(
        "Import CSV / JSON into " + model.table,
        '<div class="fg"><div class="fg-lbl"><strong>Format</strong></div>' +
          '<select id="impFormat"><option value="csv">CSV</option><option value="json">JSON Array</option></select></div>' +
        '<div class="fg"><div class="fg-lbl"><strong>Choose file (.csv / .json)</strong></div>' +
          '<input type="file" id="impFile" accept=".csv,.json,text/csv,application/json" /></div>' +
        '<div class="fg"><div class="fg-lbl"><strong>Or paste data directly</strong></div>' +
          '<textarea id="impText" rows="7" placeholder="' + esc(csvPlaceholder) + '"></textarea></div>',
        '<button class="btn-outline" onclick="closeModal()">Cancel</button><button class="btn-solid" id="runImportBtn">Import Rows</button>',
      );
      document.getElementById("impFormat").onchange = (e) => {
        document.getElementById("impText").placeholder = e.target.value === "json" ? jsonPlaceholder : csvPlaceholder;
      };
      document.getElementById("impFile").onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fmtSel = document.getElementById("impFormat");
        if (file.name.endsWith(".json")) {
          fmtSel.value = "json";
          document.getElementById("impText").placeholder = jsonPlaceholder;
        } else if (file.name.endsWith(".csv")) {
          fmtSel.value = "csv";
          document.getElementById("impText").placeholder = csvPlaceholder;
        }
        document.getElementById("impText").value = await file.text();
      };
      document.getElementById("runImportBtn").onclick = async () => {
        const btn = document.getElementById("runImportBtn");
        btn.disabled = true;
        try {
          const fmt = document.getElementById("impFormat").value;
          const res = await api("/api/rows/import", {
            table: model.table,
            format: fmt,
            data: document.getElementById("impText").value,
          });
          const importCodeArgs = { data: "/* " + res.inserted + " parsed row(s) from " + fmt.toUpperCase() + " */" };
          if (state.shard) importCodeArgs.shard = state.shard;
          logCode("import", model.table, "await " + modelVarName(model) + ".create(" + formatTsObj(importCodeArgs, 0) + ");");
          closeModal();
          showToast("Imported " + res.inserted + " row(s) into " + res.table);
          await loadMeta();
        } catch (err) {
          showToast(err.message, true);
          btn.disabled = false;
        }
      };
    }

    function openSeedModal(model) {
      openModal(
        "Mock / Seed " + model.table + " (Faker)",
        '<div class="fg"><div class="fg-lbl"><strong>Rows to generate</strong></div><input id="seedCount" type="number" min="1" value="10" /></div>' +
        '<div class="fg"><div class="fg-lbl"><strong>Faker seed (optional)</strong></div><input id="seedNum" type="number" placeholder="e.g. 42" /></div>' +
        '<label style="display:flex;align-items:center;gap:6px;"><input id="seedReset" type="checkbox" /> Clear table before seeding</label>',
        '<button class="btn-outline" onclick="closeModal()">Cancel</button><button class="btn-solid" id="runSeedBtn">Seed Rows</button>',
      );
      document.getElementById("runSeedBtn").onclick = async () => {
        const btn = document.getElementById("runSeedBtn");
        btn.disabled = true;
        try {
          const seedCount = Number(document.getElementById("seedCount").value || 10);
          const seedNum = document.getElementById("seedNum").value;
          const seedReset = document.getElementById("seedReset").checked;
          const res = await api("/api/rows/seed", {
            table: model.table,
            count: seedCount,
            seed: seedNum,
            reset: seedReset,
          });
          const cliParts = ["npx xql seed", "--table " + model.table, "--count " + seedCount];
          if (seedNum !== "") cliParts.push("--seed " + seedNum);
          if (seedReset) cliParts.push("--reset");
          if (state.shard) cliParts.push("--shard " + state.shard);
          logCode("seed", model.table, "// Seeded " + res.inserted + " row(s) using schema .seed() generators\\n" + cliParts.join(" "));
          closeModal();
          showToast("Seeded " + res.inserted + " row(s) into " + res.table);
          await loadMeta();
        } catch (err) {
          showToast(err.message, true);
          btn.disabled = false;
        }
      };
    }

    function openExportModal(model) {
      openModal(
        "Export " + model.table,
        '<div class="fg"><div class="fg-lbl"><strong>Format</strong></div>' +
          '<select id="exportFormat"><option value="csv">CSV (.csv)</option><option value="tsv">TSV (.tsv)</option><option value="json">JSON (.json)</option><option value="ndjson">NDJSON (.ndjson)</option><option value="sql">SQL (.sql)</option></select></div>' +
        '<label style="display:flex;align-items:center;gap:6px;"><input id="exportBom" type="checkbox" /> Include UTF-8 BOM</label>',
        '<button class="btn-outline" onclick="closeModal()">Cancel</button><button class="btn-solid" id="runExportBtn">Download</button>',
      );
      document.getElementById("runExportBtn").onclick = async () => {
        try {
          const fmt = document.getElementById("exportFormat").value;
          const bom = document.getElementById("exportBom").checked;
          const order = buildOrderObj();
          const where = buildEffectiveWhere(model);
          const payload = await api("/api/rows/export", {
            table: model.table,
            format: fmt,
            bom,
            search: state.search || undefined,
            where: buildWhereFromFilters(model),
            order,
          });
          const expArgs = { format: fmt };
          if (where) expArgs.where = where;
          if (order) expArgs.order = order;
          if (bom) expArgs.bom = true;
          if (state.shard) expArgs.shard = state.shard;
          logCode("export", model.table, "const res = await " + modelVarName(model) + ".export(" + formatTsObj(expArgs, 0) + ");");
          const blob = new Blob([payload.data], { type: payload.mimeType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = payload.filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          closeModal();
          showToast("Exported " + payload.count + " row(s) -> " + payload.filename);
        } catch (err) { showToast(err.message, true); }
      };
    }

    async function openPushPreviewModal() {
      try {
        const res = await api("/api/ops", { action: "previewPush" });
        const stmts = res.statements || [];
        const previewHtml = stmts.length === 0
          ? '<p style="color:var(--muted);">No changes detected — schema is up to date.</p>'
          : '<pre style="background:var(--bg);padding:10px;border-radius:4px;border:1px solid var(--border);max-height:320px;">' + esc(stmts.join("\\n\\n")) + '</pre>';
        openModal(
          "Push Schema Preview (" + stmts.length + " statement(s))",
          previewHtml,
          '<button class="btn-outline" onclick="closeModal()">Cancel</button>' +
          '<button class="btn-solid" id="confirmPushBtn">Execute Push</button>',
        );
        document.getElementById("confirmPushBtn").onclick = async () => {
          closeModal();
          await pushSchemaAction();
        };
      } catch (err) { showToast(err.message, true); }
    }

    function openCommandPalette() {
      const models = state.meta ? state.meta.models : [];
      const items = [
        ...models.map((m) => ({ label: "Model: " + displayModelName(m) + " (" + m.table + ")", hint: (m.rowCount ?? 0) + " rows", fn: async () => { state.table = m.table; state.page = 1; state.orders = []; state.filters = []; state.customSqlResult = null; state.sqlText = ""; await switchTab("data"); } })),
        { label: "View: Model Data", hint: "Tab", fn: () => switchTab("data") },
        { label: "View: Model Schema", hint: "Tab", fn: () => switchTab("properties") },
        { label: "View: ER Diagram (Visual Map)", hint: "Workspace", fn: () => switchTab("er") },
        { label: "View: Migrations & Push Schema", hint: "Workspace", fn: () => switchTab("migrations") },
        { label: "View: Caches & Purge", hint: "Workspace", fn: () => switchTab("caches") },
        { label: "View: SQL & Xansql Logs", hint: "Logs", fn: () => switchTab("logs") },
        { label: "View: Configs & Diagnostics", hint: "Settings", fn: () => switchTab("configs") },
        { label: "Action: Push Schema (Preview SQL)", hint: "Ops", fn: () => openPushPreviewModal() },
        { label: "Action: Toggle Light / Dark Theme", hint: "Theme", fn: () => document.getElementById("themeToggleBtn").click() },
      ];
      if (currentModel()) {
        const m = currentModel();
        items.push({ label: "Action: Insert New Row (" + m.table + ")", hint: "Create", fn: () => openRowFormDrawer(m, null) });
        items.push({ label: "Action: Mock / Seed (" + m.table + ")", hint: "Faker", fn: () => openSeedModal(m) });
        items.push({ label: "Action: Import CSV / JSON (" + m.table + ")", hint: "Import", fn: () => openImportModal(m) });
        items.push({ label: "Action: Export (" + m.table + ")", hint: "Export", fn: () => openExportModal(m) });
      }

      openModal(
        "Command Palette",
        '<input id="cmdSearch" placeholder="Type a table or command..." autofocus />' +
        '<div id="cmdList" style="max-height:300px;overflow:auto;display:flex;flex-direction:column;gap:2px;"></div>',
        '<button class="btn-outline" onclick="closeModal()">Close</button>',
      );

      const renderList = (q) => {
        const low = q.trim().toLowerCase();
        const filtered = low ? items.filter((it) => it.label.toLowerCase().includes(low)) : items;
        const listEl = document.getElementById("cmdList");
        listEl.innerHTML = filtered.map((it, idx) =>
          '<button class="palette-item" data-cmd="' + idx + '"><span>' + esc(it.label) + '</span><span class="badge">' + esc(it.hint) + '</span></button>'
        ).join("");
        listEl.querySelectorAll("[data-cmd]").forEach((btn) => {
          btn.onclick = () => {
            closeModal();
            filtered[Number(btn.getAttribute("data-cmd"))].fn();
          };
        });
      };

      renderList("");
      const inp = document.getElementById("cmdSearch");
      setTimeout(() => inp.focus(), 20);
      inp.oninput = () => renderList(inp.value);
    }

    document.getElementById("cmdPaletteBtn").onclick = openCommandPalette;
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCommandPalette();
      } else if (e.key === "Escape") {
        const modal = document.getElementById("modalBackdrop");
        const drw = document.getElementById("drawerBackdrop");
        if (modal && modal.classList.contains("open")) closeModal();
        else if (drw && drw.classList.contains("open")) closeDrawer();
      }
    });

    function renderPropertiesView() {
      const wrap = document.getElementById("workspaceContent");
      const m = currentModel();
      if (!m) { wrap.innerHTML = '<div class="empty-box">Select a table.</div>'; return; }
      const rows = m.columns.map((c) => {
        const flags = [];
        if (c.primary) flags.push('<span class="badge pk">PK</span>');
        if (c.unique) flags.push('<span class="badge">UNIQUE</span>');
        if (c.indexed) flags.push('<span class="badge">INDEX</span>');
        if (c.nullable) flags.push('<span class="badge">NULLABLE</span>');
        if (c.hasDefault) flags.push('<span class="badge">DEFAULT</span>');
        if (c.hasSeed) flags.push('<span class="badge ok">SEED</span>');
        if (c.relation) {
          const relTxt = c.relation.type === "one" ? "-> " + c.relation.targetTable : "many " + c.relation.targetTable;
          flags.push('<span class="badge fk">' + esc(relTxt) + '</span>');
        }
        return '<tr><td>' + (c.primary ? ICONS.key + " " : "") + '<strong>' + esc(c.name) + '</strong></td>' +
          '<td>' + esc(c.kind) + '</td>' +
          '<td>' + (c.nullable ? "YES" : "NO") + '</td>' +
          '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' + flags.join("") + '</div></td></tr>';
      }).join("");

      wrap.innerHTML = '<div class="action-bar"><strong>' + esc(m.table) + ' · ' + esc(m.modelName) + '</strong></div>' +
        '<div class="grid-area"><table class="ide-grid"><thead><tr><th><div class="th-title">Column</div></th><th><div class="th-title">Type</div></th><th><div class="th-title">Nullable</div></th><th><div class="th-title">Constraints / Relations</div></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    function computeErLayout(models) {
      const colsPerRow = Math.max(2, Math.ceil(Math.sqrt(models.length)));
      const gapX = 330;
      const startX = 48;
      const startY = 48;
      const colHeights = new Array(colsPerRow).fill(startY);
      models.forEach((m, idx) => {
        if (state.erPositions[m.table]) return;
        const colIdx = idx % colsPerRow;
        const x = startX + colIdx * gapX;
        const y = colHeights[colIdx];
        const estHeight = 70 + m.columns.filter((c) => c.kind !== "many").length * 27;
        colHeights[colIdx] += estHeight + 56;
        state.erPositions[m.table] = { x, y };
      });
    }

    function renderErView() {
      const wrap = document.getElementById("workspaceContent");
      const models = state.meta ? state.meta.models : [];
      computeErLayout(models);

      const relEdges = [];
      for (const m of models) {
        for (const c of m.columns) {
          if (c.relation && c.relation.type === "one") {
            relEdges.push({
              id: m.table + "." + c.name + "->" + c.relation.targetTable,
              fromTable: m.table,
              fromCol: c.name,
              toTable: c.relation.targetTable,
              toCol: c.relation.targetPk,
              onDelete: c.relation.onDelete || "",
            });
          }
        }
      }

      wrap.innerHTML =
        '<div class="action-bar">' +
          '<div class="action-left">' +
            '<strong>ER Diagram</strong>' +
            '<span class="badge">' + models.length + ' models · ' + relEdges.length + ' relation(s)</span>' +
            '<button class="btn-outline" id="erAutoLayoutBtn">Auto Layout</button>' +
            '<button class="btn-outline" id="erFitBtn">Fit View</button>' +
            '<button class="btn-outline" id="erExportSvgBtn">' + ICONS.exportIcon + '<span>Export SVG</span></button>' +
          '</div>' +
          '<div class="action-right">' +
            '<button class="btn-outline" id="erZoomOut">-</button>' +
            '<span class="badge" id="erZoomLbl">' + Math.round(state.erZoom * 100) + '%</span>' +
            '<button class="btn-outline" id="erZoomIn">+</button>' +
          '</div>' +
        '</div>' +
        '<div class="er-canvas-wrap" id="erCanvas">' +
          '<div class="er-stage" id="erStage">' +
            '<svg class="er-svg" id="erSvg"></svg>' +
          '</div>' +
        '</div>';

      const canvas = document.getElementById("erCanvas");
      const stage = document.getElementById("erStage");
      const svg = document.getElementById("erSvg");

      const applyTransform = () => {
        stage.style.transform = "translate(" + state.erPan.x + "px, " + state.erPan.y + "px) scale(" + state.erZoom + ")";
        const zLbl = document.getElementById("erZoomLbl");
        if (zLbl) zLbl.textContent = Math.round(state.erZoom * 100) + "%";
      };

      const drawEdges = () => {
        const defs =
          '<defs>' +
            '<marker id="erArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
              '<path d="M 0 1 L 10 5 L 0 9 z" fill="#6b7280" />' +
            '</marker>' +
            '<marker id="erArrowAct" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
              '<path d="M 0 1 L 10 5 L 0 9 z" fill="#3794ff" />' +
            '</marker>' +
          '</defs>';

        const paths = relEdges.map((edge) => {
          const fromNode = stage.querySelector('[data-er-node="' + edge.fromTable + '"]');
          const toNode = stage.querySelector('[data-er-node="' + edge.toTable + '"]');
          if (!fromNode || !toNode) return "";
          const fromRow = fromNode.querySelector('[data-er-col="' + edge.fromCol + '"]');
          const toRow = toNode.querySelector('[data-er-col="' + edge.toCol + '"]');

          const fx = state.erPositions[edge.fromTable].x;
          const fw = fromNode.offsetWidth || 256;
          const fy = state.erPositions[edge.fromTable].y + (fromRow ? fromRow.offsetTop + fromRow.offsetHeight / 2 : 42);

          const tx = state.erPositions[edge.toTable].x;
          const tw = toNode.offsetWidth || 256;
          const ty = state.erPositions[edge.toTable].y + (toRow ? toRow.offsetTop + toRow.offsetHeight / 2 : 42);

          const goRight = tx + tw / 2 >= fx + fw / 2;
          const x1 = goRight ? fx + fw : fx;
          const x2 = goRight ? tx : tx + tw;
          const dx = Math.max(54, Math.abs(x2 - x1) * 0.45);
          const c1x = goRight ? x1 + dx : x1 - dx;
          const c2x = goRight ? x2 - dx : x2 + dx;
          const d = "M " + x1 + " " + fy + " C " + c1x + " " + fy + ", " + c2x + " " + ty + ", " + x2 + " " + ty;
          const isAct = state.erSelected && (state.erSelected === edge.fromTable || state.erSelected === edge.toTable);
          const isDim = state.erSelected && !isAct;
          const cls = "er-edge" + (isAct ? " active" : (isDim ? " dim" : ""));
          const marker = isAct ? "url(#erArrowAct)" : "url(#erArrow)";
          const mx = (x1 + x2) / 2;
          const my = (fy + ty) / 2 - 6;
          const lbl = "N:1" + (edge.onDelete ? " · " + edge.onDelete : "");
          return '<path class="' + cls + '" d="' + d + '" marker-end="' + marker + '" />' +
            '<text class="er-edge-lbl' + (isAct ? " active" : "") + '" x="' + mx + '" y="' + my + '" text-anchor="middle">' + esc(lbl) + '</text>';
        }).join("");

        svg.innerHTML = defs + paths;
      };

      models.forEach((m) => {
        const pos = state.erPositions[m.table] || { x: 48, y: 48 };
        const node = document.createElement("div");
        node.className = "er-node" + (state.erSelected === m.table ? " selected" : "");
        node.setAttribute("data-er-node", m.table);
        node.style.left = pos.x + "px";
        node.style.top = pos.y + "px";

        const visCols = m.columns.filter((c) => c.kind !== "many");
        const colsHtml = visCols.map((c) => {
          const badges = [];
          if (c.primary) badges.push('<span class="badge pk">PK</span>');
          if (c.unique && !c.primary) badges.push('<span class="badge">UQ</span>');
          if (c.relation) badges.push('<span class="badge fk">→ ' + esc(c.relation.targetTable) + '</span>');
          return '<div class="er-col-row' + (c.relation ? " rel-src" : "") + '" data-er-col="' + esc(c.name) + '">' +
            '<span><strong>' + esc(c.name) + '</strong> <span style="color:var(--muted);font-family:var(--mono);font-size:11px;">' + esc(c.kind) + '</span></span>' +
            '<span style="display:flex;gap:3px;">' + badges.join("") + '</span>' +
          '</div>';
        }).join("");

        node.innerHTML =
          '<div class="er-node-head">' +
            '<div class="er-node-title">' +
              '<strong>' + esc(displayModelName(m)) + '</strong>' +
              '<span>' + esc(m.table) + ' · ' + (m.rowCount ?? 0) + ' rows</span>' +
            '</div>' +
            '<button type="button" class="btn-outline" style="padding:2px 7px;font-size:11px;" data-er-open="' + esc(m.table) + '">Data →</button>' +
          '</div>' +
          '<div class="er-node-cols">' + colsHtml + '</div>';

        const head = node.querySelector(".er-node-head");
        head.onmousedown = (e) => {
          if (e.target.closest("[data-er-open]")) return;
          e.stopPropagation();
          state.erSelected = m.table;
          stage.querySelectorAll(".er-node").forEach((n) => n.classList.toggle("selected", n.getAttribute("data-er-node") === m.table));
          drawEdges();
          const startX = e.clientX;
          const startY = e.clientY;
          const origX = state.erPositions[m.table].x;
          const origY = state.erPositions[m.table].y;
          const onMove = (ev) => {
            const nx = Math.max(16, Math.round(origX + (ev.clientX - startX) / state.erZoom));
            const ny = Math.max(16, Math.round(origY + (ev.clientY - startY) / state.erZoom));
            state.erPositions[m.table] = { x: nx, y: ny };
            node.style.left = nx + "px";
            node.style.top = ny + "px";
            drawEdges();
          };
          const onUp = () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
          };
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        };
        head.ondblclick = async () => {
          state.table = m.table;
          state.page = 1;
          state.orders = [];
          state.filters = [];
          await switchTab("data");
        };
        node.querySelector("[data-er-open]").onclick = async (e) => {
          e.stopPropagation();
          state.table = m.table;
          state.page = 1;
          state.orders = [];
          state.filters = [];
          await switchTab("data");
        };
        stage.appendChild(node);
      });

      canvas.onmousedown = (e) => {
        if (e.target.closest(".er-node")) return;
        state.erSelected = null;
        stage.querySelectorAll(".er-node").forEach((n) => n.classList.remove("selected"));
        drawEdges();
        canvas.classList.add("panning");
        const startX = e.clientX;
        const startY = e.clientY;
        const origPanX = state.erPan.x;
        const origPanY = state.erPan.y;
        const onMove = (ev) => {
          state.erPan = { x: origPanX + (ev.clientX - startX), y: origPanY + (ev.clientY - startY) };
          applyTransform();
        };
        const onUp = () => {
          canvas.classList.remove("panning");
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      };

      canvas.onwheel = (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.08 : -0.08;
        state.erZoom = Math.min(1.6, Math.max(0.45, Number((state.erZoom + delta).toFixed(2))));
        applyTransform();
      };

      document.getElementById("erZoomIn").onclick = () => { state.erZoom = Math.min(1.6, Number((state.erZoom + 0.1).toFixed(2))); applyTransform(); };
      document.getElementById("erZoomOut").onclick = () => { state.erZoom = Math.max(0.45, Number((state.erZoom - 0.1).toFixed(2))); applyTransform(); };
      document.getElementById("erAutoLayoutBtn").onclick = () => {
        state.erPositions = {};
        state.erPan = { x: 0, y: 0 };
        state.erZoom = 1;
        renderErView();
      };
      document.getElementById("erFitBtn").onclick = () => {
        if (models.length === 0) return;
        let minX = Infinity, minY = Infinity, maxX = 0, maxY = 0;
        models.forEach((m) => {
          const el = stage.querySelector('[data-er-node="' + m.table + '"]');
          const p = state.erPositions[m.table];
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x + (el ? el.offsetWidth : 256));
          maxY = Math.max(maxY, p.y + (el ? el.offsetHeight : 200));
        });
        const cw = canvas.clientWidth || 800;
        const ch = canvas.clientHeight || 500;
        const scale = Math.min(1.1, Math.max(0.45, Math.min((cw - 64) / Math.max(1, maxX - minX), (ch - 64) / Math.max(1, maxY - minY))));
        state.erZoom = Number(scale.toFixed(2));
        state.erPan = { x: Math.round(32 - minX * state.erZoom), y: Math.round(32 - minY * state.erZoom) };
        applyTransform();
      };
      document.getElementById("erExportSvgBtn").onclick = () => {
        let maxX = 800, maxY = 600;
        models.forEach((m) => {
          const el = stage.querySelector('[data-er-node="' + m.table + '"]');
          const p = state.erPositions[m.table];
          maxX = Math.max(maxX, p.x + (el ? el.offsetWidth : 256) + 48);
          maxY = Math.max(maxY, p.y + (el ? el.offsetHeight : 200) + 48);
        });
        const nodesSvg = models.map((m) => {
          const el = stage.querySelector('[data-er-node="' + m.table + '"]');
          const p = state.erPositions[m.table];
          const w = el ? el.offsetWidth : 256;
          const h = el ? el.offsetHeight : 160;
          const visCols = m.columns.filter((c) => c.kind !== "many");
          const rowsSvg = visCols.map((c, idx) =>
            '<text x="' + (p.x + 12) + '" y="' + (p.y + 62 + idx * 24) + '" fill="#cccccc" font-family="monospace" font-size="12">' +
            esc(c.name + " : " + c.kind + (c.primary ? " [PK]" : (c.relation ? " -> " + c.relation.targetTable : ""))) + '</text>'
          ).join("");
          return '<rect x="' + p.x + '" y="' + p.y + '" width="' + w + '" height="' + h + '" rx="7" fill="#252526" stroke="#3c3c3c" />' +
            '<text x="' + (p.x + 12) + '" y="' + (p.y + 26) + '" fill="#f0f0f0" font-family="sans-serif" font-weight="600" font-size="14">' + esc(displayModelName(m) + " (" + m.table + ")") + '</text>' +
            '<line x1="' + p.x + '" y1="' + (p.y + 40) + '" x2="' + (p.x + w) + '" y2="' + (p.y + 40) + '" stroke="#333333" />' +
            rowsSvg;
        }).join("");
        const svgStyle = '<style>.er-edge{fill:none;stroke:#64748b;stroke-width:1.8;}.er-edge.active{stroke:#3794ff;stroke-width:2.6;}.er-edge.dim{opacity:0.22;}.er-edge-lbl{font-family:monospace;font-size:11px;fill:#94a3b8;}.er-edge-lbl.active{fill:#3794ff;font-weight:600;}</style>';
        const outSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + maxX + '" height="' + maxY + '" style="background:#1e1e1e;">' + svgStyle + svg.innerHTML + nodesSvg + '</svg>';
        const blob = new Blob([outSvg], { type: "image/svg+xml" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = (state.meta ? state.meta.dbName : "xansql") + "-er-diagram.svg";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast("Exported ER diagram SVG");
      };

      applyTransform();
      drawEdges();
    }

    async function runInlineSql(sql, model) {
      const trimmed = (sql || "").trim();
      if (!trimmed) return;
      state.sqlText = trimmed;
      try {
        const res = await api("/api/sql", { sql: trimmed });
        state.customSqlResult = res;
        logCode(
          "sql",
          model ? model.table : "db",
          sqlToXansqlCode(trimmed, model),
          res.durationMs,
          trimmed,
        );
        renderDataView(model || currentModel());
      } catch (err) {
        showToast(err.message, true);
      }
    }

    function openXansqlCodeDrawer(model) {
      if (!model) return;
      const liveSql = buildLiveSqlPreview(model);
      const isSqlEdited = Boolean(state.sqlText && state.sqlText.trim() !== liveSql.trim());
      const activeQueryCode = (state.customSqlResult || isSqlEdited)
        ? sqlToXansqlCode(state.sqlText || liveSql, model)
        : buildXansqlFindCode(model, true);
      const queryTitle = state.customSqlResult || isSqlEdited
        ? "Current Query (from SQL)"
        : "Current Query";

      document.getElementById("drawerTitle").textContent = "Xansql Code · " + displayModelName(model);
      document.getElementById("drawerActions").innerHTML =
        '<button type="button" class="btn-solid" id="drwCopyActiveCodeBtn">' + ICONS.copy + ' Copy Code</button>';
      document.getElementById("drawerBody").innerHTML =
        '<div class="code-card">' +
          '<div class="code-card-head">' +
            '<span>' + esc(queryTitle) + '</span>' +
            '<button type="button" style="padding:2px 7px;font-size:12px;" id="drwCardCopyBtn">' + ICONS.copy + ' Copy</button>' +
          '</div>' +
          '<pre>' + highlightSql(activeQueryCode) + '</pre>' +
        '</div>';

      const footEl = document.getElementById("drawerFoot");
      footEl.innerHTML = '<button type="button" class="btn-outline" id="drwCloseCodeBtn">Close</button>';
      footEl.classList.add("open");
      document.getElementById("drawerBackdrop").classList.add("open");

      const copyActive = async () => {
        await navigator.clipboard.writeText(activeQueryCode);
        showToast("Copied Xansql code");
      };
      document.getElementById("drwCopyActiveCodeBtn").onclick = copyActive;
      document.getElementById("drwCardCopyBtn").onclick = copyActive;
      document.getElementById("drwCloseCodeBtn").onclick = closeDrawer;
    }

    function renderLogsView() {
      const wrap = document.getElementById("workspaceContent");
      const entries = state.codeLog;
      if (state.selectedLogIdx >= entries.length) state.selectedLogIdx = Math.max(0, entries.length - 1);
      const sel = entries[state.selectedLogIdx] || null;

      const listHtml = entries.length === 0
        ? '<div class="empty-box" style="padding:24px;">No queries executed yet. Browse tables or run SQL queries to see logs here.</div>'
        : entries.map((entry, idx) => {
            const previewText = entry.sql || entry.code;
            return '<div class="mig-item' + (idx === state.selectedLogIdx ? " active" : "") + '" data-log-idx="' + idx + '" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<div style="min-width:0;flex:1;overflow:hidden;">' +
                '<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">' +
                  '<span class="badge pk">' + esc(entry.action) + '</span>' +
                  '<strong style="font-size:12.5px;">' + esc(entry.table) + '</strong>' +
                  '<span style="font-size:11px;color:var(--muted);">' + esc(entry.ts) + (entry.durationMs !== null ? " · " + entry.durationMs + "ms" : "") + '</span>' +
                '</div>' +
                '<div style="font-family:var(--mono);font-size:12px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(previewText) + '</div>' +
              '</div>' +
              (entry.sql
                ? '<button type="button" class="btn-outline" data-log-exec="' + idx + '" title="Execute SQL" style="padding:4px 8px;flex-shrink:0;">' + ICONS.play + '</button>'
                : "") +
            '</div>';
          }).join("");

      let rightHtml = '<div class="empty-box" style="padding:28px;">Select a log entry from the left to inspect or execute.</div>';
      if (sel) {
        let execOutHtml = "";
        if (state.logExecResult) {
          const eres = state.logExecResult;
          const eRows = eres.results || [];
          if (state.logViewMode === "json" || eRows.length === 0) {
            execOutHtml = '<pre style="flex:1;padding:10px;">' + highlightJson(eRows.length ? eRows : eres) + '</pre>';
          } else {
            const keys = Object.keys(eRows[0]);
            execOutHtml = '<div class="grid-area" style="border-top:1px solid var(--border);"><table class="ide-grid"><thead><tr>' +
              keys.map((k) => '<th><div class="th-title"><span>' + esc(k) + '</span></div></th>').join("") +
              '</tr></thead><tbody>' +
              eRows.map((r) => '<tr>' + keys.map((k) => '<td>' + (r[k] === null || r[k] === undefined ? '<span class="null-txt">(NULL)</span>' : esc(typeof r[k] === "object" ? JSON.stringify(r[k]) : String(r[k]))) + '</td>').join("") + '</tr>').join("") +
              '</tbody></table></div>';
          }
        }

        rightHtml =
          '<div style="display:flex;flex-direction:column;gap:12px;height:100%;min-height:0;">' +
            (sel.sql
              ? '<div class="code-card">' +
                  '<div class="code-card-head">' +
                    '<span>SQL Query</span>' +
                    '<div style="display:flex;gap:6px;">' +
                      '<button type="button" id="logCopySqlBtn" style="padding:2px 8px;font-size:12px;">' + ICONS.copy + ' Copy SQL</button>' +
                      '<button type="button" class="btn-solid" id="logExecBtn" style="padding:3px 10px;font-size:12px;">' + ICONS.play + ' Execute SQL</button>' +
                    '</div>' +
                  '</div>' +
                  '<pre style="max-height:140px;">' + highlightSql(sel.sql) + '</pre>' +
                '</div>'
              : "") +
            '<div class="code-card">' +
              '<div class="code-card-head">' +
                '<span>Xansql Code (' + esc(sel.action) + ')</span>' +
                '<button type="button" id="logCopyCodeBtn" style="padding:2px 8px;font-size:12px;">' + ICONS.copy + ' Copy Code</button>' +
              '</div>' +
              '<pre style="max-height:140px;">' + highlightSql(sel.code) + '</pre>' +
            '</div>' +
            (state.logExecResult
              ? '<div class="card" style="flex:1;min-height:0;display:flex;flex-direction:column;padding:0;overflow:hidden;">' +
                  '<div class="code-card-head">' +
                    '<span>Execution Output · ' + (state.logExecResult.results ? state.logExecResult.results.length + " row(s)" : "Done") + ' · ' + state.logExecResult.durationMs + 'ms</span>' +
                    '<div class="mode-switch">' +
                      '<button type="button" id="logOutTableBtn" class="' + (state.logViewMode === "table" ? "active" : "") + '">Table</button>' +
                      '<button type="button" id="logOutJsonBtn" class="' + (state.logViewMode === "json" ? "active" : "") + '">JSON</button>' +
                    '</div>' +
                  '</div>' +
                  execOutHtml +
                '</div>'
              : "") +
          '</div>';
      }

      wrap.innerHTML =
        '<div class="action-bar">' +
          '<div class="action-left"><strong>Query Logs</strong><span class="badge">' + entries.length + ' item(s)</span></div>' +
          '<div class="action-right">' +
            (entries.length > 0 ? '<button class="btn-outline" id="clearLogsViewBtn">Clear Logs</button>' : "") +
          '</div>' +
        '</div>' +
        '<div class="panel-pad" style="display:flex;flex-direction:column;">' +
          '<div class="mig-split" style="flex:1;">' +
            '<div class="card" style="display:flex;flex-direction:column;min-height:0;">' +
              '<div class="card-hdr"><span>Executed Queries (' + entries.length + ')</span></div>' +
              '<div class="mig-list">' + listHtml + '</div>' +
            '</div>' +
            '<div style="min-height:0;display:flex;flex-direction:column;">' + rightHtml + '</div>' +
          '</div>' +
        '</div>';

      const execEntry = async (idx) => {
        const entry = state.codeLog[idx];
        if (!entry || !entry.sql) return;
        state.selectedLogIdx = idx;
        try {
          state.logExecResult = await api("/api/sql", { sql: entry.sql });
          renderLogsView();
        } catch (err) {
          showToast(err.message, true);
        }
      };

      wrap.querySelectorAll("[data-log-idx]").forEach((el) => {
        el.onclick = (e) => {
          if (e.target.closest("[data-log-exec]")) return;
          state.selectedLogIdx = Number(el.getAttribute("data-log-idx"));
          state.logExecResult = null;
          renderLogsView();
        };
      });
      wrap.querySelectorAll("[data-log-exec]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          execEntry(Number(btn.getAttribute("data-log-exec")));
        };
      });

      const clrBtn = document.getElementById("clearLogsViewBtn");
      if (clrBtn) {
        clrBtn.onclick = () => {
          state.codeLog = [];
          state.selectedLogIdx = 0;
          state.logExecResult = null;
          const badge = document.getElementById("navLogsBadge");
          if (badge) badge.textContent = "0";
          renderLogsView();
        };
      }
      const copySqlBtn = document.getElementById("logCopySqlBtn");
      if (copySqlBtn && sel && sel.sql) {
        copySqlBtn.onclick = async () => { await navigator.clipboard.writeText(sel.sql); showToast("Copied SQL"); };
      }
      const copyCodeBtn = document.getElementById("logCopyCodeBtn");
      if (copyCodeBtn && sel) {
        copyCodeBtn.onclick = async () => { await navigator.clipboard.writeText(sel.code); showToast("Copied Xansql code"); };
      }
      const execBtn = document.getElementById("logExecBtn");
      if (execBtn) execBtn.onclick = () => execEntry(state.selectedLogIdx);
      const tBtn = document.getElementById("logOutTableBtn");
      if (tBtn) tBtn.onclick = () => { state.logViewMode = "table"; renderLogsView(); };
      const jBtn = document.getElementById("logOutJsonBtn");
      if (jBtn) jBtn.onclick = () => { state.logViewMode = "json"; renderLogsView(); };
    }

    async function renderMigrationsView() {
      const wrap = document.getElementById("workspaceContent");
      const m = state.meta;
      if (!m) return;
      const migs = m.migrations || [];

      let pushStatements = [];
      try {
        const prev = await api("/api/ops", { action: "previewPush" });
        pushStatements = prev.statements || [];
      } catch {}

      if (!state.selectedMigration) {
        if (migs.length > 0) state.selectedMigration = migs[migs.length - 1].name;
        else if (pushStatements.length > 0) state.selectedMigration = "__pending_diff__";
      }

      let activeSqlTitle = "Select a migration";
      let activeSqlText = null;
      if (state.selectedMigration === "__pending_diff__") {
        activeSqlTitle = "Pending Schema Push SQL (" + m.engine + ")";
        activeSqlText = pushStatements.length > 0 ? pushStatements.join("\\n\\n") : "-- Schema is up to date (0 statements)";
      } else if (state.selectedMigration) {
        activeSqlTitle = state.selectedMigration;
        try {
          const fileRes = await api("/api/ops", { action: "readMigration", name: state.selectedMigration });
          activeSqlText = fileRes.sql;
        } catch {}
      }

      const appliedCount = migs.filter((g) => g.applied).length;
      const pendingCount = migs.length - appliedCount;

      const diffItemHtml =
        '<button type="button" class="mig-item' + (state.selectedMigration === "__pending_diff__" ? " active" : "") + '" data-mig="__pending_diff__">' +
          '<div style="min-width:0;overflow:hidden;">' +
            '<div style="font-family:var(--mono);font-size:12.5px;color:var(--text-bright);">Live Schema Push Diff</div>' +
            '<div style="font-size:11px;color:var(--muted);margin-top:2px;">Preview generated SQL</div>' +
          '</div>' +
          '<span class="badge ' + (pushStatements.length > 0 ? "warn" : "ok") + '">' + (pushStatements.length > 0 ? pushStatements.length + " SQL" : "synced") + '</span>' +
        '</button>';

      const filesHtml = migs.length === 0
        ? '<div class="empty-box" style="padding:18px;font-size:12.5px;">No migration files found on disk.<br/>Use <code>npx xql migrate</code> or Push Schema.</div>'
        : migs.map((g) =>
            '<button type="button" class="mig-item' + (g.name === state.selectedMigration ? " active" : "") + '" data-mig="' + esc(g.name) + '">' +
              '<div style="min-width:0;overflow:hidden;">' +
                '<div style="font-family:var(--mono);font-size:12.5px;color:var(--text-bright);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(g.name) + '</div>' +
                (g.appliedAt ? '<div style="font-size:11px;color:var(--muted);margin-top:2px;">Applied: ' + esc(g.appliedAt) + '</div>' : "") +
              '</div>' +
              '<span class="badge ' + (g.applied ? "ok" : "warn") + '">' + (g.applied ? "applied" : "pending") + '</span>' +
            '</button>'
          ).join("");

      wrap.innerHTML =
        '<div class="action-bar">' +
          '<div class="action-left">' +
            '<strong>Migrations</strong>' +
            '<span class="badge ok">' + appliedCount + ' applied</span>' +
            '<span class="badge ' + (pendingCount > 0 ? "warn" : "") + '">' + pendingCount + ' pending</span>' +
          '</div>' +
          '<div class="action-right">' +
            '<button class="btn-outline" id="migRefreshBtn">' + ICONS.refresh + '<span>Refresh</span></button>' +
            '<button class="btn-solid" id="migPushBtn">Push Schema (' + pushStatements.length + ' SQL)</button>' +
          '</div>' +
        '</div>' +
        '<div class="panel-pad" style="display:flex;flex-direction:column;">' +
          '<div class="mig-split" style="flex:1;">' +
            '<div class="card" style="display:flex;flex-direction:column;min-height:0;">' +
              '<div class="card-hdr"><span>Migration List (' + migs.length + ')</span></div>' +
              '<div class="mig-list">' + diffItemHtml + filesHtml + '</div>' +
            '</div>' +
            '<div class="card" style="display:flex;flex-direction:column;min-height:0;">' +
              '<div class="card-hdr">' +
                '<span>' + esc(activeSqlTitle) + '</span>' +
                (activeSqlText ? '<button type="button" class="btn-outline" id="copyMigSqlBtn" style="padding:3px 9px;font-size:12px;">' + ICONS.copy + ' Copy SQL</button>' : "") +
              '</div>' +
              (activeSqlText
                ? '<pre style="flex:1;background:var(--bg);padding:12px;border-radius:5px;border:1px solid var(--border);line-height:1.5;">' + highlightSql(activeSqlText) + '</pre>'
                : '<div class="empty-box" style="padding:28px;">Click a migration item on the left to view its SQL.</div>') +
            '</div>' +
          '</div>' +
        '</div>';

      document.getElementById("migRefreshBtn").onclick = () => loadMeta();
      document.getElementById("migPushBtn").onclick = openPushPreviewModal;
      const copyMigBtn = document.getElementById("copyMigSqlBtn");
      if (copyMigBtn && activeSqlText) {
        copyMigBtn.onclick = async () => {
          await navigator.clipboard.writeText(activeSqlText);
          showToast("Copied migration SQL");
        };
      }
      wrap.querySelectorAll("[data-mig]").forEach((btn) => {
        btn.onclick = () => {
          state.selectedMigration = btn.getAttribute("data-mig");
          renderMigrationsView();
        };
      });
    }

    function renderCachesView() {
      const wrap = document.getElementById("workspaceContent");
      const m = state.meta;
      if (!m) return;
      const f = m.features;
      const cc = f.cacheConfig;
      const models = m.models || [];

      wrap.innerHTML =
        '<div class="action-bar">' +
          '<div class="action-left"><strong>Caches</strong><span class="badge ' + (f.cache ? "ok" : "warn") + '">' + (f.cache ? "enabled" : "off") + '</span></div>' +
          '<div class="action-right">' +
            '<button class="btn-outline" id="cachePurgeExpiredBtn"' + (f.cache ? "" : " disabled") + '>Purge Expired Only</button>' +
            '<button class="btn-solid" id="cachePurgeAllBtn"' + (f.cache ? "" : " disabled") + '>' + (state.shard ? "Purge Shard (" + esc(state.shard) + ")" : "Purge All Cache") + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="panel-pad"><div class="cards-grid">' +
          '<div class="card">' +
            '<div class="card-hdr"><span>Cache Configuration</span></div>' +
            '<div class="kv-row"><span>Status</span><span class="badge ' + (f.cache ? "ok" : "warn") + '">' + (f.cache ? "enabled" : "disabled") + '</span></div>' +
            '<div class="kv-row"><span>Adapter</span><span class="badge">' + esc(cc ? cc.adapter : "—") + '</span></div>' +
            '<div class="kv-row"><span>Default TTL</span><span class="badge">' + (cc && cc.ttl !== undefined ? cc.ttl + " ms" : "default") + '</span></div>' +
            '<div class="kv-row"><span>Max Entries</span><span class="badge">' + (cc && cc.maxEntries !== undefined ? cc.maxEntries : "default") + '</span></div>' +
            '<div class="kv-row"><span>Active Shard</span><span class="badge">' + esc(state.shard || "default") + '</span></div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-hdr"><span>Granular Cache Purge</span></div>' +
            '<div class="fg" style="margin-bottom:10px;"><div class="fg-lbl"><strong>Purge by Model / Table</strong></div>' +
              '<div style="display:flex;gap:8px;">' +
                '<select id="cachePurgeTableSel" style="flex:1;">' + models.map((mod) => '<option value="' + esc(mod.table) + '">' + esc(displayModelName(mod) + " (" + mod.table + ")") + '</option>').join("") + '</select>' +
                '<button class="btn-outline" id="cachePurgeTableBtn"' + (f.cache ? "" : " disabled") + '>Purge</button>' +
              '</div>' +
            '</div>' +
            '<div class="fg" style="margin-bottom:10px;"><div class="fg-lbl"><strong>Purge by Tag</strong></div>' +
              '<div style="display:flex;gap:8px;">' +
                '<input id="cachePurgeTagInp" placeholder="e.g. profile" style="flex:1;" />' +
                '<button class="btn-outline" id="cachePurgeTagBtn"' + (f.cache ? "" : " disabled") + '>Purge</button>' +
              '</div>' +
            '</div>' +
            '<div class="fg"><div class="fg-lbl"><strong>Purge by Cache Key</strong></div>' +
              '<div style="display:flex;gap:8px;">' +
                '<input id="cachePurgeKeyInp" placeholder="e.g. user:profile:1" style="flex:1;" />' +
                '<button class="btn-outline" id="cachePurgeKeyBtn"' + (f.cache ? "" : " disabled") + '>Purge</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div></div>';

      const runPurge = async (opts, codeSnippet) => {
        try {
          const res = await api("/api/ops", { action: "purgeCache", ...opts });
          logCode("purgeCache", opts.table || "cache", codeSnippet);
          showToast("Purged " + res.removed + " cache entry/entries");
        } catch (err) { showToast(err.message, true); }
      };

      const allBtn = document.getElementById("cachePurgeAllBtn");
      if (allBtn) allBtn.onclick = () => runPurge(state.shard ? {} : { all: true }, "await db.purgeCache(" + (state.shard ? formatTsObj({ shard: state.shard }) : "{ all: true }") + ");");
      const expBtn = document.getElementById("cachePurgeExpiredBtn");
      if (expBtn) expBtn.onclick = () => runPurge({ expiredOnly: true }, "await db.purgeCache(" + formatTsObj({ expiredOnly: true, ...(state.shard ? { shard: state.shard } : {}) }) + ");");
      const tblBtn = document.getElementById("cachePurgeTableBtn");
      if (tblBtn) tblBtn.onclick = () => {
        const tbl = document.getElementById("cachePurgeTableSel").value;
        if (tbl) runPurge({ table: tbl }, "await db.purgeCache(" + formatTsObj({ table: tbl, ...(state.shard ? { shard: state.shard } : {}) }) + ");");
      };
      const tagBtn = document.getElementById("cachePurgeTagBtn");
      if (tagBtn) tagBtn.onclick = () => {
        const tag = document.getElementById("cachePurgeTagInp").value.trim();
        if (!tag) return showToast("Enter a cache tag", true);
        runPurge({ tag }, "await db.purgeCache(" + formatTsObj({ tag, ...(state.shard ? { shard: state.shard } : {}) }) + ");");
      };
      const keyBtn = document.getElementById("cachePurgeKeyBtn");
      if (keyBtn) keyBtn.onclick = () => {
        const key = document.getElementById("cachePurgeKeyInp").value.trim();
        if (!key) return showToast("Enter a cache key", true);
        runPurge({ key }, "await db.purgeCache(" + formatTsObj({ key, ...(state.shard ? { shard: state.shard } : {}) }) + ");");
      };
    }

    function renderConfigsView() {
      const wrap = document.getElementById("workspaceContent");
      const m = state.meta;
      if (!m) return;
      const f = m.features;
      const repRows = m.replicas.length === 0
        ? '<div class="empty-box" style="padding:16px;">No read replicas configured.</div>'
        : m.replicas.map((r) => '<div class="kv-row"><span>Replica #' + r.index + ' (' + esc(r.engine) + ')</span><span class="badge ' + (r.healthy ? "ok" : "warn") + '">' + (r.healthy ? "healthy" : "quarantined") + '</span></div>').join("");

      const hookRows = (m.models || []).map((mod) => {
        const items = [];
        if (mod.hooks && mod.hooks.length) items.push(mod.hooks.map((h) => '<span class="badge fk">' + esc(h) + '</span>').join(" "));
        if (mod.hasTransform) items.push('<span class="badge ok">transform()</span>');
        return '<div class="kv-row"><span><strong>' + esc(displayModelName(mod)) + '</strong> <span style="color:var(--muted);">(' + esc(mod.table) + ')</span></span><span style="display:flex;gap:4px;flex-wrap:wrap;">' + (items.length ? items.join(" ") : '<span style="color:var(--muted);font-size:12px;">none</span>') + '</span></div>';
      }).join("");

      wrap.innerHTML =
        '<div class="action-bar"><div class="action-left"><strong>Configs · Diagnostics & Infrastructure</strong></div></div>' +
        '<div class="panel-pad"><div class="cards-grid">' +
          '<div class="card"><div class="card-hdr"><span>Runtime & Database</span></div>' +
            '<div class="kv-row"><span>Database Name</span><span class="badge">' + esc(m.dbName) + '</span></div>' +
            '<div class="kv-row"><span>Dialect Engine</span><span class="badge pk">' + esc(m.engine) + '</span></div>' +
            '<div class="kv-row"><span>Table Prefix</span><span class="badge">' + esc(f.tablePrefix || "none") + '</span></div>' +
            '<div class="kv-row"><span>Idle Timeout</span><span class="badge">' + (f.idleTimeout !== undefined ? f.idleTimeout + " ms" : "off") + '</span></div>' +
            '<div class="kv-row"><span>Shards</span><span class="badge">' + (f.shards ? (m.shards.join(", ") || "dynamic") : "off") + '</span></div>' +
          '</div>' +
          '<div class="card"><div class="card-hdr"><span>Storage, Realtime & Bridge</span></div>' +
            '<div class="kv-row"><span>File Storage</span><span class="badge ' + (f.file ? "ok" : "") + '">' + esc(f.filePath || "off") + '</span></div>' +
            '<div class="kv-row"><span>Realtime</span><span class="badge ' + (f.realtime ? "ok" : "") + '">' + esc(f.realtime || "off") + '</span></div>' +
            '<div class="kv-row"><span>HTTP Bridge</span><span class="badge ' + (f.bridge ? "ok" : "") + '">' + esc(f.bridge || "off") + '</span></div>' +
            '<div class="kv-row"><span>Cache</span><span class="badge ' + (f.cache ? "ok" : "") + '">' + esc(f.cacheConfig ? f.cacheConfig.adapter : "off") + '</span></div>' +
          '</div>' +
          '<div class="card"><div class="card-hdr"><span>Read Replicas</span><button class="btn-outline" id="syncRepBtn"' + (m.replicas.length ? "" : " disabled") + '>Sync Replicas</button></div>' + repRows + '</div>' +
          '<div class="card"><div class="card-hdr"><span>Hooks & Transforms</span></div>' +
            '<div class="kv-row"><span>Global Hooks</span><span>' + (f.hooks && f.hooks.length ? f.hooks.map((h) => '<span class="badge fk">' + esc(h) + '</span>').join(" ") : '<span style="color:var(--muted);font-size:12px;">none</span>') + '</span></div>' +
            hookRows +
          '</div>' +
        '</div></div>';

      const sBtn = document.getElementById("syncRepBtn");
      if (sBtn) sBtn.onclick = async () => {
        const res = await api("/api/ops", { action: "syncReplicas" });
        showToast("Synced " + res.summary.synced + " replica(s)");
        await loadMeta();
      };
    }

    async function pushSchemaAction() {
      try {
        const res = await api("/api/ops", { action: "pushSchema" });
        showToast("Pushed schema (" + res.statements + " SQL statement(s))");
        await loadMeta();
      } catch (err) { showToast(err.message, true); }
    }

    document.getElementById("shardSelect").onchange = async (e) => {
      state.shard = e.target.value;
      state.page = 1;
      state.selectedPks.clear();
      await loadMeta();
    };

    loadMeta().catch((err) => showToast(err.message, true));
  </script>
</body>
</html>`;
}
