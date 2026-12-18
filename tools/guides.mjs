// Static reading guides. All links launch synthetic examples, never a reader's text.
import {writeFileSync} from 'node:fs';
const site='https://opentour-clarity.vercel.app/';
const guides={
  en:{
    name:'English',demo:'campus',title:'Which words match your sources?',
    intro:'Compare your writing with the sources you provide. Try the free example without an account or a file.',
    start:'Open the sample report',read:'How to read a match',label:'Campus walk · Sample passage',
    match:'Trees reduce surface temperatures by blocking direct sunlight from reaching the pavement.',
    original:'I found the biggest difference beside the library.',
    steps:[
      'In Similarity, select the highlighted words “by blocking direct sunlight”. Two sources share this wording. Each word counts once in the total of 34 matched words out of 89.',
      'Find the sentence about the library. It describes the writer’s observation. Check which claims come from the sources and add citations where needed.',
      'Choose Revise to edit a passage, then check it again. Use Downloads to save your work.'
    ],
    note:'A match can be a quotation or a common phrase. The percentage alone cannot establish plagiarism.',
    open:'Compare my own text',feedback:'Help test a language on GitHub'
  },
  te:{
    name:'తెలుగు',demo:'te',title:'మీ రచనలో ఏ పదాలు మూలపాఠంతో సరిపోతున్నాయి?',
    intro:'మీరు ఇచ్చిన మూలపాఠంతో మీ రచనను పోల్చండి. ఉచిత నమూనాను చూడటానికి ఖాతా తెరవాల్సిన అవసరం లేదు. ఫైలు కూడా అక్కర్లేదు.',
    start:'నమూనా నివేదిక చూడండి',read:'పోలికను ఎలా అర్థం చేసుకోవాలి?',label:'ఉదాహరణ · పట్టణాల్లో చెట్లు',
    match:'పట్టణాల్లో చెట్లు నీడను అందించి వీధులను చల్లగా ఉంచుతాయి.',
    original:'మా బృందం మధ్యాహ్నం ఉష్ణోగ్రతలను కొలిచింది.',
    steps:[
      'Similarity నివేదికలో రంగుతో గుర్తించిన మొదటి వాక్యాన్ని నొక్కండి. ఆ వాక్యం మూలపాఠంలో కూడా ఉంది.',
      'రెండో వాక్యం మీ బృందం చేసిన పనిని వివరిస్తుంది. మొదటి వాక్యాన్ని యథాతథంగా వాడితే ఉద్ధరణ చిహ్నాలు పెట్టి మూలాన్ని పేర్కొనండి.',
      'Revise లో వాక్యాన్ని సవరించి మళ్లీ పోల్చండి. Downloads నుంచి మీ పత్రాన్ని సేవ్ చేసుకోండి.'
    ],
    note:'సాధారణ పదబంధాలు కూడా సరిపోవచ్చు. పోలిక శాతం ఒక్కటే రచనా చౌర్యానికి ఆధారం కాదు.',
    open:'నా రచనను పోల్చాలి',feedback:'GitHub లో భాషా పరీక్షలకు సహకరించండి'
  },
  hi:{
    name:'हिन्दी',demo:'hi',title:'आपके लेख के कौन से शब्द स्रोत से मिलते हैं?',
    intro:'अपने लेख की तुलना अपने दिए हुए स्रोत से करें। मुफ़्त उदाहरण देखने के लिए खाते या फ़ाइल की ज़रूरत नहीं है।',
    start:'नमूना रिपोर्ट खोलें',read:'मिलते हुए शब्दों को कैसे समझें?',label:'उदाहरण · शहर के पेड़',
    match:'शहरों में पेड़ छाया देकर सड़कों को ठंडा रखते हैं।',
    original:'हमारी टीम ने दोपहर में तापमान मापा।',
    steps:[
      'Similarity में रंग से दिखाए गए पहले वाक्य पर क्लिक करें। यह वाक्य स्रोत में भी है।',
      'दूसरे वाक्य में टीम के काम का वर्णन है। अगर पहला वाक्य ज्यों का त्यों लेते हैं तो उद्धरण चिह्न लगाएँ और स्रोत का उल्लेख करें।',
      'Revise में बदलाव करके दोबारा जाँचें। अपनी कॉपी सहेजने के लिए Downloads खोलें।'
    ],
    note:'आम वाक्यांश भी मेल खा सकते हैं। सिर्फ़ समानता के प्रतिशत से साहित्यिक चोरी साबित नहीं होती।',
    open:'अपना लेख जाँचें',feedback:'GitHub पर भाषा जाँचने में मदद करें'
  },
  es:{
    name:'Español',demo:'es',title:'¿Qué palabras coinciden con tus fuentes?',
    intro:'Compara tu texto con las fuentes que añadas. Prueba el ejemplo gratis, sin crear una cuenta ni subir archivos.',
    start:'Abrir el informe de ejemplo',read:'Cómo interpretar una coincidencia',label:'Ejemplo · Árboles en la ciudad',
    match:'Los árboles dan sombra y refrescan las calles de la ciudad.',
    original:'Nuestro equipo midió la temperatura al mediodía.',
    steps:[
      'En Similarity, selecciona la primera oración resaltada. Verás que también aparece en la fuente.',
      'La segunda oración describe el trabajo del equipo. Si conservas la primera palabra por palabra, usa comillas y cita la fuente.',
      'Edita el pasaje en Revise y vuelve a comprobarlo. Guarda una copia desde Downloads.'
    ],
    note:'Las expresiones comunes también pueden coincidir. El porcentaje por sí solo no demuestra plagio.',
    open:'Comparar mi texto',feedback:'Ayuda a probar otro idioma en GitHub'
  },
  pt:{
    name:'Português',demo:'pt',title:'Quais palavras coincidem com as suas fontes?',
    intro:'Compare seu texto com as fontes que você adicionar. Experimente o exemplo gratuito sem criar uma conta nem enviar arquivos.',
    start:'Abrir o relatório de exemplo',read:'Como interpretar uma correspondência',label:'Exemplo · Árvores na cidade',
    match:'As árvores fazem sombra e refrescam as ruas da cidade.',
    original:'Nossa equipe mediu a temperatura ao meio-dia.',
    steps:[
      'Em Similarity, selecione a primeira frase destacada. Ela também aparece na fonte.',
      'A segunda frase descreve o trabalho da equipe. Se mantiver a primeira frase na íntegra, use aspas e cite a fonte.',
      'Edite o trecho em Revise e confira novamente. Salve uma cópia em Downloads.'
    ],
    note:'Expressões comuns também podem coincidir. A porcentagem por si só não comprova plágio.',
    open:'Comparar meu texto',feedback:'Ajude a testar outro idioma no GitHub'
  }
};
const languages=Object.keys(guides);
const page=lang=>'guide-'+lang+'.html';
for(const [lang,g] of Object.entries(guides)){
  writeFileSync('dist/public/'+page(lang),`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${g.title} | OpenTour Clarity</title>
<meta name="description" content="${g.intro}">
<link rel="canonical" href="${site+page(lang)}">
${languages.map(l=>`<link rel="alternate" hreflang="${l}" href="${site+page(l)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${site}guide-en.html">
<meta property="og:type" content="website">
<meta property="og:url" content="${site+page(lang)}">
<meta property="og:title" content="${g.title} | OpenTour Clarity">
<meta property="og:description" content="${g.intro}">
<meta property="og:image" content="${site}clarity.jpg">
<meta name="twitter:card" content="summary_large_image">
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f8f5;color:#113833;font:18px/1.65 system-ui,sans-serif}
main,header{max-width:980px;margin:auto;padding:24px}header,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:8px 20px;flex-wrap:wrap}
header{border-bottom:1px solid #c7d8d1;font-size:16px}header>a{font-size:22px;font-weight:750;text-decoration:none}
a{color:#036653;text-underline-offset:4px}a[aria-current]{color:#123732;font-weight:bold;text-decoration:none}
h1{font:500 clamp(2.1rem,6vw,4.25rem)/1.23 Georgia,serif;margin:24px 0}p{max-width:66ch}
.btn{display:inline-block;background:#075e4f;color:white;border-radius:9px;padding:13px 21px;font-weight:650;text-decoration:none;margin:6px 0}
aside{border:1px solid #ceded7;border-radius:16px;background:white;padding:clamp(16px,4vw,32px);margin:32px 0}
small{font-weight:700;color:#28655a}blockquote{font:1.35rem/1.8 Georgia,serif;margin:12px 0 0}mark{background:#ffecab;color:#173834}
h2{font-size:1.45rem}li{margin:12px 0}ol{padding-left:24px}footer{border-top:1px solid #c7d8d1;padding:24px 0;margin-top:32px;font-size:16px}
</style>
</head><body>
<header><a href="./">OpenTour Clarity</a>
<nav>${languages.map(l=>`<a lang="${l}" href="${page(l)}"${l===lang?' aria-current="page"':''}>${guides[l].name}</a>`).join('')}</nav></header>
<main>
<h1>${g.title}</h1>
<p>${g.intro}</p>
<a class="btn" href="./?demo=${g.demo}">${g.start} →</a>
<aside><small>${g.label}</small><blockquote><mark>${g.match}</mark> ${g.original}</blockquote></aside>
<h2>${g.read}</h2>
<ol>${g.steps.map(step=>'<li>'+step+'</li>').join('')}</ol>
<p><strong>${g.note}</strong></p>
<footer><a href="./">${g.open} →</a><a href="https://github.com/venkata-sai-01/opentour-clarity/issues">${g.feedback} ↗</a></footer>
</main></body></html>`);
}
