import type { Idioma } from "@/lib/idioma";

export type Politica = {
  titulo: string;
  voltar: string;
  atualizada: string;
  /** nas traduções: vale a versão em português */
  vale: string | null;
  intro: string;
  /** texto corrido ou lista; `**assim**` sai em negrito */
  secoes: { titulo: string; texto: string | string[] }[];
  contato: { titulo: string; texto: string };
};

/** Política de privacidade nos três idiomas. Mudou uma, mude as três e a data. */
export const POLITICA: Record<Idioma, Politica> = {
  pt: {
    titulo: "Política de privacidade",
    voltar: "Voltar",
    atualizada: "Atualizada em 29 de dezembro de 2026",
    vale: null,
    intro:
      "O Goating é um aplicativo pra organizar peladas de futebol: marcar jogos, sortear times, registrar placar e acompanhar o ranking da turma. Esta página explica, sem juridiquês, que dados o app guarda e o que faz com eles.",
    secoes: [
      {
        titulo: "O que guardamos",
        texto: [
          "**Conta:** seu e-mail e sua senha (a senha fica protegida, nós não conseguimos lê-la).",
          "**Entrar com Google:** se você entrar com a sua conta Google, recebemos do Google só o seu nome, e-mail e foto de perfil. Usamos isso pra criar sua conta e preencher o perfil (a foto do Google vira a foto do perfil, se você ainda não tiver uma; dá pra trocar quando quiser). Não temos acesso à sua senha do Google, nem aos seus contatos, e-mails ou arquivos.",
          "**Entrar com a Apple:** se você entrar com a sua conta Apple, recebemos só o seu nome e e-mail (ou o e-mail escondido que a Apple cria, se você preferir). Não temos acesso à sua senha da Apple.",
          "**Assinatura Premium:** se você assinar, guardamos o plano, a situação da assinatura e até quando ela vale. Na assinatura pelo site, os dados do cartão vão direto pro Stripe, que processa o pagamento: o Goating não vê nem guarda o número do cartão.",
          "**Assinatura pelo app:** a compra é feita pela App Store ou pelo Google Play, que cuidam do pagamento. O RevenueCat confirma pra nós se a assinatura está valendo, usando o código da sua conta no Goating. Não recebemos os dados do seu cartão. Pra cancelar, use as assinaturas da loja no celular.",
          "**Avisos no celular:** se você permitir as notificações no app, guardamos o código do aparelho que serve pra entregar os avisos (convites, conquistas, peladas).",
          "**Falar os nomes:** quando você toca no microfone, o reconhecimento de voz do seu celular ou navegador transforma a fala em texto, e pode usar os servidores da Apple ou do Google pra isso. O Goating recebe só o texto e não guarda o áudio.",
          "**Perfil:** nome de exibição, nick, cidade, posição, bio e foto, se você preencher, e o idioma em que você usa o app.",
          "**Celular (opcional):** se você informar, guardamos o número pra o Goating poder falar com você. Ele não aparece no seu perfil e outros usuários não veem.",
          "**Uso do app:** peladas que você cria ou confirma presença, turmas de que participa, gols, vitórias e demais números dos jogos.",
          "**Avaliações:** as notas que você dá e as que recebe de quem jogou com você. Os outros usuários veem só a média. Quem é Premium pode ver quem deu cada nota que recebeu (as notas, não os comentários), nas avaliações feitas a partir de 28 de outubro de 2026; a tela de avaliar avisa disso. As avaliações anteriores continuam anônimas.",
          "**Comentários:** o texto que você escrever ao avaliar alguém ou uma turma, e as denúncias de comentário que você fizer.",
          "**Avaliações de turma e pedidos de entrada:** as notas que você der a uma turma e os pedidos que fizer pra entrar em alguma.",
          "**Turmas:** nome, escudo e capa que o organizador colocar, e o nome dos jogadores da lista.",
          "**Local da pelada:** o endereço ou o ponto no mapa que o organizador marcar pro campo.",
          "**Rede:** quem você segue e quem segue você.",
          "**Chat da turma:** as mensagens que você manda no chat das suas turmas. Só quem é da turma lê. Você e os administradores da turma podem apagar as suas.",
        ],
      },
      {
        titulo: "O que não guardamos",
        texto: [
          "A foto que você tira pra montar o pôster da pelada não é enviada pra nós: a imagem é montada no seu aparelho e só sai dele quando você compartilha.",
          "Não guardamos a sua localização. O botão “Onde estou”, ao marcar o campo no mapa, usa a posição do aparelho só naquele momento, pra centralizar o mapa.",
          "Não acessamos seus contatos.",
          "Não temos anúncios e não vendemos dados pra ninguém.",
        ],
      },
      {
        titulo: "Quem vê o quê",
        texto: [
          "Outros usuários logados veem seu nome, nick, cidade, posição, foto, cartinha, estatísticas e as peladas e turmas de que você participa.",
          "Seu e-mail não aparece pra outros usuários.",
          "Quando você pede pra entrar numa turma, o dono e os administradores dela veem o seu pedido e o seu perfil.",
          "Os comentários das avaliações são públicos pra quem está logado, mas anônimos: os outros usuários não veem quem escreveu, nem de qual pelada veio. Eles aparecem no perfil de quem foi avaliado, ou na página da turma avaliada. O Goating guarda quem escreveu, pra poder tratar denúncias. Quem escreveu pode apagar o seu, e qualquer pessoa pode denunciar um comentário; a denúncia também é anônima.",
          "O escudo e a capa de uma turma são imagens públicas: quem tiver o endereço da imagem consegue abri-la sem estar logado. Sua foto de perfil não é pública.",
          "Quem organiza uma pelada pode colocar seu nome na lista do jogo, mesmo que você não tenha conta. Nesse caso guardamos só o nome digitado.",
        ],
      },
      {
        titulo: "Pra que usamos",
        texto:
          "Só pra fazer o app funcionar: mostrar suas peladas e turmas, calcular rankings, a sua cartinha e as suas conquistas, permitir que você entre na sua conta, mandar os e-mails da conta (confirmação e troca de senha), mandar os avisos que você permitiu e liberar os recursos do Premium pra quem assina. Não usamos seus dados pra anúncios.",
      },
      {
        titulo: "Onde ficam os dados",
        texto:
          "Num banco de dados da Supabase, empresa de infraestrutura que hospeda o Goating, em servidores em São Paulo. O site fica na Vercel.",
      },
      {
        titulo: "Serviços de terceiros",
        texto: [
          "**Cloudflare Turnstile:** a verificação “não sou um robô” do login e do cadastro. Ela analisa sinais do seu navegador pra barrar acessos automáticos.",
          "**Google:** o login com a conta Google, se você escolher entrar assim.",
          "**Stripe:** o pagamento da assinatura Premium feita pelo site.",
          "**App Store, Google Play e RevenueCat:** a assinatura Premium feita pelo app.",
          "**Firebase (Google):** a entrega dos avisos no celular Android.",
          "**Apple:** a entrega dos avisos no iPhone, como o Firebase faz no Android, e o login com a conta Apple, se você escolher entrar assim.",
          "**Resend:** o envio dos e-mails da conta.",
          "**OpenStreetMap:** as imagens do mapa, quando alguém abre “Marcar no mapa”.",
          "**Google Maps e Waze:** só se você tocar em “Como chegar”; aí o app abre o endereço da pelada neles.",
        ],
      },
      {
        titulo: "Como excluir sua conta",
        texto:
          "No app, vá em **Perfil** e toque em **Excluir minha conta**, no fim da tela. A exclusão é imediata e apaga perfil, foto, avaliações e seguidores. Nas turmas em que você jogou, os gols e vitórias continuam no ranking apenas com o nome, sem ligação com você. Se você tiver uma assinatura Premium, cancele antes: a feita pelo site, na tela do Premium; a feita pelo app, nas assinaturas da loja no celular. Se entrou com Google, também pode tirar o acesso do Goating em myaccount.google.com, na parte de apps conectados.",
      },
    ],
    contato: {
      titulo: "Contato",
      texto: "Dúvidas ou pedidos sobre seus dados:",
    },
  },
  en: {
    titulo: "Privacy policy",
    voltar: "Back",
    atualizada: "Updated on December 29, 2026",
    vale: "This is a translation. If it differs from the Portuguese version, the Portuguese version applies.",
    intro:
      "Goating is an app for organizing pickup soccer: setting up games, drawing teams, keeping score and following your crew's ranking. This page explains, without legal jargon, what data the app keeps and what it does with it.",
    secoes: [
      {
        titulo: "What we keep",
        texto: [
          "**Account:** your email and your password (the password is protected, we can't read it).",
          "**Signing in with Google:** if you sign in with your Google account, we receive only your name, email and profile picture from Google. We use them to create your account and fill in your profile (your Google picture becomes your profile picture if you don't have one yet; you can change it whenever you want). We have no access to your Google password, or to your contacts, emails or files.",
          "**Signing in with Apple:** if you sign in with your Apple account, we receive only your name and email (or the hidden email Apple creates, if you prefer). We have no access to your Apple password.",
          "**Premium subscription:** if you subscribe, we keep the plan, the status of the subscription and how long it is valid. If you subscribe on the website, your card details go straight to Stripe, which processes the payment: Goating never sees or keeps the card number.",
          "**Subscribing in the app:** the purchase is made through the App Store or Google Play, which handle the payment. RevenueCat confirms to us whether the subscription is active, using your Goating account code. We don't receive your card details. To cancel, use the store's subscriptions on your phone.",
          "**Phone notifications:** if you allow notifications in the app, we keep the device code used to deliver them (invites, achievements, games).",
          "**Saying the names:** when you tap the microphone, your phone's or browser's speech recognition turns speech into text, and it may use Apple's or Google's servers for that. Goating receives only the text and doesn't keep the audio.",
          "**Profile:** display name, nick, city, position, bio and photo, if you fill them in, and the language you use the app in.",
          "**Phone number (optional):** if you give it, we keep the number so Goating can talk to you. It doesn't show on your profile and other users can't see it.",
          "**App usage:** games you create or confirm you're going to, crews you're part of, goals, wins and the other numbers from your matches.",
          "**Ratings:** the ratings you give and the ones you get from people who played with you. Other users only see the average. Premium users can see who gave each rating they received (the ratings, not the comments), for ratings given from October 28, 2026 onwards; the rating screen says so. Earlier ratings stay anonymous.",
          "**Comments:** the text you write when rating someone or a crew, and the comment reports you make.",
          "**Crew ratings and join requests:** the ratings you give a crew and the requests you make to join one.",
          "**Crews:** the name, crest and cover the organizer sets, and the names of the players on the list.",
          "**Game location:** the address or the point on the map the organizer sets for the field.",
          "**Network:** who you follow and who follows you.",
          "**Crew chat:** the messages you send in your crews' chats. Only crew members can read them. You and the crew's administrators can delete yours.",
        ],
      },
      {
        titulo: "What we don't keep",
        texto: [
          "The photo you take to make the game poster isn't sent to us: the image is put together on your device and only leaves it when you share it.",
          "We don't keep your location. The “Where I am” button, when marking the field on the map, uses your device's position only at that moment, to center the map.",
          "We don't access your contacts.",
          "We have no ads and we don't sell data to anyone.",
        ],
      },
      {
        titulo: "Who sees what",
        texto: [
          "Other signed-in users see your name, nick, city, position, photo, player card, stats and the games and crews you're part of.",
          "Your email isn't shown to other users.",
          "When you ask to join a crew, its owner and administrators see your request and your profile.",
          "Comments left with ratings are public to anyone signed in, but anonymous: other users can't see who wrote them, or which game they came from. They show on the profile of the person rated, or on the page of the crew rated. Goating keeps who wrote them, so it can handle reports. Whoever wrote a comment can delete it, and anyone can report a comment; the report is anonymous too.",
          "A crew's crest and cover are public images: anyone with the image address can open it without signing in. Your profile picture isn't public.",
          "Whoever organizes a game can put your name on its list, even if you don't have an account. In that case we keep only the name they typed.",
        ],
      },
      {
        titulo: "What we use it for",
        texto:
          "Only to make the app work: showing your games and crews, working out rankings, your player card and your achievements, letting you sign in, sending account emails (confirmation and password change), sending the notifications you allowed and unlocking the Premium features for subscribers. We don't use your data for ads.",
      },
      {
        titulo: "Where the data is",
        texto:
          "In a database at Supabase, the infrastructure company that hosts Goating, on servers in São Paulo, Brazil. The website runs on Vercel.",
      },
      {
        titulo: "Third-party services",
        texto: [
          "**Cloudflare Turnstile:** the “I'm not a robot” check when signing in and signing up. It analyzes signals from your browser to block automated access.",
          "**Google:** signing in with your Google account, if you choose to.",
          "**Stripe:** the payment for a Premium subscription made on the website.",
          "**App Store, Google Play and RevenueCat:** a Premium subscription made in the app.",
          "**Firebase (Google):** delivery of notifications on Android phones.",
          "**Apple:** delivery of notifications on iPhone, as Firebase does on Android, and signing in with your Apple account, if you choose to.",
          "**Resend:** sending the account emails.",
          "**OpenStreetMap:** the map images, when someone opens “Mark on the map”.",
          "**Google Maps and Waze:** only if you tap “Directions”; the app then opens the game's address in them.",
        ],
      },
      {
        titulo: "How to delete your account",
        texto:
          "In the app, go to **Profile** and tap **Delete my account**, at the bottom of the screen. Deletion is immediate and erases your profile, photo, ratings and followers. In the crews you played in, your goals and wins stay in the ranking with just the name, with no link to you. If you have a Premium subscription, cancel it first: if you subscribed on the website, on the Premium screen; if you subscribed in the app, in the store's subscriptions on your phone. If you signed in with Google, you can also remove Goating's access at myaccount.google.com, under connected apps.",
      },
    ],
    contato: {
      titulo: "Contact",
      texto: "Questions or requests about your data:",
    },
  },
  es: {
    titulo: "Política de privacidad",
    voltar: "Volver",
    atualizada: "Actualizada el 29 de diciembre de 2026",
    vale: "Esta es una traducción. Si hay diferencias con la versión en portugués, vale la versión en portugués.",
    intro:
      "Goating es una app para organizar partidos de fútbol: armar partidos, sortear equipos, llevar el marcador y seguir el ranking del grupo. Esta página explica, sin lenguaje legal, qué datos guarda la app y qué hace con ellos.",
    secoes: [
      {
        titulo: "Qué guardamos",
        texto: [
          "**Cuenta:** tu e-mail y tu contraseña (la contraseña queda protegida, nosotros no podemos leerla).",
          "**Entrar con Google:** si entras con tu cuenta de Google, recibimos de Google solo tu nombre, tu e-mail y tu foto de perfil. Los usamos para crear tu cuenta y completar el perfil (la foto de Google pasa a ser la foto del perfil, si todavía no tienes una; puedes cambiarla cuando quieras). No tenemos acceso a tu contraseña de Google, ni a tus contactos, e-mails o archivos.",
          "**Entrar con Apple:** si entras con tu cuenta de Apple, recibimos solo tu nombre y tu e-mail (o el e-mail oculto que crea Apple, si lo prefieres). No tenemos acceso a tu contraseña de Apple.",
          "**Suscripción Premium:** si te suscribes, guardamos el plan, la situación de la suscripción y hasta cuándo vale. En la suscripción por el sitio, los datos de la tarjeta van directo a Stripe, que procesa el pago: Goating no ve ni guarda el número de la tarjeta.",
          "**Suscripción por la app:** la compra se hace por la App Store o por Google Play, que se encargan del pago. RevenueCat nos confirma si la suscripción está vigente, usando el código de tu cuenta en Goating. No recibimos los datos de tu tarjeta. Para cancelar, usa las suscripciones de la tienda en el celular.",
          "**Avisos en el celular:** si permites las notificaciones en la app, guardamos el código del aparato que sirve para entregar los avisos (invitaciones, logros, partidos).",
          "**Decir los nombres:** cuando tocas el micrófono, el reconocimiento de voz de tu celular o navegador convierte lo que dices en texto, y puede usar los servidores de Apple o de Google para eso. Goating recibe solo el texto y no guarda el audio.",
          "**Perfil:** nombre visible, nick, ciudad, posición, bio y foto, si los completas, y el idioma en que usas la app.",
          "**Celular (opcional):** si lo informas, guardamos el número para que Goating pueda hablar contigo. No aparece en tu perfil y los demás usuarios no lo ven.",
          "**Uso de la app:** partidos que creas o en los que confirmas asistencia, grupos en los que participas, goles, victorias y demás números de los juegos.",
          "**Calificaciones:** las notas que das y las que recibes de quienes jugaron contigo. Los demás usuarios ven solo el promedio. Quien es Premium puede ver quién le dio cada nota (las notas, no los comentarios), en las calificaciones hechas a partir del 28 de octubre de 2026; la pantalla de calificar lo avisa. Las calificaciones anteriores siguen siendo anónimas.",
          "**Comentarios:** el texto que escribas al calificar a alguien o a un grupo, y las denuncias de comentarios que hagas.",
          "**Calificaciones de grupos y pedidos de ingreso:** las notas que le des a un grupo y los pedidos que hagas para entrar en alguno.",
          "**Grupos:** el nombre, el escudo y la portada que ponga el organizador, y el nombre de los jugadores de la lista.",
          "**Lugar del partido:** la dirección o el punto en el mapa que el organizador marque para la cancha.",
          "**Red:** a quién sigues y quién te sigue.",
          "**Chat del grupo:** los mensajes que mandas en el chat de tus grupos. Solo los lee quien es del grupo. Tú y los administradores del grupo pueden borrar los tuyos.",
        ],
      },
      {
        titulo: "Qué no guardamos",
        texto: [
          "La foto que sacas para armar el póster del partido no se nos envía: la imagen se arma en tu aparato y solo sale de él cuando la compartes.",
          "No guardamos tu ubicación. El botón “Dónde estoy”, al marcar la cancha en el mapa, usa la posición del aparato solo en ese momento, para centrar el mapa.",
          "No accedemos a tus contactos.",
          "No tenemos anuncios y no vendemos datos a nadie.",
        ],
      },
      {
        titulo: "Quién ve qué",
        texto: [
          "Los demás usuarios con sesión iniciada ven tu nombre, nick, ciudad, posición, foto, carta, estadísticas y los partidos y grupos en los que participas.",
          "Tu e-mail no se muestra a otros usuarios.",
          "Cuando pides entrar en un grupo, el dueño y los administradores ven tu pedido y tu perfil.",
          "Los comentarios de las calificaciones son públicos para quien tiene la sesión iniciada, pero anónimos: los demás usuarios no ven quién los escribió ni de qué partido vienen. Aparecen en el perfil de la persona calificada, o en la página del grupo calificado. Goating guarda quién los escribió, para poder tratar denuncias. Quien escribió puede borrar el suyo, y cualquier persona puede denunciar un comentario; la denuncia también es anónima.",
          "El escudo y la portada de un grupo son imágenes públicas: quien tenga la dirección de la imagen puede abrirla sin iniciar sesión. Tu foto de perfil no es pública.",
          "Quien organiza un partido puede poner tu nombre en la lista del juego, aunque no tengas cuenta. En ese caso guardamos solo el nombre escrito.",
        ],
      },
      {
        titulo: "Para qué los usamos",
        texto:
          "Solo para que la app funcione: mostrar tus partidos y grupos, calcular rankings, tu carta y tus logros, permitir que entres en tu cuenta, mandar los e-mails de la cuenta (confirmación y cambio de contraseña), mandar los avisos que permitiste y liberar las funciones de Premium a quien se suscribe. No usamos tus datos para anuncios.",
      },
      {
        titulo: "Dónde están los datos",
        texto:
          "En una base de datos de Supabase, empresa de infraestructura que aloja Goating, en servidores en São Paulo, Brasil. El sitio está en Vercel.",
      },
      {
        titulo: "Servicios de terceros",
        texto: [
          "**Cloudflare Turnstile:** la verificación “no soy un robot” al entrar y al crear la cuenta. Analiza señales de tu navegador para frenar accesos automáticos.",
          "**Google:** el ingreso con la cuenta de Google, si eliges entrar así.",
          "**Stripe:** el pago de la suscripción Premium hecha por el sitio.",
          "**App Store, Google Play y RevenueCat:** la suscripción Premium hecha por la app.",
          "**Firebase (Google):** la entrega de los avisos en celulares Android.",
          "**Apple:** la entrega de los avisos en el iPhone, como Firebase hace en Android, y el ingreso con la cuenta de Apple, si eliges entrar así.",
          "**Resend:** el envío de los e-mails de la cuenta.",
          "**OpenStreetMap:** las imágenes del mapa, cuando alguien abre “Marcar en el mapa”.",
          "**Google Maps y Waze:** solo si tocas “Cómo llegar”; ahí la app abre la dirección del partido en ellos.",
        ],
      },
      {
        titulo: "Cómo eliminar tu cuenta",
        texto:
          "En la app, ve a **Perfil** y toca **Eliminar mi cuenta**, al final de la pantalla. La eliminación es inmediata y borra perfil, foto, calificaciones y seguidores. En los grupos en los que jugaste, los goles y victorias siguen en el ranking solo con el nombre, sin conexión contigo. Si tienes una suscripción Premium, cancélala antes: la hecha por el sitio, en la pantalla de Premium; la hecha por la app, en las suscripciones de la tienda en el celular. Si entraste con Google, también puedes quitar el acceso de Goating en myaccount.google.com, en la parte de apps conectadas.",
      },
    ],
    contato: {
      titulo: "Contacto",
      texto: "Dudas o pedidos sobre tus datos:",
    },
  },
};
