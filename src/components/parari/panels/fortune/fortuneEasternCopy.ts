import type {UiLocale} from '@/lib/parari/i18n/locale';
const copies={
  "ja": {
    "methods": [
      "九星気学",
      "四柱推命",
      "姓名判断"
    ],
    "labels": [
      "本命星",
      "出生時刻（任意）",
      "出生時のUTC差（分）",
      "命式を表示",
      "年柱",
      "月柱",
      "日柱",
      "時柱",
      "日干の五行",
      "姓",
      "名",
      "各文字の画数（修正可）",
      "五格を占う",
      "天格",
      "人格",
      "地格",
      "外格",
      "総格",
      "画",
      "入力した時刻は現地の標準時です。",
      "節入りの境界付近です。結果は前後する場合があります。",
      "立春は日本時間の正午で近似判定。年・月・日は簡易太陽黄経、日界は午前0時、真太陽時補正なし。時刻不明の場合は正午で三柱を算出。",
      "新字体の常用漢字2136字を自動入力。未登録文字や異体字は画数を入力してください。一字姓・一字名は霊数1を加算（総格を除く）。",
      "五格の末尾の数から五行を読み、日常へのヒントを示す簡易鑑定です。81数の吉凶・大運・方位盤は扱いません。"
    ],
    "stars": [
      "一白水星",
      "二黒土星",
      "三碧木星",
      "四緑木星",
      "五黄土星",
      "六白金星",
      "七赤金星",
      "八白土星",
      "九紫火星"
    ],
    "elements": [
      "木",
      "火",
      "土",
      "金",
      "水"
    ],
    "notes": [
      "成長と柔軟さを象徴します。新しい知識や方法を取り入れながら、長く続く小さな習慣を育ててみましょう。",
      "明るさと表現を象徴します。思いを言葉や作品にする一方、勢いに任せず周囲の反応も確かめましょう。",
      "安定と育成を象徴します。生活の土台を整え、着実な準備で自分と周囲を支えてみましょう。",
      "秩序と決断を象徴します。大切な基準を見直し、不要なものを手放して時間を有効に使いましょう。",
      "柔軟な流れと内省を象徴します。急いで結論を出さず、状況に合わせながら経験を深めましょう。"
    ]
  },
  "en": {
    "methods": [
      "Nine Star Ki",
      "Four Pillars",
      "Name reading"
    ],
    "labels": [
      "Birth star",
      "Birth time (optional)",
      "Birth UTC offset (minutes)",
      "Show chart",
      "Year pillar",
      "Month pillar",
      "Day pillar",
      "Hour pillar",
      "Day-stem element",
      "Family name",
      "Given name",
      "Strokes per character (editable)",
      "Read five grids",
      "Heaven",
      "Person",
      "Earth",
      "Outer",
      "Total",
      "strokes",
      "Enter the local civil birth time.",
      "Near a solar-term boundary; results may differ on either side.",
      "Approximate solar longitude; Nine Star uses noon in Japan. Civil midnight day boundary, no true-solar-time correction. Unknown time: noon, three pillars only.",
      "Automatic strokes for 2,136 common Japanese kanji; enter missing or variant counts manually. Add one virtual stroke for a one-character name part, except in the total.",
      "A simplified reading using the five elements of the grid numbers. No 81-number luck table, major luck cycles or direction chart."
    ],
    "stars": [
      "One White Water",
      "Two Black Earth",
      "Three Blue Wood",
      "Four Green Wood",
      "Five Yellow Earth",
      "Six White Metal",
      "Seven Red Metal",
      "Eight White Earth",
      "Nine Purple Fire"
    ],
    "elements": [
      "Wood",
      "Fire",
      "Earth",
      "Metal",
      "Water"
    ],
    "notes": [
      "Wood symbolizes growth and flexibility. Learn something new and nurture small habits that can last.",
      "Fire symbolizes expression and clarity. Share your thoughts and creations while noticing how others respond.",
      "Earth symbolizes stability and nourishment. Strengthen your routines and support yourself and others through steady preparation.",
      "Metal symbolizes order and discernment. Revisit your priorities and release what no longer deserves your time.",
      "Water symbolizes adaptability and reflection. Give yourself time before deciding, and learn as circumstances change."
    ]
  },
  "ko": {
    "methods": [
      "구성기학",
      "사주팔자",
      "성명 판단"
    ],
    "labels": [
      "본명성",
      "출생 시각(선택)",
      "출생 시 UTC 차이(분)",
      "명식 보기",
      "연주",
      "월주",
      "일주",
      "시주",
      "일간의 오행",
      "성",
      "이름",
      "글자별 획수(수정 가능)",
      "오격 보기",
      "천격",
      "인격",
      "지격",
      "외격",
      "총격",
      "획",
      "출생지의 현지 시각을 입력하세요.",
      "절기 경계 부근으로 결과가 달라질 수 있습니다.",
      "태양 황경 근사 계산, 구성은 일본 정오 기준. 자정에 날짜 변경, 진태양시 보정 없음. 시각 미상은 정오 기준 삼주.",
      "일본 상용한자 2136자 자동 입력. 나머지와 이체자는 직접 입력. 한 글자 성·이름은 총격 외 1획 가산.",
      "오격 숫자의 오행을 활용한 간단한 해석입니다. 81수 길흉, 대운, 방위반은 포함하지 않습니다."
    ],
    "stars": [
      "일백수성",
      "이흑토성",
      "삼벽목성",
      "사록목성",
      "오황토성",
      "육백금성",
      "칠적금성",
      "팔백토성",
      "구자화성"
    ],
    "elements": [
      "목",
      "화",
      "토",
      "금",
      "수"
    ],
    "notes": [
      "성장과 유연성을 상징합니다. 새로운 지식을 배우고 꾸준한 습관을 키우세요.",
      "표현과 밝음을 상징합니다. 생각을 표현하며 다른 사람의 반응을 살피세요.",
      "안정과 돌봄을 상징합니다. 생활의 기반을 정돈하고 차분하게 준비하세요.",
      "질서와 판단을 상징합니다. 우선순위를 점검하고 불필요한 것을 놓아 주세요.",
      "적응과 성찰을 상징합니다. 서두르지 말고 상황에 맞춰 경험을 쌓으세요."
    ]
  },
  "zh-CN": {
    "methods": [
      "九星气学",
      "四柱八字",
      "姓名五格"
    ],
    "labels": [
      "本命星",
      "出生时间（可选）",
      "出生时UTC偏移（分钟）",
      "显示命盘",
      "年柱",
      "月柱",
      "日柱",
      "时柱",
      "日干五行",
      "姓",
      "名",
      "各字笔画（可修改）",
      "查看五格",
      "天格",
      "人格",
      "地格",
      "外格",
      "总格",
      "画",
      "输入出生地当地民用时间。",
      "接近节气分界，结果可能不同。",
      "太阳黄经近似计算；九星以日本时间中午为准。零点换日，不校正真太阳时。时间未知时以中午计算三柱。",
      "自动填写2136个日本常用汉字笔画，其他字及异体字请手动输入。单字姓或名加一虚画，总格除外。",
      "依据五格数字的五行作简易解读，不含81数吉凶、大运或方位盘。"
    ],
    "stars": [
      "一白水星",
      "二黑土星",
      "三碧木星",
      "四绿木星",
      "五黄土星",
      "六白金星",
      "七赤金星",
      "八白土星",
      "九紫火星"
    ],
    "elements": [
      "木",
      "火",
      "土",
      "金",
      "水"
    ],
    "notes": [
      "象征成长和灵活。学习新知识，培养能够长期坚持的小习惯。",
      "象征表达和光明。表达想法，同时留意周围的反馈。",
      "象征稳定和滋养。整理生活基础，稳步准备，支持自己与他人。",
      "象征秩序和判断。重新审视优先事项，放下不再需要的事。",
      "象征适应和反思。不要急于决定，随环境变化积累经验。"
    ]
  },
  "zh-TW": {
    "methods": [
      "九星氣學",
      "四柱八字",
      "姓名五格"
    ],
    "labels": [
      "本命星",
      "出生時間（選填）",
      "出生時UTC偏移（分鐘）",
      "顯示命盤",
      "年柱",
      "月柱",
      "日柱",
      "時柱",
      "日干五行",
      "姓",
      "名",
      "各字筆畫（可修改）",
      "查看五格",
      "天格",
      "人格",
      "地格",
      "外格",
      "總格",
      "畫",
      "輸入出生地當地民用時間。",
      "接近節氣分界，結果可能不同。",
      "太陽黃經近似計算；九星以日本時間中午為準。零點換日，不校正真太陽時。時間未知時以中午計算三柱。",
      "自動填寫2136個日本常用漢字筆畫，其他字及異體字請手動輸入。單字姓或名加一虛畫，總格除外。",
      "依據五格數字的五行作簡易解讀，不含81數吉凶、大運或方位盤。"
    ],
    "stars": [
      "一白水星",
      "二黑土星",
      "三碧木星",
      "四綠木星",
      "五黃土星",
      "六白金星",
      "七赤金星",
      "八白土星",
      "九紫火星"
    ],
    "elements": [
      "木",
      "火",
      "土",
      "金",
      "水"
    ],
    "notes": [
      "象徵成長和靈活。學習新知識，培養能長期堅持的小習慣。",
      "象徵表達和光明。表達想法，同時留意周圍的回饋。",
      "象徵穩定和滋養。整理生活基礎，穩步準備，支持自己與他人。",
      "象徵秩序和判斷。重新審視優先事項，放下不再需要的事。",
      "象徵適應和反思。不要急於決定，隨環境變化累積經驗。"
    ]
  },
  "es": {
    "methods": [
      "Nueve estrellas Ki",
      "Cuatro pilares",
      "Lectura del nombre"
    ],
    "labels": [
      "Estrella natal",
      "Hora de nacimiento (opcional)",
      "Desfase UTC al nacer (minutos)",
      "Ver carta",
      "Pilar del año",
      "Pilar del mes",
      "Pilar del día",
      "Pilar de la hora",
      "Elemento del día",
      "Apellido",
      "Nombre",
      "Trazos por carácter (editable)",
      "Ver cinco cuadrículas",
      "Cielo",
      "Persona",
      "Tierra",
      "Exterior",
      "Total",
      "trazos",
      "Introduce la hora civil del lugar de nacimiento.",
      "Cerca de un término solar: el resultado puede variar.",
      "Longitud solar aproximada; nueve estrellas al mediodía de Japón. Cambio de día a medianoche, sin corrección solar local. Sin hora: mediodía y tres pilares.",
      "2.136 kanji japoneses comunes automáticos; introduce otros trazos manualmente. Un trazo virtual en partes de un solo carácter, excepto el total.",
      "Lectura simple de los cinco elementos de los números; sin tabla de 81 números, ciclos mayores ni direcciones."
    ],
    "stars": [
      "Uno blanco agua",
      "Dos negro tierra",
      "Tres azul madera",
      "Cuatro verde madera",
      "Cinco amarillo tierra",
      "Seis blanco metal",
      "Siete rojo metal",
      "Ocho blanco tierra",
      "Nueve púrpura fuego"
    ],
    "elements": [
      "Madera",
      "Fuego",
      "Tierra",
      "Metal",
      "Agua"
    ],
    "notes": [
      "Simboliza crecimiento y flexibilidad. Aprende algo nuevo y cultiva hábitos sostenibles.",
      "Simboliza expresión y claridad. Comparte tus ideas y escucha las respuestas.",
      "Simboliza estabilidad y cuidado. Fortalece tu rutina y prepara las cosas con calma.",
      "Simboliza orden y discernimiento. Revisa prioridades y suelta lo innecesario.",
      "Simboliza adaptación y reflexión. Toma tiempo para decidir y aprende de los cambios."
    ]
  },
  "pt-BR": {
    "methods": [
      "Nove estrelas Ki",
      "Quatro pilares",
      "Leitura do nome"
    ],
    "labels": [
      "Estrela natal",
      "Hora de nascimento (opcional)",
      "Diferença UTC ao nascer (minutos)",
      "Ver mapa",
      "Pilar do ano",
      "Pilar do mês",
      "Pilar do dia",
      "Pilar da hora",
      "Elemento do dia",
      "Sobrenome",
      "Nome",
      "Traços por caractere (editável)",
      "Ver cinco grades",
      "Céu",
      "Pessoa",
      "Terra",
      "Exterior",
      "Total",
      "traços",
      "Informe a hora civil do local de nascimento.",
      "Perto de um termo solar: o resultado pode variar.",
      "Longitude solar aproximada; nove estrelas ao meio-dia do Japão. Dia muda à meia-noite, sem correção solar local. Sem hora: meio-dia e três pilares.",
      "2.136 kanji japoneses comuns automáticos; informe outros traços manualmente. Um traço virtual em partes de um só caractere, exceto no total.",
      "Leitura simples dos cinco elementos dos números; sem tabela de 81 números, grandes ciclos ou direções."
    ],
    "stars": [
      "Um branco água",
      "Dois preto terra",
      "Três azul madeira",
      "Quatro verde madeira",
      "Cinco amarelo terra",
      "Seis branco metal",
      "Sete vermelho metal",
      "Oito branco terra",
      "Nove roxo fogo"
    ],
    "elements": [
      "Madeira",
      "Fogo",
      "Terra",
      "Metal",
      "Água"
    ],
    "notes": [
      "Simboliza crescimento e flexibilidade. Aprenda algo novo e cultive hábitos sustentáveis.",
      "Simboliza expressão e clareza. Compartilhe ideias e ouça as respostas.",
      "Simboliza estabilidade e cuidado. Fortaleça a rotina e prepare as coisas com calma.",
      "Simboliza ordem e discernimento. Reveja prioridades e libere o desnecessário.",
      "Simboliza adaptação e reflexão. Reserve tempo para decidir e aprenda com as mudanças."
    ]
  },
  "de": {
    "methods": [
      "Neun-Sterne-Ki",
      "Vier Säulen",
      "Namensdeutung"
    ],
    "labels": [
      "Geburtsstern",
      "Geburtszeit (optional)",
      "UTC-Abweichung bei Geburt (Minuten)",
      "Säulen anzeigen",
      "Jahressäule",
      "Monatssäule",
      "Tagessäule",
      "Stundensäule",
      "Element des Tagesstamms",
      "Familienname",
      "Vorname",
      "Striche je Zeichen (änderbar)",
      "Fünf Felder anzeigen",
      "Himmel",
      "Person",
      "Erde",
      "Außen",
      "Gesamt",
      "Striche",
      "Gib die örtliche zivile Geburtszeit ein.",
      "Nahe einer Sonnenjahresgrenze: Das Ergebnis kann abweichen.",
      "Näherung der Sonnenlänge; Neun-Sterne-Ki nach Mittag in Japan. Tageswechsel um Mitternacht, keine wahre Sonnenzeit. Ohne Uhrzeit: Mittag und drei Säulen.",
      "2.136 häufige japanische Kanji automatisch; andere Striche manuell. Ein Zusatzstrich bei einzeichnigen Namensteilen, außer in der Summe.",
      "Einfache Deutung der fünf Elemente der Zahlen; ohne 81-Zahlen-Tabelle, große Glückszyklen oder Richtungen."
    ],
    "stars": [
      "Eins Weiß Wasser",
      "Zwei Schwarz Erde",
      "Drei Blau Holz",
      "Vier Grün Holz",
      "Fünf Gelb Erde",
      "Sechs Weiß Metall",
      "Sieben Rot Metall",
      "Acht Weiß Erde",
      "Neun Violett Feuer"
    ],
    "elements": [
      "Holz",
      "Feuer",
      "Erde",
      "Metall",
      "Wasser"
    ],
    "notes": [
      "Symbolisiert Wachstum und Flexibilität. Lerne Neues und pflege nachhaltige Gewohnheiten.",
      "Symbolisiert Ausdruck und Klarheit. Teile Ideen und achte auf Rückmeldungen.",
      "Symbolisiert Stabilität und Fürsorge. Stärke Routinen und bereite dich in Ruhe vor.",
      "Symbolisiert Ordnung und Urteilskraft. Prüfe Prioritäten und lass Überflüssiges los.",
      "Symbolisiert Anpassung und Reflexion. Nimm dir Zeit für Entscheidungen und lerne aus Veränderungen."
    ]
  },
  "fr": {
    "methods": [
      "Ki des neuf étoiles",
      "Quatre piliers",
      "Lecture du nom"
    ],
    "labels": [
      "Étoile natale",
      "Heure de naissance (facultative)",
      "Décalage UTC à la naissance (minutes)",
      "Afficher le thème",
      "Pilier de l’année",
      "Pilier du mois",
      "Pilier du jour",
      "Pilier de l’heure",
      "Élément du jour",
      "Nom de famille",
      "Prénom",
      "Traits par caractère (modifiable)",
      "Afficher les cinq grilles",
      "Ciel",
      "Personne",
      "Terre",
      "Extérieur",
      "Total",
      "traits",
      "Indique l’heure civile du lieu de naissance.",
      "Près d’une limite solaire : le résultat peut varier.",
      "Longitude solaire approximative ; neuf étoiles à midi au Japon. Changement du jour à minuit, sans correction solaire locale. Heure inconnue : midi et trois piliers.",
      "2 136 kanji japonais courants automatiques ; saisis les autres traits manuellement. Un trait virtuel pour une partie d’un seul caractère, sauf au total.",
      "Lecture simple des cinq éléments des nombres ; sans tableau des 81 nombres, grands cycles ni directions."
    ],
    "stars": [
      "Un blanc eau",
      "Deux noir terre",
      "Trois bleu bois",
      "Quatre vert bois",
      "Cinq jaune terre",
      "Six blanc métal",
      "Sept rouge métal",
      "Huit blanc terre",
      "Neuf violet feu"
    ],
    "elements": [
      "Bois",
      "Feu",
      "Terre",
      "Métal",
      "Eau"
    ],
    "notes": [
      "Symbolise la croissance et la souplesse. Apprends quelque chose de nouveau et cultive des habitudes durables.",
      "Symbolise l’expression et la clarté. Partage tes idées et écoute les retours.",
      "Symbolise la stabilité et le soin. Renforce tes routines et prépare les choses avec calme.",
      "Symbolise l’ordre et le discernement. Revois tes priorités et lâche le superflu.",
      "Symbolise l’adaptation et la réflexion. Prends le temps de décider et apprends des changements."
    ]
  },
  "it": {
    "methods": [
      "Ki delle nove stelle",
      "Quattro pilastri",
      "Lettura del nome"
    ],
    "labels": [
      "Stella natale",
      "Ora di nascita (facoltativa)",
      "Differenza UTC alla nascita (minuti)",
      "Mostra carta",
      "Pilastro dell’anno",
      "Pilastro del mese",
      "Pilastro del giorno",
      "Pilastro dell’ora",
      "Elemento del giorno",
      "Cognome",
      "Nome",
      "Tratti per carattere (modificabili)",
      "Mostra cinque griglie",
      "Cielo",
      "Persona",
      "Terra",
      "Esterno",
      "Totale",
      "tratti",
      "Inserisci l’ora civile locale di nascita.",
      "Vicino a un termine solare: il risultato può variare.",
      "Longitudine solare approssimativa; nove stelle a mezzogiorno in Giappone. Giorno da mezzanotte, senza correzione solare locale. Ora ignota: mezzogiorno e tre pilastri.",
      "2.136 kanji giapponesi comuni automatici; inserisci gli altri tratti a mano. Un tratto virtuale per parti di un solo carattere, tranne nel totale.",
      "Lettura semplice dei cinque elementi dei numeri; senza tabella degli 81 numeri, grandi cicli o direzioni."
    ],
    "stars": [
      "Uno bianco acqua",
      "Due nero terra",
      "Tre blu legno",
      "Quattro verde legno",
      "Cinque giallo terra",
      "Sei bianco metallo",
      "Sette rosso metallo",
      "Otto bianco terra",
      "Nove viola fuoco"
    ],
    "elements": [
      "Legno",
      "Fuoco",
      "Terra",
      "Metallo",
      "Acqua"
    ],
    "notes": [
      "Simboleggia crescita e flessibilità. Impara qualcosa di nuovo e coltiva abitudini sostenibili.",
      "Simboleggia espressione e chiarezza. Condividi le idee e ascolta le risposte.",
      "Simboleggia stabilità e cura. Rafforza la routine e prepara le cose con calma.",
      "Simboleggia ordine e discernimento. Rivedi le priorità e lascia andare il superfluo.",
      "Simboleggia adattamento e riflessione. Prenditi tempo per decidere e impara dai cambiamenti."
    ]
  }
};
export function easternCopy(locale:string){return copies[locale as UiLocale]??copies.en;}
