const TelegramBot = require('node-telegram-bot-api');

const TOKEN = process.env.HR_BOT_TOKEN || '8010764094:AAFEVjGYw74ywi1DeSQq8y4zek23dwh0g28';
const MINI_APP_URL = process.env.HR_MINI_APP_URL || 'https://your-domain.com';

const bot = new TelegramBot(TOKEN, { polling: true });

console.log('[HR Bot] Starting...');

// /start command
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  const firstName = msg.from.first_name || '';

  bot.sendMessage(chatId,
    `Assalomu alaykum${firstName ? ', ' + firstName : ''}! 👋\n\n` +
    `🏢 *Zelta Premium* call-center jamoasiga xush kelibsiz!\n\n` +
    `Biz zamonaviy ofisimiz uchun eng yaxshi nomzodlarni qidiryapmiz.\n\n` +
    `📋 Anketani to'ldirish uchun quyidagi tugmani bosing:`,
    {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [[
          { text: '📋 Anketani boshlash', web_app: { url: MINI_APP_URL } }
        ]]
      }
    }
  );
});

// /help command
bot.onText(/\/help/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `ℹ️ *Zelta Premium HR Bot*\n\n` +
    `Bu bot orqali siz Zelta Premium call-center vakansiyasiga ariza topshirishingiz mumkin.\n\n` +
    `📋 /start — Anketani boshlash\n` +
    `📞 Savollar uchun: +99855 520 9595\n\n` +
    `Anketangiz qabul qilingandan keyin HR-menejerimiz 24 soat ichida siz bilan bog'lanadi.`,
    { parse_mode: 'Markdown' }
  );
});

// /vacancy command
bot.onText(/\/vacancy/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `🏢 *Call-center operatori vakansiyasi*\n\n` +
    `*Talablar:*\n` +
    `• 18-30 yosh, ayollar\n` +
    `• Yoqimli muloqot qobiliyati\n` +
    `• Mas'uliyatlilik\n` +
    `• Rus tili bilimi afzallik\n\n` +
    `*Biz taklif qilamiz:*\n` +
    `• Zamonaviy ofisda ishlash\n` +
    `• Raqobatbardosh maosh\n` +
    `• Professional rivojlanish\n` +
    `• Do'stona jamoa\n\n` +
    `Ariza topshirish uchun /start bosing!`,
    { parse_mode: 'Markdown' }
  );
});

// Default message handler
bot.on('message', (msg) => {
  if (msg.text && msg.text.startsWith('/')) return;

  bot.sendMessage(msg.chat.id,
    `Anketani to'ldirish uchun quyidagi tugmani bosing:`,
    {
      reply_markup: {
        inline_keyboard: [[
          { text: '📋 Anketani boshlash', web_app: { url: MINI_APP_URL } }
        ]]
      }
    }
  );
});

console.log('[HR Bot] Ready!');
