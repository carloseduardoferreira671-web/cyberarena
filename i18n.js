/* CyberArena · idiomas (v205)
 * - Texto-fonte do jogo: português do Brasil.
 * - 10 idiomas com tradução feita à mão (funciona offline) para os textos principais.
 * - Qualquer outro idioma (e tudo que não está na lista à mão) é traduzido automaticamente pela internet, com cache no aparelho.
 * - O chat de outros jogadores é traduzido do idioma que o jogador escreveu para o idioma escolhido.
 * Carregar como script comum (<script src="i18n.js">) no <head>, antes dos demais.
 */
(function () {
  'use strict';
  if (window.I18N) return;
  const LS_LANG = 'cyberarena.lang', LS_CHAT = 'cyberarena.chatTr', LS_CACHE = 'cyberarena.i18n.c.';
  const SRC = 'pt-BR';

  /* ---------- idiomas (código, nome nativo) ---------- */
  const TOP = [['en', 'English'], ['es', 'Español'], ['pt-BR', 'Português (Brasil)'], ['pt-PT', 'Português (Portugal)'], ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano'], ['ru', 'Русский'], ['ja', '日本語'], ['ko', '한국어'], ['zh-CN', '中文(简体)'], ['zh-TW', '中文(繁體)'], ['ar', 'العربية'], ['tr', 'Türkçe'], ['hi', 'हिन्दी'], ['id', 'Bahasa Indonesia'], ['vi', 'Tiếng Việt'], ['th', 'ไทย'], ['pl', 'Polski'], ['uk', 'Українська'], ['nl', 'Nederlands']];
  const REST = [['af', 'Afrikaans'], ['sq', 'Shqip'], ['am', 'አማርኛ'], ['hy', 'Հայերեն'], ['az', 'Azərbaycan'], ['eu', 'Euskara'], ['be', 'Беларуская'], ['bn', 'বাংলা'], ['bs', 'Bosanski'], ['bg', 'Български'], ['ca', 'Català'], ['ceb', 'Cebuano'], ['ny', 'Chichewa'], ['co', 'Corsu'], ['hr', 'Hrvatski'], ['cs', 'Čeština'], ['da', 'Dansk'], ['eo', 'Esperanto'], ['et', 'Eesti'], ['tl', 'Filipino'], ['fi', 'Suomi'], ['fy', 'Frysk'], ['gl', 'Galego'], ['ka', 'ქართული'], ['el', 'Ελληνικά'], ['gu', 'ગુજરાતી'], ['ht', 'Kreyòl ayisyen'], ['ha', 'Hausa'], ['haw', 'ʻŌlelo Hawaiʻi'], ['he', 'עברית'], ['hmn', 'Hmong'], ['hu', 'Magyar'], ['is', 'Íslenska'], ['ig', 'Igbo'], ['ga', 'Gaeilge'], ['jv', 'Basa Jawa'], ['kn', 'ಕನ್ನಡ'], ['kk', 'Қазақ тілі'], ['km', 'ខ្មែរ'], ['rw', 'Kinyarwanda'], ['ku', 'Kurdî'], ['ky', 'Кыргызча'], ['lo', 'ລາວ'], ['la', 'Latina'], ['lv', 'Latviešu'], ['lt', 'Lietuvių'], ['lb', 'Lëtzebuergesch'], ['mk', 'Македонски'], ['mg', 'Malagasy'], ['ms', 'Bahasa Melayu'], ['ml', 'മലയാളം'], ['mt', 'Malti'], ['mi', 'Māori'], ['mr', 'मराठी'], ['mn', 'Монгол'], ['my', 'မြန်မာ'], ['ne', 'नेपाली'], ['no', 'Norsk'], ['or', 'ଓଡ଼ିଆ'], ['ps', 'پښتو'], ['fa', 'فارسی'], ['pa', 'ਪੰਜਾਬੀ'], ['ro', 'Română'], ['sm', 'Gagana Samoa'], ['gd', 'Gàidhlig'], ['sr', 'Српски'], ['st', 'Sesotho'], ['sn', 'Shona'], ['sd', 'سنڌي'], ['si', 'සිංහල'], ['sk', 'Slovenčina'], ['sl', 'Slovenščina'], ['so', 'Soomaali'], ['su', 'Basa Sunda'], ['sw', 'Kiswahili'], ['sv', 'Svenska'], ['tg', 'Тоҷикӣ'], ['ta', 'தமிழ்'], ['tt', 'Татарча'], ['te', 'తెలుగు'], ['tk', 'Türkmen'], ['ur', 'اردو'], ['ug', 'ئۇيغۇرچە'], ['uz', 'Oʻzbek'], ['cy', 'Cymraeg'], ['xh', 'isiXhosa'], ['yi', 'ייִדיש'], ['yo', 'Yorùbá'], ['zu', 'isiZulu']];
  const LANGS = TOP.concat(REST);
  const NAME = Object.fromEntries(LANGS);
  const RTL = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi']);

  /* ---------- dicionário feito à mão: [en, es, fr, de, it, ru, ja, ko, zh-CN, ar] ---------- */
  const DL = ['en', 'es', 'fr', 'de', 'it', 'ru', 'ja', 'ko', 'zh-CN', 'ar'];
  const D = {
    'JOGAR': ['PLAY', 'JUGAR', 'JOUER', 'SPIELEN', 'GIOCA', 'ИГРАТЬ', 'プレイ', '플레이', '开始游戏', 'العب'],
    'LOJA': ['SHOP', 'TIENDA', 'BOUTIQUE', 'SHOP', 'NEGOZIO', 'МАГАЗИН', 'ショップ', '상점', '商店', 'المتجر'],
    'CAIXAS': ['BOXES', 'CAJAS', 'COFFRES', 'KISTEN', 'CASSE', 'ЯЩИКИ', 'ボックス', '상자', '箱子', 'الصناديق'],
    'CÓDIGOS': ['CODES', 'CÓDIGOS', 'CODES', 'CODES', 'CODICI', 'КОДЫ', 'コード', '코드', '兑换码', 'الرموز'],
    'MISSÕES': ['MISSIONS', 'MISIONES', 'MISSIONS', 'MISSIONEN', 'MISSIONI', 'ЗАДАНИЯ', 'ミッション', '미션', '任务', 'المهام'],
    'PASSE': ['PASS', 'PASE', 'PASS', 'PASS', 'PASS', 'ПРОПУСК', 'パス', '패스', '通行证', 'التصريح'],
    'PERSONAGENS': ['CHARACTERS', 'PERSONAJES', 'PERSONNAGES', 'FIGUREN', 'PERSONAGGI', 'ПЕРСОНАЖИ', 'キャラクター', '캐릭터', '角色', 'الشخصيات'],
    'ESCOLHER': ['SELECT', 'ELEGIR', 'CHOISIR', 'WÄHLEN', 'SCEGLI', 'ВЫБРАТЬ', '選ぶ', '선택', '选择', 'اختيار'],
    'OFERTAS': ['OFFERS', 'OFERTAS', 'OFFRES', 'ANGEBOTE', 'OFFERTE', 'АКЦИИ', 'オファー', '특가', '优惠', 'العروض'],
    'RECURSOS': ['RESOURCES', 'RECURSOS', 'RESSOURCES', 'RESSOURCEN', 'RISORSE', 'РЕСУРСЫ', 'リソース', '자원', '资源', 'الموارد'],
    'VOLTAR': ['BACK', 'VOLVER', 'RETOUR', 'ZURÜCK', 'INDIETRO', 'НАЗАД', '戻る', '뒤로', '返回', 'رجوع'],
    'MOEDAS': ['COINS', 'MONEDAS', 'PIÈCES', 'MÜNZEN', 'MONETE', 'МОНЕТЫ', 'コイン', '코인', '金币', 'العملات'],
    'FICHAS': ['TOKENS', 'FICHAS', 'JETONS', 'MARKEN', 'GETTONI', 'ЖЕТОНЫ', 'チップ', '칩', '筹码', 'الرقائق'],
    'GEMAS': ['GEMS', 'GEMAS', 'GEMMES', 'EDELSTEINE', 'GEMME', 'КРИСТАЛЛЫ', 'ジェム', '보석', '宝石', 'الجواهر'],
    'PEGAR': ['CLAIM', 'RECOGER', 'RÉCUPÉRER', 'ABHOLEN', 'RISCUOTI', 'ЗАБРАТЬ', '受け取る', '받기', '领取', 'استلام'],
    'COLETAR': ['COLLECT', 'RECOGER', 'COLLECTER', 'EINSAMMELN', 'RACCOGLI', 'СОБРАТЬ', '回収', '수령', '收取', 'جمع'],
    'COMPRAR': ['BUY', 'COMPRAR', 'ACHETER', 'KAUFEN', 'ACQUISTA', 'КУПИТЬ', '購入', '구매', '购买', 'شراء'],
    'TROCAR': ['SWAP', 'CAMBIAR', 'ÉCHANGER', 'TAUSCHEN', 'SCAMBIA', 'ОБМЕНЯТЬ', '交換', '교환', '兑换', 'استبدال'],
    'CARREGANDO…': ['LOADING…', 'CARGANDO…', 'CHARGEMENT…', 'LADEN…', 'CARICAMENTO…', 'ЗАГРУЗКА…', '読み込み中…', '불러오는 중…', '加载中…', 'جارٍ التحميل…'],
    'PRONTO PARA A ARENA?': ['READY FOR THE ARENA?', '¿LISTO PARA LA ARENA?', 'PRÊT POUR L\'ARÈNE ?', 'BEREIT FÜR DIE ARENA?', 'PRONTO PER L\'ARENA?', 'ГОТОВ К АРЕНЕ?', 'アリーナの準備はいい？', '아레나에 갈 준비 됐나요?', '准备好进入竞技场了吗？', 'هل أنت جاهز للحلبة؟'],
    'NÍVEL': ['LEVEL', 'NIVEL', 'NIVEAU', 'LEVEL', 'LIVELLO', 'УРОВЕНЬ', 'レベル', '레벨', '等级', 'المستوى'],
    'CONFIGURAÇÕES': ['SETTINGS', 'AJUSTES', 'PARAMÈTRES', 'EINSTELLUNGEN', 'IMPOSTAZIONI', 'НАСТРОЙКИ', '設定', '설정', '设置', 'الإعدادات'],
    'Música': ['Music', 'Música', 'Musique', 'Musik', 'Musica', 'Музыка', '音楽', '음악', '音乐', 'الموسيقى'],
    'Efeitos sonoros': ['Sound effects', 'Efectos de sonido', 'Effets sonores', 'Soundeffekte', 'Effetti sonori', 'Звуковые эффекты', '効果音', '효과음', '音效', 'المؤثرات الصوتية'],
    'Resposta tátil': ['Haptic feedback', 'Respuesta háptica', 'Retour haptique', 'Haptisches Feedback', 'Risposta tattile', 'Тактильный отклик', '触覚フィードバック', '햅틱 반응', '触觉反馈', 'الاستجابة اللمسية'],
    'Vibração': ['Vibration', 'Vibración', 'Vibration', 'Vibration', 'Vibrazione', 'Вибрация', '振動', '진동', '振动', 'الاهتزاز'],
    'Gráficos': ['Graphics', 'Gráficos', 'Graphismes', 'Grafik', 'Grafica', 'Графика', 'グラフィック', '그래픽', '画质', 'الرسومات'],
    'Conta': ['Account', 'Cuenta', 'Compte', 'Konto', 'Account', 'Аккаунт', 'アカウント', '계정', '账号', 'الحساب'],
    'SAIR': ['EXIT', 'SALIR', 'QUITTER', 'VERLASSEN', 'ESCI', 'ВЫЙТИ', '終了', '나가기', '退出', 'خروج'],
    'FECHAR': ['CLOSE', 'CERRAR', 'FERMER', 'SCHLIESSEN', 'CHIUDI', 'ЗАКРЫТЬ', '閉じる', '닫기', '关闭', 'إغلاق'],
    'CONTINUAR': ['CONTINUE', 'CONTINUAR', 'CONTINUER', 'WEITER', 'CONTINUA', 'ПРОДОЛЖИТЬ', '続ける', '계속', '继续', 'متابعة'],
    'VIVOS': ['ALIVE', 'VIVOS', 'EN VIE', 'ÜBRIG', 'VIVI', 'ЖИВЫ', '生存', '생존', '存活', 'الأحياء'],
    'ABATES': ['KOs', 'BAJAS', 'ÉLIMS', 'ABSCHÜSSE', 'ELIMINAZIONI', 'УБИЙСТВА', 'キル', '처치', '击败', 'الإقصاءات'],
    'TEMPO': ['TIME', 'TIEMPO', 'TEMPS', 'ZEIT', 'TEMPO', 'ВРЕМЯ', '時間', '시간', '时间', 'الوقت'],
    'CONTROLES': ['CONTROLS', 'CONTROLES', 'COMMANDES', 'STEUERUNG', 'COMANDI', 'УПРАВЛЕНИЕ', '操作', '조작', '操作', 'عناصر التحكم'],
    'SOCO': ['PUNCH', 'GOLPE', 'COUP DE POING', 'SCHLAG', 'PUGNO', 'УДАР', 'パンチ', '펀치', '重拳', 'لكمة'],
    'HABILIDADE': ['SKILL', 'HABILIDAD', 'COMPÉTENCE', 'FÄHIGKEIT', 'ABILITÀ', 'НАВЫК', 'スキル', '스킬', '技能', 'المهارة'],
    'PODER': ['POWER', 'PODER', 'POUVOIR', 'KRAFT', 'POTERE', 'СИЛА', 'パワー', '파워', '能力', 'القوة'],
    'SOLAR': ['SOLAR', 'SOLAR', 'SOLAIRE', 'SOLAR', 'SOLARE', 'СОЛНЦЕ', 'ソーラー', '솔라', '太阳', 'الشمس'],
    'CHUTE': ['KICK', 'PATADA', 'COUP DE PIED', 'TRITT', 'CALCIO', 'ПИНОК', 'キック', '킥', '踢', 'ركلة'],
    'ESQUIVA': ['DODGE', 'ESQUIVA', 'ESQUIVE', 'AUSWEICHEN', 'SCHIVATA', 'УВОРОТ', '回避', '회피', '闪避', 'مراوغة'],
    'PULO': ['JUMP', 'SALTO', 'SAUT', 'SPRUNG', 'SALTO', 'ПРЫЖОК', 'ジャンプ', '점프', '跳跃', 'قفز'],
    'VIAJAR': ['TRAVEL', 'VIAJAR', 'VOYAGER', 'REISEN', 'VIAGGIA', 'ПЕРЕЛЁТ', '移動', '이동', '传送', 'سفر'],
    'MATCHMAKING': ['MATCHMAKING', 'EMPAREJAMIENTO', 'MATCHMAKING', 'MATCHMAKING', 'MATCHMAKING', 'ПОДБОР ИГРОКОВ', 'マッチング', '매치메이킹', '匹配', 'البحث عن مباراة'],
    'Procurando jogadores…': ['Searching for players…', 'Buscando jugadores…', 'Recherche de joueurs…', 'Suche nach Spielern…', 'Ricerca giocatori…', 'Поиск игроков…', 'プレイヤーを検索中…', '플레이어 찾는 중…', '正在寻找玩家…', 'جارٍ البحث عن لاعبين…'],
    'ENVIAR': ['SEND', 'ENVIAR', 'ENVOYER', 'SENDEN', 'INVIA', 'ОТПРАВИТЬ', '送信', '전송', '发送', 'إرسال'],
    'Digite uma mensagem…': ['Type a message…', 'Escribe un mensaje…', 'Écris un message…', 'Nachricht eingeben…', 'Scrivi un messaggio…', 'Введите сообщение…', 'メッセージを入力…', '메시지를 입력하세요…', '输入消息…', 'اكتب رسالة…'],
    'Preparando…': ['Preparing…', 'Preparando…', 'Préparation…', 'Vorbereitung…', 'Preparazione…', 'Подготовка…', '準備中…', '준비 중…', '准备中…', 'جارٍ التحضير…'],
    'ELIMINADO': ['ELIMINATED', 'ELIMINADO', 'ÉLIMINÉ', 'AUSGESCHIEDEN', 'ELIMINATO', 'ВЫБЫЛ', '敗退', '탈락', '已淘汰', 'تم إقصاؤك'],
    'Você foi eliminado': ['You were eliminated', 'Has sido eliminado', 'Tu as été éliminé', 'Du wurdest ausgeschaltet', 'Sei stato eliminato', 'Вы выбыли', 'あなたは敗退しました', '탈락했습니다', '你被淘汰了', 'لقد تم إقصاؤك'],
    'ASSISTIR': ['SPECTATE', 'ESPECTEAR', 'OBSERVER', 'ZUSCHAUEN', 'SPETTATORE', 'НАБЛЮДАТЬ', '観戦', '관전', '观战', 'مشاهدة'],
    'VER RESULTADO': ['VIEW RESULT', 'VER RESULTADO', 'VOIR LE RÉSULTAT', 'ERGEBNIS ANSEHEN', 'VEDI RISULTATO', 'СМОТРЕТЬ ИТОГ', '結果を見る', '결과 보기', '查看结果', 'عرض النتيجة'],
    'VITÓRIA CYBER!': ['CYBER VICTORY!', '¡VICTORIA CYBER!', 'VICTOIRE CYBER !', 'CYBER-SIEG!', 'VITTORIA CYBER!', 'ПОБЕДА CYBER!', 'サイバー勝利！', '사이버 승리!', '赛博胜利！', 'انتصار سايبر!'],
    'RESULTADO DA PARTIDA': ['MATCH RESULT', 'RESULTADO DE LA PARTIDA', 'RÉSULTAT DU MATCH', 'MATCHERGEBNIS', 'RISULTATO PARTITA', 'ИТОГИ МАТЧА', '試合結果', '경기 결과', '比赛结果', 'نتيجة المباراة'],
    'COLOCAÇÃO': ['PLACEMENT', 'PUESTO', 'CLASSEMENT', 'PLATZIERUNG', 'POSIZIONE', 'МЕСТО', '順位', '순위', '名次', 'الترتيب'],
    'TROFÉUS': ['TROPHIES', 'TROFEOS', 'TROPHÉES', 'TROPHÄEN', 'TROFEI', 'ТРОФЕИ', 'トロフィー', '트로피', '奖杯', 'الكؤوس'],
    'XP GANHO': ['XP EARNED', 'XP GANADO', 'XP GAGNÉ', 'XP ERHALTEN', 'XP GUADAGNATI', 'ПОЛУЧЕНО XP', '獲得XP', '획득 XP', '获得经验', 'الخبرة المكتسبة'],
    'RANK': ['RANK', 'RANGO', 'RANG', 'RANG', 'RANGO', 'РАНГ', 'ランク', '랭크', '段位', 'الرتبة'],
    'VOLTAR AO LOBBY': ['BACK TO LOBBY', 'VOLVER AL LOBBY', 'RETOUR AU LOBBY', 'ZURÜCK ZUR LOBBY', 'TORNA ALLA LOBBY', 'В ЛОББИ', 'ロビーに戻る', '로비로 돌아가기', '返回大厅', 'العودة إلى الردهة'],
    'Sair da partida?': ['Leave the match?', '¿Salir de la partida?', 'Quitter la partie ?', 'Match verlassen?', 'Uscire dalla partita?', 'Покинуть матч?', '試合を退出しますか？', '경기에서 나가시겠습니까?', '退出比赛？', 'هل تريد مغادرة المباراة؟'],
    'Você será eliminado e receberá o resultado atual.': ['You will be eliminated and receive the current result.', 'Serás eliminado y recibirás el resultado actual.', 'Tu seras éliminé et recevras le résultat actuel.', 'Du wirst ausgeschaltet und erhältst das aktuelle Ergebnis.', 'Sarai eliminato e riceverai il risultato attuale.', 'Вы будете исключены и получите текущий результат.', '敗退となり、現在の結果が適用されます。', '탈락 처리되며 현재 결과를 받습니다.', '你将被淘汰并获得当前结果。', 'سيتم إقصاؤك وستحصل على النتيجة الحالية.'],
    'Mapa': ['Map', 'Mapa', 'Carte', 'Karte', 'Mappa', 'Карта', 'マップ', '맵', '地图', 'الخريطة'],
    'Clássico': ['Classic', 'Clásico', 'Classique', 'Klassisch', 'Classico', 'Классика', 'クラシック', '클래식', '经典', 'كلاسيكي'],
    'Floresta': ['Forest', 'Bosque', 'Forêt', 'Wald', 'Foresta', 'Лес', '森', '숲', '森林', 'الغابة'],
    'Fogo': ['Fire', 'Fuego', 'Feu', 'Feuer', 'Fuoco', 'Огонь', '炎', '불', '火焰', 'النار'],
    'Limite de FPS': ['FPS limit', 'Límite de FPS', 'Limite de FPS', 'FPS-Limit', 'Limite FPS', 'Лимит FPS', 'FPS上限', 'FPS 제한', '帧率上限', 'حد الإطارات'],
    'Mostrar FPS': ['Show FPS', 'Mostrar FPS', 'Afficher les FPS', 'FPS anzeigen', 'Mostra FPS', 'Показывать FPS', 'FPSを表示', 'FPS 표시', '显示FPS', 'عرض FPS'],
    'Sangue e ferimentos': ['Blood and wounds', 'Sangre y heridas', 'Sang et blessures', 'Blut und Wunden', 'Sangue e ferite', 'Кровь и раны', '流血と傷', '피와 상처', '血液与伤口', 'الدم والجروح'],
    'Sensibilidade da câmera': ['Camera sensitivity', 'Sensibilidad de la cámara', 'Sensibilité de la caméra', 'Kameraempfindlichkeit', 'Sensibilità della camera', 'Чувствительность камеры', 'カメラ感度', '카메라 감도', '镜头灵敏度', 'حساسية الكاميرا'],
    'Volume': ['Volume', 'Volumen', 'Volume', 'Lautstärke', 'Volume', 'Громкость', '音量', '볼륨', '音量', 'مستوى الصوت'],
    'Câmera': ['Camera', 'Cámara', 'Caméra', 'Kamera', 'Telecamera', 'Камера', 'カメラ', '카메라', '镜头', 'الكاميرا'],
    'Idioma': ['Language', 'Idioma', 'Langue', 'Sprache', 'Lingua', 'Язык', '言語', '언어', '语言', 'اللغة'],
    'Traduzir o chat automaticamente': ['Translate chat automatically', 'Traducir el chat automáticamente', 'Traduire le chat automatiquement', 'Chat automatisch übersetzen', 'Traduci la chat automaticamente', 'Переводить чат автоматически', 'チャットを自動翻訳', '채팅 자동 번역', '自动翻译聊天', 'ترجمة الدردشة تلقائيًا'],
    'Buscar idioma…': ['Search language…', 'Buscar idioma…', 'Rechercher une langue…', 'Sprache suchen…', 'Cerca lingua…', 'Поиск языка…', '言語を検索…', '언어 검색…', '搜索语言…', 'ابحث عن لغة…'],
    'Automático (idioma do aparelho)': ['Automatic (device language)', 'Automático (idioma del dispositivo)', 'Automatique (langue de l\'appareil)', 'Automatisch (Gerätesprache)', 'Automatico (lingua del dispositivo)', 'Автоматически (язык устройства)', '自動（端末の言語）', '자동(기기 언어)', '自动（设备语言）', 'تلقائي (لغة الجهاز)'],
    'Leve': ['Low', 'Bajo', 'Faible', 'Niedrig', 'Basso', 'Низкая', '低', '낮음', '低', 'منخفض'],
    'Alto': ['High', 'Alto', 'Élevé', 'Hoch', 'Alto', 'Высокая', '高', '높음', '高', 'عالٍ'],
    'Desligado': ['Off', 'Desactivado', 'Désactivé', 'Aus', 'Disattivato', 'Выкл.', 'オフ', '꺼짐', '关闭', 'إيقاف'],
    'Inimigos': ['Enemies', 'Enemigos', 'Ennemis', 'Gegner', 'Nemici', 'Враги', '敵', '적', '敌人', 'الأعداء'],
    'Jogadores': ['Players', 'Jugadores', 'Joueurs', 'Spieler', 'Giocatori', 'Игроки', 'プレイヤー', '플레이어', '玩家', 'اللاعبون'],
    'Você': ['You', 'Tú', 'Toi', 'Du', 'Tu', 'Вы', 'あなた', '나', '你', 'أنت']
  };

  /* ---------- estado ---------- */
  let SEEN = null; try { if (localStorage.getItem('cyberarena.i18nseen') === '1') SEEN = window.__i18nSeen = new Set(); } catch (_) { }
  let pref = 'auto', lang = SRC, chatOn = true, started = false, idx = -1, mem = {}, saveT = 0;
  try { pref = localStorage.getItem(LS_LANG) || 'auto'; const c = localStorage.getItem(LS_CHAT); chatOn = c === null ? true : c === '1'; } catch (_) { }
  const isSrc = l => l === 'pt-BR' || l === 'pt-PT';
  const tcode = l => ({ 'pt-BR': 'pt', 'pt-PT': 'pt', 'jv': 'jw', 'he': 'iw', 'tl': 'tl' })[l] || l;

  function detect() {
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'pt-BR', n = nav.toLowerCase();
    if (n.startsWith('pt')) return n.includes('pt-pt') ? 'pt-PT' : 'pt-BR';
    if (n.startsWith('zh')) return /tw|hk|hant|mo/.test(n) ? 'zh-TW' : 'zh-CN';
    if (n === 'nb' || n.startsWith('nb') || n.startsWith('nn')) return 'no';
    if (n.startsWith('fil')) return 'tl';
    const base = n.split('-')[0];
    return NAME[base] ? base : 'en';
  }
  const resolve = () => pref === 'auto' || !NAME[pref] ? detect() : pref;

  function loadCache() { try { mem = JSON.parse(localStorage.getItem(LS_CACHE + lang) || '{}') || {}; } catch (_) { mem = {}; } }
  function saveCache() {
    clearTimeout(saveT); saveT = setTimeout(() => {
      try { const k = Object.keys(mem); if (k.length > 3500) for (const x of k.slice(0, 1200)) delete mem[x]; localStorage.setItem(LS_CACHE + lang, JSON.stringify(mem)); } catch (_) { }
    }, 2000);
  }

  /* ---------- texto → modelo com números ---------- */
  const LET = /\p{L}{2}/u, NUM = /\d+(?:[.,:\/]\d+)*/g;
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  const PACK = {};   // pacotes de idioma completos (i18n-en.js etc.): PACK[idioma][texto em português] = tradução
  function handLookup(key) { const p = PACK[lang]; if (p && p[key] !== undefined) return p[key]; const e = D[key]; return e && idx >= 0 ? e[idx] : null; }
  const SEP = /(\s·\s|\s—\s|\s\/\s|\s\|\s|\s-\s)/;
  function partLookup(body) {      // textos montados "A · B": traduz cada pedaço pelo dicionário e junta; tira símbolos/emojis das pontas
    const mm = /^([^\p{L}\d{]*)([\s\S]*?)([^\p{L}\d}]*)$/u.exec(body); if (!mm || !mm[2]) return null;
    const pre = mm[1], core = mm[2], post = mm[3];
    const one = c => { const m = model(c); const h = handLookup(c) || handLookup(m.t); return h ? fill(h, m.nums) : null; };
    let r = (pre || post) ? one(core) : null; if (r) return pre + r + post;
    const parts = core.split(SEP); if (parts.length < 3) return null; const out = [];
    for (let i = 0; i < parts.length; i++) { if (i % 2) { out.push(parts[i]); continue; } const p = parts[i].trim(); if (!LET.test(p)) { out.push(parts[i]); continue; } const t = one(p); if (t == null) return null; out.push(t); }
    return pre + out.join('') + post;
  }
  function model(text) { const nums = []; const t = text.replace(NUM, m => { nums.push(m); return '{' + (nums.length - 1) + '}'; }); return { t, nums }; }
  function fill(t, nums) { return t.replace(/\{(\d+)\}/g, (m, i) => nums[i] !== undefined ? nums[i] : m); }
  function matchCase(src, out) { const L = src.replace(/[^\p{L}]/gu, ''); return L.length > 1 && L === L.toUpperCase() && L !== L.toLowerCase() ? out.toLocaleUpperCase(lang) : out; }

  /* ---------- tradução remota (em lote, com cache) ---------- */
  const BAD = '\u0000';
  const pend = new Map();           // chave → { text, chat, waiters:Set<fn> }
  let flushT = 0, running = 0, netFail = 0, netUntil = 0; const failUntil = {};   // netFail/netUntil: se o serviço de tradução estiver bloqueado/offline, para de insistir (15 s, 30 s, 1 min… até 5 min)
  function ckey(chat, t) { return (chat ? 'c|' : 'u|') + t; }
  function want(text, chat, cb) {
    const k = ckey(chat, text); if (failUntil[k] > Date.now() || netUntil > Date.now()) return;
    let e = pend.get(k); if (!e) pend.set(k, e = { text, chat, waiters: new Set() }); e.waiters.add(cb);
    if (!flushT) flushT = setTimeout(flush, 140);
  }
  let proxyBad = 0;
  function apiBase() {
    try { const o = localStorage.getItem('cyberarena.api'); if (/^https?:\/\//.test(o || '')) return o.replace(/\/*$/, '/'); } catch (_) { }
    const h = location.hostname; if (/\.pages\.dev$/.test(h)) return 'https://cyberarena.carloseduardoferreira671.workers.dev/api/';
    return /^https?:$/.test(location.protocol) && h !== 'localhost' ? '/api/' : null;
  }
  async function viaServer(texts, sl) {          // o servidor do jogo traduz (não depende de CORS do aparelho) e guarda cache
    const base = apiBase(); if (!base || proxyBad > 2) throw new Error('noproxy');
    const r = await fetch(base + 'translate?sl=' + sl + '&tl=' + tcode(lang) + '&q=' + encodeURIComponent(texts.join('\n')));
    if (!r.ok) { proxyBad++; throw new Error('proxy ' + r.status); }
    const j = await r.json(); if (typeof j.text !== 'string') { proxyBad++; throw new Error('proxy fmt'); } proxyBad = 0; return j.text.split('\n');
  }
  async function gt(texts, sl) {
    try { return await viaServer(texts, sl); } catch (_) { }
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + sl + '&tl=' + tcode(lang) + '&dt=t&q=' + encodeURIComponent(texts.join('\n'));
    const r = await fetch(url); if (!r.ok) throw new Error('gt ' + r.status);
    const j = await r.json(); return j[0].map(s => s[0]).join('').split('\n');
  }
  async function mm(text, sl) {
    const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 480)) + '&langpair=' + sl + '|' + tcode(lang));
    const j = await r.json(); const t = j && j.responseData && j.responseData.translatedText; if (!t || /MYMEMORY WARNING|INVALID/i.test(t)) throw new Error('mm'); return t;
  }
  async function one(text, sl) { try { return (await gt([text], sl))[0]; } catch (_) { return await mm(text, sl === 'auto' ? 'Autodetect' : sl); } }
  async function flush() {
    flushT = 0; if (!pend.size) return;
    if (running >= 2) { flushT = setTimeout(flush, 250); return; }
    const myLang = lang, groups = { ui: [], chat: [] }; let used = { ui: 0, chat: 0 };
    for (const [k, e] of pend) { const g = e.chat ? 'chat' : 'ui'; if (used[g] + e.text.length > 1400 && groups[g].length) continue; groups[g].push([k, e]); used[g] += e.text.length + 3; pend.delete(k); if (groups[g].length >= 25) break; }
    if (pend.size) flushT = setTimeout(flush, 200);
    for (const g of ['ui', 'chat']) {
      const items = groups[g]; if (!items.length) continue; running++;
      (async () => {
        const sl = g === 'chat' ? 'auto' : 'pt'; let outs = null;
        try { if (items.length > 1) { const o = await gt(items.map(x => x[1].text.replace(/\n/g, ' ')), sl); if (o.length === items.length) outs = o; } } catch (_) { }
        for (let i = 0; i < items.length; i++) {
          const [k, e] = items[i]; let t = outs ? outs[i] : null;
          if (t == null) { try { t = await one(e.text.replace(/\n/g, ' '), sl); } catch (_) { failUntil[k] = Date.now() + 45000; netFail++; netUntil = Date.now() + Math.min(300000, 15000 * Math.pow(2, Math.min(netFail, 5) - 1)); for (let j = i + 1; j < items.length; j++) failUntil[items[j][0]] = netUntil; break; } }
          if (myLang !== lang) continue;
          netFail = 0; netUntil = 0; t = String(t || '').trim(); if (!t) continue; const need = e.text.match(/\{\d+\}/g) || []; if (need.some(p => !t.includes(p))) t = BAD; mem[k] = t; for (const cb of e.waiters) { try { cb(); } catch (_) { } }
        }
        saveCache(); running--;
      })();
    }
  }

  /* ---------- tradução de um texto (síncrona se possível) ---------- */
  function lookup(raw, chat, cb) {
    const body = norm(raw); if (!body || body.length > 600 || !LET.test(body)) return null;
    if (!chat) { const h = handLookup(body); if (h) return h; }
    const m = model(body);
    if (!chat) { const h2 = handLookup(m.t); if (h2) return fill(h2, m.nums); const hp = partLookup(body); if (hp) return hp; }
    if (SEEN) SEEN.add(m.t);
    const k = ckey(chat, m.t), hit = mem[k];
    if (hit && hit !== BAD) return matchCase(body, fill(hit, m.nums));
    const k2 = ckey(chat, body);
    if (mem[k2]) return matchCase(body, mem[k2]);
    if (cb) want(hit === BAD || !m.nums.length ? body : m.t, chat, cb);      // se o modelo com {0} voltou quebrado, pede o texto com os números reais
    return null;
  }

  /* ---------- DOM ---------- */
  const SKIP_TAG = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE|CANVAS|INPUT|IFRAME)$/;
  const tracked = new Set(); const recs = new WeakMap();
  function skipEl(el) { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { if (SKIP_TAG.test(e.tagName)) return true; if (e.getAttribute && (e.getAttribute('translate') === 'no' || e.hasAttribute('data-notr'))) return true; if (e.classList && e.classList.contains('notranslate')) return true; } return false; }
  function isChat(el) { return !!(el && el.closest && !el.closest('.sys') && el.closest('#chatLog,#chatPanel,#pcList,.chat-msg,.chat-line,[data-chat]')); }
  function ws(v) { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(v); return [m[1], m[2], m[3]]; }

  function doText(node) {
    if (!on()) return;
    const el = node.parentElement; if (!el) return;
    let r = recs.get(node); const v = node.nodeValue;
    if (r && v === r.a) return;                                   // foi a própria tradução
    if (!LET.test(v)) { if (r) recs.delete(node); return; }
    r = { o: v, a: null }; recs.set(node, r); tracked.add(node);
    if (skipEl(el)) return;
    const chat = isChat(el); if (chat && !chatOn) return;
    const [a, b, c] = ws(v), apply = () => {
      if (recs.get(node) !== r || !node.isConnected || node.nodeValue !== r.o) return;       // o texto mudou enquanto esperava
      const t = lookup(b, chat); if (t != null) { r.a = a + t + c; node.nodeValue = r.a; }
    };
    const t = lookup(b, chat, apply); if (t != null) { r.a = a + t + c; node.nodeValue = r.a; }
  }
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function doAttr(el, name) {
    if (!on() || skipEl(el)) return; const v = el.getAttribute(name); if (!v) return;
    const store = el.__i18n || (el.__i18n = {}); let r = store[name];
    if (r && v === r.a) return; if (!LET.test(v)) return;
    r = store[name] = { o: v, a: null }; tracked.add(el);
    const set = () => { if (store[name] !== r || el.getAttribute(name) !== r.o) return; const t = lookup(v, false); if (t != null) { r.a = t; el.setAttribute(name, t); } };
    const t = lookup(v, false, set); if (t != null) { r.a = t; el.setAttribute(name, t); }
  }
  function scan(root) {
    if (!root || !on()) return;
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    if (SKIP_TAG.test(root.tagName)) return;
    const w = document.createTreeWalker(root, 4 /*SHOW_TEXT*/); let n; while ((n = w.nextNode())) doText(n);
    if (root.getAttribute) for (const a of ATTRS) if (root.hasAttribute(a)) doAttr(root, a);
    root.querySelectorAll && root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(e => { for (const a of ATTRS) if (e.hasAttribute(a)) doAttr(e, a); });
  }
  function restoreAll() {
    for (const x of tracked) {
      if (x.nodeType === 3) { const r = recs.get(x); if (r && r.a !== null && x.nodeValue === r.a) x.nodeValue = r.o; if (r) r.a = null; }
      else if (x.__i18n) for (const n in x.__i18n) { const r = x.__i18n[n]; if (r.a !== null && x.getAttribute(n) === r.a) x.setAttribute(n, r.o); r.a = null; }
    }
  }
  const on = () => !isSrc(lang);

  /* ---------- observador ---------- */
  let queue = new Set(), qT = 0, mo = null;
  function enqueue(x) { queue.add(x); if (!qT) qT = setTimeout(drain, 40); }
  function drain() {
    qT = 0; const q = queue; queue = new Set();
    for (const x of q) { if (x.__attr) { doAttr(x.el, x.__attr); } else if (x.nodeType === 3) { if (x.isConnected) doText(x); } else if (x.isConnected) scan(x); }
  }
  function startObserver() {
    if (mo || !on()) return;
    mo = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'childList') { m.addedNodes.forEach(n => { if (n.nodeType === 3 || n.nodeType === 1) enqueue(n); }); }
        else if (m.type === 'characterData') { const v = m.target.nodeValue; if (v && LET.test(v)) enqueue(m.target); }
        else if (m.type === 'attributes') enqueue({ __attr: m.attributeName, el: m.target, nodeType: 0, isConnected: true });
      }
      clearTimeout(qT); drain();      // síncrono (antes da pintura): sem piscar em português
    });
    mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function stopObserver() { if (mo) { mo.disconnect(); mo = null; } queue.clear(); }
  setInterval(() => { for (const x of tracked) if (!x.isConnected) tracked.delete(x); }, 20000);

  /* ---------- aplicar idioma ---------- */
  function apply(silent) {
    const old = lang; lang = resolve(); idx = DL.indexOf(lang);
    document.documentElement.lang = lang; document.documentElement.classList.toggle('rtl', RTL.has(lang)); if (RTL.has(lang)) document.documentElement.setAttribute('dir', 'rtl'); else document.documentElement.removeAttribute('dir');
    loadCache(); refreshUI();
    if (isSrc(lang)) { stopObserver(); restoreAll(); }
    else { restoreAll(); startObserver(); if (document.body) scan(document.documentElement); }
    if (!silent) { try { window.dispatchEvent(new CustomEvent('i18n:change', { detail: { lang, old } })); } catch (_) { } }
  }
  function refreshUI() {
    const label = pref === 'auto' ? (NAME[resolve()] || '') + ' · Auto' : NAME[pref] || pref;
    document.querySelectorAll('[data-lang-label]').forEach(e => { e.textContent = label; e.setAttribute('translate', 'no'); });
    document.querySelectorAll('[data-chat-toggle]').forEach(e => { e.checked = chatOn; });
  }

  /* ---------- seletor de idiomas (busca) ---------- */
  function openPicker() {
    let ov = document.getElementById('i18nPicker'); if (ov) ov.remove();
    if (!document.getElementById('i18nCss')) {
      const st = document.createElement('style'); st.id = 'i18nCss'; st.textContent = '#i18nPicker{position:fixed;inset:0;z-index:2147483000;background:rgba(2,6,14,.82);display:flex;align-items:center;justify-content:center;padding:12px;font-family:inherit}#i18nPicker .c{width:min(460px,100%);max-height:88vh;display:flex;flex-direction:column;background:#0b1424;border:1px solid rgba(53,224,255,.45);border-radius:14px;box-shadow:0 0 40px rgba(53,224,255,.2);color:#e8f4ff;overflow:hidden}#i18nPicker .h{display:flex;gap:8px;padding:12px;align-items:center}#i18nPicker .h b{flex:1;font-size:15px;letter-spacing:.06em}#i18nPicker .h button{background:#16233a;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:8px;padding:6px 12px;font-size:14px}#i18nPicker input{margin:0 12px 8px;padding:10px 12px;border-radius:8px;border:1px solid rgba(53,224,255,.35);background:#0f1c32;color:#fff;font-size:15px}#i18nPicker .l{overflow:auto;padding:0 8px 12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;-webkit-overflow-scrolling:touch}#i18nPicker .l button{text-align:left;padding:10px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.12);background:#111d33;color:#fff;font-size:14px}#i18nPicker .l button.on{border-color:#35e0ff;background:#12324a;box-shadow:0 0 10px rgba(53,224,255,.35)}#i18nPicker .l .auto{grid-column:1/-1}'; document.head.appendChild(st);
    }
    ov = document.createElement('div'); ov.id = 'i18nPicker';
    ov.innerHTML = '<div class="c"><div class="h"><b>' + 'Idioma' + '</b><button type="button" data-x>✕</button></div><input type="search" placeholder="Buscar idioma…" autocomplete="off"><div class="l" translate="no"></div></div>';
    const list = ov.querySelector('.l'), inp = ov.querySelector('input');
    const draw = q => {
      list.innerHTML = ''; q = (q || '').toLowerCase().trim();
      const mk = (code, name, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; if (cls) b.className = cls; if (pref === code) b.classList.add('on'); b.onclick = () => { setLang(code); ov.remove(); }; list.appendChild(b); };
      if (!q) { const a = document.createElement('button'); a.type = 'button'; a.className = 'auto' + (pref === 'auto' ? ' on' : ''); a.textContent = 'Automático (idioma do aparelho)'; a.setAttribute('translate', 'yes'); a.onclick = () => { setLang('auto'); ov.remove(); }; list.appendChild(a); }
      for (const [c, n] of LANGS) if (!q || n.toLowerCase().includes(q) || c.toLowerCase().includes(q)) mk(c, n);
    };
    draw(''); inp.oninput = () => draw(inp.value);
    ov.addEventListener('click', e => { if (e.target === ov || e.target.hasAttribute('data-x')) ov.remove(); });
    document.body.appendChild(ov);
    if (on()) { scan(ov.querySelector('.h')); scan(inp); const a = ov.querySelector('.auto'); if (a) scan(a); }
  }

  function setLang(code) { if (code === pref) return; pref = code; try { localStorage.setItem(LS_LANG, code); } catch (_) { } try { location.reload(); } catch (_) { apply(); } }   // recarrega para tudo carregar no idioma novo
  function setChatTr(v) { chatOn = !!v; try { localStorage.setItem(LS_CHAT, chatOn ? '1' : '0'); } catch (_) { } restoreAll(); if (on()) scan(document.documentElement); refreshUI(); }

  /* t(): para textos montados no JS (retorna a tradução se já houver; senão o original e traduz em segundo plano) */
  function t(s) { if (!on() || typeof s !== 'string') return s; const r = lookup(s, false, () => { }); return r == null ? s : r; }

  window.I18N = { addPack(l, o) { const rn = x => { let n = 0; return x.replace(/\{\d+\}/g, () => '{' + (n++) + '}'); }, q = {}; for (const k in o) q[rn(k)] = rn(o[k]); PACK[l] = Object.assign(PACK[l] || {}, q); if (l === lang && on()) { restoreAll(); scan(document.documentElement); } }, t, setLang, setChatTr, openPicker, get lang() { return lang; }, get pref() { return pref; }, langs: LANGS, apply, scan, refresh: refreshUI };


  /* ---------- pré-tradução: no 1º carregamento num idioma, traduz TODO o dicionário de uma vez (com barra de progresso) ---------- */
  const PRE_V = 'p1';
  let preState = null;       // { done, total } enquanto roda
  function preDone() { try { return localStorage.getItem('cyberarena.pre.' + lang) === PRE_V; } catch (_) { return false; } }
  async function preload(onProg) {
    if (!on() || preDone()) return true;
    const keys = Object.keys(PACK.en || {}).filter(k => !handLookup(k) && !(mem[ckey(false, k)] && mem[ckey(false, k)] !== BAD));
    const total = keys.length; let done = 0, ok = 0, fails = 0; const myLang = lang;
    if (!total) { try { localStorage.setItem('cyberarena.pre.' + lang, PRE_V); } catch (_) { } return true; }
    const batches = []; let cur = [], len = 0;
    for (const k of keys) { if (cur.length >= 25 || (len + k.length > 1400 && cur.length)) { batches.push(cur); cur = []; len = 0; } cur.push(k); len += k.length + 3; }
    if (cur.length) batches.push(cur);
    let qi = 0, abort = false;
    const store = (k, t) => { t = String(t || '').trim(); if (!t) return false; const need = k.match(/\{\d+\}/g) || []; if (need.some(x => !t.includes(x))) return false; mem[ckey(false, k)] = t; ok++; return true; };
    async function worker() {
      while (!abort && myLang === lang) {
        const b = batches[qi++]; if (!b) return;
        let outs = null;
        try { const o = await gt(b, 'pt'); if (o.length === b.length) outs = o; } catch (_) { }
        if (!outs) { outs = []; for (const k of b) { try { outs.push(await one(k, 'pt')); } catch (_) { outs.push(null); } } }
        let any = false; b.forEach((k, i) => { if (outs[i] != null && store(k, outs[i])) any = true; });
        if (!any) { if (++fails >= 3 && !ok) abort = true; } else fails = 0;
        done += b.length; preState = { done, total }; if (onProg) onProg(done, total);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    if (myLang !== lang) return false;
    clearTimeout(saveT); try { localStorage.setItem(LS_CACHE + lang, JSON.stringify(mem)); } catch (_) { }
    const full = ok >= total * 0.9;
    if (full) { try { localStorage.setItem('cyberarena.pre.' + lang, PRE_V); } catch (_) { } }
    return full;
  }
  function gate() {                // tela de carregamento do idioma (só na 1ª vez)
    if (!on() || isSrc(lang) || lang === 'en' || preDone() || !(PACK.en && Object.keys(PACK.en).length)) return;
    const ov = document.createElement('div'); ov.setAttribute('translate', 'no'); ov.id = 'i18nGate';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0b1220;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:700 16px system-ui,sans-serif;color:#cfe6ff';
    ov.innerHTML = '<div style="font-size:34px">🌐</div><div>' + (NAME[lang] || lang) + '</div><div style="width:min(70vw,360px);height:8px;background:#1b2740;border-radius:6px;overflow:hidden"><i style="display:block;height:100%;width:3%;background:linear-gradient(90deg,#27d3ff,#6af0b0);transition:width .25s"></i></div>';
    document.body.appendChild(ov); const bar = ov.querySelector('i'); let closed = false;
    const close = () => { if (closed) return; closed = true; ov.remove(); restoreAll(); scan(document.documentElement); refreshUI(); };
    const tm = setTimeout(close, 25000);            // internet lenta: libera o jogo e segue traduzindo em segundo plano
    preload((d, t) => { bar.style.width = Math.max(3, Math.round(d / t * 100)) + '%'; }).then(() => { clearTimeout(tm); close(); }, () => { clearTimeout(tm); close(); });
  }

  /* ---------- início ---------- */
  apply(true);
  const boot = () => { if (!started) { started = true; refreshUI(); if (on()) scan(document.documentElement); try { gate(); } catch (_) { } } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
