import type { UiLocale } from "@/lib/parari/i18n/locale";
export type FortuneTranslation = {methods:string[];styles:string[];periods:string[];labels:string[];signs:string[];fortunes:string[];themes:string[];advice:string[][];prefixes:string[];disclaimer:string};
export const fortuneTranslations: Partial<Record<UiLocale,FortuneTranslation>> = {
  "ko": {
    "methods": [
      "별자리 운세",
      "수비학",
      "오미쿠지"
    ],
    "styles": [
      "다정한",
      "실용적인",
      "신비로운",
      "유쾌한"
    ],
    "periods": [
      "오늘의 운세",
      "이번 주 운세",
      "이번 달 운세"
    ],
    "labels": [
      "운세 종류",
      "제목(선택)",
      "말투",
      "운세 기간",
      "생년월일",
      "운세 뽑기",
      "결과 닫기",
      "별자리",
      "인생 경로 숫자"
    ],
    "signs": [
      "양자리",
      "황소자리",
      "쌍둥이자리",
      "게자리",
      "사자자리",
      "처녀자리",
      "천칭자리",
      "전갈자리",
      "사수자리",
      "염소자리",
      "물병자리",
      "물고기자리"
    ],
    "fortunes": [
      "대길",
      "중길",
      "소길",
      "길",
      "말길"
    ],
    "themes": [
      "새로운 시작",
      "일상의 안정",
      "소통",
      "마음 정리",
      "창의와 도전",
      "돌아보기와 준비"
    ],
    "advice": [
      [
        "새로운 일을 시도하세요.",
        "관심 있는 일을 시작하세요.",
        "다른 방법을 선택하세요.",
        "다음 단계를 생각하세요."
      ],
      [
        "주변을 돌보세요.",
        "생활 리듬을 정돈하세요.",
        "이미 가진 것에 주목하세요.",
        "실현 가능한 계획을 세우세요."
      ],
      [
        "누군가에게 말을 걸어 보세요.",
        "상대의 이야기를 들으세요.",
        "새로운 관점을 만나세요.",
        "감사를 표현하세요."
      ],
      [
        "마음을 말로 표현하세요.",
        "조용한 시간을 가지세요.",
        "생각을 적어 보세요.",
        "자신의 속도를 찾으세요."
      ],
      [
        "아이디어를 실현하세요.",
        "좋아하는 일에 시간을 쓰세요.",
        "평소 방식을 바꿔 보세요.",
        "작은 목표를 정하세요."
      ],
      [
        "최근 경험을 돌아보세요.",
        "미뤄 둔 일을 정리하세요.",
        "일정에 여유를 두세요.",
        "앞으로 할 일을 적어 보세요."
      ]
    ],
    "prefixes": [
      "서두르지 말고 자신의 속도로.",
      "구체적인 행동부터.",
      "고요한 마음으로 주제를 받아들이세요.",
      "우주의 숙제는 작은 한 걸음부터!"
    ],
    "disclaimer": "오락용이며 과학적 예측이 아닙니다. 별자리는 생년월일에 따른 근사치이며 정밀 천체 계산은 하지 않습니다. 입력은 기기 내에서 처리됩니다."
  },
  "zh-CN": {
    "methods": [
      "十二星座运势",
      "数字命理",
      "日式御神签"
    ],
    "styles": [
      "温柔",
      "务实",
      "神秘",
      "幽默"
    ],
    "periods": [
      "今日运势",
      "本周运势",
      "本月运势"
    ],
    "labels": [
      "占卜类型",
      "标题（可选）",
      "语气",
      "占卜周期",
      "出生日期",
      "抽签",
      "关闭结果",
      "你的星座",
      "生命灵数"
    ],
    "signs": [
      "白羊座",
      "金牛座",
      "双子座",
      "巨蟹座",
      "狮子座",
      "处女座",
      "天秤座",
      "天蝎座",
      "射手座",
      "摩羯座",
      "水瓶座",
      "双鱼座"
    ],
    "fortunes": [
      "大吉",
      "中吉",
      "小吉",
      "吉",
      "末吉"
    ],
    "themes": [
      "新的开始",
      "日常的稳定",
      "人际交流",
      "整理心情",
      "创造与挑战",
      "回顾与准备"
    ],
    "advice": [
      [
        "试试新事物。",
        "开始感兴趣的事。",
        "选择不同的方法。",
        "思考下一步。"
      ],
      [
        "照顾身边的事物。",
        "调整生活节奏。",
        "关注已经拥有的东西。",
        "制定可行的计划。"
      ],
      [
        "主动打招呼。",
        "认真倾听。",
        "接触新观点。",
        "表达感谢。"
      ],
      [
        "说出自己的感受。",
        "留一点安静的时间。",
        "把想法写下来。",
        "找回自己的节奏。"
      ],
      [
        "将想法付诸实践。",
        "为喜欢的事留出时间。",
        "改变平时的做法。",
        "设定小目标。"
      ],
      [
        "回顾最近的经历。",
        "整理未完成的事。",
        "给日程留出余地。",
        "写下今后想做的事。"
      ]
    ],
    "prefixes": [
      "不要着急，按照自己的节奏。",
      "从具体行动开始。",
      "静下心来感受主题。",
      "宇宙的作业从一小步开始！"
    ],
    "disclaimer": "仅供娱乐，并非科学预测。星座按出生日期粗略划分，不进行精确天体计算。输入仅在设备上处理。"
  },
  "zh-TW": {
    "methods": [
      "十二星座運勢",
      "數字命理",
      "日式御神籤"
    ],
    "styles": [
      "溫柔",
      "務實",
      "神祕",
      "幽默"
    ],
    "periods": [
      "今日運勢",
      "本週運勢",
      "本月運勢"
    ],
    "labels": [
      "占卜類型",
      "標題（選填）",
      "語氣",
      "占卜期間",
      "出生日期",
      "抽籤",
      "關閉結果",
      "你的星座",
      "生命靈數"
    ],
    "signs": [
      "牡羊座",
      "金牛座",
      "雙子座",
      "巨蟹座",
      "獅子座",
      "處女座",
      "天秤座",
      "天蠍座",
      "射手座",
      "摩羯座",
      "水瓶座",
      "雙魚座"
    ],
    "fortunes": [
      "大吉",
      "中吉",
      "小吉",
      "吉",
      "末吉"
    ],
    "themes": [
      "新的開始",
      "日常的穩定",
      "人際交流",
      "整理心情",
      "創造與挑戰",
      "回顧與準備"
    ],
    "advice": [
      [
        "試試新事物。",
        "開始感興趣的事。",
        "選擇不同的方法。",
        "思考下一步。"
      ],
      [
        "照顧身邊的事物。",
        "調整生活節奏。",
        "關注已經擁有的東西。",
        "制定可行的計畫。"
      ],
      [
        "主動打招呼。",
        "認真聆聽。",
        "接觸新觀點。",
        "表達感謝。"
      ],
      [
        "說出自己的感受。",
        "留一點安靜的時間。",
        "把想法寫下來。",
        "找回自己的節奏。"
      ],
      [
        "將想法付諸實踐。",
        "為喜歡的事留出時間。",
        "改變平時的做法。",
        "設定小目標。"
      ],
      [
        "回顧最近的經歷。",
        "整理未完成的事。",
        "給行程留出餘裕。",
        "寫下今後想做的事。"
      ]
    ],
    "prefixes": [
      "不要著急，按照自己的節奏。",
      "從具體行動開始。",
      "靜下心來感受主題。",
      "宇宙的作業從一小步開始！"
    ],
    "disclaimer": "僅供娛樂，並非科學預測。星座按出生日期粗略劃分，不進行精確天體計算。輸入僅在裝置上處理。"
  },
  "es": {
    "methods": [
      "Horóscopo zodiacal",
      "Numerología",
      "Omikuji"
    ],
    "styles": [
      "Amable",
      "Práctico",
      "Místico",
      "Divertido"
    ],
    "periods": [
      "Hoy",
      "Esta semana",
      "Este mes"
    ],
    "labels": [
      "Tipo de lectura",
      "Título (opcional)",
      "Tono",
      "Períodos",
      "Fecha de nacimiento",
      "Sacar una fortuna",
      "Cerrar resultado",
      "Tu signo zodiacal",
      "Número de camino de vida"
    ],
    "signs": [
      "Aries",
      "Tauro",
      "Géminis",
      "Cáncer",
      "Leo",
      "Virgo",
      "Libra",
      "Escorpio",
      "Sagitario",
      "Capricornio",
      "Acuario",
      "Piscis"
    ],
    "fortunes": [
      "Gran fortuna",
      "Fortuna media",
      "Pequeña fortuna",
      "Buena fortuna",
      "Fortuna futura"
    ],
    "themes": [
      "Nuevos comienzos",
      "Estabilidad cotidiana",
      "Conexión",
      "Reflexión interior",
      "Creatividad y retos",
      "Revisión y preparación"
    ],
    "advice": [
      [
        "Prueba algo nuevo.",
        "Empieza algo que te interese.",
        "Elige un enfoque distinto.",
        "Piensa en tu próximo paso."
      ],
      [
        "Cuida lo que te rodea.",
        "Encuentra un ritmo estable.",
        "Valora lo que ya tienes.",
        "Haz un plan realista."
      ],
      [
        "Acércate a alguien.",
        "Escucha con atención.",
        "Explora otra perspectiva.",
        "Expresa gratitud."
      ],
      [
        "Expresa tus sentimientos.",
        "Reserva un momento de calma.",
        "Escribe tus ideas.",
        "Recupera tu ritmo."
      ],
      [
        "Da vida a una idea.",
        "Dedica tiempo a algo que disfrutes.",
        "Cambia tu rutina.",
        "Fija una meta pequeña."
      ],
      [
        "Reflexiona sobre tus experiencias.",
        "Organiza una tarea pendiente.",
        "Deja espacio en tu agenda.",
        "Escribe qué quieres hacer después."
      ]
    ],
    "prefixes": [
      "Sin prisa, a tu ritmo.",
      "Empieza con una acción concreta.",
      "Recibe este tema con calma.",
      "¡Tu tarea cósmica comienza con un pequeño paso!"
    ],
    "disclaimer": "Solo para entretenimiento, no es una predicción científica. Los signos son aproximados por fecha, sin cálculos astronómicos precisos. Los datos se procesan en tu dispositivo."
  },
  "pt-BR": {
    "methods": [
      "Horóscopo zodiacal",
      "Numerologia",
      "Omikuji"
    ],
    "styles": [
      "Gentil",
      "Prático",
      "Místico",
      "Divertido"
    ],
    "periods": [
      "Hoje",
      "Esta semana",
      "Este mês"
    ],
    "labels": [
      "Tipo de leitura",
      "Título (opcional)",
      "Tom",
      "Períodos",
      "Data de nascimento",
      "Tirar a sorte",
      "Fechar resultado",
      "Seu signo",
      "Número do caminho de vida"
    ],
    "signs": [
      "Áries",
      "Touro",
      "Gêmeos",
      "Câncer",
      "Leão",
      "Virgem",
      "Libra",
      "Escorpião",
      "Sagitário",
      "Capricórnio",
      "Aquário",
      "Peixes"
    ],
    "fortunes": [
      "Grande sorte",
      "Sorte média",
      "Pequena sorte",
      "Boa sorte",
      "Sorte futura"
    ],
    "themes": [
      "Novos começos",
      "Estabilidade cotidiana",
      "Conexão",
      "Reflexão interior",
      "Criatividade e desafios",
      "Revisão e preparação"
    ],
    "advice": [
      [
        "Experimente algo novo.",
        "Comece algo interessante.",
        "Escolha outra abordagem.",
        "Pense no próximo passo."
      ],
      [
        "Cuide do que está ao redor.",
        "Encontre um ritmo estável.",
        "Valorize o que já tem.",
        "Faça um plano viável."
      ],
      [
        "Procure alguém.",
        "Escute com atenção.",
        "Explore outra perspectiva.",
        "Expresse gratidão."
      ],
      [
        "Expresse seus sentimentos.",
        "Reserve um momento de calma.",
        "Anote seus pensamentos.",
        "Encontre seu ritmo."
      ],
      [
        "Dê vida a uma ideia.",
        "Dedique tempo ao que gosta.",
        "Mude sua rotina.",
        "Defina uma pequena meta."
      ],
      [
        "Reflita sobre suas experiências.",
        "Organize uma tarefa pendente.",
        "Deixe espaço na agenda.",
        "Anote o que quer fazer depois."
      ]
    ],
    "prefixes": [
      "Sem pressa, no seu ritmo.",
      "Comece com uma ação concreta.",
      "Receba o tema com tranquilidade.",
      "Sua tarefa cósmica começa com um pequeno passo!"
    ],
    "disclaimer": "Para entretenimento, não é uma previsão científica. Os signos são aproximados por data, sem cálculos astronômicos precisos. Os dados são processados no seu dispositivo."
  },
  "de": {
    "methods": [
      "Sternzeichen-Horoskop",
      "Numerologie",
      "Omikuji"
    ],
    "styles": [
      "Sanft",
      "Praktisch",
      "Mystisch",
      "Humorvoll"
    ],
    "periods": [
      "Heute",
      "Diese Woche",
      "Diesen Monat"
    ],
    "labels": [
      "Art der Deutung",
      "Titel (optional)",
      "Ton",
      "Zeiträume",
      "Geburtsdatum",
      "Orakel ziehen",
      "Ergebnis schließen",
      "Dein Sternzeichen",
      "Lebenszahl"
    ],
    "signs": [
      "Widder",
      "Stier",
      "Zwillinge",
      "Krebs",
      "Löwe",
      "Jungfrau",
      "Waage",
      "Skorpion",
      "Schütze",
      "Steinbock",
      "Wassermann",
      "Fische"
    ],
    "fortunes": [
      "Großes Glück",
      "Mittleres Glück",
      "Kleines Glück",
      "Glück",
      "Künftiges Glück"
    ],
    "themes": [
      "Neuanfang",
      "Alltägliche Stabilität",
      "Begegnungen",
      "Innere Einkehr",
      "Kreativität und Herausforderungen",
      "Rückblick und Vorbereitung"
    ],
    "advice": [
      [
        "Probiere etwas Neues aus.",
        "Beginne etwas Interessantes.",
        "Wähle einen anderen Ansatz.",
        "Überlege den nächsten Schritt."
      ],
      [
        "Kümmere dich um deine Umgebung.",
        "Finde einen stabilen Rhythmus.",
        "Schätze, was du schon hast.",
        "Mache einen realistischen Plan."
      ],
      [
        "Geh auf jemanden zu.",
        "Höre aufmerksam zu.",
        "Entdecke eine neue Perspektive.",
        "Drücke Dankbarkeit aus."
      ],
      [
        "Fasse Gefühle in Worte.",
        "Nimm dir Zeit für Ruhe.",
        "Schreibe Gedanken auf.",
        "Finde dein eigenes Tempo."
      ],
      [
        "Setze eine Idee um.",
        "Nimm dir Zeit für etwas Schönes.",
        "Ändere deine Routine.",
        "Setze dir ein kleines Ziel."
      ],
      [
        "Denke über Erfahrungen nach.",
        "Erledige eine offene Aufgabe.",
        "Lass Platz im Kalender.",
        "Notiere deine nächsten Wünsche."
      ]
    ],
    "prefixes": [
      "Ohne Eile, in deinem Tempo.",
      "Beginne mit einer konkreten Handlung.",
      "Nimm das Thema in Ruhe auf.",
      "Deine kosmische Hausaufgabe beginnt mit einem kleinen Schritt!"
    ],
    "disclaimer": "Nur zur Unterhaltung, keine wissenschaftliche Vorhersage. Sternzeichen sind ungefähre Datumsbereiche ohne präzise astronomische Berechnungen. Eingaben bleiben auf deinem Gerät."
  },
  "fr": {
    "methods": [
      "Horoscope zodiacal",
      "Numérologie",
      "Omikuji"
    ],
    "styles": [
      "Bienveillant",
      "Pratique",
      "Mystique",
      "Ludique"
    ],
    "periods": [
      "Aujourd’hui",
      "Cette semaine",
      "Ce mois-ci"
    ],
    "labels": [
      "Type de lecture",
      "Titre (facultatif)",
      "Ton",
      "Périodes",
      "Date de naissance",
      "Tirer un présage",
      "Fermer le résultat",
      "Ton signe du zodiaque",
      "Nombre du chemin de vie"
    ],
    "signs": [
      "Bélier",
      "Taureau",
      "Gémeaux",
      "Cancer",
      "Lion",
      "Vierge",
      "Balance",
      "Scorpion",
      "Sagittaire",
      "Capricorne",
      "Verseau",
      "Poissons"
    ],
    "fortunes": [
      "Grande chance",
      "Chance moyenne",
      "Petite chance",
      "Bonne chance",
      "Chance future"
    ],
    "themes": [
      "Nouveaux départs",
      "Stabilité quotidienne",
      "Rencontres",
      "Réflexion intérieure",
      "Créativité et défis",
      "Bilan et préparation"
    ],
    "advice": [
      [
        "Essaie une nouveauté.",
        "Commence quelque chose qui t’intéresse.",
        "Choisis une autre approche.",
        "Réfléchis à ta prochaine étape."
      ],
      [
        "Prends soin de ton entourage.",
        "Trouve un rythme stable.",
        "Apprécie ce que tu as.",
        "Établis un plan réaliste."
      ],
      [
        "Va vers quelqu’un.",
        "Écoute attentivement.",
        "Explore un nouveau point de vue.",
        "Exprime ta gratitude."
      ],
      [
        "Exprime tes sentiments.",
        "Accorde-toi un moment de calme.",
        "Note tes pensées.",
        "Retrouve ton rythme."
      ],
      [
        "Donne vie à une idée.",
        "Consacre du temps à ce que tu aimes.",
        "Change ta routine.",
        "Fixe-toi un petit objectif."
      ],
      [
        "Réfléchis à tes expériences.",
        "Règle une tâche en suspens.",
        "Garde de la marge dans ton agenda.",
        "Note tes prochains projets."
      ]
    ],
    "prefixes": [
      "Sans te presser, à ton rythme.",
      "Commence par une action concrète.",
      "Accueille ce thème dans le calme.",
      "Ton devoir cosmique commence par un petit pas !"
    ],
    "disclaimer": "Pour le divertissement, sans prédiction scientifique. Les signes sont approximatifs selon la date, sans calculs astronomiques précis. Les données restent sur ton appareil."
  },
  "it": {
    "methods": [
      "Oroscopo zodiacale",
      "Numerologia",
      "Omikuji"
    ],
    "styles": [
      "Gentile",
      "Pratico",
      "Mistico",
      "Scherzoso"
    ],
    "periods": [
      "Oggi",
      "Questa settimana",
      "Questo mese"
    ],
    "labels": [
      "Tipo di lettura",
      "Titolo (facoltativo)",
      "Tono",
      "Periodi",
      "Data di nascita",
      "Estrai un responso",
      "Chiudi risultato",
      "Il tuo segno zodiacale",
      "Numero del percorso di vita"
    ],
    "signs": [
      "Ariete",
      "Toro",
      "Gemelli",
      "Cancro",
      "Leone",
      "Vergine",
      "Bilancia",
      "Scorpione",
      "Sagittario",
      "Capricorno",
      "Acquario",
      "Pesci"
    ],
    "fortunes": [
      "Grande fortuna",
      "Fortuna media",
      "Piccola fortuna",
      "Buona fortuna",
      "Fortuna futura"
    ],
    "themes": [
      "Nuovi inizi",
      "Stabilità quotidiana",
      "Incontri",
      "Riflessione interiore",
      "Creatività e sfide",
      "Bilancio e preparazione"
    ],
    "advice": [
      [
        "Prova una novità.",
        "Inizia qualcosa di interessante.",
        "Scegli un approccio diverso.",
        "Pensa al prossimo passo."
      ],
      [
        "Prenditi cura di ciò che ti circonda.",
        "Trova un ritmo stabile.",
        "Apprezza quello che hai.",
        "Prepara un piano realistico."
      ],
      [
        "Avvicinati a qualcuno.",
        "Ascolta con attenzione.",
        "Esplora una nuova prospettiva.",
        "Esprimi gratitudine."
      ],
      [
        "Esprimi i tuoi sentimenti.",
        "Concediti un momento di calma.",
        "Scrivi i tuoi pensieri.",
        "Ritrova il tuo ritmo."
      ],
      [
        "Dai vita a un’idea.",
        "Dedica tempo a ciò che ami.",
        "Cambia la routine.",
        "Fissa un piccolo obiettivo."
      ],
      [
        "Rifletti sulle esperienze.",
        "Sistema un compito in sospeso.",
        "Lascia spazio in agenda.",
        "Scrivi i tuoi prossimi progetti."
      ]
    ],
    "prefixes": [
      "Senza fretta, al tuo ritmo.",
      "Comincia con un’azione concreta.",
      "Accogli il tema con calma.",
      "Il tuo compito cosmico inizia con un piccolo passo!"
    ],
    "disclaimer": "Solo per intrattenimento, non è una previsione scientifica. I segni sono approssimativi per data, senza calcoli astronomici precisi. I dati restano sul tuo dispositivo."
  }
};
