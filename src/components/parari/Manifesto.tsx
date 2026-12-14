import React from "react";
import type { UiLocale } from "@/lib/parari/i18n/locale";

type ManifestoCopy = {
  title: string;
  secondLabel: string;
  firstLabel: string;
  secondDate: string;
  firstDate: string;
  second: string[];
  first: string[];
};

// March 2026 and December 2026 are independent historical editions.
// The original Japanese and English wording is preserved verbatim.
const COPY: Record<UiLocale, ManifestoCopy> = {
  "ja": {
    "title": "PARARI宣言",
    "secondLabel": "第2版・2026年12月",
    "firstLabel": "第1版・2026年3月を読む",
    "secondDate": "2026年12月",
    "firstDate": "2026年3月",
    "second": [
      "人は誰もが専門家である。",
      "誰もが、それぞれの人生の中で培ってきた知識、経験、技術、思想を持っている。",
      "それを表現し、発表し、他者に伝え、教え、社会に還元する機会は、すべての人に開かれているべきである。",
      "書くこと。\n創ること。\n教えること。\n学ぶこと。\nそして、自らの能力によって収益を得ること。",
      "そのために、高度なIT知識や大きな資金が必要であってはならない。",
      "AIの進化によって、創作することの障壁は急速に低くなりつつある。PARARIは、その創作物を発表し、社会に届けることの障壁を低くしたい。",
      "私たちは、書くことを通じて、自分自身の知識や経験を整理し、新たな可能性を発見する。",
      "そして、書いたものを社会に届けることで、まだ出会ったことのない人とつながることができる。",
      "一つの文章から共感が生まれ、仲間が集まり、学び合う場が生まれる。その活動は、やがて新しい文化やビジネスへと発展するかもしれない。",
      "誰もが、自らの知識と経験をもとに、自分らしい活動を始め、育て、続けていくことができる。",
      "作品は、それを生み出した人のものである。プラットフォームのものではない。",
      "作者は自らの作品を所有し、保存し、自由に持ち出せるべきである。",
      "技術は人間の可能性を制限するためではなく、広げるために存在する。",
      "PARARIは、人々が自らの可能性を発見し、表現し、社会とつながるための環境を提供する。",
      "創作する自由を。\n発表する自由を。\n人とつながる自由を。\n自らの可能性を実現する自由を。",
      "それがPARARIの目指す世界である。"
    ],
    "first": [
      "人は誰もが専門家である。",
      "誰もが、それぞれの人生の中で培ってきた知識、経験、技術、思想を持っている。",
      "それを表現し、発表し、他者に伝え、教え、社会に還元する機会は、すべての人に開かれているべきである。",
      "書くこと。\n創ること。\n教えること。\n学ぶこと。\nそして、自らの能力によって収益を得ること。",
      "そのために、高度なIT知識や大きな資金が必要であってはならない。",
      "AIの進化によって、創作することの障壁は急速に低くなりつつある。PARARIは、その創作物を発表し、社会に届けることの障壁を低くしたい。",
      "作品は、それを生み出した人のものである。プラットフォームのものではない。",
      "作者は自らの作品を所有し、保存し、自由に持ち出せるべきである。",
      "技術は人間の可能性を制限するためではなく、広げるために存在する。",
      "PARARIは、人々が自らの可能性を発見し、表現し、社会とつながるための環境を提供する。",
      "創作する自由を。\n発表する自由を。\n自らの可能性を実現する自由を。",
      "それがPARARIの目指す世界である。"
    ]
  },
  "en": {
    "title": "PARARI Manifesto",
    "secondLabel": "Second edition · December 2026",
    "firstLabel": "Read the first edition · March 2026",
    "secondDate": "December 2026",
    "firstDate": "March 2026",
    "second": [
      "Everyone is an expert.",
      "Each of us has knowledge, experience, skills, and ideas cultivated throughout our lives.",
      "Everyone should have the opportunity to express them, publish them, share them with others, teach, and contribute to society.",
      "To write.\nTo create.\nTo teach.\nTo learn.\nAnd to earn income through our own abilities.",
      "None of this should require advanced technical knowledge or substantial financial resources.",
      "As AI advances, the barriers to creation are rapidly falling. PARARI seeks to lower the barriers to publishing what we create and sharing it with the world.",
      "Through writing, we organize our own knowledge and experiences and discover new possibilities.",
      "By sharing what we write with the world, we can connect with people we have yet to meet.",
      "A single piece of writing can inspire a sense of connection, bring people together, and create opportunities to learn from one another. These activities may eventually grow into new forms of culture or business.",
      "Everyone should be able to draw on their own knowledge and experience to start, grow, and sustain activities that reflect who they are.",
      "A work belongs to the person who created it, not to the platform.",
      "Creators should be able to own their work, preserve it, and take it with them freely.",
      "Technology exists to expand human potential, not to limit it.",
      "PARARI provides an environment in which people can discover their potential, express themselves, and connect with society.",
      "The freedom to create.\nThe freedom to publish.\nThe freedom to connect with others.\nThe freedom to realize our potential.",
      "That is the world PARARI strives to create."
    ],
    "first": [
      "Everyone is an expert.",
      "Each of us has knowledge, experience, skills, and ideas cultivated throughout our lives.",
      "Everyone should have the opportunity to express them, publish them, share them with others, teach, and contribute to society.",
      "To write.\nTo create.\nTo teach.\nTo learn.\nAnd to earn income through our own abilities.",
      "None of this should require advanced technical knowledge or substantial financial resources.",
      "As AI advances, the barriers to creation are rapidly falling. PARARI seeks to lower the barriers to publishing what we create and sharing it with the world.",
      "A work belongs to the person who created it, not to the platform.",
      "Creators should be able to own their work, preserve it, and take it with them freely.",
      "Technology exists to expand human potential, not to limit it.",
      "PARARI provides an environment in which people can discover their potential, express themselves, and connect with society.",
      "The freedom to create.\nThe freedom to publish.\nThe freedom to realize our potential.",
      "That is the world PARARI strives to create."
    ]
  },
  "ko": {
    "title": "PARARI 선언",
    "secondLabel": "제2판 · 2026년 12월",
    "firstLabel": "제1판 · 2026년 3월 읽기",
    "secondDate": "2026년 12월",
    "firstDate": "2026년 3월",
    "second": [
      "누구나 전문가이다.",
      "누구나 각자의 삶을 통해 쌓아 온 지식, 경험, 기술, 생각을 가지고 있다.",
      "이를 표현하고 발표하며 다른 사람에게 전하고 가르치고 사회에 환원할 기회는 모든 사람에게 열려 있어야 한다.",
      "글을 쓰는 것.\n창작하는 것.\n가르치는 것.\n배우는 것.\n그리고 자신의 능력으로 수익을 얻는 것.",
      "이를 위해 고도의 IT 지식이나 큰 자금이 필요해서는 안 된다.",
      "AI의 발전으로 창작의 장벽은 빠르게 낮아지고 있다. PARARI는 창작물을 발표하고 사회에 전달하는 장벽을 낮추고자 한다.",
      "우리는 글쓰기를 통해 자신의 지식과 경험을 정리하고 새로운 가능성을 발견한다.",
      "그리고 쓴 글을 사회에 전함으로써 아직 만나지 못한 사람들과 연결될 수 있다.",
      "한 편의 글에서 공감이 생기고, 동료들이 모이며, 서로 배우는 자리가 만들어진다. 이러한 활동은 새로운 문화나 비즈니스로 발전할 수도 있다.",
      "누구나 자신의 지식과 경험을 바탕으로 자신다운 활동을 시작하고 키우며 지속할 수 있다.",
      "작품은 그것을 창작한 사람의 것이다. 플랫폼의 것이 아니다.",
      "창작자는 자신의 작품을 소유하고 보존하며 자유롭게 가져갈 수 있어야 한다.",
      "기술은 인간의 가능성을 제한하기 위해서가 아니라 넓히기 위해 존재한다.",
      "PARARI는 사람들이 자신의 가능성을 발견하고 표현하며 사회와 연결될 수 있는 환경을 제공한다.",
      "창작할 자유를.\n발표할 자유를.\n다른 사람들과 연결될 자유를.\n자신의 가능성을 실현할 자유를.",
      "그것이 PARARI가 지향하는 세상이다."
    ],
    "first": [
      "누구나 전문가이다.",
      "누구나 각자의 삶을 통해 쌓아 온 지식, 경험, 기술, 생각을 가지고 있다.",
      "이를 표현하고 발표하며 다른 사람에게 전하고 가르치고 사회에 환원할 기회는 모든 사람에게 열려 있어야 한다.",
      "글을 쓰는 것.\n창작하는 것.\n가르치는 것.\n배우는 것.\n그리고 자신의 능력으로 수익을 얻는 것.",
      "이를 위해 고도의 IT 지식이나 큰 자금이 필요해서는 안 된다.",
      "AI의 발전으로 창작의 장벽은 빠르게 낮아지고 있다. PARARI는 창작물을 발표하고 사회에 전달하는 장벽을 낮추고자 한다.",
      "작품은 그것을 창작한 사람의 것이다. 플랫폼의 것이 아니다.",
      "창작자는 자신의 작품을 소유하고 보존하며 자유롭게 가져갈 수 있어야 한다.",
      "기술은 인간의 가능성을 제한하기 위해서가 아니라 넓히기 위해 존재한다.",
      "PARARI는 사람들이 자신의 가능성을 발견하고 표현하며 사회와 연결될 수 있는 환경을 제공한다.",
      "창작할 자유를.\n발표할 자유를.\n자신의 가능성을 실현할 자유를.",
      "그것이 PARARI가 지향하는 세상이다."
    ]
  },
  "zh-CN": {
    "title": "PARARI 宣言",
    "secondLabel": "第2版 · 2026年12月",
    "firstLabel": "阅读第1版 · 2026年3月",
    "secondDate": "2026年12月",
    "firstDate": "2026年3月",
    "second": [
      "人人都是专家。",
      "每个人都拥有在人生中积累的知识、经验、技能和思想。",
      "表达、发表、传递给他人、教授并回馈社会的机会，应当向所有人开放。",
      "写作。\n创作。\n教学。\n学习。\n以及凭借自己的能力获得收入。",
      "为此，不应要求具备高深的信息技术知识或大量资金。",
      "随着人工智能的发展，创作的门槛正在迅速降低。PARARI 希望降低发表创作成果并将其传递给社会的门槛。",
      "我们通过写作整理自己的知识和经验，发现新的可能性。",
      "将写下的内容传递给社会，我们便能与尚未谋面的人建立联系。",
      "一篇文章可以引发共鸣，汇聚志同道合的人，形成相互学习的空间。这些活动也许会发展成新的文化或商业活动。",
      "每个人都能够以自身的知识和经验为基础，开启、发展并持续开展属于自己的活动。",
      "作品属于创作者，而不属于平台。",
      "创作者应当能够拥有、保存自己的作品，并自由地将其带走。",
      "技术的存在不是为了限制人的可能性，而是为了拓展它。",
      "PARARI 为人们提供发现自身潜能、表达自我并与社会建立联系的环境。",
      "创作的自由。\n发表的自由。\n与他人建立联系的自由。\n实现自身潜能的自由。",
      "这就是 PARARI 所追求的世界。"
    ],
    "first": [
      "人人都是专家。",
      "每个人都拥有在人生中积累的知识、经验、技能和思想。",
      "表达、发表、传递给他人、教授并回馈社会的机会，应当向所有人开放。",
      "写作。\n创作。\n教学。\n学习。\n以及凭借自己的能力获得收入。",
      "为此，不应要求具备高深的信息技术知识或大量资金。",
      "随着人工智能的发展，创作的门槛正在迅速降低。PARARI 希望降低发表创作成果并将其传递给社会的门槛。",
      "作品属于创作者，而不属于平台。",
      "创作者应当能够拥有、保存自己的作品，并自由地将其带走。",
      "技术的存在不是为了限制人的可能性，而是为了拓展它。",
      "PARARI 为人们提供发现自身潜能、表达自我并与社会建立联系的环境。",
      "创作的自由。\n发表的自由。\n实现自身潜能的自由。",
      "这就是 PARARI 所追求的世界。"
    ]
  },
  "zh-TW": {
    "title": "PARARI 宣言",
    "secondLabel": "第2版 · 2026年12月",
    "firstLabel": "閱讀第1版 · 2026年3月",
    "secondDate": "2026年12月",
    "firstDate": "2026年3月",
    "second": [
      "人人都是專家。",
      "每個人都擁有在人生中累積的知識、經驗、技能與思想。",
      "表達、發表、傳遞給他人、教授並回饋社會的機會，應當向所有人開放。",
      "寫作。\n創作。\n教學。\n學習。\n以及憑藉自己的能力獲得收入。",
      "為此，不應要求具備高深的資訊科技知識或大量資金。",
      "隨著人工智慧的發展，創作的門檻正在迅速降低。PARARI 希望降低發表創作成果並將其傳遞給社會的門檻。",
      "我們透過寫作整理自己的知識與經驗，發現新的可能性。",
      "將寫下的內容傳遞給社會，我們便能與尚未謀面的人建立連結。",
      "一篇文章可以引發共鳴，匯聚志同道合的人，形成相互學習的空間。這些活動也許會發展成新的文化或商業活動。",
      "每個人都能以自身的知識與經驗為基礎，開啟、發展並持續經營屬於自己的活動。",
      "作品屬於創作者，而不屬於平台。",
      "創作者應當能夠擁有、保存自己的作品，並自由地將其帶走。",
      "科技的存在不是為了限制人的可能性，而是為了拓展它。",
      "PARARI 為人們提供發現自身潛能、表達自我並與社會建立連結的環境。",
      "創作的自由。\n發表的自由。\n與他人建立連結的自由。\n實現自身潛能的自由。",
      "這就是 PARARI 所追求的世界。"
    ],
    "first": [
      "人人都是專家。",
      "每個人都擁有在人生中累積的知識、經驗、技能與思想。",
      "表達、發表、傳遞給他人、教授並回饋社會的機會，應當向所有人開放。",
      "寫作。\n創作。\n教學。\n學習。\n以及憑藉自己的能力獲得收入。",
      "為此，不應要求具備高深的資訊科技知識或大量資金。",
      "隨著人工智慧的發展，創作的門檻正在迅速降低。PARARI 希望降低發表創作成果並將其傳遞給社會的門檻。",
      "作品屬於創作者，而不屬於平台。",
      "創作者應當能夠擁有、保存自己的作品，並自由地將其帶走。",
      "科技的存在不是為了限制人的可能性，而是為了拓展它。",
      "PARARI 為人們提供發現自身潛能、表達自我並與社會建立連結的環境。",
      "創作的自由。\n發表的自由。\n實現自身潛能的自由。",
      "這就是 PARARI 所追求的世界。"
    ]
  },
  "es": {
    "title": "Manifiesto de PARARI",
    "secondLabel": "Segunda edición · diciembre de 2026",
    "firstLabel": "Leer la primera edición · marzo de 2026",
    "secondDate": "Diciembre de 2026",
    "firstDate": "Marzo de 2026",
    "second": [
      "Todas las personas son expertas.",
      "Cada persona posee conocimientos, experiencias, habilidades e ideas que ha cultivado a lo largo de su vida.",
      "Todas las personas deberían tener la oportunidad de expresarlos, publicarlos, compartirlos, enseñar y contribuir a la sociedad.",
      "Escribir.\nCrear.\nEnseñar.\nAprender.\nY obtener ingresos gracias a nuestras propias capacidades.",
      "Nada de ello debería exigir conocimientos informáticos avanzados ni grandes recursos económicos.",
      "Con el avance de la inteligencia artificial, las barreras para la creación disminuyen rápidamente. PARARI quiere reducir las barreras para publicar nuestras creaciones y compartirlas con la sociedad.",
      "Mediante la escritura, organizamos nuestros conocimientos y experiencias y descubrimos nuevas posibilidades.",
      "Al compartir lo que escribimos con la sociedad, podemos conectar con personas a las que aún no conocemos.",
      "Un solo texto puede despertar empatía, reunir a personas afines y crear espacios de aprendizaje mutuo. Estas actividades podrían dar lugar a nuevas formas de cultura o de negocio.",
      "Todas las personas pueden aprovechar sus conocimientos y experiencias para iniciar, desarrollar y mantener actividades que reflejen quiénes son.",
      "Una obra pertenece a quien la crea, no a la plataforma.",
      "Quienes crean deben poder poseer sus obras, conservarlas y llevárselas libremente.",
      "La tecnología existe para ampliar las posibilidades humanas, no para limitarlas.",
      "PARARI ofrece un entorno donde las personas pueden descubrir su potencial, expresarse y conectar con la sociedad.",
      "La libertad de crear.\nLa libertad de publicar.\nLa libertad de conectar con otras personas.\nLa libertad de realizar nuestro potencial.",
      "Ese es el mundo que PARARI aspira a construir."
    ],
    "first": [
      "Todas las personas son expertas.",
      "Cada persona posee conocimientos, experiencias, habilidades e ideas que ha cultivado a lo largo de su vida.",
      "Todas las personas deberían tener la oportunidad de expresarlos, publicarlos, compartirlos, enseñar y contribuir a la sociedad.",
      "Escribir.\nCrear.\nEnseñar.\nAprender.\nY obtener ingresos gracias a nuestras propias capacidades.",
      "Nada de ello debería exigir conocimientos informáticos avanzados ni grandes recursos económicos.",
      "Con el avance de la inteligencia artificial, las barreras para la creación disminuyen rápidamente. PARARI quiere reducir las barreras para publicar nuestras creaciones y compartirlas con la sociedad.",
      "Una obra pertenece a quien la crea, no a la plataforma.",
      "Quienes crean deben poder poseer sus obras, conservarlas y llevárselas libremente.",
      "La tecnología existe para ampliar las posibilidades humanas, no para limitarlas.",
      "PARARI ofrece un entorno donde las personas pueden descubrir su potencial, expresarse y conectar con la sociedad.",
      "La libertad de crear.\nLa libertad de publicar.\nLa libertad de realizar nuestro potencial.",
      "Ese es el mundo que PARARI aspira a construir."
    ]
  },
  "pt-BR": {
    "title": "Manifesto PARARI",
    "secondLabel": "Segunda edição · dezembro de 2026",
    "firstLabel": "Ler a primeira edição · março de 2026",
    "secondDate": "Dezembro de 2026",
    "firstDate": "Março de 2026",
    "second": [
      "Todas as pessoas são especialistas.",
      "Cada pessoa possui conhecimentos, experiências, habilidades e ideias cultivados ao longo da vida.",
      "Todas as pessoas devem ter a oportunidade de expressá-los, publicá-los, compartilhá-los, ensinar e contribuir para a sociedade.",
      "Escrever.\nCriar.\nEnsinar.\nAprender.\nE obter renda por meio de nossas próprias capacidades.",
      "Nada disso deveria exigir conhecimentos avançados de informática ou grandes recursos financeiros.",
      "Com o avanço da inteligência artificial, as barreiras à criação estão diminuindo rapidamente. PARARI quer reduzir as barreiras à publicação de nossas criações e ao seu compartilhamento com a sociedade.",
      "Por meio da escrita, organizamos nossos conhecimentos e experiências e descobrimos novas possibilidades.",
      "Ao compartilhar com a sociedade o que escrevemos, podemos nos conectar com pessoas que ainda não conhecemos.",
      "Um único texto pode gerar identificação, reunir pessoas com interesses em comum e criar espaços de aprendizado mútuo. Essas atividades podem evoluir para novas formas de cultura ou de negócios.",
      "Todas as pessoas podem usar seus conhecimentos e experiências para iniciar, desenvolver e manter atividades que expressem quem são.",
      "Uma obra pertence a quem a criou, não à plataforma.",
      "Quem cria deve poder possuir, preservar e levar consigo suas obras livremente.",
      "A tecnologia existe para ampliar o potencial humano, não para limitá-lo.",
      "PARARI oferece um ambiente em que as pessoas podem descobrir seu potencial, se expressar e se conectar com a sociedade.",
      "A liberdade de criar.\nA liberdade de publicar.\nA liberdade de se conectar com outras pessoas.\nA liberdade de realizar nosso potencial.",
      "Esse é o mundo que PARARI busca construir."
    ],
    "first": [
      "Todas as pessoas são especialistas.",
      "Cada pessoa possui conhecimentos, experiências, habilidades e ideias cultivados ao longo da vida.",
      "Todas as pessoas devem ter a oportunidade de expressá-los, publicá-los, compartilhá-los, ensinar e contribuir para a sociedade.",
      "Escrever.\nCriar.\nEnsinar.\nAprender.\nE obter renda por meio de nossas próprias capacidades.",
      "Nada disso deveria exigir conhecimentos avançados de informática ou grandes recursos financeiros.",
      "Com o avanço da inteligência artificial, as barreiras à criação estão diminuindo rapidamente. PARARI quer reduzir as barreiras à publicação de nossas criações e ao seu compartilhamento com a sociedade.",
      "Uma obra pertence a quem a criou, não à plataforma.",
      "Quem cria deve poder possuir, preservar e levar consigo suas obras livremente.",
      "A tecnologia existe para ampliar o potencial humano, não para limitá-lo.",
      "PARARI oferece um ambiente em que as pessoas podem descobrir seu potencial, se expressar e se conectar com a sociedade.",
      "A liberdade de criar.\nA liberdade de publicar.\nA liberdade de realizar nosso potencial.",
      "Esse é o mundo que PARARI busca construir."
    ]
  },
  "de": {
    "title": "PARARI-Manifest",
    "secondLabel": "Zweite Ausgabe · Dezember 2026",
    "firstLabel": "Erste Ausgabe · März 2026 lesen",
    "secondDate": "Dezember 2026",
    "firstDate": "März 2026",
    "second": [
      "Jeder Mensch ist Experte auf seinem Gebiet.",
      "Jeder Mensch verfügt über Wissen, Erfahrungen, Fähigkeiten und Gedanken, die er im Laufe seines Lebens erworben hat.",
      "Allen Menschen sollte die Möglichkeit offenstehen, diese auszudrücken, zu veröffentlichen, weiterzugeben, andere zu unterrichten und einen Beitrag zur Gesellschaft zu leisten.",
      "Schreiben.\nErschaffen.\nLehren.\nLernen.\nUnd mit den eigenen Fähigkeiten Einkommen erzielen.",
      "Dafür sollten weder fortgeschrittene IT-Kenntnisse noch erhebliche finanzielle Mittel erforderlich sein.",
      "Mit dem Fortschritt der KI sinken die Hürden für kreatives Schaffen rasch. PARARI möchte die Hürden für die Veröffentlichung von Werken und ihre Vermittlung an die Gesellschaft senken.",
      "Durch das Schreiben ordnen wir unser Wissen und unsere Erfahrungen und entdecken neue Möglichkeiten.",
      "Indem wir unsere Texte mit der Gesellschaft teilen, können wir mit Menschen in Verbindung treten, denen wir noch nie begegnet sind.",
      "Ein einziger Text kann Resonanz erzeugen, Gleichgesinnte zusammenbringen und Räume für gegenseitiges Lernen schaffen. Daraus können sich neue Formen von Kultur oder Geschäftstätigkeit entwickeln.",
      "Jeder Mensch kann auf Grundlage seines Wissens und seiner Erfahrungen eigene Aktivitäten beginnen, entwickeln und dauerhaft fortführen.",
      "Ein Werk gehört dem Menschen, der es geschaffen hat, nicht der Plattform.",
      "Urheberinnen und Urheber sollten ihre Werke besitzen, bewahren und frei mitnehmen können.",
      "Technologie ist dazu da, menschliche Möglichkeiten zu erweitern, nicht sie einzuschränken.",
      "PARARI bietet eine Umgebung, in der Menschen ihr Potenzial entdecken, sich ausdrücken und mit der Gesellschaft in Verbindung treten können.",
      "Die Freiheit zu schaffen.\nDie Freiheit zu veröffentlichen.\nDie Freiheit, sich mit anderen Menschen zu verbinden.\nDie Freiheit, das eigene Potenzial zu verwirklichen.",
      "Das ist die Welt, die PARARI anstrebt."
    ],
    "first": [
      "Jeder Mensch ist Experte auf seinem Gebiet.",
      "Jeder Mensch verfügt über Wissen, Erfahrungen, Fähigkeiten und Gedanken, die er im Laufe seines Lebens erworben hat.",
      "Allen Menschen sollte die Möglichkeit offenstehen, diese auszudrücken, zu veröffentlichen, weiterzugeben, andere zu unterrichten und einen Beitrag zur Gesellschaft zu leisten.",
      "Schreiben.\nErschaffen.\nLehren.\nLernen.\nUnd mit den eigenen Fähigkeiten Einkommen erzielen.",
      "Dafür sollten weder fortgeschrittene IT-Kenntnisse noch erhebliche finanzielle Mittel erforderlich sein.",
      "Mit dem Fortschritt der KI sinken die Hürden für kreatives Schaffen rasch. PARARI möchte die Hürden für die Veröffentlichung von Werken und ihre Vermittlung an die Gesellschaft senken.",
      "Ein Werk gehört dem Menschen, der es geschaffen hat, nicht der Plattform.",
      "Urheberinnen und Urheber sollten ihre Werke besitzen, bewahren und frei mitnehmen können.",
      "Technologie ist dazu da, menschliche Möglichkeiten zu erweitern, nicht sie einzuschränken.",
      "PARARI bietet eine Umgebung, in der Menschen ihr Potenzial entdecken, sich ausdrücken und mit der Gesellschaft in Verbindung treten können.",
      "Die Freiheit zu schaffen.\nDie Freiheit zu veröffentlichen.\nDie Freiheit, das eigene Potenzial zu verwirklichen.",
      "Das ist die Welt, die PARARI anstrebt."
    ]
  },
  "fr": {
    "title": "Manifeste PARARI",
    "secondLabel": "Deuxième édition · décembre 2026",
    "firstLabel": "Lire la première édition · mars 2026",
    "secondDate": "Décembre 2026",
    "firstDate": "Mars 2026",
    "second": [
      "Tout le monde est expert dans un domaine.",
      "Chacun possède des connaissances, des expériences, des compétences et des idées cultivées tout au long de sa vie.",
      "Chacun devrait avoir la possibilité de les exprimer, de les publier, de les transmettre, d’enseigner et de contribuer à la société.",
      "Écrire.\nCréer.\nEnseigner.\nApprendre.\nEt tirer un revenu de ses propres capacités.",
      "Rien de cela ne devrait nécessiter de connaissances informatiques avancées ni de moyens financiers importants.",
      "Avec les progrès de l’intelligence artificielle, les obstacles à la création diminuent rapidement. PARARI souhaite réduire les obstacles à la publication des créations et à leur partage avec la société.",
      "En écrivant, nous structurons nos connaissances et nos expériences et découvrons de nouvelles possibilités.",
      "En partageant nos écrits avec la société, nous pouvons nouer des liens avec des personnes que nous n’avons pas encore rencontrées.",
      "Un seul texte peut susciter un écho, réunir des personnes partageant les mêmes intérêts et créer des espaces d’apprentissage mutuel. Ces activités pourraient donner naissance à de nouvelles formes de culture ou d’activité économique.",
      "Chacun peut s’appuyer sur ses connaissances et ses expériences pour lancer, développer et poursuivre des activités qui lui ressemblent.",
      "Une œuvre appartient à la personne qui l’a créée, et non à la plateforme.",
      "Les créateurs devraient pouvoir posséder leurs œuvres, les conserver et les emporter librement.",
      "La technologie existe pour élargir le potentiel humain, non pour le limiter.",
      "PARARI offre un environnement dans lequel chacun peut découvrir son potentiel, s’exprimer et tisser des liens avec la société.",
      "La liberté de créer.\nLa liberté de publier.\nLa liberté de nouer des liens avec les autres.\nLa liberté de réaliser son potentiel.",
      "Tel est le monde auquel aspire PARARI."
    ],
    "first": [
      "Tout le monde est expert dans un domaine.",
      "Chacun possède des connaissances, des expériences, des compétences et des idées cultivées tout au long de sa vie.",
      "Chacun devrait avoir la possibilité de les exprimer, de les publier, de les transmettre, d’enseigner et de contribuer à la société.",
      "Écrire.\nCréer.\nEnseigner.\nApprendre.\nEt tirer un revenu de ses propres capacités.",
      "Rien de cela ne devrait nécessiter de connaissances informatiques avancées ni de moyens financiers importants.",
      "Avec les progrès de l’intelligence artificielle, les obstacles à la création diminuent rapidement. PARARI souhaite réduire les obstacles à la publication des créations et à leur partage avec la société.",
      "Une œuvre appartient à la personne qui l’a créée, et non à la plateforme.",
      "Les créateurs devraient pouvoir posséder leurs œuvres, les conserver et les emporter librement.",
      "La technologie existe pour élargir le potentiel humain, non pour le limiter.",
      "PARARI offre un environnement dans lequel chacun peut découvrir son potentiel, s’exprimer et tisser des liens avec la société.",
      "La liberté de créer.\nLa liberté de publier.\nLa liberté de réaliser son potentiel.",
      "Tel est le monde auquel aspire PARARI."
    ]
  },
  "it": {
    "title": "Manifesto PARARI",
    "secondLabel": "Seconda edizione · dicembre 2026",
    "firstLabel": "Leggi la prima edizione · marzo 2026",
    "secondDate": "Dicembre 2026",
    "firstDate": "Marzo 2026",
    "second": [
      "Ogni persona è esperta in qualcosa.",
      "Ognuno possiede conoscenze, esperienze, competenze e idee maturate nel corso della propria vita.",
      "A tutti dovrebbe essere offerta la possibilità di esprimerle, pubblicarle, condividerle, insegnare e contribuire alla società.",
      "Scrivere.\nCreare.\nInsegnare.\nImparare.\nE ottenere un reddito grazie alle proprie capacità.",
      "Tutto questo non dovrebbe richiedere conoscenze informatiche avanzate né grandi risorse finanziarie.",
      "Con i progressi dell’intelligenza artificiale, le barriere alla creazione si stanno rapidamente riducendo. PARARI intende ridurre le barriere alla pubblicazione delle opere e alla loro condivisione con la società.",
      "Attraverso la scrittura organizziamo le nostre conoscenze ed esperienze e scopriamo nuove possibilità.",
      "Condividendo i nostri scritti con la società, possiamo entrare in contatto con persone che non abbiamo ancora incontrato.",
      "Un solo testo può suscitare empatia, riunire persone affini e creare spazi di apprendimento reciproco. Queste attività potrebbero evolversi in nuove forme di cultura o di attività economica.",
      "Ognuno può attingere alle proprie conoscenze ed esperienze per avviare, sviluppare e portare avanti attività che rispecchiano la propria identità.",
      "Un’opera appartiene a chi l’ha creata, non alla piattaforma.",
      "Chi crea dovrebbe poter possedere le proprie opere, conservarle e portarle con sé liberamente.",
      "La tecnologia esiste per ampliare il potenziale umano, non per limitarlo.",
      "PARARI offre un ambiente in cui le persone possono scoprire il proprio potenziale, esprimersi e creare legami con la società.",
      "La libertà di creare.\nLa libertà di pubblicare.\nLa libertà di entrare in contatto con gli altri.\nLa libertà di realizzare il proprio potenziale.",
      "Questo è il mondo a cui aspira PARARI."
    ],
    "first": [
      "Ogni persona è esperta in qualcosa.",
      "Ognuno possiede conoscenze, esperienze, competenze e idee maturate nel corso della propria vita.",
      "A tutti dovrebbe essere offerta la possibilità di esprimerle, pubblicarle, condividerle, insegnare e contribuire alla società.",
      "Scrivere.\nCreare.\nInsegnare.\nImparare.\nE ottenere un reddito grazie alle proprie capacità.",
      "Tutto questo non dovrebbe richiedere conoscenze informatiche avanzate né grandi risorse finanziarie.",
      "Con i progressi dell’intelligenza artificiale, le barriere alla creazione si stanno rapidamente riducendo. PARARI intende ridurre le barriere alla pubblicazione delle opere e alla loro condivisione con la società.",
      "Un’opera appartiene a chi l’ha creata, non alla piattaforma.",
      "Chi crea dovrebbe poter possedere le proprie opere, conservarle e portarle con sé liberamente.",
      "La tecnologia esiste per ampliare il potenziale umano, non per limitarlo.",
      "PARARI offre un ambiente in cui le persone possono scoprire il proprio potenziale, esprimersi e creare legami con la società.",
      "La libertà di creare.\nLa libertà di pubblicare.\nLa libertà di realizzare il proprio potenziale.",
      "Questo è il mondo a cui aspira PARARI."
    ]
  }
};

export function manifestoTitle(locale: UiLocale): string {
  return COPY[locale].title;
}

function Edition({ paragraphs, date, locale, label }: {
  paragraphs: string[]; date: string; locale: UiLocale; label: string;
}) {
  return (
    <article lang={locale} aria-label={label} className="space-y-5 text-base leading-8 text-neutral-700">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className={index === 0 ? "whitespace-pre-line text-xl font-semibold text-neutral-900" : index === paragraphs.length - 2 ? "whitespace-pre-line text-lg font-semibold text-neutral-900" : "whitespace-pre-line"}>
          {paragraph}
        </p>
      ))}
      <p className="text-sm text-neutral-500">{date}<br />PARARI</p>
    </article>
  );
}

export default function ParariManifesto({ locale = "ja" }: { locale?: UiLocale }) {
  const copy = COPY[locale];
  return (
    <section id="manifesto" lang={locale} aria-labelledby="manifesto-title" className="mx-auto max-w-3xl scroll-mt-8 border-t border-neutral-300 px-6 py-16 sm:py-24">
      <header className="mb-10 text-center">
        <p className="mb-3 text-xs font-medium tracking-[0.28em] text-neutral-500">PARARI</p>
        <h2 id="manifesto-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">{copy.title}</h2>
        <p className="mt-3 text-sm font-medium tracking-wide text-neutral-600">{copy.secondLabel}</p>
      </header>
      <Edition paragraphs={copy.second} date={copy.secondDate} locale={locale} label={copy.secondLabel} />
      <details className="mt-16 border-t border-neutral-300 pt-6">
        <summary className="cursor-pointer rounded-lg px-2 py-3 text-base font-medium text-neutral-700 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2">{copy.firstLabel}</summary>
        <div className="mt-6">
          <Edition paragraphs={copy.first} date={copy.firstDate} locale={locale} label={copy.firstLabel} />
        </div>
      </details>
    </section>
  );
}
